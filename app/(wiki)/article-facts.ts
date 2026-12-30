/**
 * Small readers for the free-text facts in front matter and tree.json. Everything here is defensive: the fields
 * are written by hand, so a value that does not parse simply yields nothing and the page leaves that part out.
 */
import { greats } from '@/lib/kin'

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const YEAR = /\b(1[4-9]\d\d|20\d\d)\b/

export type LifeDate = { year: number; date: Date | null; approx: boolean; when: string; place: string }

/** "12 March 1931, Lyon (Rhône), France" or "c. 1866, Skibbereen" or "March 12, 1931". */
export function parseLifeDate(raw: string): LifeDate | null {
  const s = raw.trim()
  const y = s.match(YEAR)
  if (!y) return null
  const year = Number(y[1])
  let date: Date | null = null
  let when = y[1]
  const dmy = s.match(/\b(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\b/)
  const mdy = s.match(/\b([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})\b/)
  const m = dmy && MONTHS.includes(dmy[2].toLowerCase()) ? { d: dmy[1], mo: dmy[2], y: dmy[3], all: dmy[0] } : mdy && MONTHS.includes(mdy[1].toLowerCase()) ? { d: mdy[2], mo: mdy[1], y: mdy[3], all: mdy[0] } : null
  if (m) {
    date = new Date(Date.UTC(Number(m.y), MONTHS.indexOf(m.mo.toLowerCase()), Number(m.d)))
    when = `${Number(m.d)} ${m.mo[0].toUpperCase()}${m.mo.slice(1).toLowerCase()} ${m.y}`
  }
  const approx = /\b(c\.|ca\.|about|circa|around|before|after|by)\s*$/i.test(s.slice(0, y.index).trim() + ' ') || /^(c\.|about|circa)/i.test(s)
  // The place is what follows the date, without a trailing "aged 85".
  const cut = m ? s.indexOf(m.all) + m.all.length : (y.index || 0) + 4
  const place = s
    .slice(cut)
    .replace(/,?\s*aged\s+\d+.*$/i, '')
    .replace(/^[\s,;:]+|[\s,;:]+$/g, '')
  return { year, date, approx, when: approx ? `about ${when}` : when, place }
}

export type Life = { birth: LifeDate | null; death: LifeDate | null; living: boolean; age: number | null; ageApprox: boolean; end: number }

export function parseLife(born: string, died: string, living: boolean | null, now = new Date()): Life | null {
  const birth = born ? parseLifeDate(born) : null
  const death = died ? parseLifeDate(died) : null
  if (!birth && !death) return null
  const isLiving = living === true || (living !== false && !death)
  let age: number | null = null
  let ageApprox = false
  const stated = died.match(/\baged\s+(\d{1,3})\b/i)
  if (stated) age = Number(stated[1])
  else if (birth) {
    const end = death ? death.date : isLiving ? now : null
    if (birth.date && end) {
      age = end.getUTCFullYear() - birth.date.getUTCFullYear()
      if (end.getUTCMonth() < birth.date.getUTCMonth() || (end.getUTCMonth() === birth.date.getUTCMonth() && end.getUTCDate() < birth.date.getUTCDate())) age--
    } else if (death || isLiving) {
      age = (death ? death.year : now.getUTCFullYear()) - birth.year
      ageApprox = true
    }
  }
  if (age !== null && (age < 0 || age > 120)) age = null
  return { birth, death, living: isLiving && !death, age, ageApprox, end: death ? death.year : now.getUTCFullYear() }
}

export type Span = { from: number | null; to: number | null; fromApprox: boolean; toApprox: boolean; place: string }

/** tree.json "life" strings: "1866–c. 1931 · Skibbereen", "b. 1998, Boston", "d. 1901", "alive 1889". */
export function parseSpan(life: string | undefined): Span | null {
  if (!life) return null
  const [dates, ...rest] = life.split('·')
  let place = rest.join('·').trim()
  const d = dates.trim()
  const range = d.match(/^(c\.\s*)?(\d{4})\s*[–-]\s*(c\.\s*)?(\d{4})/)
  if (range) return { from: Number(range[2]), to: Number(range[4]), fromApprox: !!range[1], toApprox: !!range[3], place }
  const b = d.match(/^b\.\s*(about\s*|c\.\s*)?(\d{4})(?:,\s*(.*))?/)
  if (b) return { from: Number(b[2]), to: null, fromApprox: !!b[1], toApprox: false, place: place || (b[3] || '').trim() }
  const dd = d.match(/^d\.\s*(c\.\s*)?(\d{4})(?:,\s*(.*))?/)
  if (dd) return { from: null, to: Number(dd[2]), fromApprox: false, toApprox: !!dd[1], place: place || (dd[3] || '').trim() }
  const alive = d.match(/^alive\s+(\d{4})(?:,\s*(.*))?/)
  if (alive) return { from: Number(alive[1]), to: Number(alive[1]), fromApprox: true, toApprox: true, place: place || (alive[2] || '').trim() }
  if (!YEAR.test(d)) place = place || d
  return place ? { from: null, to: null, fromApprox: false, toApprox: false, place } : null
}

/** "Henri J. Lafont" -> "HL"; "Marie A. Lafont (née Roche)" -> "ML"; "The Lafont forebears: ..." -> "L". */
export function initials(title: string, one = false): string {
  const words = title
    .replace(/\(.*?\)/g, '')
    .split(':')[0]
    .split(/[\s-]+/)
    .filter((w) => /^\p{Lu}/u.test(w) && !/^(The|And|Of|In|De|Du|La|Le)$/.test(w))
    .map((w) => w.replace(/[^\p{L}]/gu, ''))
    .filter(Boolean)
  if (!words.length) return title.trim().charAt(0).toUpperCase()
  if (one || words.length === 1) return words[0].charAt(0)
  return words[0].charAt(0) + words[words.length - 1].charAt(0)
}

/** Words for the distance from the root person: 1 "Father", 2 "Grandmother", 4 "Great-great-grandfather", 5 "3rd great-grandfather". */
export function generationWord(steps: number, male: boolean | null): string {
  const p = male === null ? 'parent' : male ? 'father' : 'mother'
  if (steps <= 0) return ''
  if (steps === 1) return p[0].toUpperCase() + p.slice(1)
  if (steps === 2) return `Grand${p}`
  if (steps === 3) return `Great-grand${p}`
  const g = greats(steps - 2)
  return `${g[0].toUpperCase()}${g.slice(1)}grand${p}`
}

/** Words in the article proper, without notes, sources or the open questions. */
export function countWords(body: string): number {
  const main = body.split(/^## (Sources|Open questions)\s*$/m)[0]
  return main
    .replace(/\[\^[^\]]+\]/g, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[#>*_|`-]/g, ' ')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length
}

export type Part = { id: string; title: string; heading: string; html: string }

/** Cuts rendered article HTML at its top-level h2 headings: an intro, then one part per section. */
export function splitSections(html: string): { intro: string; parts: Part[] } {
  const chunks = html.split(/(?=<h2 id=")/)
  const intro = chunks[0].startsWith('<h2 id="') ? '' : chunks.shift() || ''
  const parts: Part[] = chunks.map((chunk) => {
    const m = chunk.match(/^<h2 id="([^"]*)">([\s\S]*?)<\/h2>/)
    if (!m) return { id: '', title: '', heading: '', html: chunk }
    return { id: m[1], heading: m[2], title: m[2].replace(/<[^>]+>/g, ''), html: chunk.slice(m[0].length) }
  })
  return { intro, parts }
}

const ROMAN: [number, string][] = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]
export function roman(n: number): string {
  let out = ''
  for (const [v, s] of ROMAN) while (n >= v) (out += s), (n -= v)
  return out
}
