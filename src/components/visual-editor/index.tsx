'use client'

import '@puckeditor/core/no-external.css'
import { Puck } from '@puckeditor/core'
import { useCallback, useEffect, useState } from 'react'
import { emptyPage, visualEditorConfig, type PageData } from '@/lib/visual-editor/config'
import {
  EDITOR_REPO,
  checkAccess,
  listFiles,
  editBranch,
  findOpenPullRequest,
  publishPage,
  queueForMerge,
  readFile,
  type PullRequestRef,
} from '@/lib/visual-editor/github'
import { sitePath } from '@/lib/site.config'

const PAGES_DIR = 'content/pages'
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const TOKEN_KEY = 'ffc-visual-editor-token'

// sessionStorage, not localStorage: the token is gone when the tab closes.
function loadToken(): string {
  try {
    return sessionStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}
function saveToken(token: string) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token)
    else sessionStorage.removeItem(TOKEN_KEY)
  } catch {
    // Storage blocked (private window): the person signs in again next visit.
  }
}

const tokenUrl = 'https://github.com/settings/personal-access-tokens/new'
const repoUrl = `https://github.com/${EDITOR_REPO.owner}/${EDITOR_REPO.repo}`

const box = 'lato-font mx-auto w-[90%] max-w-2xl py-16 text-[#333]'
const button =
  'rounded bg-[#0073e6] px-5 py-2 font-bold text-white hover:bg-[#005bb5] disabled:opacity-50'
const input = 'w-full rounded border border-[#999] px-3 py-2'

type Open = { slug: string; data: PageData; sha?: string; pr: PullRequestRef | null }

