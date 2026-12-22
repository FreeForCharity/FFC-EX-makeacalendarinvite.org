import { LEGACY_PAGE_IDS, LEGACY_PERMALINK_REDIRECT } from '../../src/lib/legacy-permalinks'

function destination(search: string): string | null {
  let to: string | null = null
  const location = { search, hash: '', replace: (url: string) => (to = url) }
  const document = {
    currentScript: { dataset: { base: '/base', pages: JSON.stringify(LEGACY_PAGE_IDS) } },
  }
  new Function('document', 'location', LEGACY_PERMALINK_REDIRECT)(document, location)
  return to
}

describe('LEGACY_PERMALINK_REDIRECT', () => {
  it.each([
    ['?page_id=9', '/base/why/'],
    ['?p=15', '/base/contact/'],
    ['?page_id=999', '/base/404.html'],
    ['?s=google outlook', '/base/search/?s=google%20outlook'],
    ['?s=', '/base/search/?s='],
  ])('sends %s to %s', (search, expected) => {
    expect(destination(search)).toBe(expected)
  })

  it.each(['', '?page_id=7', '?utm_source=mail'])('leaves %p on the home page', (search) => {
    expect(destination(search)).toBeNull()
  })
})
