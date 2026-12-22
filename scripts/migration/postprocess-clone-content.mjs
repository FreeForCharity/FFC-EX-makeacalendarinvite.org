#!/usr/bin/env node
/**
 * postprocess-clone-content.mjs — site-specific fixes applied to the captured
 * page fragments in src/clone-content/ after every capture.
 *
 * The capture is faithful to the live WordPress site, including chrome whose
 * behaviour lived in Divi's JavaScript. Some of that chrome has no meaning on a
 * static export and ships as a defect:
 *
 *  - The header search UI. Divi posts `?s=` to WordPress from a form opened by
 *    an EMPTY `<button>` (no text, no aria-label: an axe "button-name"
 *    violation on every page). The form is pointed at this site's own /search/
 *    page and the controls are named; clone-enhance opens and closes the box.
 *
 *  - `url(false)` in Divi's generated CSS. A background layer whose image
 *    option was unset is emitted as `url(false)`, which the browser requests
 *    as `<css dir>/false` and 404s on every page. Replaced with `none`.
 *
 *  - A scope prefix in front of `@font-face`. The capture prefixes every
 *    selector with `.ffc-clone`, and where a comment sits before an at-rule the
 *    prefix lands on the at-rule: `.ffc-clone /* ... *\/@font-face {...}`. That
 *    is an invalid rule, so the browser drops it, and the heading font (the
 *    first face after each comment) never loads. The prefix is removed.
 *
 * Idempotent: running it twice changes nothing. Reports what it changed per
 * file and exits non-zero only on a parse it cannot complete, never on "nothing
 * to do".
 *
 * Usage: node scripts/migration/postprocess-clone-content.mjs [--check]
 *   --check  exit 1 if any fragment still needs one of these fixes (CI guard)
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CONTENT_DIR = join(ROOT, 'src', 'clone-content')
const ASSETS_DIR = join(ROOT, 'public', '_ffc-assets')
const check = process.argv.includes('--check')

/** Point the header search at /search/ and name its controls. */
export function wireSearchUi(html) {
  let count = 0
  const swap = (text, re, to) =>
    text.replace(re, (...m) => {
      count += 1
      return to(...m)
    })
  let out = swap(
    html,
    /(<button type="button" class="et_pb_menu__icon et_pb_menu__search-button")>/g,
    (_, open) => `${open} aria-label="Search">`
  )
  out = swap(
    out,
    /(<button type="button" class="et_pb_menu__icon et_pb_menu__close-search-button")>/g,
    (_, open) => `${open} aria-label="Close search">`
  )
  out = swap(
    out,
    /(<form role="search"[^>]*\saction=")(?!%%BASE%%\/search\/")[^"]*"/g,
    (_, open) => `${open}%%BASE%%/search/"`
  )
  out = swap(
    out,
    /<input type="search"(?![^>]*\saria-label=)/g,
    () => '<input type="search" aria-label="Search for:"'
  )
  return { html: out, count }
}

export function fixDeadCssUrls(css) {
  const re = /url\((['"]?)false\1\)/g
  let count = 0
  const out = css.replace(re, () => {
    count += 1
    return 'none'
  })
  return { css: out, count }
}

export function unscopeFontFaces(html) {
  const re = /\.ffc-clone\s+((?:\/\*[\s\S]*?\*\/\s*)+)(?=@font-face)/g
  let count = 0
  const out = html.replace(re, (_, comments) => {
    count += 1
    return comments
  })
  return { html: out, count }
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(full)
    else if (entry.isFile() && entry.name.endsWith('.css')) yield full
  }
}

function main() {
  let changed = 0
  let dirty = 0
  for (const path of [...walk(ASSETS_DIR)].sort()) {
    const before = readFileSync(path, 'utf8')
    const { css, count } = fixDeadCssUrls(before)
    if (css === before) continue
    dirty += 1
    const rel = path.slice(ROOT.length + 1)
    if (check) {
      console.error(`${rel}: ${count} url(false) still present`)
      continue
    }
    writeFileSync(path, css)
    changed += 1
    console.log(`${rel}: replaced ${count} url(false)`)
  }
  for (const name of readdirSync(CONTENT_DIR)
    .filter((n) => n.endsWith('.html'))
    .sort()) {
    const path = join(CONTENT_DIR, name)
    const before = readFileSync(path, 'utf8')
    const search = wireSearchUi(before)
    const unscoped = unscopeFontFaces(search.html)
    const { css: html, count: cssFixes } = fixDeadCssUrls(unscoped.html)
    if (html === before) {
      console.log(`${name}: clean`)
      continue
    }
    dirty += 1
    if (check) {
      console.error(
        `${name}: ${search.count} unwired search control(s), ${cssFixes} url(false), ${unscoped.count} scoped @font-face still present`
      )
      continue
    }
    writeFileSync(path, html)
    changed += 1
    console.log(
      `${name}: wired ${search.count} search control(s), ${cssFixes} url(false), unscoped ${unscoped.count} @font-face`
    )
  }
  if (check && dirty) {
    console.error(
      `${dirty} fragment(s) need post-processing; run node scripts/migration/postprocess-clone-content.mjs`
    )
    process.exit(1)
  }
  console.log(check ? 'all fragments clean' : `${changed} fragment(s) rewritten`)
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main()
