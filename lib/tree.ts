import fs from 'node:fs'
import path from 'node:path'
import { genOf, greats, sideOfSlot } from './kin'
import { lasting } from './lasting'
import { familyPath, rootFirstName, rootPossessive } from './family'
import { fold } from './fold'

export { genOf, greats, kinPath, kinship, lifeDates, lifePlaces, sideOfSlot } from './kin'

/** slug: the person's own page. home: the family page their story is told in, when their own page is made from it. */
export type TreePerson = { name: string; life?: string; slug?: string; home?: string; father?: string; mother?: string; living?: boolean }
export type TreeData = {
  root: string
  people: Record<string, TreePerson>
  relatives: { name: string; life?: string; relation: string; slug?: string }[]
}

export function loadTree(): TreeData | null {
  const t = treeData()
  return t ? structuredClone(t) : null
}
/**
 * family/tree.json, built once and kept (lib/lasting.ts); callers get their own copy. `relatives` is optional: brothers,
 * sisters, aunts and cousins outside the direct line, each { name, life, relation, slug }.
 */
const treeData = lasting((): TreeData | null => {
  try {
    const data = JSON.parse(fs.readFileSync(familyPath('tree.json'), 'utf8')) as TreeData
    if (!data.people?.[data.root]) return null
    // The file is kept by hand and by research agents: take nothing in it on trust.
    const slug = (s: unknown) => (typeof s === 'string' && /^[a-z0-9-]+$/.test(s) ? s : undefined)
    const str = (s: unknown) => (typeof s === 'string' ? s : '')
    for (const [id, p] of Object.entries(data.people)) data.people[id] = { name: str(p?.name) || id, life: str(p?.life), slug: slug(p?.slug), father: str(p?.father) || undefined, mother: str(p?.mother) || undefined, living: p?.living === true || undefined }
    data.relatives = (Array.isArray(data.relatives) ? data.relatives : []).map((r) => ({ name: str(r?.name), life: str(r?.life), relation: str(r?.relation), slug: slug(r?.slug) }))
    ownPages(data)
    return data
  } catch {
    return null
  }
})

