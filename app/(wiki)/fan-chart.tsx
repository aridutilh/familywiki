import { genOf } from '@/lib/kin'
import { lifeDates, loadTree, reach, slots } from '@/lib/tree'
import { FanView, type FanLabel, type FanModel, type FanWedge } from './fan-view'
import { sideNames } from '@/lib/family'
import { loadPlaces } from '@/lib/data'

/** "Lyon, France": the countries and the main place of a side, for the note under the fan. */
function whereNote(side: string): string {
  const places = loadPlaces().filter((p) => p.side === side).sort((a, b) => b.weight - a.weight)
  if (!places.length) return ''
  const countries = [...new Set(places.map((p) => p.country).filter(Boolean))]
  return [places[0].region || places[0].name, ...countries].filter(Boolean).join(', ')
}

/*
 * The fan chart: the root person at the center of a half circle, one ring per generation, father always to the
 * left of mother. Geometry and text fitting happen here on the server; FanView draws it and adds
 * the hover trace. With scripts off it is a plain SVG of links.
 *
 * Rings to `full` are drawn whole, with unknown ancestors as hatched wedges. Past that, only the
 * frontier is drawn: the known people and the missing parents of known people, as a thin fringe.
 */

type Ring = { r0: number; r1: number; mode: 'center' | 'arc' | 'radial' | 'fringe'; name: number; life: number }

const FULL: Ring[] = [
  { r0: 0, r1: 66, mode: 'center', name: 17, life: 11 },
  { r0: 66, r1: 146, mode: 'arc', name: 18, life: 12 },
  { r0: 146, r1: 234, mode: 'arc', name: 15.5, life: 11.5 },
  { r0: 234, r1: 332, mode: 'arc', name: 13.5, life: 11 },
  { r0: 332, r1: 446, mode: 'radial', name: 12.5, life: 10.5 },
  { r0: 446, r1: 554, mode: 'radial', name: 11.5, life: 10 },
  { r0: 558, r1: 584, mode: 'fringe', name: 0, life: 0 },
  { r0: 586, r1: 612, mode: 'fringe', name: 0, life: 0 },
]
const COMPACT: Ring[] = [
  { r0: 0, r1: 70, mode: 'center', name: 18, life: 11.5 },
  { r0: 70, r1: 156, mode: 'arc', name: 19, life: 12.5 },
  { r0: 156, r1: 250, mode: 'arc', name: 16, life: 12 },
  { r0: 250, r1: 356, mode: 'arc', name: 14, life: 11.5 },
  { r0: 356, r1: 474, mode: 'radial', name: 13, life: 11 },
]

const rad = (deg: number) => (deg * Math.PI) / 180
const pt = (r: number, deg: number): [number, number] => [r * Math.cos(rad(deg)), -r * Math.sin(rad(deg))]
const f = (n: number) => Math.round(n * 10) / 10

function wedgePath(r0: number, r1: number, a0: number, a1: number): string {
  // a0 > a1: from the left edge of the wedge to its right edge, over the top.
  const large = a0 - a1 > 180 ? 1 : 0
  const [x0, y0] = pt(r1, a0)
  const [x1, y1] = pt(r1, a1)
  if (r0 === 0) return `M${f(-r1)},0 A${r1},${r1} 0 0 1 ${f(r1)},0 Z`
  const [x2, y2] = pt(r0, a1)
  const [x3, y3] = pt(r0, a0)
  return `M${f(x3)},${f(y3)} L${f(x0)},${f(y0)} A${r1},${r1} 0 ${large} 1 ${f(x1)},${f(y1)} L${f(x2)},${f(y2)} A${r0},${r0} 0 ${large} 0 ${f(x3)},${f(y3)} Z`
}

function arcPath(r: number, a0: number, a1: number): string {
  const [x0, y0] = pt(r, a0)
  const [x1, y1] = pt(r, a1)
  return `M${f(x0)},${f(y0)} A${f(r)},${f(r)} 0 0 1 ${f(x1)},${f(y1)}`
}

/** Greedy word wrap to at most `max` lines of `chars` characters; null when it does not fit. */
function wrap(text: string, chars: number, max: number): string[] | null {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  for (const w of words) {
    const last = lines[lines.length - 1]
    if (last !== undefined && (last + ' ' + w).length <= chars) lines[lines.length - 1] = last + ' ' + w
    else lines.push(w)
  }
  if (lines.length > max || lines.some((l) => l.length > chars)) return null
  return lines
}

/** Fits a name into a box, shrinking the type a little before giving up and using a shorter form. */
function fitName(name: string, size: number, width: number, maxLines: number, em = 0.54): { lines: string[]; size: number } | null {
  const forms = [name, name.replace(/\s+[A-Z]\.\s+/, ' '), name.replace(/^(\S+)\s+(?:\S+\s+)+(\S+)$/, '$1 $2')]
  for (const form of forms)
    for (const s of [size, size * 0.92, size * 0.85]) {
      const lines = wrap(form, Math.floor(width / (s * em)), maxLines)
      if (lines) return { lines, size: s }
    }
  return null
}

