import { generationName, genOf, kinship, layout, loadTree, numbers, type Placed, type TreeData } from '@/lib/tree'
import { sideNames } from '@/lib/family'
import { type PedData, type PedItem, PedigreeView } from './ped-view'

/*
 * The pedigree chart, read left to right: one column per generation, a father above a mother,
 * each person level with the middle of their parents. Where the record stops before the last
 * column, a dashed "not yet found" pair marks the frontier. On a phone the same tree is drawn
 * again as an indented list, since a wide chart cannot be read at that size.
 *
 * This file works out who is drawn where and every word shown; ped-view.tsx draws both versions
 * from that one compact description.
 */

type Props = {
  /** Four generations in narrower cards, sized to fit the main page without scrolling. */
  compact?: boolean
  /** Start the chart from this person instead of the root person, e.g. one parent, to draw one side of the family. */
  from?: 'father' | 'mother'
  /** Start from any person in the tree, by their key in tree.json. Generation headings and kinship stay relative to the root person. */
  root?: string
  side?: 'paternal' | 'maternal' | 'self'
  /** How many generations beyond the root to draw (the tree page draws each side to the 3rd great-grandparents, so it fits the width). */
  depth?: number
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

export function TreeChart({ compact = false, from, root, side, depth }: Props) {
  const data = loadTree()
  if (!data) return <p className="empty">{'The family tree has not been drawn yet.'}</p>
  const start = root || (from ? data.people[data.root]?.[from] : data.root)
  if (!start || !data.people[start]) return null
  const rootSide: Placed['side'] = root ? side || 'self' : from ? (from === 'father' ? 'paternal' : 'maternal') : 'self'
  const max = depth ?? (compact ? 3 : Infinity)
  const { nodes, links, gens, rows } = layout(data, max, start, rootSide)
  const nums = numbers(data)
  const base = genOf(nums.get(start) || 1) // the start's generation, counted from the root person
  const me = sideNames().self
  const kinOf = (id: string) => {
    const k = nums.get(id)
    return k ? (k === 1 ? me : cap(kinship(k, rootSide === 'self'))) : ''
  }

  const people: PedData['people'] = {}
  const add = (id: string) => {
    if (people[id]) return
    const p = data.people[id]
    people[id] = { name: p.name, kin: kinOf(id), ...(p.life ? { life: p.life} : {}), ...(p.slug ? { slug: p.slug } : {}) }
  }
  for (const n of nodes) add(n.id)
  const known = Array.from({ length: gens }, (_, g) => nodes.filter((n) => n.gen === g).length)
  const list = pedItem(data, start, 0, max, rootSide, new Set(), add)

  const ped: PedData = {
    people,
    nodes: nodes.map((n) => [n.id, n.gen, n.row, n.side]),
    links: links.map(([c, p]) => [c.id, p.id]),
    // The frontier: people with no parents on record, short of the chart's last column.
    stubs: nodes.filter((n) => n.gen < gens - 1 && !n.person.father && !n.person.mother).map((n) => n.id),
    heads: Array.from({ length: gens }, (_, g) => [
      base + g === 0 ? me : generationName(base + g),
      g > 0 ? `${known[g]} of ${1 << g} known` : base === 0 ? 'The root of the tree' : `Generation ${base}`,
    ]),
    rows,
    // Article pages embed the chart in a reading column: narrower cards there, so more generations show at once.
    narrow: compact || !!root,
    label: `Pedigree chart starting from ${data.people[start].name}, read left to right`,
    pan: `Pedigree chart from ${data.people[start].name}`,
    list: list || [start, rootSide],
  }

  return (
    <div className={`ped${compact ? ' compact' : ''}${gens > 6 ? ' ped-deep' : ''}`}>
      <PedigreeView data={ped} />
      {from || root ? null : (
        (
        <p className="pedigree-key">
            <span className="key paternal" /> {sideNames().paternal} <span className="key maternal" /> {sideNames().maternal}. Names in color open an article.{' '}
            {compact ? 'The full chart goes back further.' : ''}
          </p>
        ))}
    </div>
  )
}

/** One person in the phone list, with their parents nested beneath. */
function pedItem(data: TreeData, id: string, depth: number, max: number, side: Placed['side'], seen: Set<string>, add: (id: string) => void): PedItem | null {
  const p = data.people[id]
  if (!p || seen.has(id)) return null
  seen.add(id)
  add(id)
  const parentSide = (which: 'father' | 'mother'): Placed['side'] => (side === 'self' ? (which === 'father' ? 'paternal' : 'maternal') : side)
  const parents = depth < max ? (['father', 'mother'] as const).filter((w) => p[w] && data.people[p[w]!]) : []
  const items = parents.map((w) => pedItem(data, p[w]!, depth + 1, max, parentSide(w), seen, add)).filter((it): it is PedItem => it !== null)
  return items.length ? [id, side, items] : [id, side]
}
