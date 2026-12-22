/**
 * The WordPress site used plain permalinks (`/?page_id=9`). A static host
 * ignores the query and would show the home page for every old link, search
 * result and bookmark, so the home page sends each one to its real address.
 */
export const LEGACY_PAGE_IDS: Readonly<Record<string, string>> = {
  '9': '/why/',
  '11': '/how/',
  '13': '/tips/',
  '15': '/contact/',
}

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || ''

/** Inline script for the home page. Runs before the page paints. */
export const LEGACY_PERMALINK_REDIRECT = `(function(){var m=${JSON.stringify(
  LEGACY_PAGE_IDS
)},i=new URLSearchParams(location.search).get('page_id');if(i&&Object.prototype.hasOwnProperty.call(m,i))location.replace(${JSON.stringify(
  basePath
)}+m[i]+location.hash)})()`
