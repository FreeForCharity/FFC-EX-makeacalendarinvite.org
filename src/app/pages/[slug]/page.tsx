import { Render } from '@puckeditor/core/rsc'
import { pageMetadata } from '@/lib/pageMetadata'
import { visualEditorConfig } from '@/lib/visual-editor/config'
import { listPageSlugs, loadPage } from '@/lib/visual-editor/pages'

// Pages built with the visual editor (/edit/). Each one is a JSON file in
// content/pages/<slug>.json, rendered to static HTML at build time.
export const dynamicParams = false

export function generateStaticParams() {
  return listPageSlugs().map((slug) => ({ slug }))
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const page = loadPage(slug)
  const { title, description } = page.root.props ?? { title: slug, description: '' }
  return pageMetadata({ title, description: description ?? '', path: `/pages/${slug}/` })
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return <Render config={visualEditorConfig} data={loadPage(slug)} />
}
