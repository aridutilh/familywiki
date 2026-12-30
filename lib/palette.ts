import { allArticles } from './content'
import { loadMedia, loadPlaces, loadTimeline } from './data'
import { layout, loadTree } from './tree'
import { kindLabel } from './doc-kinds'

/**
 * Everything the command palette can jump to, built on the server and handed to the client as a prop.
 * Titles, short hints and links only: no article bodies, captions or notes, so the payload stays small.
 */
export type PaletteSide = 'paternal' | 'maternal' | 'self'
export type PaletteItem = {
  group: 'Pages' | 'People' | 'Places' | 'Documents' | 'Timeline'
  title: string
  /** One short line under the title. */
  hint: string
  href: string
  side?: PaletteSide
  /** Extra words that should find this item without being shown. */
  keywords?: string
  /** Right-hand column: years, a kind, a count. */
  meta?: string
  /** Thumbnail path for a document. */
  thumb?: string
  /** A main section of the site (shown before the reader types). */
  nav?: boolean
}

const sideOf = (s: string): PaletteSide | undefined => (s === 'paternal' || s === 'maternal' || s === 'self' ? s : s === 'both' ? 'self' : undefined)
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n).replace(/\s+\S*$/, '')}…` : s)
const year = (s: string) => s.match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1] || ''
const KIND: Record<string, string> = { person: 'Person', family: 'Family', place: 'Place', topic: 'Topic', meta: 'About' }

/** "Great-grandfather", "Paternal grandmother": worked out from the tree, nothing typed by hand. */
function relationName(gen: number, male: boolean, side: PaletteSide): string {
  if (gen === 0) return ''
  const base = gen === 1 ? (male ? 'Father' : 'Mother') : `${gen === 3 ? 'great-' : gen > 3 ? `${gen - 2}x great-` : ''}grand${male ? 'father' : 'mother'}`
  if (gen === 1) return base
  const lead = side === 'paternal' ? 'Paternal' : side === 'maternal' ? 'Maternal' : ''
  return lead ? `${lead} ${base}` : base[0].toUpperCase() + base.slice(1)
}

export function paletteItems(): PaletteItem[] {
  const articles = allArticles()
  const titles = new Map(articles.map((a) => [a.slug, a.title]))
  const timeline = loadTimeline()
  const places = loadPlaces()
  const media = loadMedia()
  const items: PaletteItem[] = []

  // The main sections first.
  const nav: [string, string, string, boolean][] = [
    ['Main page', '/', 'The front page', true],
    ['Family tree', '/tree', 'Every ancestor, generation by generation', true],
    ['Timeline', '/timeline', 'The family year by year', timeline.length > 0],
    ['Places', '/places', 'Where the family lived, on the map', places.length > 0],
    ['Documents', '/documents', 'Registers, censuses and other records', media.length > 0],
  ]
  for (const [title, href, hint, on] of nav) if (on) items.push({ group: 'Pages', title, hint, href, meta: 'Section', nav: true })

  for (const a of articles) {
    if (a.slug === 'index') continue
    const life = a.kind === 'person' ? [year(a.born), year(a.died)].filter(Boolean).join('–') : ''
    items.push({
      group: 'Pages',
      title: a.title,
      hint: clip(a.relation || a.summary, 90),
      href: `/${a.slug}`,
      side: sideOf(a.side),
      meta: life || KIND[a.kind] || 'Page',
      keywords: [a.relation, clip(a.summary, 160), a.kind].filter(Boolean).join(' '),
      nav: a.kind === 'meta' || undefined,
    })
  }

  const tree = loadTree()
  if (tree) {
    const placed = new Map(layout(tree).nodes.map((n) => [n.id, n]))
    const fathers = new Set(Object.values(tree.people).map((p) => p.father).filter(Boolean))
    for (const [id, p] of Object.entries(tree.people)) {
      const at = placed.get(id)
      const side = at?.side ?? 'self'
      const rel = at ? relationName(at.gen, fathers.has(id), side) : ''
      // "1902–1971 · Lyon" or "b. 1998, Boston": dates to the right, places under the name.
      const [head, ...rest] = (p.life || '').split(' · ')
      const cut = /\d/.test(head) ? head.indexOf(', ') : -1
      const years = cut > 0 ? head.slice(0, cut) : head
      const where = cut > 0 ? [head.slice(cut + 2), ...rest] : rest
      items.push({
        group: 'People',
        title: p.name,
        hint: [rel, where.join(' · ') || (/\d/.test(years) ? '' : years)].filter(Boolean).join(' · ') || 'On the family tree',
        href: p.slug ? `/${p.slug}` : '/tree',
        side,
        meta: /\d/.test(years || '') ? years : '',
        keywords: [rel, p.life, p.slug ? titles.get(p.slug) : ''].filter(Boolean).join(' '),
      })
    }
    for (const r of tree.relatives) {
      if (!r.name) continue
      items.push({
        group: 'People',
        title: r.name,
        hint: clip(r.relation, 90),
        href: r.slug ? `/${r.slug}` : '/tree',
        meta: r.life || '',
        keywords: [r.relation, r.slug ? titles.get(r.slug) : ''].filter(Boolean).join(' '),
      })
    }
  }

  for (const p of places) {
    items.push({
      group: 'Places',
      title: p.name,
      hint: [p.years, p.slugs.map((s) => titles.get(s)).find(Boolean)].filter(Boolean).join(' · ') || p.country,
      href: `/place/${p.id}`,
      side: sideOf(p.side),
      meta: p.country,
      keywords: p.slugs.map((s) => titles.get(s) || '').join(' '),
    })
  }

  for (const m of media) {
    items.push({
      group: 'Documents',
      title: m.title,
      hint: kindLabel(m.kind),
      href: `/documents/${m.file.replace(/\.(jpe?g|png)$/, '')}`,
      side: sideOf(m.side),
      meta: m.year ? String(m.year) : '',
      thumb: `/media/t-${m.file}`,
      keywords: m.slugs.map((s) => titles.get(s) || '').join(' '),
    })
  }

  const decades = new Map<number, typeof timeline>()
  for (const e of timeline) {
    const d = Math.floor(e.year / 10) * 10
    decades.set(d, [...(decades.get(d) || []), e])
  }
  for (const [d, events] of decades) {
    const years = [...new Set(events.map((e) => e.year))]
    items.push({
      group: 'Timeline',
      title: `The ${d}s`,
      hint: clip(events.slice(0, 2).map((e) => e.title).join('; '), 90),
      href: `/timeline#d${d}`,
      meta: `${events.length} ${events.length === 1 ? 'event' : 'events'}`,
      keywords: `${d}s ${years.join(' ')}`,
    })
  }

  return items
}
