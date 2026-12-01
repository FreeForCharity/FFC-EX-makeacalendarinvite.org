/**
 * The visual editor's only "backend": the GitHub REST API, called from the
 * browser with the signed-in person's own token. GitHub decides who may save
 * (only accounts with write or maintain access on the repo), and every change
 * is a commit in the repo's history that can be reverted there.
 *
 * `main` is protected by FFC's branch ruleset (changes must arrive through a
 * pull request and the merge queue), so Publish never writes to `main`
 * directly. Each page gets its own branch, `visual-editor/<slug>`, and one
 * pull request. Publishing again while that pull request is open adds another
 * commit to it. Once it merges, CI rebuilds and deploys the site as usual.
 */

export const EDITOR_REPO = {
  owner: 'FreeForCharity',
  repo: 'FFC-EX-makeacalendarinvite.org',
  branch: 'main',
} as const

const API = 'https://api.github.com'
const REPO_API = `${API}/repos/${EDITOR_REPO.owner}/${EDITOR_REPO.repo}`

export type RepoFile = { text: string; sha: string }

export type PullRequestRef = { number: number; url: string; nodeId: string }

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message)
  }
}

/** The branch that carries unpublished edits to one page. */
export function editBranch(slug: string): string {
  return `visual-editor/${slug}`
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

function encodePath(path: string): string {
  return path.split('/').map(encodeURIComponent).join('/')
}

async function gh(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
    cache: 'no-store',
  })
}

/** Who the token belongs to, and whether that account can save to this repo. */
export async function checkAccess(token: string): Promise<{ login: string; canPush: boolean }> {
  const userRes = await gh(token, `${API}/user`)
  if (!userRes.ok) throw new GitHubError('GitHub did not accept that token.', userRes.status)
  const user = (await userRes.json()) as { login: string }
  const repoRes = await gh(token, REPO_API)
  if (!repoRes.ok) {
    throw new GitHubError('That token cannot see this website’s repository.', repoRes.status)
  }
  const info = (await repoRes.json()) as { permissions?: { push?: boolean } }
  return { login: user.login, canPush: Boolean(info.permissions?.push) }
}

export async function listFiles(token: string, dir: string): Promise<string[]> {
  const res = await gh(token, `${REPO_API}/contents/${encodePath(dir)}?ref=${EDITOR_REPO.branch}`)
  if (res.status === 404) return []
  if (!res.ok) throw new GitHubError('Could not list the pages.', res.status)
  const items = (await res.json()) as { name: string; type: string }[]
  return items.filter((i) => i.type === 'file').map((i) => i.name)
}

export async function readFile(token: string, path: string, ref: string): Promise<RepoFile | null> {
  const res = await gh(
    token,
    `${REPO_API}/contents/${encodePath(path)}?ref=${encodeURIComponent(ref)}`
  )
  if (res.status === 404) return null
  if (!res.ok) throw new GitHubError(`Could not open ${path}.`, res.status)
  const body = (await res.json()) as { content: string; sha: string }
  return { text: decodeBase64Utf8(body.content), sha: body.sha }
}

/** The open pull request carrying this page's edits, if there is one. */
export async function findOpenPullRequest(
  token: string,
  slug: string
): Promise<PullRequestRef | null> {
  const head = `${EDITOR_REPO.owner}:${editBranch(slug)}`
  const res = await gh(token, `${REPO_API}/pulls?state=open&head=${encodeURIComponent(head)}`)
  if (!res.ok) throw new GitHubError('Could not check for pending changes.', res.status)
  const prs = (await res.json()) as { number: number; html_url: string; node_id: string }[]
  return prs.length > 0
    ? { number: prs[0].number, url: prs[0].html_url, nodeId: prs[0].node_id }
    : null
}

async function branchSha(token: string, branch: string): Promise<string | null> {
  const res = await gh(token, `${REPO_API}/git/ref/heads/${encodePath(branch)}`)
  if (res.status === 404) return null
  if (!res.ok) throw new GitHubError(`Could not read branch ${branch}.`, res.status)
  const body = (await res.json()) as { object: { sha: string } }
  return body.object.sha
}

/**
 * Make `visual-editor/<slug>` a fresh copy of main. Used when there is no open
 * pull request for the page, so an old branch left behind by a closed pull
 * request never carries stale edits into a new one.
 */
async function resetEditBranch(token: string, slug: string): Promise<void> {
  const branch = editBranch(slug)
  const mainSha = await branchSha(token, EDITOR_REPO.branch)
  if (!mainSha) throw new GitHubError('Could not read the main branch.', 404)
  if (await branchSha(token, branch)) {
    const del = await gh(token, `${REPO_API}/git/refs/heads/${encodePath(branch)}`, {
      method: 'DELETE',
    })
    if (!del.ok && del.status !== 422) {
      throw new GitHubError('Could not clear an old draft branch.', del.status)
    }
  }
  const res = await gh(token, `${REPO_API}/git/refs`, {
    method: 'POST',
    body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: mainSha }),
  })
  if (!res.ok) throw new GitHubError('Could not start a draft branch for this page.', res.status)
}

