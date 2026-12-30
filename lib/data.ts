import { lasting } from './lasting'
import fs from 'node:fs'
import path from 'node:path'
import { familyPath } from './family'
import { imageSize } from './image-size'

/**
 * Loaders for the family bundle's data files (family/*.json). A missing or broken file yields an empty result.
 * Everything read here is checked: ids and slugs must match a strict pattern, numbers must be numbers.
 */
function read<T>(file: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(familyPath(file), 'utf8')) as T
  } catch {
    return null
  }
}

export type Side = 'paternal' | 'maternal' | 'self' | 'both'
const side = (s: unknown): Side => (s === 'paternal' || s === 'maternal' || s === 'self' ? s : 'both')
const text = (s: unknown) => (typeof s === 'string' ? s : '')
const slugs = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string' && /^[a-z0-9-]+$/.test(s)) : [])

export type TimelineEvent = { year: number; date: string; approx: boolean; title: string; text: string; side: Side; kind: string; slug: string }

export function loadTimeline(): TimelineEvent[] {
  return structuredClone(keptTimeline())
}
const keptTimeline = lasting((): TimelineEvent[] => {
  const raw = read<{ events: Record<string, unknown>[] }>('timeline.json')?.events
  if (!Array.isArray(raw)) return []
  return raw
    .filter((e) => Number.isInteger(e.year) && text(e.title))
    .map((e) => ({
      year: e.year as number,
      date: /^\d{4}(-\d\d){0,2}$/.test(text(e.date)) ? text(e.date) : '',
      approx: e.approx === true,
      title: text(e.title),
      text: text(e.text),
      side: side(e.side),
      kind: text(e.kind) || 'other',
      slug: slugs([e.slug])[0] || '',
    }))
    .sort((a, b) => a.year - b.year || (a.date || `${a.year}-99`).localeCompare(b.date || `${b.year}-99`))
})

/**
 * A place. From places.json: id, name, region, country, lat, lon, side, years, note. Optional extras: `weight`
 * (1 to 3, how large its dot and label are), `slugs` (the articles that tell it), `aliases` (other spellings the
 * articles use) and `guard` (see lib/outlines.ts). Weight and slugs are worked out when left out: the articles that link to the place or name it in a crossing, and a weight from how often it comes up.
 */
export type Place = { id: string; name: string; region: string; country: string; lat: number; lon: number; side: Side; years: string; weight: number; note: string; slugs: string[]; aliases: string[]; guard: boolean }
export function loadPlaces(): Place[] {
  return structuredClone(keptPlaces())
}

