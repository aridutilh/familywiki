import fs from 'node:fs'
import { familyPath } from './family'
import type { Journey, Place } from './data'

/**
 * The boundary of each place (commune, town or city) from family/maps/outlines.json, built by
 * scripts/fetch-outlines.mjs, and the helpers that turn them into SVG: a small glyph fitted to a box.
 */

export type Ring = [number, number][]
export type Outline = { rings: Ring[]; region: string }

let cache: { at: number; data: Record<string, Outline> } | null = null
export function loadOutlines(): Record<string, Outline> {
  const file = familyPath('maps', 'outlines.json')
  try {
    const at = fs.statSync(file).mtimeMs
    if (cache && cache.at === at) return cache.data
    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, { rings?: unknown; region?: unknown }>
    const data: Record<string, Outline> = {}
    // Generated, but still checked: only numbers can reach path data.
    const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n)
    for (const [id, v] of Object.entries(raw)) {
      if (!/^[a-z0-9-]+$/.test(id) || !Array.isArray(v?.rings)) continue
      const rings = (v.rings as unknown[]).filter((r): r is Ring => Array.isArray(r) && r.length >= 4 && r.every((p) => Array.isArray(p) && p.length === 2 && num(p[0]) && num(p[1])))
      if (rings.length) data[id] = { rings, region: typeof v.region === 'string' ? v.region : '' }
    }
    cache = { at, data }
    return data
  } catch {
    return {}
  }
}

const r1 = (n: number) => Math.round(n * 10) / 10

/** Drops far-off islands (a city's outlying rocks in the sea) so a shape reads as the town. */
function mainRings(o: Outline): Ring[] {
  if (o.rings.length < 2) return o.rings
  const box = (r: Ring) => {
    const xs = r.map((p) => p[0])
    const ys = r.map((p) => p[1])
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  }
  const sized = o.rings.map((r) => ({ r, b: box(r) })).sort((a, b) => (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]) - (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]))
  const [x0, y0, x1, y1] = sized[0].b
  const span = Math.max(x1 - x0, y1 - y0)
  return sized.filter(({ b }) => b[0] < x1 + span * 0.15 && b[2] > x0 - span * 0.15 && b[1] < y1 + span * 0.15 && b[3] > y0 - span * 0.15).map(({ r }) => r)
}

/** The outline fitted inside a size x size box (north up, longitude shrunk by the cosine of the latitude). */
export function glyphPath(o: Outline | undefined, size = 20, pad = 1): string {
  if (!o) return ''
  const rings = mainRings(o)
  const pts = rings.flat()
  const lat0 = pts.reduce((s, p) => s + p[1], 0) / pts.length
  const k = Math.cos((lat0 * Math.PI) / 180)
  const xs = pts.map((p) => p[0] * k)
  const ys = pts.map((p) => -p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const span = Math.max(x1 - x0, y1 - y0) || 1
  const s = (size - pad * 2) / span
  const ox = pad + (size - pad * 2 - (x1 - x0) * s) / 2
  const oy = pad + (size - pad * 2 - (y1 - y0) * s) / 2
  return rings.map((r) => 'M' + r.map(([x, y]) => `${r1(ox + (x * k - x0) * s)} ${r1(oy + (-y - y0) * s)}`).join('L') + 'Z').join('')
}

/** Great-circle distance in km. */
export function km(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const rad = Math.PI / 180
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

/** The places closest to one place, nearest first. */
export function nearby(p: Place, all: Place[], n = 8, maxKm = 120): Place[] {
  return all
    .filter((o) => o.id !== p.id)
    .map((o) => ({ o, d: km(p, o) }))
    .filter((x) => x.d <= maxKm)
    .sort((a, b) => a.d - b.d)
    .slice(0, n)
    .map((x) => x.o)
}

/* ---------- journeys ---------- */

export type JourneyRef = Journey & { id: string }

/** Every journey with a stable id for its page: "cobh-to-boston-1889", or without the year when it is unknown. */
export function journeyIds(journeys: Journey[]): JourneyRef[] {
  return journeys.map((j) => ({ ...j, id: [j.from, 'to', j.to, j.year].filter(Boolean).join('-') }))
}

/* ---------- names in running text ---------- */

/*
 * Other ways the articles write a place's name come from each place's optional `aliases` in places.json. A place
 * whose name is also a given name or an ordinary word ("Bath", "Reading") can set `guard: true`: it is then
 * linked only after a word that puts it on the map ("in Bath", "at Reading", "to Bath").
 */
const PLACE_WORDS = '(?:in|at|to|from|near|of|outside|around|into|toward|towards|for|and|via|à|de|en)'

export type NameMatcher = { re: RegExp; idFor: (name: string, before: string) => string | null }

export function nameMatcher(places: Place[]): NameMatcher {
  const byName = new Map<string, string>()
  for (const p of places) {
    byName.set(p.name, p.id)
    for (const a of p.aliases || []) if (!byName.has(a)) byName.set(a, p.id)
  }
  // Longest first, so "Saint-Genis-Laval" wins over "Laval" and "South Boston" over "Boston".
  const names = [...byName.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const re = new RegExp(`(?<![\\p{L}\\p{N}-])(${names.join('|')})(?![\\p{L}\\p{N}]|-\\p{L})`, 'gu')
  const guardRe = new RegExp(`\\b${PLACE_WORDS}\\s+$`, 'i')
  const guarded = new Set(places.filter((p) => p.guard).map((p) => p.id))
  return {
    re,
    idFor(name, before) {
      const id = byName.get(name)
      if (!id) return null
      if (guarded.has(id) && !guardRe.test(before)) return null
      return id
    },
  }
}

/**
 * Links every place name in rendered article HTML to its page, with its outline in front. Works on text between
 * tags only, and leaves alone headings, links, notes, code and the reference list.
 */
export function linkPlaces(html: string, places: Place[], outlines: Record<string, Outline>, notes: Map<string, string>, current?: string): string {
  const { re, idFor } = nameMatcher(places)
  let skip = 0
  // The reference list is left alone; its own nested lists are counted so its end is found.
  let refs = 0
  return html
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        if (part === '<ol class="references">') refs = 1
        else if (refs && /^<ol\b/i.test(part)) refs++
        else if (refs && /^<\/ol>/i.test(part)) refs--
        else if (/^<(a|h[1-6]|sup|code|pre)\b/i.test(part)) skip++
        else if (/^<\/(a|h[1-6]|sup|code|pre)>/i.test(part)) skip = Math.max(0, skip - 1)
        return part
      }
      if (skip || refs || !part) return part
      return part.replace(re, (name: string, _g: string, offset: number, whole: string) => {
        const id = idFor(name, whole.slice(Math.max(0, offset - 24), offset))
        if (!id || id === current) return name
        const d = glyphPath(outlines[id], 16, 1)
        const title = notes.get(id) || ''
        const glyph = d ? `<svg class="pl-shape" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="${d}"/></svg>` : ''
        return `<a class="pl" href="/place/${id}"${title ? ` title="${title.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"` : ''}>${glyph}${name}</a>`
      })
    })
    .join('')
}
