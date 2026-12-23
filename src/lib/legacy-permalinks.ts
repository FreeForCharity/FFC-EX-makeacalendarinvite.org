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
  // The Contact page held only the theme's sample text, so it was not kept.
  '15': '/',
}

/**
 * Inline script for the home page (page 7 on the old site). Runs before the page
 * paints. It is a constant: the base path and the page list come from the script
 * tag's own `data-base` and `data-pages`.
 */
export const LEGACY_PERMALINK_REDIRECT =
  "(function(){var d=document.currentScript.dataset,b=d.base||'',m=JSON.parse(d.pages||'{}'),q=new URLSearchParams(location.search),i=q.get('page_id')||q.get('p'),t;if(q.has('s'))t='/search/?s='+encodeURIComponent(q.get('s'));else if(i&&i!=='7')t=Object.prototype.hasOwnProperty.call(m,i)?m[i]:'/404.html';if(t)location.replace(b+t+location.hash)})()"