/** Which articles link to each place ([[place:id|…]]), read once from the articles folder. */
function placeLinks(): Map<string, string[]> {
  const out = new Map<string, string[]>()
  const dir = familyPath('articles')
  let files: string[] = []
  try {
    files = fs.readdirSync(dir).filter((f) => /^[a-z0-9-]+\.md$/.test(f))
  } catch {
    return out
  }
  for (const f of files) {
    const body = fs.readFileSync(path.join(dir, f), 'utf8')
    const slug = body.match(/^slug:\s*["']?([a-z0-9-]+)/m)?.[1] || f.replace(/\.md$/, '')
    for (const m of body.matchAll(/\[\[place:([a-z0-9-]+)/g)) {
      const list = out.get(m[1]) || []
      if (!list.includes(slug)) list.push(slug)
      out.set(m[1], list)
    }
  }
  return out
}

const keptPlaces = lasting((): Place[] => {
  const raw = read<{ places: Record<string, unknown>[] }>('places.json')?.places
  if (!Array.isArray(raw)) return []
  const links = placeLinks()
  const journeys = keptJourneys()
  return raw
    .filter((p) => /^[a-z0-9-]+$/.test(text(p.id)) && text(p.name) && Number.isFinite(p.lat) && Number.isFinite(p.lon))
    .map((p) => {
      const id = text(p.id)
      const given = slugs(p.slugs)
      const told = [...given, ...(links.get(id) || []), ...journeys.filter((j) => (j.from === id || j.to === id) && j.slug).map((j) => j.slug as string)]
      const unique = [...new Set(told)]
      const mentions = unique.length + journeys.filter((j) => j.from === id || j.to === id).length
      const weight = p.weight === 3 || p.weight === 2 || p.weight === 1 ? (p.weight as number) : mentions >= 5 ? 3 : mentions >= 3 ? 2 : 1
      return {
        id,
        name: text(p.name),
        region: text(p.region),
        country: text(p.country),
        lat: p.lat as number,
        lon: p.lon as number,
        side: side(p.side),
        years: text(p.years),
        weight,
        note: text(p.note),
        slugs: unique,
        aliases: Array.isArray(p.aliases) ? p.aliases.filter((a): a is string => typeof a === 'string' && a.length > 1) : [],
        guard: p.guard === true,
      }
    })
})

export type Journey = { from: string; to: string; label: string; year?: number; side: Side; slug?: string }
export function loadJourneys(): Journey[] {
  return structuredClone(keptJourneys())
}
const keptJourneys = lasting((): Journey[] => {
  const raw = read<{ journeys: Journey[] }>('crossings.json')?.journeys
  return Array.isArray(raw)
    ? raw
        .filter((j) => /^[a-z0-9-]+$/.test(text(j?.from)) && /^[a-z0-9-]+$/.test(text(j?.to)))
        .map((j) => ({ from: text(j.from), to: text(j.to), label: text(j.label), year: Number.isInteger(j.year) ? j.year : undefined, side: side(j.side), slug: slugs([j.slug])[0] }))
    : []
})

/**
 * A document: documents.json lists each record image in family/documents/. Width and height are read from the
 * image itself. A smaller copy in family/documents/thumbs/ is used for thumbnails when there is one.
 */
export type MediaItem = { file: string; w: number; h: number; title: string; caption: string; year: number; kind: string; side: Side; source: string; slugs: string[] }
const MEDIA_FILE = /^[a-z0-9][a-z0-9-]*\.(jpe?g|png)$/
const mediaDir = () => familyPath('documents')
export function loadMedia(): MediaItem[] {
  return structuredClone(keptMedia())
}
const keptMedia = lasting((): MediaItem[] => {
  const raw = read<{ items: Record<string, unknown>[] }>('documents.json')?.items
  if (!Array.isArray(raw)) return []
  return raw
    .filter((m) => MEDIA_FILE.test(text(m.file)) && fs.existsSync(path.join(mediaDir(), text(m.file))))
    .map((m) => {
      const size = imageSize(path.join(mediaDir(), text(m.file)))
      return {
        file: text(m.file),
        w: Number(m.w) || size?.w || 1600,
        h: Number(m.h) || size?.h || 1200,
        title: text(m.title),
        caption: text(m.caption),
        year: Number(m.year) || 0,
        kind: text(m.kind) || 'other',
        side: side(m.side),
        source: text(m.source),
        slugs: slugs(m.slugs),
      }
    })
    .sort((a, b) => a.year - b.year)
})

/** The size in bytes of one listed document image, without reading it (0 if it is missing). */
export function mediaSize(file: string): number {
  try {
    return fs.statSync(path.join(mediaDir(), file)).size
  } catch {
    return 0
  }
}

/** The bytes of one document image, or of its thumbnail ("t-" + file). Only files listed in documents.json are read. */
export function readMedia(name: string): Buffer | null {
  const thumb = name.startsWith('t-')
  const file = thumb ? name.slice(2) : name
  if (!loadMedia().some((m) => m.file === file)) return null
  try {
    if (thumb) {
      const small = path.join(mediaDir(), 'thumbs', file)
      if (fs.existsSync(small)) return fs.readFileSync(small)
    }
    return fs.readFileSync(path.join(mediaDir(), file))
  } catch {
    return null
  }
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** "1838-11-02" reads "2 November 1838", the style the articles use. */
export function formatDate(e: { year: number; date: string; approx: boolean }): string {
  const [y, m, d] = (e.date || String(e.year)).split('-')
  const month = m ? MONTHS[Number(m) - 1] : ''
  const out = [d ? String(Number(d)) : '', month, y].filter(Boolean).join(' ')
  return e.approx ? `about ${out}` : out
}
