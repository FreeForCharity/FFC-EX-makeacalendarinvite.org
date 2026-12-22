/**
 * Search the way the WordPress site did: every word has to appear somewhere in
 * the page, matches in the title come first, and otherwise pages keep the order
 * they were listed in. Quoted words count as one phrase.
 */
export type SearchEntry = { title: string; text: string }

/** Words WordPress ignores unless they are all the visitor typed. */
const STOPWORDS = new Set(
  'about an are as at be by com for from how in is it of on or that the this to was what when where who will with www'.split(
    ' '
  )
)

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
}

export function searchTerms(query: string): string[] {
  const whole = normalize(query)
  const terms: string[] = []
  for (const [match] of whole.matchAll(/"[^"]*(?:"|$)|[^ ",+]+/g)) {
    const quoted = match.startsWith('"')
    const term = match.replace(/"/g, '').trim()
    if (!term) continue
    if (!quoted && (/^[a-z]$/.test(term) || STOPWORDS.has(term))) continue
    terms.push(term)
  }
  if (terms.length && terms.length <= 9) return terms
  return whole ? [whole.replace(/"/g, '').trim()].filter(Boolean) : []
}

/** Indexes of the entries that match, best first. An empty query matches all. */
export function searchSite(entries: readonly SearchEntry[], query: string): number[] {
  const terms = searchTerms(query)
  const phrase = normalize(query).replace(/"/g, '')
  const ranked: { index: number; rank: number }[] = []
  entries.forEach((entry, index) => {
    const title = normalize(entry.title)
    const text = normalize(entry.text)
    if (!terms.every((term) => title.includes(term) || text.includes(term))) return
    let rank = 5
    if (title.includes(phrase)) rank = 1
    else if (terms.every((term) => title.includes(term))) rank = 2
    else if (terms.some((term) => title.includes(term))) rank = 3
    else if (text.includes(phrase)) rank = 4
    ranked.push({ index, rank })
  })
  return ranked.sort((a, b) => a.rank - b.rank || a.index - b.index).map((r) => r.index)
}
