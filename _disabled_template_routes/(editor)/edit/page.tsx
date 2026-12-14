import type { Metadata } from 'next'
import VisualEditor from '@/components/visual-editor'

// The visual page editor. It lives in a route group so the sitemap (which
// skips `(group)` folders) does not list it, and it is noindex: it is a tool
// for the site's editors, not a page for visitors. Anyone can load it, but only
// a GitHub account with write access to this repository can publish.
export const metadata: Metadata = {
  title: 'Edit pages',
  description: 'Visual page editor for this website.',
  robots: { index: false, follow: false },
}

export default function EditPage() {
  return <VisualEditor />
}
