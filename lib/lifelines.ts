import type { Article } from './content'
import type { TimelineEvent } from './data'
import { greats, layout, type TreeData } from './tree'
import { rootPossessive } from './family'

/**
 * One bar on the lifelines chart: a person from birth to death on a shared year axis.
 * Years are read defensively from the tree's `life` strings ("1870–1932 · Brignais", "b. 1965, Lyon",
 * "1866–c. 1931", "d. before 1901"), from person articles' front matter, and, only to fill a gap,
 * from a birth or death event in the timeline that names the person. What cannot be parsed is left out.
 */
export type End = { year: number; approx: boolean; date?: Date }
export type Life = {
  key: string
  name: string
  slug?: string
  side: 'paternal' | 'maternal' | 'self'
  gen: number
  relative: boolean
  relation?: string
  born?: End
  died?: End
  living: boolean
  alive?: number
}
export type LifeGroup = { side: Life['side']; gen: number; lives: Life[] }

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const plausible = (y: number) => y >= 1600 && y <= 2100

/** "1870–1932 · Brignais, Lyon" and its many hand-written variants. */
export function parseLife(life: string | undefined): { born?: End; died?: End; alive?: number } {
  if (!life) return {}
  const s = life.split('·')[0].split(',')[0].trim()
  const year = (q: string | undefined, y: string, decade: string | undefined): End | undefined => {
    const n = Number(y) + (decade ? 5 : 0)
    return plausible(n) ? { year: n, approx: !!q || !!decade } : undefined
  }
  const Q = '(c\\.|ca\\.|about|abt\\.?|before|after|by)?\\s*'
  let m = s.match(new RegExp(`^${Q}(\\d{4})(s)?\\s*[–—-]\\s*${Q}(\\d{4})(s)?`, 'i'))
  if (m) return { born: year(m[1], m[2], m[3]), died: year(m[4], m[5], m[6]) }
  m = s.match(new RegExp(`^b\\.\\s*${Q}(\\d{4})(s)?`, 'i'))
  if (m) return { born: year(m[1], m[2], m[3]) }
  m = s.match(new RegExp(`^d\\.\\s*${Q}(\\d{4})(s)?`, 'i'))
  if (m) return { died: year(m[1], m[2], m[3]) }
  m = s.match(/^alive\s*(?:in\s*)?(\d{4})/i)
  if (m && plausible(Number(m[1]))) return { alive: Number(m[1]) }
  return {}
}

/** "12 March 1931, Lyon (Rhône), France" from front matter. */
function parseFront(v: string): End | undefined {
  const m = v.match(/(?:(\d{1,2})\s+([A-Za-z]+)\s+)?(\d{4})/)
  if (!m || !plausible(Number(m[3]))) return undefined
  const approx = /\b(about|c\.|circa|before|after)\b/i.test(v.slice(0, m.index! + 1))
  const month = m[2] ? MONTHS.indexOf(m[2].toLowerCase()) : -1
  return { year: Number(m[3]), approx, date: m[1] && month >= 0 ? new Date(Date.UTC(Number(m[3]), month, Number(m[1]))) : undefined }
}

