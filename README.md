# makeacalendarinvite.org

The static site for [Make A Calendar Invite](https://makeacalendarinvite.org) ("Just make one!"), a
Free For Charity supported site. The content was captured from the live WordPress site (Divi on
WPMU DEV) and is served as a static Next.js export on GitHub Pages.

- Pre-cutover: `https://freeforcharity.github.io/FFC-EX-makeacalendarinvite.org/`
- After cutover (hub workflow 120): `https://makeacalendarinvite.org`

This is a pre-501c3 site. The footer is the FFC standard at **Level 1**: identity, policy links, the
permanent "Supported by Free For Charity" attribution, and an email contact. No EIN, Candid link or
tax-status claim is rendered; see `src/components/ffc-footer` and `src/lib/site.config.ts`.

Migration tracking: [epic #5](https://github.com/FreeForCharity/FFC-EX-makeacalendarinvite.org/issues/5),
part of [FFC-Cloudflare-Automation#702](https://github.com/FreeForCharity/FFC-Cloudflare-Automation/issues/702).

## Manage this site

The "Manage this site" link in the website footer points here. Anyone on the charity's team who
wants to change the website starts with this section.

### Site owners: the charity's staff and board

You decide what the site says. You do not need to know any code. You describe a change in plain
English to an AI assistant, check the preview, and approve it.

1. **Get access.** Create a free GitHub account with two-factor sign-in turned on, then ask FFC
   to add you to this repository. Then
   [accept the repository invitation](https://ffcadmin.org/site-owner/accept-invitation/).
2. **Set up your AI assistant once.** Follow
   [Edit your charity's website](https://ffcadmin.org/site-owner/). It covers the one-time AI assistant and GitHub
   setup. When it asks which repository to use, give it `FreeForCharity/FFC-EX-makeacalendarinvite.org`.
3. **Take the training.** [Site owner training](https://ffcadmin.org/site-owner/training/) covers making a first edit,
   previewing it and publishing it safely.
4. **Look up common changes.** The [common edits cookbook](https://ffcadmin.org/site-owner/common-edits/) shows how to update
   contact details, add an event, or swap a photo.

The optional FFC helper skills give your assistant FFC's rules and steps:

- Claude: <https://github.com/FreeForCharity/FFC-IN-Claude-Plugins>
- Gemini: <https://github.com/FreeForCharity/FFC-IN-Gemini-Gems/releases/download/latest/free-for-charity-helper.zip>

### Site managers: volunteers who make larger changes

You work in this repository directly, with an AI coding assistant or by hand.

- [Web developer training](https://ffcadmin.org/training/web-developer/)
- [Developer environment setup](https://ffcadmin.org/developer-environment-setup/), with separate guides for each AI coding
  tool
- [All FFC guides](https://ffcadmin.org/guides/)

### Getting help

The help section of [Edit your charity's website](https://ffcadmin.org/site-owner/) explains how to reach FFC,
including by text message. Please don't post personal details in GitHub issues; this repository
is public.

## How the site is built

| Piece                                | Where                                                           |
| ------------------------------------ | --------------------------------------------------------------- |
| Captured page markup                 | `src/clone-content/<slug>.html` (one fragment per page)         |
| Routes                               | `src/app/{page,why,how,tips}/page.tsx` load a fragment          |
| Captured assets (CSS, fonts, images) | `public/_ffc-assets/`                                           |
| Captured pages' client runtime       | `src/components/clone-enhance` (menu, search, FAQs, viewer)     |
| Search results page                  | `src/lib/search-page.ts`, matching in `src/lib/site-search.ts`  |
| Site-wide footer                     | `src/components/ffc-footer`                                     |
| Policy pages, cookie consent, GTM    | template components under `src/app/*-policy`, `src/components/` |
| Site identity                        | `src/lib/site.config.ts`                                        |
| Analytics ids                        | `src/lib/analytics.config.ts` (GA4 via the GTM container)       |
| Capture report and conversion log    | `docs/migration/`                                               |

The fragments carry `%%BASE%%` tokens that `src/lib/clone-content.ts` replaces with the GitHub
Pages base path at build time, so the same markup serves at the project URL and at a custom domain.

## Re-capturing the live site

Capture runs on a GitHub runner (the hub's capture scripts need to reach the live host):

1. Edit `.github/capture-live-site.json` on a branch: set `"mode": "capture"` and bump `run`.
2. Push. `.github/workflows/capture-live-site.yml` captures every page the CMS reports, localizes
   assets, replaces message forms with a `mailto:` block, converts the capture into routes, strips
   CMS chrome that has no backend (`scripts/migration/postprocess-clone-content.mjs`), and commits
   the result to the branch.
3. Set `mode` back to `probe` in the same PR, refresh the visual baselines (below), review, merge.

The site uses WordPress plain permalinks (`/?page_id=N`); the workflow patches the hub capture
script at run time (`scripts/migration/patch-capture-plain-permalinks.mjs`) to key those entries
on their slug. The WordPress boilerplate entries (Sample Page, Hello world!, the empty `hub` page)
are deliberately not shipped.

## Development

```bash
pnpm install
pnpm run dev          # http://localhost:3000
pnpm run build        # static export to out/
pnpm run preview      # serve out/ on :3000 (what the e2e tests run against)
```

### Checks

```bash
pnpm run format       # Prettier
pnpm run lint         # ESLint
pnpm test             # Jest unit tests
pnpm run build        # static export
pnpm run test:e2e     # Playwright (desktop + mobile projects)
pnpm run check:drift  # template drift, deploy origin, security.txt, CSP, identity
pnpm run check:site-config
pnpm run check:rebrand
node scripts/migration/postprocess-clone-content.mjs --check
```

### End-to-end coverage (`tests/`)

| Spec                                                                     | What it proves                                                                                                                                                                                           |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `site-pages.spec.ts`                                                     | Every content page: 200, exact title, one h1, every section in order, metadata, landmarks, no request to the legacy host, no failed asset, no console error, header search, contact form, picture viewer |
| `navigation.spec.ts`                                                     | Desktop menu lists and reaches every page; current page marked; mobile hamburger opens and closes with correct ARIA                                                                                      |
| `accessibility.spec.ts`                                                  | axe-core WCAG 2.1 A/AA on every route (captured pages exempt `color-contrast`, tracked in #13)                                                                                                           |
| `visual.spec.ts`                                                         | Full-page screenshot of every route on desktop and mobile against committed baselines                                                                                                                    |
| `not-found.spec.ts`                                                      | Unknown paths render the site 404 with the footer                                                                                                                                                        |
| `policy-pages.spec.ts`                                                   | All seven policy routes and the footer links to them                                                                                                                                                     |
| `footer-only.spec.ts`                                                    | Attribution footer, single h1, `main#main-content`                                                                                                                                                       |
| `cookie-consent.spec.ts`                                                 | Banner, preferences modal, persistence, ARIA                                                                                                                                                             |
| `google-tag-manager.spec.ts`                                             | GTM container and consent mode (skips until a container id is configured)                                                                                                                                |
| `copyright.spec.ts`, `social-links.spec.ts`, `security-metadata.spec.ts` | Copyright line, social icons, CSP and security.txt                                                                                                                                                       |

### Visual baselines

`tests/visual.spec.ts-snapshots/` is generated on the CI runner, never locally (fonts and Chromium
builds differ). After an intentional visual change, bump `refresh` in `.github/visual-baselines.json`
on the branch; `.github/workflows/visual-baselines.yml` regenerates and commits the PNGs. That
commit is made with the workflow token, which does not start CI on its own, so re-run the
"CI - Build and Test" workflow on the PR (or push a follow-up commit) once the baselines land.

## Deliberate differences from the original site

Everything else should match the live site page by page, on desktop and phone:

- The Contact page is gone and its address leads to the home page. The menu never linked to it, and
  it held only the old theme's sample text (a made-up phone number, address and form). The header
  carries the real email address and phone number.
- Two spelling mistakes on the home page are corrected, and the How page no longer scrolls sideways
  or hides the last words of its examples on phones and tablets.
- Search runs in the browser on `/search/` and leaves out the unused pages WordPress still lists
  (hub, Sample Page, Hello world), which were not copied.
- The Free For Charity footer, its policy pages and the cookie notice are added. "Cookie Preferences" in
  the footer reopens the notice so a visitor can change their choice.

The spelling corrections in `src/clone-content/index.html` and the picture names in `tips.html` are
edited by hand. A new capture overwrites them and brings the Contact page back, so put them back
from git afterwards.

## Deployment and cutover

`deploy.yml` builds and publishes to GitHub Pages on every push to `main`. It derives the base path
from one signal: `public/CNAME` present means a custom domain at the root; absent means the project
URL. `siteConfig.url` and both `security.txt` copies must agree with that signal (`check:drift`
enforces it).

Cutover order (hub workflows in FFC-Cloudflare-Automation):

1. The copy is compared with the live site, page by page, on the default Pages URL. The repo has no
   `public/CNAME` and no Pages custom domain while that goes on.
2. `121` preflight must report READY (origin healthy, artifact apex-ready, CAA, HTTPS).
3. Set `public/CNAME`, `siteConfig.url` and both `security.txt` files to the apex in one PR (`120`
   skips a missing `public/CNAME`), then `120` flips Cloudflare DNS.

The policy pages print the site origin, so the origin change at cutover reflows
them. The PR that changes `siteConfig.url` must also bump `refresh` in `.github/visual-baselines.json`
so the visual baselines follow the content.

`post-deploy-smoke.yml` verifies the live deployment after each publish and screenshots it.

## Contact

Site contact: contact@makeacalendarinvite.org. Hosting and domain support: Free For Charity.
