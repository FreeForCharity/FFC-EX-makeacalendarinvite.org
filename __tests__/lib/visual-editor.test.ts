/**
 * @jest-environment node
 */
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { safeHref, safeImageSrc, BLOCK_TYPES } from '@/lib/visual-editor/config'
import { isValidSlug, listPageSlugs, loadPage, validatePageData } from '@/lib/visual-editor/pages'
import {
  decodeBase64Utf8,
  encodeBase64Utf8,
  publishPage,
  queueForMerge,
  STILL_GOING_LIVE,
} from '@/lib/visual-editor/github'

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
    expect(safeHref('/\\evil.example')).toBe('#')
    expect(safeHref('')).toBe('#')
  })

  it('only renders https or site-relative images', () => {
    expect(safeImageSrc('https://example.org/a.png')).toBe('https://example.org/a.png')
    expect(safeImageSrc('/images/a.png')).toBe('/images/a.png')
    expect(safeImageSrc('http://example.org/a.png')).toBeNull()
    expect(safeImageSrc('javascript:x')).toBeNull()
    expect(safeImageSrc('/\\evil.example/a.png')).toBeNull()
  })
})

describe('visual editor GitHub encoding', () => {
  it('round-trips non-ASCII text through base64', () => {
    const text = 'Café — “quotes” 🎉'
    expect(decodeBase64Utf8(encodeBase64Utf8(text))).toBe(text)
  })
})

describe('visual editor publishing', () => {
  type Call = { method: string; url: string; body?: Record<string, unknown> }

  function mockGitHub(openPr: boolean, staleBranch: boolean, inQueue = false) {
    const calls: Call[] = []
    const json = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      })
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      calls.push({ method, url, body: init?.body ? JSON.parse(String(init.body)) : undefined })
      if (url.endsWith('/graphql')) return json({ data: { node: { isInMergeQueue: inQueue } } })
      if (url.includes('/pulls?state=open')) {
        return json(
          openPr ? [{ number: 7, html_url: 'https://github.com/x/pull/7', node_id: 'PR_7' }] : []
        )
      }
      if (url.endsWith('/git/ref/heads/main')) return json({ object: { sha: 'main-sha' } })
      if (url.endsWith('/git/ref/heads/visual-editor/welcome')) {
        return staleBranch ? json({ object: { sha: 'old' } }) : json({}, 404)
      }
      if (method === 'DELETE') return new Response(null, { status: 204 })
      if (url.endsWith('/git/refs') && method === 'POST') return json({}, 201)
      if (method === 'PUT') return json({ content: { sha: 'new-sha' } })
      if (url.endsWith('/pulls') && method === 'POST') {
        return json({ number: 8, html_url: 'https://github.com/x/pull/8', node_id: 'PR_8' }, 201)
      }
      return json({}, 404)
    }) as typeof fetch
    return calls
  }

  const args = {
    slug: 'welcome',
    path: 'content/pages/welcome.json',
    text: '{}\n',
    sha: 'file-sha',
    author: 'tester',
  }

  it('never writes to main: it starts a fresh branch and opens a pull request', async () => {
    const calls = mockGitHub(false, true)
    const result = await publishPage('t', args)
    expect(result).toEqual({
      sha: 'new-sha',
      pullRequest: { number: 8, url: 'https://github.com/x/pull/8', nodeId: 'PR_8' },
    })
    const put = calls.find((c) => c.method === 'PUT')
    expect(put?.body).toMatchObject({ branch: 'visual-editor/welcome', sha: 'file-sha' })
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true)
    expect(calls.find((c) => c.url.endsWith('/git/refs'))?.body).toEqual({
      ref: 'refs/heads/visual-editor/welcome',
      sha: 'main-sha',
    })
    expect(calls.find((c) => c.url.endsWith('/pulls'))?.body).toMatchObject({
      head: 'visual-editor/welcome',
      base: 'main',
    })
  })

  it('refuses to push while the pull request is in the merge queue, with a clear message', async () => {
    const calls = mockGitHub(true, true, true)
    await expect(publishPage('t', args)).rejects.toThrow(STILL_GOING_LIVE)
    expect(calls.some((c) => c.method === 'PUT')).toBe(false)
  })

  it('adds to the open pull request instead of starting another', async () => {
    const calls = mockGitHub(true, true)
    const result = await publishPage('t', args)
    expect(result.pullRequest.number).toBe(7)
    expect(calls.some((c) => c.method === 'DELETE' || c.url.endsWith('/git/refs'))).toBe(false)
    expect(calls.some((c) => c.url.endsWith('/pulls') && c.method === 'POST')).toBe(false)
    expect(calls.find((c) => c.method === 'PUT')?.body).toMatchObject({
      branch: 'visual-editor/welcome',
    })
  })
})

describe('visual editor go-live queueing', () => {
  const pr = { number: 9, url: 'https://github.com/x/pull/9', nodeId: 'PR_9' }

  function mockGraphql(answers: Record<string, string | null>) {
    const sent: string[] = []
    global.fetch = jest.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
      const { query, variables } = JSON.parse(String(init?.body))
      expect(variables).toEqual({ id: 'PR_9' })
      const name = /enablePullRequestAutoMerge/.test(query) ? 'auto' : 'enqueue'
      sent.push(name)
      const err = answers[name]
      return new Response(JSON.stringify(err ? { errors: [{ message: err }] } : { data: {} }), {
        status: 200,
      })
    }) as typeof fetch
    return sent
  }

  it('asks GitHub to merge when ready first', async () => {
    const sent = mockGraphql({ auto: null })
    await expect(queueForMerge('t', pr)).resolves.toBe('auto-merge')
    expect(sent).toEqual(['auto'])
  })

  it('falls back to the merge queue, and treats "already queued" as success', async () => {
    mockGraphql({ auto: 'Auto merge is not allowed for this repository', enqueue: null })
    await expect(queueForMerge('t', pr)).resolves.toBe('queued')
    mockGraphql({ auto: 'nope', enqueue: 'Pull request is already in the queue' })
    await expect(queueForMerge('t', pr)).resolves.toBe('queued')
  })

  it('reports manual when GitHub accepts neither, instead of claiming it went live', async () => {
    mockGraphql({ auto: 'nope', enqueue: 'Required status check "CI" is in progress' })
    await expect(queueForMerge('t', pr)).resolves.toBe('manual')
  })
})