const words = (name: string) =>
  name
    .replace(/[“”"()]/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !/^[A-Z]\.$/.test(w))

/** A birth or death event that names this person, used only when the tree gives no year. */
function fromEvents(name: string, kind: 'birth' | 'death', events: TimelineEvent[]): End | undefined {
  const w = words(name)
  if (w.length < 2) return undefined
  const first = w[0]
  const last = w[w.length - 1]
  const verb = kind === 'birth' ? /\bis born\b/ : /\bdies\b/
  const norm = (t: string) => words(t).join(' ')
  const names = new Set([norm(name), `${first} ${last}`])
  const hits = events.filter((e) => e.kind === kind && verb.test(e.title) && names.has(norm(e.title.split(verb)[0])))
  return hits.length === 1 ? { year: hits[0].year, approx: hits[0].approx } : undefined
}

const GEN_WORDS: [RegExp, number][] = [
  [/great-great-(aunt|uncle)/i, 3],
  [/great-(aunt|uncle)/i, 2],
  [/\b(aunt|uncle)\b/i, 1],
  [/(half-)?(sister|brother)|cousin/i, 0],
]

export function buildLifelines(tree: TreeData | null, articles: Article[], events: TimelineEvent[]): LifeGroup[] {
  if (!tree) return []
  const bySlug = new Map(articles.map((a) => [a.slug, a]))
  const { nodes } = layout(tree)
  const lives: (Life & { row: number })[] = []

  // Front matter is per person only on person articles; a family article covers several people.
  const front = (slug: string | undefined, name: string) => {
    const a = slug ? bySlug.get(slug) : undefined
    if (!a || a.kind !== 'person') return null
    const surname = words(name).pop() || ''
    if (!a.title.includes(words(name)[0]) && !a.title.includes(surname)) return null
    return a
  }

  for (const n of nodes) {
    const p = n.person
    const parsed = parseLife(p.life)
    const a = front(p.slug, p.name)
    const born = (a?.born && parseFront(a.born)) || parsed.born || fromEvents(p.name, 'birth', events)
    let died = (a?.died && parseFront(a.died)) || parsed.died
    const living = a?.living === true && !died
    if (!died && !living) {
      const ev = fromEvents(p.name, 'death', events)
      if (ev && (!born || (ev.year >= born.year && ev.year - born.year < 110))) died = ev
    }
    if (!born && !died && !parsed.alive) continue
    lives.push({ key: n.id, name: p.name, slug: p.slug, side: n.side, gen: n.gen, relative: false, born, died, living, alive: parsed.alive, row: n.row })
  }

  // Relatives with years: brothers, sisters, aunts. Each joins the generation of the person they are named against.
  for (const [i, r] of tree.relatives.entries()) {
    const names = r.name.split(/\s+and\s+/)
    const lifeParts = (r.life || '').split(/\s+and\s+/)
    if (!r.name || names.length !== lifeParts.length) continue
    const surname = words(names[names.length - 1]).pop() || ''
    const article = r.slug ? bySlug.get(r.slug) : undefined
    let gen = -1
    let side: Life['side'] | '' = ''
    let row = Infinity
    const sib = r.relation.match(/\b([A-Z][\p{L}]+)['’]s (brother|sister|wife|husband)/u)
    if (sib) {
      const kin = lives.find((l) => !l.relative && words(l.name).some((w) => w === sib[1])) || lives.find((l) => !l.relative && words(l.name).some((w) => w.startsWith(sib[1])))
      if (kin) {
        gen = kin.gen
        side = kin.side === 'self' ? '' : kin.side
        row = kin.row + 0.5
      }
    }
    if (gen < 0) for (const [re, g] of GEN_WORDS) if (re.test(r.relation)) { gen = g; break }
    if (!side) side = article?.side === 'paternal' || article?.side === 'maternal' ? article.side : ''
    if (gen < 0 || !side) continue
    names.forEach((nm, j) => {
      const name = words(nm).length > 1 ? nm : `${nm} ${surname}`
      const parsed = parseLife(lifeParts[j])
      const a = front(r.slug, name)
      const born = (a?.born && parseFront(a.born)) || parsed.born
      const died = (a?.died && parseFront(a.died)) || parsed.died
      if (!born && !died) return
      lives.push({ key: `rel-${i}-${j}`, name, slug: r.slug, side: side as Life['side'], gen, relative: true, relation: r.relation.split(/[,;]/)[0], born, died, living: a?.living === true && !died, row: row + j * 0.01 })
    })
  }

  // The chevron: the paternal side from its oldest generation down to the root person, then the maternal side back up.
  const groups: LifeGroup[] = []
  const maxGen = Math.max(0, ...lives.map((l) => l.gen))
  const take = (side: Life['side'], gen: number) => lives.filter((l) => (side === 'self' ? l.gen === 0 : l.side === side && l.gen === gen)).sort((a, b) => a.row - b.row || (a.born?.year ?? 0) - (b.born?.year ?? 0))
  for (let g = maxGen; g >= 1; g--) groups.push({ side: 'paternal', gen: g, lives: take('paternal', g) })
  groups.push({ side: 'self', gen: 0, lives: take('self', 0).sort((a, b) => (a.relative ? 0 : 1) - (b.relative ? 0 : 1)) })
  for (let g = 1; g <= maxGen; g++) groups.push({ side: 'maternal', gen: g, lives: take('maternal', g) })
  return groups.filter((g) => g.lives.length)
}

/** Whole years between two dates, or between two years when the dates are not known. */
export function age(life: Life, today: Date): { n: number; approx: boolean } | null {
  const b = life.born
  const end = life.died || (life.living ? { year: today.getUTCFullYear(), approx: false, date: today } : undefined)
  if (!b || !end) return null
  if (b.date && end.date) {
    let n = end.date.getUTCFullYear() - b.date.getUTCFullYear()
    if (end.date.getUTCMonth() < b.date.getUTCMonth() || (end.date.getUTCMonth() === b.date.getUTCMonth() && end.date.getUTCDate() < b.date.getUTCDate())) n--
    return { n, approx: false }
  }
  return { n: end.year - b.year, approx: true }
}

export function generationName(gen: number): string {
  if (gen === 0) return `${rootPossessive()} generation`
  if (gen === 1) return 'Parents'
  if (gen === 2) return 'Grandparents'
  if (gen === 3) return 'Great-grandparents'
  const g = greats(gen - 2)
  return `${g[0].toUpperCase()}${g.slice(1)}grandparents`
}