/** The slug every person's own page is served at. A shared name takes the person's tree key to stay unique. */
const slugify = (s: string) => fold(s).toLowerCase().replace(/[“”"'’()]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
let PERSON_PAGES: Set<string> | null = null
/** Slugs of the articles in family/articles/ that are about one person (kind: person). */
function personPages(): Set<string> {
  if (PERSON_PAGES) return PERSON_PAGES
  const dir = familyPath('articles')
  const out = new Set<string>()
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : []
  for (const f of files) {
    if (!/^[a-z0-9-]+\.md$/.test(f)) continue
    const head = fs.readFileSync(path.join(dir, f), 'utf8').slice(0, 600)
    if (/^kind:\s*person\s*$/m.test(head)) out.add(f.replace(/\.md$/, ''))
  }
  if (process.env.NODE_ENV === 'production') PERSON_PAGES = out
  return out
}
/**
 * Every person in the tree has a page of their own. One whose slug in tree.json is a family page gets a page made
 * from it (lib/people.ts), at a slug of their own; the family page is kept as their `home`.
 */
function ownPages(data: TreeData) {
  const pages = personPages()
  const count = new Map<string, number>()
  for (const p of Object.values(data.people)) count.set(slugify(p.name), (count.get(slugify(p.name)) || 0) + 1)
  for (const [id, p] of Object.entries(data.people)) {
    if (!p.slug || pages.has(p.slug)) continue
    const base = slugify(p.name)
    if (pages.has(base) && (count.get(base) || 0) === 1) {
      data.people[id] = { ...p, slug: base }
      continue
    }
    const own = (count.get(base) || 0) > 1 ? `${base}-${slugify(id)}` : base
    data.people[id] = { ...p, home: p.slug, slug: own }
  }
}

export type Placed = { id: string; person: TreePerson; gen: number; row: number; side: 'self' | 'paternal' | 'maternal' }

/**
 * Lays the ancestors out as a pedigree chart read left to right: the root person in the first
 * column, each generation one column further right, a father always above a mother.
 * A person sits level with the middle of their own parents.
 */
export function layout(data: TreeData, maxGen = Infinity, rootId = data.root, rootSide: Placed['side'] = 'self'): { nodes: Placed[]; links: [Placed, Placed][]; gens: number; rows: number } {
  const nodes: Placed[] = []
  const links: [Placed, Placed][] = []
  let nextRow = 0
  let gens = 0
  const seen = new Set<string>()

  function place(id: string, gen: number, side: Placed['side']): Placed | null {
    const person = data.people[id]
    if (!person || seen.has(id) || gen > maxGen) return null
    seen.add(id)
    gens = Math.max(gens, gen + 1)
    const sideOf = (which: 'father' | 'mother'): Placed['side'] => (side === 'self' ? (which === 'father' ? 'paternal' : 'maternal') : side)
    const father = person.father ? place(person.father, gen + 1, sideOf('father')) : null
    const mother = person.mother ? place(person.mother, gen + 1, sideOf('mother')) : null
    const parents = [father, mother].filter((p): p is Placed => p !== null)
    const row = parents.length ? parents.reduce((s, p) => s + p.row, 0) / parents.length : nextRow++
    const node: Placed = { id, person, gen, row, side }
    nodes.push(node)
    for (const p of parents) links.push([node, p])
    return node
  }

  place(rootId, 0, rootSide)
  return { nodes, links, gens, rows: nextRow }
}

/** The chain of parents and children from one person down to the root person, or null when they are not an ancestor. */
export function lineTo(data: TreeData, id: string): TreePerson[] | null {
  function walk(at: string, seen: Set<string>): TreePerson[] | null {
    const person = data.people[at]
    if (!person || seen.has(at)) return null
    if (at === id) return [person]
    seen.add(at)
    for (const parent of [person.father, person.mother]) {
      const rest = parent ? walk(parent, seen) : null
      if (rest) return [...rest, person]
    }
    return null
  }
  return walk(data.root, new Set())
}

/** Keys of the people in the tree whose story is told on this article. */
export function peopleOn(data: TreeData, slug: string): string[] {
  return Object.keys(data.people).filter((id) => data.people[id].slug === slug || data.people[id].home === slug)
}

/* ------------------------------------------------------------------------------------------------
 * Ahnentafel numbering: the root is 1, a person's father is 2k and mother 2k + 1. Generation is
 * the position of the top bit, and the bits below it spell the path (0 = father, 1 = mother).
 * Everything kinship-shaped on the tree pages is derived from this one number.
 * ---------------------------------------------------------------------------------------------- */

export type Side = Placed['side']

/** "Parents", "Grandparents", "Great-grandparents", "Great-great-grandparents", "3rd great-grandparents". */
export function generationName(g: number): string {
  if (g <= 0) return rootFirstName()
  if (g === 1) return 'Parents'
  const s = `${greats(g - 2)}grandparents`
  return s[0].toUpperCase() + s.slice(1)
}

/** Slot number to person key, walking up from the root. */
export function slots(data: TreeData, rootId = data.root): Map<number, string> {
  const out = new Map<number, string>()
  const seen = new Set<string>()
  const walk = (id: string | undefined, k: number) => {
    const p = id ? data.people[id] : undefined
    if (!id || !p || seen.has(id) || k >= 1 << 24) return
    seen.add(id)
    out.set(k, id)
    walk(p.father, 2 * k)
    walk(p.mother, 2 * k + 1)
  }
  walk(rootId, 1)
  return out
}

/** Person key to their slot number relative to the root person. */
export function numbers(data: TreeData): Map<string, number> {
  const out = new Map<string, number>()
  for (const [k, id] of slots(data)) out.set(id, k)
  return out
}

export function yearsIn(life?: string): number[] {
  return (life?.match(/\b(1[0-9]{3}|20[0-9]{2})\b/g) || []).map(Number)
}

export type GenReach = { gen: number; possible: number; known: number; paternal: number; maternal: number }
export type SideReach = {
  side: 'paternal' | 'maternal'
  known: number
  deepestGen: number
  deepest: string[]
  earliest: { year: number; id: string } | null
}

/** How far back the record reaches: counts per generation, and per side the earliest year and the oldest names. */
export function reach(data: TreeData): { gens: GenReach[]; sides: SideReach[]; total: number } {
  const map = slots(data)
  const gens: GenReach[] = []
  const sides: Record<'paternal' | 'maternal', SideReach> = {
    paternal: { side: 'paternal', known: 0, deepestGen: 0, deepest: [], earliest: null },
    maternal: { side: 'maternal', known: 0, deepestGen: 0, deepest: [], earliest: null },
  }
  for (const [k, id] of map) {
    const g = genOf(k)
    if (g === 0) continue
    while (gens.length < g) gens.push({ gen: gens.length + 1, possible: 1 << (gens.length + 1), known: 0, paternal: 0, maternal: 0 })
    const s = sideOfSlot(k) as 'paternal' | 'maternal'
    gens[g - 1].known++
    gens[g - 1][s]++
    const side = sides[s]
    side.known++
    if (g > side.deepestGen) {
      side.deepestGen = g
      side.deepest = [id]
    } else if (g === side.deepestGen) side.deepest.push(id)
    for (const y of yearsIn(data.people[id].life)) if (!side.earliest || y < side.earliest.year) side.earliest = { year: y, id }
  }
  return { gens, sides: [sides.paternal, sides.maternal], total: map.size - 1 }
}

export type RelativeItem = TreeData['relatives'][number] & { side: Side | null }
export type RelativeGroup = { key: string; title: string; note: string; items: RelativeItem[] }

/**
 * Sorts the relatives outside the direct line by generation, reading their relation as written:
 * a kin word at the start ("Aunt", "Great-uncle", "First cousins") or a named ancestor ("Joseph's brother").
 */
export function relativeGroups(data: TreeData): RelativeGroup[] {
  const nums = numbers(data)
  const ancestors = [...nums.entries()].filter(([, k]) => k > 1).sort((a, b) => a[1] - b[1])
  const token = (s: string) => s.replace(/[“”"']/g, '').toLowerCase()
  const find = (word: string) => {
    const w = token(word)
    if (w.length < 3) return null
    const hit = ancestors.find(([id]) => data.people[id].name.split(/\s+/).some((n) => token(n) === w)) || ancestors.find(([id]) => token(data.people[id].name.split(/\s+/)[0]).startsWith(w))
    return hit ? hit[1] : null
  }
  const groups: { key: string; title: string; note: string; gen: number }[] = [
    { key: 'g0', title: `${rootPossessive()} generation`, note: 'Siblings and cousins', gen: 0 },
    { key: 'g1', title: "Parents' generation", note: 'Aunts and uncles', gen: 1 },
    { key: 'g2', title: "Grandparents' generation", note: 'Great-aunts, great-uncles and step-relations', gen: 2 },
    { key: 'g3', title: "Great-grandparents' generation", note: 'Brothers and sisters of the great-grandparents', gen: 3 },
  ]
  const placed: { r: TreeData['relatives'][number]; gen: number | null; side: Side | null }[] = data.relatives.map((r) => {
    const rel = r.relation.trim()
    const lead = rel.toLowerCase()
    const named = rel.match(/\b([A-Z][^\s,'’]+)['’]s\s/) || rel.match(/\bof\s+([A-Z][^\s,;]+)/)
    const k = named ? find(named[1]) : null
    let gen: number | null = null
    if (/^(half-)?(sister|brother)|^(first |second )?cousin/.test(lead)) gen = 0
    else if (/^(aunt|uncle)/.test(lead)) gen = 1
    else if (/^great-great-(aunt|uncle)/.test(lead)) gen = 3
    else if (/^great-(aunt|uncle)|^step/.test(lead)) gen = 2
    else if (k) gen = genOf(k)
    return { r, gen, side: k ? sideOfSlot(k) : null }
  })
  // Relatives with no named ancestor take the side of another relative on the same article (cousins, through their parent).
  for (const p of placed) if (!p.side && p.r.slug) p.side = placed.find((o) => o !== p && o.side && o.r.slug === p.r.slug)?.side || null
  const out: RelativeGroup[] = []
  for (const g of groups) {
    const items = placed.filter((p) => p.gen === g.gen).map((p) => ({ ...p.r, side: p.side }))
    if (items.length) out.push({ key: g.key, title: g.title, note: g.note, items })
  }
  const rest = placed.filter((p) => p.gen === null || p.gen > 3 || p.gen < 0).map((p) => ({ ...p.r, side: p.side }))
  if (rest.length) out.push({ key: 'other', title: 'Other relatives', note: '', items: rest })
  return out
}
