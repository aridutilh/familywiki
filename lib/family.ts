import fs from 'node:fs'
import path from 'node:path'

/**
 * The family bundle lives in one folder, `family/` at the project root (or wherever FAMILY_DIR points).
 * family.json names the wiki and its two sides; nothing about any family is written into the code.
 */
// The folder ships with the server through outputFileTracingIncludes in next.config.ts, so the bundler is told not to
// trace these paths itself (it would otherwise pull in the whole project).
export const FAMILY_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.FAMILY_DIR || 'family')
export const familyPath = (...parts: string[]) => path.join(/*turbopackIgnore: true*/ FAMILY_DIR, ...parts)

export type FamilyConfig = {
  title: string
  tagline: string
  root: string
  sides: { paternal: string; maternal: string }
  /** Optional: the surname each side is known by ("Lafont"). Worked out from `sides` when left out. */
  surnames: { paternal: string; maternal: string }
  /** Optional: a short line under the title on the home page. */
  intro: string
  /** Optional: the id of the place the About page's map shows. */
  home: string
  /** Optional: where the globes face and how close, overriding the framing worked out from the places. */
  globe: { lon?: number; lat?: number; zoom?: number }
}

/** "The Lafonts" → "Lafont"; "The Brennan family" → "Brennan". */
function surnameOf(side: string): string {
  const s = side.replace(/^the\s+/i, '').replace(/\s+family$/i, '').trim()
  if (/ies$/.test(s)) return s.slice(0, -3) + 'y'
  if (/(ch|sh|x|ss)es$/.test(s)) return s.slice(0, -2)
  return s.replace(/s$/, '')
}

function globeOf(v: unknown): FamilyConfig['globe'] {
  const g = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>
  const num = (n: unknown, lo: number, hi: number) => (typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi ? n : undefined)
  return { lon: num(g.lon, -180, 180), lat: num(g.lat, -90, 90), zoom: num(g.zoom, 0.5, 4) }
}

let CACHE: FamilyConfig | null = null
export function family(): FamilyConfig {
  if (CACHE && process.env.NODE_ENV === 'production') return CACHE
  let raw: Record<string, unknown> = {}
  try {
    raw = JSON.parse(fs.readFileSync(familyPath('family.json'), 'utf8'))
  } catch {
    raw = {}
  }
  const str = (v: unknown, d = '') => (typeof v === 'string' && v.trim() ? v.trim() : d)
  const sides = (raw.sides || {}) as Record<string, unknown>
  const paternal = str(sides.paternal, 'Father’s side')
  const maternal = str(sides.maternal, 'Mother’s side')
  const sur = (raw.surnames || {}) as Record<string, unknown>
  CACHE = {
    title: str(raw.title, 'Family Wiki'),
    tagline: str(raw.tagline, 'Our family’s history, kept in one place.'),
    root: str(raw.root, 'me'),
    sides: { paternal, maternal },
    surnames: { paternal: str(sur.paternal, surnameOf(paternal)), maternal: str(sur.maternal, surnameOf(maternal)) },
    intro: str(raw.intro),
    home: str(raw.home),
    globe: globeOf(raw.globe),
  }
  return CACHE
}

/** The words for the sides of the family, everywhere in the interface. `self` is the root person's first name. */
export function sideNames() {
  const f = family()
  const me = rootFirstName()
  return {
    paternal: `${f.surnames.paternal} side`,
    maternal: `${f.surnames.maternal} side`,
    paternalFamily: f.surnames.paternal,
    maternalFamily: f.surnames.maternal,
    paternalGroup: f.sides.paternal,
    maternalGroup: f.sides.maternal,
    self: me,
    both: 'Both sides',
  }
}

/** The root person's full name and first name, read from tree.json. */
export function rootName(): string {
  try {
    const t = JSON.parse(fs.readFileSync(familyPath('tree.json'), 'utf8'))
    const p = t?.people?.[t?.root || family().root]
    return typeof p?.name === 'string' ? p.name : 'You'
  } catch {
    return 'You'
  }
}
export const rootFirstName = () => rootName().split(/\s+/)[0] || 'You'
/** "Sam’s" */
export const rootPossessive = () => {
  const n = rootFirstName()
  return /s$/i.test(n) ? `${n}’` : `${n}’s`
}
