/* Shared helpers for the documents area: typesetting captions, reading sources, sizing tiles. */
import { Fragment } from 'react'
import type { MediaItem } from '@/lib/data'

/** A document's page: its file name without the extension. */
export const docBase = (file: string) => file.replace(/\.(jpe?g|png)$/i, '')
export const docPath = (file: string) => `/documents/${docBase(file)}`

/** Straight apostrophes to curly ones. Double quotes are handled by <Typeset>. */
const apostrophes = (s: string) => s.replace(/(^|[\s(\[])'/g, '$1‘').replace(/'/g, '’')

/** Plain string with typographic quotes, for titles and attributes. */
export function smart(s: string): string {
  let open = true
  return apostrophes(s).replace(/"/g, () => {
    const q = open ? '“' : '”'
    open = !open
    return q
  })
}

/**
 * Text with its quotations set properly. Words in double quotes are the document's own words, so they
 * are marked (class "dq") and can be set apart, in italic, from the description around them.
 */
export function Typeset({ text, mark = true }: { text: string; mark?: boolean }) {
  const parts = apostrophes(text).split('"')
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 0 ? (
          <Fragment key={i}>{p}</Fragment>
        ) : mark ? (
          <span key={i} className="dq">
            {'“'}
            {p}
            {'”'}
          </span>
        ) : (
          <Fragment key={i}>
            {'“'}
            {p}
            {'”'}
          </Fragment>
        ),
      )}
    </>
  )
}

/** The first sentence or two of a caption, cut at a sentence end, for teasers. */
export function lede(caption: string, max = 220): string {
  if (caption.length <= max) return caption
  const cut = caption.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('." '))
  return end > 80 ? caption.slice(0, end + 1) + (caption[end + 1] === '"' ? '"' : '') : cut.replace(/\s+\S*$/, '') + '…'
}

export type SourceParts = { archive: string; details: string[]; url: string; host: string }
const URL_RE = /(https?:\/\/[^\s)]+[^\s).,;])/
/** "Archives départementales du Rhône, état civil, Lyon, ..., https://..." split into readable parts. */
export function readSource(source: string): SourceParts {
  const m = source.match(URL_RE)
  const url = m ? m[1] : ''
  const rest = (url ? source.replace(url, '') : source).replace(/[\s,;(]+$/, '').replace(/\(\s*\)/g, '').trim()
  // Split on commas that are not inside parentheses or a quoted collection title.
  const parts: string[] = []
  let depth = 0
  let quoted = false
  let cur = ''
  for (const ch of rest) {
    if (ch === '"' || ch === '\u201c' || ch === '\u201d') quoted = ch === '"' ? !quoted : ch === '\u201c'
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === ',' && depth === 0 && !quoted) {
      parts.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) parts.push(cur.trim())
  const host = url ? url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0] : ''
  return { archive: parts[0] || '', details: parts.slice(1).filter(Boolean), url, host }
}

/** Aspect ratio, rounded to a fixed set of classes (ar-60 ... ar-275) so tiles keep their shape without inline styles. */
export function arClass(item: Pick<MediaItem, 'w' | 'h'>): string {
  const r = Math.min(2.75, Math.max(0.6, item.w / item.h))
  return `ar-${Math.round(r * 20) * 5}`
}

/** Other records that concern the same people or families, closest first. */
export function related(item: MediaItem, items: MediaItem[], limit = 6): MediaItem[] {
  return items
    .filter((m) => m.file !== item.file)
    .map((m) => ({ m, shared: m.slugs.filter((s) => item.slugs.includes(s)).length }))
    .filter((x) => x.shared > 0)
    .sort((a, b) => b.shared - a.shared || Math.abs(a.m.year - item.year) - Math.abs(b.m.year - item.year))
    .slice(0, limit)
    .map((x) => x.m)
    .sort((a, b) => a.year - b.year)
}

/** The words for a side ("Lafont side"), from family.json; given by the server page that uses this module. */
export const sideLabel = (s: string, names: Record<string, string>): string => names[s] || names.both
