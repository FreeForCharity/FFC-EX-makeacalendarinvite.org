import type { Metadata } from 'next'
import { pageMetadata } from '@/lib/pageMetadata'
import { searchPageHtml } from '@/lib/search-page'

// In a route group so the sitemap leaves it out: results are not a page to index.
export const metadata: Metadata = {
  ...pageMetadata({
    title: 'Search',
    description: 'Search the pages of Make A Calendar Invite.',
    path: '/search/',
  }),
  robots: { index: false, follow: true },
}

export default function Page() {
  return (
    <main id="main-content">
      <div
        className="ffc-clone search wp-theme-Divi et-tb-has-template et-tb-has-header et-tb-has-footer et_pb_button_helper_class et_cover_background et_pb_gutter et_pb_gutters3 et_no_sidebar et_divi_theme et-db"
        dangerouslySetInnerHTML={{ __html: searchPageHtml() }}
      />
    </main>
  )
}
