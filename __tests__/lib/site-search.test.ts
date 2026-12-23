import { searchSite, searchTerms } from '../../src/lib/site-search'
import { pageText, searchPageHtml } from '../../src/lib/search-page'

const entries = [
  { title: 'Home', text: 'Send a calendar invite. Set a reminder. Don’t forget.' },
  { title: 'Why', text: 'Tools such as Google Calendar and Microsoft Outlook. Reminder.' },
  { title: 'Tips', text: 'Google works. So does Outlook.' },
]

describe('searchTerms', () => {
  it('splits words, keeps phrases and drops small words', () => {
    expect(searchTerms('Google  Outlook')).toEqual(['google', 'outlook'])
    expect(searchTerms('"calendar invite" reminder')).toEqual(['calendar invite', 'reminder'])
    expect(searchTerms('the reminder')).toEqual(['reminder'])
  })

  it('keeps a small word when it is all there is', () => {
    expect(searchTerms('how')).toEqual(['how'])
    expect(searchTerms('  ')).toEqual([])
  })
})

describe('searchSite', () => {
  it('needs every word, in any order', () => {
    expect(searchSite(entries, 'outlook google')).toEqual([1, 2])
    expect(searchSite(entries, 'giraffe')).toEqual([])
    expect(searchSite(entries, '"google outlook"')).toEqual([])
  })

  it('puts a match in the title first', () => {
    expect(searchSite([...entries, { title: 'Reminder', text: '' }], 'reminder')).toEqual([3, 0, 1])
  })

  it('treats straight and curly apostrophes alike, and lists all for an empty query', () => {
    expect(searchSite(entries, "don't")).toEqual([0])
    expect(searchSite(entries, '')).toEqual([0, 1, 2])
  })
})

describe('the search page', () => {
  it('reads the words of a page without its markup, styles, header or footer', () => {
    const text = pageText('tips')
    expect(text).toContain('Use a clear and concise subject line')
    expect(text).not.toMatch(/[<{]|Yes this site really is|520-222-8104/)
  })

  it('lists all four pages inside the captured header and footer', () => {
    const { body } = new DOMParser().parseFromString(searchPageHtml(), 'text/html')
    const titles = Array.from(body.querySelectorAll('.ffc-search__result h2')).map(
      (h) => h.textContent
    )
    expect(titles).toEqual(['Home', 'Why', 'How', 'Tips'])
    expect(body.querySelectorAll('h1')).toHaveLength(1)
    expect(body.querySelector('header .et_pb_menu')).not.toBeNull()
    expect(body.querySelector('.current-menu-item, [aria-current]')).toBeNull()
    expect(body.querySelector('#et-main-area')?.textContent).toContain('Yes this site really is')
    expect(body.querySelector('article')).toBeNull()
  })
})
