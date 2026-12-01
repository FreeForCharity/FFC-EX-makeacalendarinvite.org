import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { BLOCK_TYPES, type PageData } from './config'

/** Where the visual editor's pages live, relative to the repo root. */
export const PAGES_DIR_IN_REPO = 'content/pages'

export const PAGES_DIR = join(process.cwd(), PAGES_DIR_IN_REPO)

/** Page slugs become URLs (/pages/<slug>/), so they must be kebab-case. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug) && slug.length <= 60
}

/**
 * Check a page file's shape. Returns a list of problems (empty when valid).
 * Used by the build (a bad file fails CI instead of deploying a broken page)
 * and by the unit tests that run over every committed page.
 */
export function validatePageData(data: unknown): string[] {
  const problems: string[] = []
  if (typeof data !== 'object' || data === null) return ['page is not a JSON object']
  const page = data as Partial<PageData>
  const title = page.root?.props?.title
  if (typeof title !== 'string' || title.trim() === '') problems.push('root.props.title is missing')
  if (!Array.isArray(page.content)) {
    problems.push('content is not a list')
  } else {
    page.content.forEach((item, i) => {
      if (!BLOCK_TYPES.includes(item?.type as (typeof BLOCK_TYPES)[number])) {
        problems.push(`content[${i}] has unknown block type "${String(item?.type)}"`)
      }
      if (typeof item?.props !== 'object' || item.props === null) {
        problems.push(`content[${i}] has no props`)
      }
    })
  }
  return problems
}

export function listPageSlugs(dir: string = PAGES_DIR): string[] {
  let files: string[]
  try {
    files = readdirSync(dir)
  } catch {
    return []
  }
  return files
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.slice(0, -'.json'.length))
    .filter(isValidSlug)
    .sort()
}

export function loadPage(slug: string, dir: string = PAGES_DIR): PageData {
  if (!isValidSlug(slug)) throw new Error(`invalid page slug: ${slug}`)
  const data: unknown = JSON.parse(readFileSync(join(dir, `${slug}.json`), 'utf8'))
  const problems = validatePageData(data)
  if (problems.length > 0) {
    throw new Error(`content/pages/${slug}.json is not a valid page: ${problems.join('; ')}`)
  }
  return data as PageData
}
