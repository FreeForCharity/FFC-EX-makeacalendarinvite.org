import { loadCloneContent } from '@/lib/clone-content'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

const MAIN_OPEN = '<div id="et-main-area">'
const FOOTER_SECTION = 'et_pb_section_0_tb_footer'

/** The pages search covers, in the order and with the summaries the original site lists them. */
const PAGES = [
  {
    fragment: 'index',
    path: '/',
    title: 'Home',
    excerpt:
      'Ensure your appointments and events are never missed by sending a calendar invite. Simplify scheduling and boost attendance with our easy-to-use tool.Sending a calendar invite is crucial for ensuring that your appointments and events are attended. Without a proper...',
  },
  {
    fragment: 'why',
    path: '/why/',
    title: 'Why',
    excerpt:
      'Sending calendar invites is a fundamental practice for effective communication and organization. They help ensure that everyone is on the same page, reducing the risk of missed appointments and misunderstandings. Calendar invites provide a clear and professional way...',
  },
  {
    fragment: 'how',
    path: '/how/',
    title: 'How',
    excerpt:
      "Discover the essential steps to creating effective calendar invites that ensure your events are well-attended.Open your calendar application and navigate to the date of your event.Click on the time slot for your event and select 'Create' or 'New Event'.Fill in the...",
  },
  {
    fragment: 'tips',
    path: '/tips/',
    title: 'Tips',
    excerpt:
      "Discover the secrets to making your calendar invites irresistible and ensure your events are never missed.Don't let your events go unnoticed. Follow our tips to create engaging and informative calendar invites.1. Use a clear and concise subject line that highlights...",
  },
  {
    fragment: 'contact',
    path: '/contact/',
    title: 'Contact',
    excerpt:
      'Ensure your appointments and events are never missed. Create a calendar invite today and keep everyone in the loop.(123) 456-7890info@makeacalendarinvite.com5678 Invite Lane, Suite 200, New York, NY 10001We value your feedback! Fill out the form below to share your...',
  },
] as const

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

/** Where a captured page's own content starts and where the shared footer begins. */
function contentBounds(html: string, name: string): [number, number] {
  const start = html.indexOf(MAIN_OPEN)
  const footerClass = html.indexOf(FOOTER_SECTION, start)
  if (start === -1 || footerClass === -1) {
    throw new Error(`cannot find the content area of the captured "${name}" page`)
  }
  return [start + MAIN_OPEN.length, html.lastIndexOf('</article>', footerClass)]
}

/** The words a visitor can read on a captured page, ready to go in an attribute. */
export function pageText(name: string): string {
  const html = loadCloneContent(name)
  const [start, end] = contentBounds(html, name)
  return html
    .slice(start, end)
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#8217;|&#8216;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * The search results page: the captured header, footer and styles around a
 * results area. Every page is in the list; clone-enhance keeps the ones that
 * match what the visitor typed.
 */
export function searchPageHtml(): string {
  const shell = loadCloneContent('contact')
  const start = shell.indexOf(MAIN_OPEN)
  const articleStart = shell.indexOf('<article', start)
  const [, articleEnd] = contentBounds(shell, 'contact')
  if (articleStart === -1 || articleEnd === -1) {
    throw new Error('cannot find the article in the captured contact page')
  }

  const results = PAGES.map(
    (page) =>
      `<div class="ffc-search__result" data-title="${page.title}" data-text="${escapeHtml(
        `${page.excerpt} ${pageText(page.fragment)}`
      )}"><h2><a href="${basePath}${page.path}">${page.title}</a></h2><p>${escapeHtml(
        page.excerpt
      )}</p></div>`
  ).join('')

  return (
    shell.slice(0, articleStart) +
    `<div class="ffc-search"><div class="ffc-search__band"><div class="ffc-search__row"><h1>Results for ""</h1>` +
    `<form role="search" method="get" action="${basePath}/search/"><input type="search" name="s" placeholder="Refine Your Search" aria-label="Refine Your Search" /></form></div></div>` +
    `<div class="ffc-search__list"><div class="ffc-search__row">${results}` +
    `<div class="ffc-search__none" hidden><h2>No Results Found</h2><p>The page you requested could not be found. Try refining your search, or use the navigation above to locate the post.</p></div>` +
    `</div></div></div>` +
    shell.slice(articleEnd + '</article>'.length)
  )
}
