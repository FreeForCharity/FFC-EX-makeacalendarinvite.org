import type { Config, Data } from '@puckeditor/core'
import { assetPath } from '@/lib/assetPath'
import { sitePath } from '@/lib/site.config'

/**
 * The building blocks a site editor can drag onto a page in the visual editor
 * (/edit/). The same config renders the published pages at build time, so what
 * the editor shows and what visitors get come from one definition.
 *
 * Pages are stored as JSON in content/pages/<slug>.json in this repository.
 * There is no database: publishing from the editor commits that file, and the
 * normal CI + deploy pipeline rebuilds the static site.
 *
 * Every block renders its fields as React text or attributes, never as HTML,
 * so nothing typed into the editor can become markup or script on the page.
 */

/** Page slugs become URLs (/pages/<slug>/), so they must be kebab-case. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

export function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug) && slug.length <= 60
}

/** A same-origin path: one leading slash, not `//host` or `/\\host`. */
function isSitePath(value: string): boolean {
  return value.startsWith('/') && value[1] !== '/' && value[1] !== '\\'
}

export type HeroProps = { title: string; text: string; buttonLabel: string; buttonHref: string }
export type HeadingProps = { text: string; level: 'h2' | 'h3' }
export type TextProps = { text: string }
export type ImageProps = { src: string; alt: string; caption: string }
export type ButtonProps = { label: string; href: string }
export type SpacerProps = { size: 'small' | 'medium' | 'large' }

export type Components = {
  Hero: HeroProps
  Heading: HeadingProps
  Text: TextProps
  Image: ImageProps
  Button: ButtonProps
  Spacer: SpacerProps
}

export type RootProps = { title: string; description: string }

export type PageData = Data<Components, RootProps>

/**
 * Links and image sources typed by an editor are limited to web, email and
 * phone links or site-relative paths. Anything else (javascript:, data:, ...)
 * is replaced with a harmless value instead of being rendered.
 */
export function safeHref(href: string | undefined): string {
  const value = (href ?? '').trim()
  if (value === '') return '#'
  if (/^(https?:|mailto:|tel:)/i.test(value)) return value
  if (isSitePath(value)) return sitePath(value)
  if (value.startsWith('#')) return value
  return '#'
}

export function safeImageSrc(src: string | undefined): string | null {
  const value = (src ?? '').trim()
  if (/^https:\/\//i.test(value)) return value
  if (isSitePath(value)) return assetPath(value)
  return null
}

const buttonClass =
  'inline-block rounded bg-[#0073e6] px-6 py-3 font-bold text-white no-underline hover:bg-[#005bb5]'

const spacerHeights: Record<SpacerProps['size'], string> = {
  small: 'h-6',
  medium: 'h-12',
  large: 'h-24',
}

export const visualEditorConfig: Config<Components, RootProps> = {
  root: {
    fields: {
      title: { type: 'text', label: 'Page title (browser tab and search results)' },
      description: { type: 'textarea', label: 'Short description (search results)' },
    },
    defaultProps: { title: 'New page', description: '' },
    render: ({ children }) => (
      <main id="main-content" className="lato-font mx-auto w-[90%] max-w-4xl py-16 text-[#333]">
        {children}
      </main>
    ),
  },
  categories: {
    layout: { title: 'Layout', components: ['Hero', 'Spacer'] },
    content: { title: 'Content', components: ['Heading', 'Text', 'Image', 'Button'] },
  },
  components: {
    Hero: {
      label: 'Hero banner',
      fields: {
        title: { type: 'text', label: 'Title' },
        text: { type: 'textarea', label: 'Text' },
        buttonLabel: { type: 'text', label: 'Button label (leave empty for no button)' },
        buttonHref: { type: 'text', label: 'Button link' },
      },
      defaultProps: {
        title: 'Headline',
        text: 'A sentence or two about this page.',
        buttonLabel: '',
        buttonHref: '',
      },
      render: ({ title, text, buttonLabel, buttonHref }) => (
        <section className="mb-10 rounded-lg bg-[#f2f7fd] px-6 py-12 text-center">
          <h1 className="mb-4 text-[34px] font-bold leading-tight">{title}</h1>
          {text ? (
            <p className="mx-auto mb-6 max-w-2xl text-[18px] leading-relaxed">{text}</p>
          ) : null}
          {buttonLabel ? (
            <a className={buttonClass} href={safeHref(buttonHref)}>
              {buttonLabel}
            </a>
          ) : null}
        </section>
      ),
    },
    Heading: {
      fields: {
        text: { type: 'text', label: 'Heading' },
        level: {
          type: 'radio',
          label: 'Size',
          options: [
            { label: 'Section heading', value: 'h2' },
            { label: 'Smaller heading', value: 'h3' },
          ],
        },
      },
      defaultProps: { text: 'Section heading', level: 'h2' },
      render: ({ text, level }) =>
        level === 'h3' ? (
          <h3 className="mb-3 mt-8 text-[22px] font-bold">{text}</h3>
        ) : (
          <h2 className="mb-4 mt-10 text-[28px] font-bold">{text}</h2>
        ),
    },
    Text: {
      label: 'Paragraph',
      fields: { text: { type: 'textarea', label: 'Text' } },
      defaultProps: { text: 'Write your paragraph here.' },
      render: ({ text }) => (
        <div className="mb-4 text-[16px] leading-[1.7]">
          {(text ?? '').split(/\n{2,}/).map((para, i) => (
            <p key={i} className="mb-4 whitespace-pre-line">
              {para}
            </p>
          ))}
        </div>
      ),
    },
    Image: {
      fields: {
        src: { type: 'text', label: 'Image address (https://... or /path)' },
        alt: { type: 'text', label: 'Description for screen readers' },
        caption: { type: 'text', label: 'Caption (optional)' },
      },
      defaultProps: { src: '', alt: '', caption: '' },
      render: ({ src, alt, caption }) => {
        const safe = safeImageSrc(src)
        if (!safe) {
          return (
            <p className="mb-6 rounded border border-dashed border-[#999] p-6 text-center text-[#666]">
              Add an image address in the Image block.
            </p>
          )
        }
        return (
          <figure className="mb-6">
            {/* eslint-disable-next-line @next/next/no-img-element -- static export, unoptimized images */}
            <img src={safe} alt={alt} className="h-auto w-full rounded" loading="lazy" />
            {caption ? (
              <figcaption className="mt-2 text-center text-[14px] text-[#666]">
                {caption}
              </figcaption>
            ) : null}
          </figure>
        )
      },
    },
    Button: {
      fields: {
        label: { type: 'text', label: 'Label' },
        href: { type: 'text', label: 'Link' },
      },
      defaultProps: { label: 'Learn more', href: '/' },
      render: ({ label, href }) => (
        <p className="mb-6">
          <a className={buttonClass} href={safeHref(href)}>
            {label}
          </a>
        </p>
      ),
    },
    Spacer: {
      fields: {
        size: {
          type: 'select',
          label: 'Height',
          options: [
            { label: 'Small', value: 'small' },
            { label: 'Medium', value: 'medium' },
            { label: 'Large', value: 'large' },
          ],
        },
      },
      defaultProps: { size: 'medium' },
      render: ({ size }) => <div aria-hidden="true" className={spacerHeights[size] ?? 'h-12'} />,
    },
  },
}

export const BLOCK_TYPES = Object.keys(visualEditorConfig.components) as (keyof Components)[]

/** A new, empty page for the editor's "New page" button. */
export function emptyPage(title: string): PageData {
  return {
    root: { props: { title, description: '' } },
    content: [],
    zones: {},
  }
}