export function buildFan(compact: boolean): Omit<FanModel, 'names'> | null {
  const data = loadTree()
  if (!data) return null
  const rings = compact ? COMPACT : FULL
  const full = compact ? rings.length - 1 : 5
  const map = slots(data)
  const wedges: FanWedge[] = []
  const deep: { k: number; life: string }[] = []

  const known = (k: number) => map.has(k)
  const tl = (s: string) => (s)
  for (let g = 0; g < rings.length; g++) {
    const ring = rings[g]
    const n = 1 << g
    const span = 180 / n
    for (let i = 0; i < n; i++) {
      const k = n + i
      if (g > full && !known(k >> 1)) continue
      const id = map.get(k)
      const person = id ? data.people[id] : undefined
      const a0 = 180 - i * span
      const a1 = a0 - span
      const am = (a0 + a1) / 2
      const rm = (ring.r0 + ring.r1) / 2
      const [cx, cy] = g === 0 ? [0, -7] : pt(ring.r0 + 7, am) // the trace runs along the inner edge, clear of the names
      // Only what FanView cannot derive from k: see FanWedge in fan-view.tsx.
      const w: FanWedge = { k, d: wedgePath(ring.r0, ring.r1, a0, a1), cx: f(cx), cy: f(cy) }
      if (person?.slug) w.href = `/${person.slug}`
      if (person) w.name = person.name
      if (person?.life) w.life = tl(person.life)
      const l = label(w, ring, a0, a1, person ? tl(lifeDates(person.life)) : '')
      if (l) w.label = l
      wedges.push(w)
      if (ring.mode === 'fringe' && person) deep.push({ k, life: tl(lifeDates(person.life)) })
    }
  }

  const r = reach(data)
  const R = rings[rings.length - 1].r1
  const counts = rings.slice(1, full + 1).map((ring, i) => {
    const gr = r.gens[i]
    return { gen: i + 1, x: f((ring.r0 + ring.r1) / 2), paternal: gr?.paternal || 0, maternal: gr?.maternal || 0, possible: 1 << (i + 1) }
  })
  return {
    compact,
    R,
    rFull: rings[full].r1,
    viewBox: compact ? `${-R - 14} ${-R - 14} ${2 * R + 28} ${R + 92}` : `${-R - 14} ${-R - 14} ${2 * R + 28} ${R + 76}`,
    wedges,
    deep,
    counts,
    total: r.total,
    sides: { paternal: r.sides[0].known, maternal: r.sides[1].known },
  }
}

function label(w: FanWedge, ring: Ring, a0: number, a1: number, dates: string): FanLabel | null {
  const missing = 'Not yet found'
  if (ring.mode === 'fringe') return null
  if (ring.mode === 'center') {
    const fit = fitName(w.name || '', ring.name, ring.r1 * 1.25, 2, 0.5)
    return fit ? { kind: 'center', lines: fit.lines, size: fit.size, life: dates } : null
  }
  const depth = ring.r1 - ring.r0
  const rm = (ring.r0 + ring.r1) / 2
  const am = (a0 + a1) / 2
  if (w.name === undefined) {
    // The frontier: say so in the larger empty wedges.
    if (ring.mode === 'arc') return { kind: 'arc', lines: [{ d: arcPath(rm - 4, a0, a1), text: missing, cls: 'fan-t-unknown', size: ring.life }] }
    if (genOf(w.k) > 4) return null
    const [x, y] = pt(rm, am)
    const rot = am <= 90 ? -am : 180 - am
    return { kind: 'radial', x: f(x), y: f(y), rot: f(rot), lines: [{ text: missing, cls: 'fan-t-unknown', size: ring.life }] }
  }
  if (ring.mode === 'arc') {
    const usable = rad(a0 - a1) * (rm - 6) - 14
    const maxLines = Math.max(1, Math.min(3, Math.floor((depth - ring.life * 1.6 - 12) / (ring.name * 1.12))))
    const fit = fitName(w.name || '', ring.name, usable, maxLines)
    if (!fit) return null
    const lh = fit.size * 1.12
    const block = fit.lines.length * lh + (dates ? ring.life * 1.45 : 0)
    // Lines run from the outer edge inward; the block is centered in the ring's depth.
    let r = rm + block / 2 - fit.size * 0.78
    const lines: { d: string; text: string; cls: string; size: number }[] = []
    for (const l of fit.lines) {
      lines.push({ d: arcPath(r, a0, a1), text: l, cls: 'fan-t-name', size: fit.size })
      r -= lh
    }
    if (dates) lines.push({ d: arcPath(r - ring.life * 0.3, a0, a1), text: dates, cls: 'fan-t-life', size: ring.life })
    return { kind: 'arc', lines }
  }
  // Radial: lines stacked across the wedge, each reading along the radius.
  const across = rad(a0 - a1) * rm - 4
  const along = depth - 14
  const maxLines = Math.max(1, Math.floor((across - (dates ? ring.life * 1.15 : 0)) / (ring.name * 1.08)))
  const fit = fitName(w.name || '', ring.name, along, Math.min(maxLines, 3))
  const lines: { text: string; cls: string; size: number }[] = []
  if (fit) for (const l of fit.lines) lines.push({ text: l, cls: 'fan-t-name', size: fit.size })
  else return null
  if (dates && (lines.length + 1) * ring.name * 1.05 <= across + 2) lines.push({ text: dates, cls: 'fan-t-life', size: ring.life })
  const [x, y] = pt(rm, am)
  const rot = am <= 90 ? -am : 180 - am
  return { kind: 'radial', x: f(x), y: f(y), rot: f(rot), lines }}

/** The fan chart. `compact` draws four generations past the root person, sized to embed on another page. */
export function FanChart({ compact = false }: { compact?: boolean }) {
  const model = buildFan(compact)
  if (!model) return <p className="empty">{'The family tree has not been drawn yet.'}</p>
  const n = sideNames()
  const names = { paternal: n.paternalFamily, maternal: n.maternalFamily, self: n.self, paternalNote: whereNote('paternal'), maternalNote: whereNote('maternal') }
  return <FanView model={{ ...model, names }} />}