async function putFile(
  token: string,
  path: string,
  text: string,
  message: string,
  branch: string,
  sha?: string
): Promise<string> {
  const res = await gh(token, `${REPO_API}/contents/${encodePath(path)}`, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      content: encodeBase64Utf8(text),
      branch,
      ...(sha ? { sha } : {}),
    }),
  })
  if (res.status === 409 || res.status === 422) {
    throw new GitHubError(
      'Someone else changed this page since you opened it. Go back to All pages and open it again to get their version, then make your change again.',
      res.status
    )
  }
  if (res.status === 403 || res.status === 404) {
    throw new GitHubError('Your GitHub account does not have permission to save here.', res.status)
  }
  if (!res.ok) throw new GitHubError('GitHub could not save the page.', res.status)
  const body = (await res.json()) as { content: { sha: string } }
  return body.content.sha
}

/**
 * Save a page and make sure a pull request carries it to main.
 *
 * `sha` is the version the editor opened (from main, or from the page's open
 * pull request). GitHub refuses the write if the file changed in between, so
 * one person's publish can never silently overwrite another's.
 */
export async function publishPage(
  token: string,
  args: { slug: string; path: string; text: string; sha?: string; author: string }
): Promise<{ sha: string; pullRequest: PullRequestRef }> {
  const { slug, path, text, sha, author } = args
  const branch = editBranch(slug)
  let pullRequest = await findOpenPullRequest(token, slug)
  if (pullRequest && (await isInMergeQueue(token, pullRequest))) {
    // GitHub refuses pushes to a branch whose pull request is in the merge
    // queue, and its refusal would otherwise read as an edit conflict.
    throw new GitHubError(STILL_GOING_LIVE, 423)
  }
  if (!pullRequest) await resetEditBranch(token, slug)

  const newSha = await putFile(
    token,
    path,
    text,
    `content: update ${slug} page with the visual editor (by ${author})`,
    branch,
    sha
  )

  if (!pullRequest) {
    const res = await gh(token, `${REPO_API}/pulls`, {
      method: 'POST',
      body: JSON.stringify({
        title: `content: update the ${slug} page (visual editor)`,
        head: branch,
        base: EDITOR_REPO.branch,
        body: [
          `Page edits made by @${author} in the visual editor (/edit/).`,
          '',
          `Changes \`${path}\`, published at \`/pages/${slug}/\`.`,
          'The site updates automatically once this pull request is merged.',
        ].join('\n'),
      }),
    })
    if (!res.ok) {
      throw new GitHubError(
        'The page was saved, but GitHub could not open the pull request for it.',
        res.status
      )
    }
    const pr = (await res.json()) as { number: number; html_url: string; node_id: string }
    pullRequest = { number: pr.number, url: pr.html_url, nodeId: pr.node_id }
  }

  return { sha: newSha, pullRequest }
}

export type QueueResult = 'queued' | 'auto-merge' | 'manual'

export const STILL_GOING_LIVE =
  'Your last Publish of this page is still going live (this takes about 20 minutes). Try again once it is live.'

type GraphqlResult = { ok: boolean; message: string; data?: Record<string, unknown> }

async function graphql(
  token: string,
  query: string,
  variables: Record<string, unknown>
): Promise<GraphqlResult> {
  const res = await gh(token, `${API}/graphql`, {
    method: 'POST',
    body: JSON.stringify({ query, variables }),
  })
  if (!res.ok) return { ok: false, message: `HTTP ${res.status}` }
  const body = (await res.json()) as {
    errors?: { message: string }[]
    data?: Record<string, unknown>
  }
  if (body.errors?.length) return { ok: false, message: body.errors[0].message }
  return { ok: true, message: '', data: body.data }
}

/** True while the pull request sits in the merge queue. Unknown counts as no. */
async function isInMergeQueue(token: string, pr: PullRequestRef): Promise<boolean> {
  const result = await graphql(
    token,
    'query($id: ID!) { node(id: $id) { ... on PullRequest { isInMergeQueue } } }',
    { id: pr.nodeId }
  )
  const node = result.data?.node as { isInMergeQueue?: boolean } | undefined
  return Boolean(node?.isInMergeQueue)
}

/**
 * Send the page's pull request to merge once its checks pass (Clarke,
 * 2026-12-01: "Yes, go live after checks"). `main` uses a merge queue, which
 * re-runs the required checks before merging, so a broken page still never
 * deploys.
 *
 * Two routes, because which one GitHub accepts depends on timing: while the
 * pull request's checks are still running GitHub refuses a direct enqueue, and
 * "merge when ready" (auto-merge) is the request it accepts instead. Asking
 * again for a pull request that is already set up is answered as already
 * done. (A second Publish while the pull request is IN the queue is stopped
 * earlier, in publishPage, because GitHub refuses pushes to a queued branch.)
 * No merge method is named: on a merge-queue branch the queue sets it.
 * If GitHub accepts neither, the editor says so and links the pull request.
 */
export async function queueForMerge(token: string, pr: PullRequestRef): Promise<QueueResult> {
  const auto = await graphql(
    token,
    'mutation($id: ID!) { enablePullRequestAutoMerge(input: { pullRequestId: $id }) { clientMutationId } }',
    { id: pr.nodeId }
  )
  if (auto.ok) return 'auto-merge'
  const queued = await graphql(
    token,
    'mutation($id: ID!) { enqueuePullRequest(input: { pullRequestId: $id }) { clientMutationId } }',
    { id: pr.nodeId }
  )
  if (queued.ok || /already (in the )?queue/i.test(queued.message)) return 'queued'
  if (/already enabled/i.test(auto.message)) return 'auto-merge'
  return 'manual'
}
