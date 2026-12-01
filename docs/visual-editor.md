# Visual page editor (Puck, no database)

This site has a drag-and-drop page editor at **`/edit/`**, built on the MIT-licensed
[Puck](https://puckeditor.com) editor. It needs no database and no Puck Cloud account.

## How it works

- Each editable page is a JSON file in `content/pages/<name>.json`, published at `/pages/<name>/`.
- `/edit/` loads Puck in the browser. The editor signs in with a GitHub token, reads the page file
  from this repository, and **Publish** commits the updated file to the branch
  `visual-editor/<name>` and opens (or adds to) a pull request for that page.
- `main` is protected by FFC's ruleset: changes reach it only through a pull request and the merge
  queue, and only organization admins can bypass that. So the editor never writes to `main`.
- Publish then asks GitHub to merge that pull request once its checks pass (auto-merge, or the merge
  queue directly). Clarke chose this on 2026-12-01 ("Yes, go live after checks"). If GitHub accepts
  neither request, the editor says so and links the pull request for someone to merge.
- The merge queue re-runs CI. Once it merges, `deploy.yml` rebuilds the static site and the page
  updates a few minutes later. If the file is invalid, CI fails and nothing goes live. A review
  comment left open on the pull request (Copilot reviews every pull request here) also holds it,
  because the ruleset requires review threads to be resolved.
- Every publish is a commit by the signed-in account, so the history and reverts live in GitHub.
- Only accounts with write or maintain access on this repository can publish. Anyone can open
  `/edit/`, but GitHub refuses saves from everyone else.
- The cloned pages (home, why, how, tips, contact), the footer and the policy pages are not
  editable here.

## Signing in (test version)

For now, sign-in uses a fine-grained GitHub token, created at
<https://github.com/settings/personal-access-tokens/new>:

- Resource owner: `FreeForCharity`
- Repository access: only this repository
- Permissions: **Contents** and **Pull requests**, both **Read and write**

The token is kept in the browser tab's session storage and is forgotten when the tab closes. A
"Sign in with GitHub" button would replace this step; it needs a GitHub OAuth app and a small
sign-in helper (for example a Cloudflare Worker) because GitHub's sign-in cannot finish in a purely
static site.

## Blocks

The blocks are defined in `src/lib/visual-editor/config.tsx`: Hero banner, Heading, Paragraph,
Image (by address), Button and Spacer. Blocks render editor text as text, never as HTML, and links
are limited to `https:`, `http:`, `mailto:`, `tel:` and site paths. `src/lib/visual-editor/pages.ts`
checks every page file at build time and in the unit tests.
