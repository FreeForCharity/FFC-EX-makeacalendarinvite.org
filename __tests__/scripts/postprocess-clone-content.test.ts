import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * Unit tests for scripts/migration/postprocess-clone-content.mjs, the
 * post-capture pass that fixes CMS chrome in the captured fragments. It gates CI through the drift check, so each transformation is
 * pinned here: what it changes, what it must leave alone, and that running it
 * twice changes nothing.
 *
 * The module is ESM and stays outside the jest/ts transform, so its pure
 * functions are called in a child node process, as the other script tests do.
 */
const root = join(__dirname, '..', '..')
const script = join(root, 'scripts', 'migration', 'postprocess-clone-content.mjs')

function callInChild<T>(
  fn: 'wireSearchUi' | 'fixDeadCssUrls' | 'unscopeFontFaces',
  input: string
): T {
  const href = pathToFileURL(script).href
  const out = execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const m = await import(${JSON.stringify(href)});` +
        `process.stdout.write(JSON.stringify(m.${fn}(${JSON.stringify(input)})))`,
    ],
    { encoding: 'utf8' }
  )
  return JSON.parse(out) as T
}

type SearchResult = { html: string; count: number }
type CssResult = { css: string; count: number }

const SEARCH_BUTTON =
  '<button type="button" class="et_pb_menu__icon et_pb_menu__search-button"></button>'
const SEARCH_CONTAINER =
  '<div class="et_pb_menu__search-container et_pb_menu__search-container--disabled">' +
  '<div class="et_pb_menu__search">' +
  '<form role="search" method="get" class="et_pb_menu__search-form" action="./">' +
  '<input type="search" name="s" /></form>' +
  '<button type="button" class="et_pb_menu__icon et_pb_menu__close-search-button"></button>' +
  '</div></div>'

describe('postprocess-clone-content: wireSearchUi', () => {
  const header = `<div class="et_pb_menu">${SEARCH_BUTTON}${SEARCH_CONTAINER}</div>`

  it('names both buttons and the box, and points the form at /search/', () => {
    const result = callInChild<SearchResult>('wireSearchUi', header)
    expect(result.count).toBe(4)
    expect(result.html).toContain('et_pb_menu__search-button" aria-label="Search">')
    expect(result.html).toContain('et_pb_menu__close-search-button" aria-label="Close search">')
    expect(result.html).toContain('action="%%BASE%%/search/"')
    expect(result.html).toContain('<input type="search" aria-label="Search for:" name="s" />')
  })

  it('leaves other buttons and forms alone', () => {
    const page =
      '<button type="button" class="et_pb_menu__icon mobile_menu_bar" aria-label="Toggle menu"></button>' +
      '<form method="get" action="/thanks/"><input name="q" /></form>'
    const result = callInChild<SearchResult>('wireSearchUi', page)
    expect(result.html).toBe(page)
    expect(result.count).toBe(0)
  })

  it('is idempotent', () => {
    const once = callInChild<SearchResult>('wireSearchUi', header)
    const twice = callInChild<SearchResult>('wireSearchUi', once.html)
    expect(twice.html).toBe(once.html)
    expect(twice.count).toBe(0)
  })
})

describe('postprocess-clone-content: fixDeadCssUrls', () => {
  it('rewrites url(false) background layers to none, in every quoting', () => {
    const css =
      '.a{background-image:linear-gradient(180deg,rgba(0,0,0,.5),rgba(0,0,0,.5)),url(false)!important}' +
      '.b{background:url(\'false\')}.c{background:url("false")}'
    const result = callInChild<CssResult>('fixDeadCssUrls', css)
    expect(result.count).toBe(3)
    expect(result.css).not.toContain('false')
    expect(result.css).toContain('rgba(0,0,0,.5)),none!important')
    expect(result.css).toContain('.b{background:none}')
  })

  it('leaves real urls alone, including ones that merely contain the word', () => {
    const css =
      '.a{background:url(%%BASE%%/_ffc-assets/x/falsetto.png)}.b{background:url(a/false.png)}'
    const result = callInChild<CssResult>('fixDeadCssUrls', css)
    expect(result.css).toBe(css)
    expect(result.count).toBe(0)
  })

  it('is idempotent', () => {
    const once = callInChild<CssResult>('fixDeadCssUrls', '.a{background:url(false)}')
    const twice = callInChild<CssResult>('fixDeadCssUrls', once.css)
    expect(twice.css).toBe(once.css)
    expect(twice.count).toBe(0)
  })
})

describe('postprocess-clone-content: unscopeFontFaces', () => {
  type FontResult = { html: string; count: number }
  const face = "@font-face {font-family: 'Abril Fatface';src: url(a.woff2)}"

  it('drops the scope prefix that invalidates the first @font-face after a comment', () => {
    const css = `<style>.ffc-clone /* a, .ffc-clone b *//* UA */${face}${face}</style>`
    const result = callInChild<FontResult>('unscopeFontFaces', css)
    expect(result.count).toBe(1)
    expect(result.html).toBe(`<style>/* a, .ffc-clone b *//* UA */${face}${face}</style>`)
  })

  it('leaves ordinary scoped rules alone, commented or not', () => {
    const css = `.ffc-clone /* note */ .a{color:red}.ffc-clone h1{color:blue}${face}`
    const result = callInChild<FontResult>('unscopeFontFaces', css)
    expect(result.html).toBe(css)
    expect(result.count).toBe(0)
  })
})

describe('postprocess-clone-content --check', () => {
  it('passes on the committed fragments and assets', () => {
    const out = execFileSync(process.execPath, [script, '--check'], { cwd: root, encoding: 'utf8' })
    expect(out).toContain('all fragments clean')
  })
})
