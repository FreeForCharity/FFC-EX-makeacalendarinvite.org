import React from 'react'
import Link from 'next/link'
import type { Metadata } from 'next'
import { assetPath } from '@/lib/assetPath'
import { loadCloneContent } from '@/lib/clone-content'
import { siteConfig } from '@/lib/site.config'

// The original site's own not-found page, rebuilt. With `output: 'export'` this
// becomes out/404.html, which GitHub Pages serves for unknown paths.
//
// Title is intentionally the bare page name: the root layout's metadata
// template (`%s | <site name>`) appends the charity name for us.
export const metadata: Metadata = {
  title: 'Page not found',
  description: `The page you requested could not be found on ${siteConfig.name}.`,
  robots: { index: false, follow: false },
}

// The captured pages carry the site's own @font-face rules; borrow them here.
const FONT_FACES = (
  loadCloneContent('contact').match(/@font-face\s*\{[^}]*format\('woff2'\)[^}]*\}/g) ?? []
).join('')

export default function NotFound() {
  return (
    <main id="main-content" className="ffc-notfound">
      <style dangerouslySetInnerHTML={{ __html: FONT_FACES }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={assetPath('/Images/page-not-found.png')}
        alt="Error 404"
        width={1341}
        height={895}
      />
      <h1>Page Not Found</h1>
      <p>
        Oops! The page you’re looking for doesn’t exist. <br />
        Please check the URL or return to the homepage.
      </p>
      <Link href="/" className="ffc-notfound__button">
        Back Home
      </Link>
    </main>
  )
}