export default function VisualEditor() {
  const [token, setToken] = useState('')
  const [login, setLogin] = useState('')
  const [tokenInput, setTokenInput] = useState('')
  const [pages, setPages] = useState<string[]>([])
  const [newSlug, setNewSlug] = useState('')
  const [open, setOpen] = useState<Open | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  const signIn = useCallback(async (candidate: string) => {
    setBusy(true)
    setStatus('')
    try {
      const access = await checkAccess(candidate)
      if (!access.canPush) {
        setStatus(
          `Signed in as ${access.login}, but that account cannot save changes to this website. Ask the website administrator for access.`
        )
        return
      }
      saveToken(candidate)
      setToken(candidate)
      setLogin(access.login)
      const files = await listFiles(candidate, PAGES_DIR)
      setPages(files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)))
    } catch (e) {
      saveToken('')
      setStatus(e instanceof Error ? e.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    const saved = loadToken()
    if (!saved) return
    // Deferred so the sign-in's state updates run outside the effect body.
    const timer = setTimeout(() => void signIn(saved), 0)
    return () => clearTimeout(timer)
  }, [signIn])

  const signOut = () => {
    saveToken('')
    setToken('')
    setLogin('')
    setOpen(null)
    setPages([])
    setStatus('')
  }

  const openPage = async (slug: string) => {
    setBusy(true)
    setStatus('')
    try {
      // If this page already has changes waiting in a pull request, keep
      // editing that version so earlier unmerged edits are not lost.
      const pr = await findOpenPullRequest(token, slug)
      const ref = pr ? editBranch(slug) : EDITOR_REPO.branch
      const file = await readFile(token, `${PAGES_DIR}/${slug}.json`, ref)
      if (file) {
        setOpen({ slug, data: JSON.parse(file.text) as PageData, sha: file.sha, pr })
      } else {
        setOpen({ slug, data: emptyPage(slug.replace(/-/g, ' ')), pr })
      }
      if (pr) setStatus(`Showing the changes waiting in pull request #${pr.number}.`)
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Could not open the page.')
    } finally {
      setBusy(false)
    }
  }

  const publish = async (data: PageData) => {
    if (!open) return
    setStatus('Publishing…')
    try {
      const saved = await publishPage(token, {
        slug: open.slug,
        path: `${PAGES_DIR}/${open.slug}.json`,
        text: JSON.stringify(data, null, 2) + '\n',
        sha: open.sha,
        author: login,
      })
      setOpen({ ...open, data, sha: saved.sha, pr: saved.pullRequest })
      const pr = saved.pullRequest
      setStatus(`Saved to pull request #${pr.number}. Sending it to go live…`)
      const queued = await queueForMerge(token, pr)
      setStatus(
        queued === 'manual'
          ? `Saved to pull request #${pr.number}, but GitHub would not queue it automatically. Open the pull request and merge it to make the page live.`
          : `Published. Pull request #${pr.number} goes live automatically once its checks pass, usually within half an hour.`
      )
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Publishing failed.')
    }
  }

  if (!token) {
    return (
      <main id="main-content" className={box}>
        <h1 className="mb-4 text-[30px] font-bold">Edit this website</h1>
        <p className="mb-4">
          Sign in with a GitHub token for the GitHub account that has access to this website.
          Changes you publish are saved to the website&apos;s{' '}
          <a className="underline" href={repoUrl}>
            GitHub repository
          </a>
          as a pull request, where every version is kept. The page goes live once the pull request
          is merged.
        </p>
        <ol className="mb-6 list-decimal pl-6 leading-7">
          <li>
            Open{' '}
            <a className="underline" href={tokenUrl} target="_blank" rel="noreferrer">
              GitHub&apos;s new token page
            </a>{' '}
            while signed in to GitHub.
          </li>
          <li>
            Resource owner: <strong>{EDITOR_REPO.owner}</strong>. Repository access: only{' '}
            <strong>{EDITOR_REPO.repo}</strong>.
          </li>
          <li>
            Permissions: <strong>Contents</strong> and <strong>Pull requests</strong>, both set to{' '}
            <strong>Read and write</strong>. Nothing else.
          </li>
          <li>Create the token and paste it below. It is forgotten when you close this tab.</li>
        </ol>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void signIn(tokenInput.trim())
          }}
        >
          <label htmlFor="ffc-token" className="mb-2 block font-bold">
            GitHub token
          </label>
          <input
            id="ffc-token"
            type="password"
            autoComplete="off"
            className={`${input} mb-4`}
            value={tokenInput}
            onChange={(e) => setTokenInput(e.target.value)}
          />
          <button type="submit" className={button} disabled={busy || tokenInput.trim() === ''}>
            {busy ? 'Checking…' : 'Sign in'}
          </button>
        </form>
        {status ? (
          <p role="alert" className="mt-4 text-[#b00020]">
            {status}
          </p>
        ) : null}
      </main>
    )
  }

  if (!open) {
    const slugOk = SLUG_PATTERN.test(newSlug) && !pages.includes(newSlug)
    return (
      <main id="main-content" className={box}>
        <h1 className="mb-2 text-[30px] font-bold">Choose a page to edit</h1>
        <p className="mb-6">
          Signed in as <strong>{login}</strong>.{' '}
          <button type="button" className="underline" onClick={signOut}>
            Sign out
          </button>
        </p>
        <ul className="mb-8 space-y-2">
          {pages.length === 0 ? <li>No pages yet. Create one below.</li> : null}
          {pages.map((slug) => (
            <li key={slug} className="flex items-center gap-4">
              <button
                type="button"
                className={button}
                disabled={busy}
                onClick={() => void openPage(slug)}
              >
                Edit {slug}
              </button>
              <a className="underline" href={sitePath(`/pages/${slug}/`)}>
                View
              </a>
            </li>
          ))}
        </ul>
        <h2 className="mb-2 text-[22px] font-bold">New page</h2>
        <label htmlFor="ffc-new-slug" className="mb-2 block">
          Web address: /pages/<em>name</em>/ (lowercase letters, numbers and dashes)
        </label>
        <div className="flex gap-2">
          <input
            id="ffc-new-slug"
            className={input}
            value={newSlug}
            onChange={(e) => setNewSlug(e.target.value.toLowerCase())}
          />
          <button
            type="button"
            className={button}
            disabled={!slugOk || busy}
            onClick={() => void openPage(newSlug)}
          >
            Create
          </button>
        </div>
        {status ? (
          <p role="alert" className="mt-4 text-[#b00020]">
            {status}
          </p>
        ) : null}
      </main>
    )
  }

  return (
    <div className="ffc-visual-editor">
      <div className="lato-font flex flex-wrap items-center gap-4 bg-[#f2f7fd] px-4 py-2 text-[14px]">
        <button type="button" className="underline" onClick={() => setOpen(null)}>
          ← All pages
        </button>
        <span>
          Editing <strong>/pages/{open.slug}/</strong> as {login}
        </span>
        <span role="status" aria-live="polite">
          {status}
        </span>
        {open.pr ? (
          <a className="underline" href={open.pr.url} target="_blank" rel="noreferrer">
            View pull request #{open.pr.number}
          </a>
        ) : null}
      </div>
      <div className="h-[85vh]">
        <Puck
          config={visualEditorConfig}
          data={open.data}
          onPublish={(data) => void publish(data as PageData)}
          headerTitle={`Edit ${open.slug}`}
          iframe={{ enabled: false }}
        />
      </div>
    </div>
  )
}
