/**
 * @jest-environment node
 */
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { safeHref, safeImageSrc, BLOCK_TYPES } from '@/lib/visual-editor/config'
import { isValidSlug, listPageSlugs, loadPage, validatePageData } from '@/lib/visual-editor/pages'
import { decodeBase64Utf8, encodeBase64Utf8 } from '@/lib/visual-editor/github'

describe('visual editor content', () => {
  it('every committed page in content/pages is valid', () => {
    const slugs = listPageSlugs()
    expect(slugs.length).toBeGreaterThan(0)
    for (const slug of slugs) {
      expect(() => loadPage(slug)).not.toThrow()
    }
  })

  it('rejects unknown block types and missing titles', () => {
    expect(validatePageData({ root: { props: { title: 'x' } }, content: [] })).toEqual([])
    expect(
      validatePageData({ root: { props: {} }, content: [{ type: 'Script', props: {} }] })
    ).toEqual(['root.props.title is missing', 'content[0] has unknown block type "Script"'])
    expect(validatePageData(null)).toEqual(['page is not a JSON object'])
  })

  it('fails loudly on a bad page file instead of rendering it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pages-'))
    writeFileSync(join(dir, 'bad.json'), JSON.stringify({ root: { props: {} }, content: [] }))
    expect(() => loadPage('bad', dir)).toThrow('content/pages/bad.json is not a valid page')
  })

  it('only accepts kebab-case slugs', () => {
    expect(isValidSlug('about-us')).toBe(true)
    expect(isValidSlug('../secrets')).toBe(false)
    expect(isValidSlug('About')).toBe(false)
    expect(() => loadPage('../package')).toThrow('invalid page slug')
  })

  it('exposes the expected blocks', () => {
    expect(BLOCK_TYPES).toEqual(['Hero', 'Heading', 'Text', 'Image', 'Button', 'Spacer'])
  })
})

describe('visual editor link safety', () => {
  it('keeps web, email, phone and site links', () => {
    expect(safeHref('https://example.org')).toBe('https://example.org')
    expect(safeHref('mailto:a@b.org')).toBe('mailto:a@b.org')
    expect(safeHref('tel:+15205550100')).toBe('tel:+15205550100')
    expect(safeHref('/how/')).toBe('/how/')
    expect(safeHref('#top')).toBe('#top')
  })

  it('neutralises script and protocol-relative links', () => {
    expect(safeHref('javascript:alert(1)')).toBe('#')
    expect(safeHref(' JavaScript:alert(1)')).toBe('#')
    expect(safeHref('data:text/html,hi')).toBe('#')
    expect(safeHref('//evil.example')).toBe('#')
    expect(safeHref('')).toBe('#')
  })

  it('only renders https or site-relative images', () => {
    expect(safeImageSrc('https://example.org/a.png')).toBe('https://example.org/a.png')
    expect(safeImageSrc('/images/a.png')).toBe('/images/a.png')
    expect(safeImageSrc('http://example.org/a.png')).toBeNull()
    expect(safeImageSrc('javascript:x')).toBeNull()
  })
})

describe('visual editor GitHub encoding', () => {
  it('round-trips non-ASCII text through base64', () => {
    const text = 'Café — “quotes” 🎉'
    expect(decodeBase64Utf8(encodeBase64Utf8(text))).toBe(text)
  })
})
