import type { Metadata } from 'next'
import { assetPath } from '@/lib/assetPath'
import { siteConfig, siteUrl } from '@/lib/site.config'

// The original Contact page held only the theme's sample text: a made-up phone
// number, address and form. The menu never linked to it and the header carries
// the real email and phone, so its address now leads home. In a route group so
// the sitemap leaves it out.
export const metadata: Metadata = {
  title: 'Contact',
  description: `This page has moved to the ${siteConfig.name} home page.`,
  alternates: { canonical: siteUrl('/') },
  robots: { index: false, follow: true },
}

export default function Page() {
  const home = assetPath('/')
  return (
    <main id="main-content" className="px-6 py-24 text-center">
      <meta httpEquiv="refresh" content={`0; url=${home}`} />
      <h1>This page has moved</h1>
      <p>
        <a href={home}>Go to the home page</a>
      </p>
    </main>
  )
}
