/**
 * The WordPress site used plain permalinks (`/?page_id=9`, `/?s=word`). A static
 * host ignores the query and would show the home page for every old link, search
 * result and bookmark, so the home page sends each one to its real address, and
 * a page that no longer exists to the not-found page.
 */
export const LEGACY_PAGE_IDS: Readonly<Record<string, string>> = {
  '9': '/why/',
  '11': '/how/',
  '13': '/tips/',
  '15': '/contact/',
}

const HOME_PAGE_ID = '7'

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/** Inline script for the home page. Runs before the page paints. */
export const LEGACY_PERMALINK_REDIRECT = `(function(){var m=${JSON.stringify(
  LEGACY_PAGE_IDS
)},q=new URLSearchParams(location.search),i=q.get('page_id')||q.get('p'),t;if(q.has('s'))t='/search/?s='+encodeURIComponent(q.get('s'));else if(i&&i!=='${HOME_PAGE_ID}')t=Object.prototype.hasOwnProperty.call(m,i)?m[i]:'/404.html';if(t)location.replace(${JSON.stringify(
  basePath
)}+t+location.hash)})()`
