/**
 * The visual editor's only "backend": the GitHub REST API, called from the
 * browser with the signed-in person's own token. Publishing a page is a commit
 * to this repository, so GitHub decides who may save (only accounts with write
 * or maintain access on the repo), and every change is in the repo's history
 * and can be reverted there.
 */

export const EDITOR_REPO = {
  owner: 'FreeForCharity',
  repo: 'FFC-EX-makeacalendarinvite.org',
  branch: 'main',
} as const

const API = 'https://api.github.com'

export type RepoFile = { text: string; sha: string }

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

/** UTF-8 safe base64, since GitHub's contents API speaks base64. */
export function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  bytes.forEach((b) => {
    binary += String.fromCharCode(b)
  })
  return btoa(binary)
}

export function decodeBase64Utf8(b64: string): string {
  const binary = atob(b64.replace(/\s/g, ''))
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function contentsUrl(path: string): string {
  const { owner, repo } = EDITOR_REPO
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  return `${API}/repos/${owner}/${repo}/contents/${encoded}`
}

async function gh(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.headers ?? {}),
    },
    cache: 'no-store',
  })
  return res
}

/** Who the token belongs to, and whether that account can save to this repo. */
export async function checkAccess(token: string): Promise<{ login: string; canPush: boolean }> {
  const userRes = await gh(token, `${API}/user`)
  if (!userRes.ok) throw new GitHubError('GitHub did not accept that token.', userRes.status)
  const user = (await userRes.json()) as { login: string }
  const { owner, repo } = EDITOR_REPO
  const repoRes = await gh(token, `${API}/repos/${owner}/${repo}`)
  if (!repoRes.ok) {
    throw new GitHubError('That token cannot see this website’s repository.', repoRes.status)
  }
  const info = (await repoRes.json()) as { permissions?: { push?: boolean } }
  return { login: user.login, canPush: Boolean(info.permissions?.push) }
}

export async function listFiles(token: string, dir: string): Promise<string[]> {
  const res = await gh(token, `${contentsUrl(dir)}?ref=${EDITOR_REPO.branch}`)
  if (res.status === 404) return []
  if (!res.ok) throw new GitHubError('Could not list the pages.', res.status)
  const items = (await res.json()) as { name: string; type: string }[]
  return items.filter((i) => i.type === 'file').map((i) => i.name)
}

export async function readFile(token: string, path: string): Promise<RepoFile | null> {
  const res = await gh(token, `${contentsUrl(path)}?ref=${EDITOR_REPO.branch}`)
  if (res.status === 404) return null
  if (!res.ok) throw new GitHubError(`Could not open ${path}.`, res.status)
  const body = (await res.json()) as { content: string; sha: string }
  return { text: decodeBase64Utf8(body.content), sha: body.sha }
}

/**
 * Commit a file. `sha` is the version the editor opened; GitHub refuses the
 * write (409) if someone else saved in between, so one person's publish can
 * never silently overwrite another's.
 */
export async function writeFile(
  token: string,
  path: string,
  text: string,
  message: string,
  sha?: string
): Promise<RepoFile> {
  const res = await gh(token, contentsUrl(path), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      content: encodeBase64Utf8(text),
      branch: EDITOR_REPO.branch,
      ...(sha ? { sha } : {}),
    }),
  })
  if (res.status === 409 || res.status === 422) {
    throw new GitHubError(
      'Someone else changed this page since you opened it. Reload the page to get their version, then make your change again.',
      res.status
    )
  }
  if (res.status === 403 || res.status === 404) {
    throw new GitHubError('Your GitHub account does not have permission to save here.', res.status)
  }
  if (!res.ok) throw new GitHubError('GitHub could not save the page.', res.status)
  const body = (await res.json()) as { content: { sha: string } }
  return { text, sha: body.content.sha }
}
