import type { Article } from './content'
import { kinship, lifeDates, lifePlaces, loadTree, slots, type TreeData } from './tree'

/**
 * Pages for the people whose story is told inside a family page and who have no written page of their own: the
 * deep ancestors, mostly, known from a few records. Each is made from the tree (dates, places, parents, children)
 * and from the paragraphs of their family page that name them, with those paragraphs' sources.
 */
export function madePages(family: (slug: string) => Article | null): Article[] {
  const tree = loadTree()
  if (!tree) return []
  const bySlot = new Map<string, number>()
  for (const [k, id] of slots(tree)) if (!bySlot.has(id)) bySlot.set(id, k)
  const out: Article[] = []
  const homes = new Map<string, Article | null>()
  for (const [id, p] of Object.entries(tree.people)) {
    if (!p.home || !p.slug) continue
    if (!homes.has(p.home)) homes.set(p.home, family(p.home))
    const home = homes.get(p.home)
    if (!home) continue
    out.push(made(tree, id, home, bySlot.get(id)))
  }
  return out
}

const parentsOf = (tree: TreeData, id: string) => [tree.people[id].father, tree.people[id].mother].filter((x): x is string => !!x && !!tree.people[x])
const childrenOf = (tree: TreeData, id: string) => Object.keys(tree.people).filter((c) => tree.people[c].father === id || tree.people[c].mother === id)

function made(tree: TreeData, id: string, home: Article, k?: number): Article {
  const p = tree.people[id]
  const link = (x: string) => (tree.people[x].slug ? `[[${tree.people[x].slug}|${tree.people[x].name}]]` : tree.people[x].name)
  const parents = parentsOf(tree, id)
  const children = childrenOf(tree, id)
  const female = k ? k % 2 === 1 : false
  const dates = lifeDates(p.life)
  const where = p.life?.includes(' · ') ? lifePlaces(p.life) : ''
  const lines: string[] = []
  const note = (dates && p.life?.includes(' · ') ? p.life.split(' · ').slice(1).join(' · ') : dates ? '' : p.life || '').replace(/\s*\((?:dates from index|death from index|death from a tree|index|index; probable)\)/g, '').trim()
  lines.push(
    `**${p.name}**${dates ? ` (${dates})` : ''} was one of the ancestors whose lives are told in [[${home.slug}|${home.title}]].${note ? ` What the tree holds for ${female ? 'her' : 'him'}: ${note}.` : ''}`,
  )
  if (parents.length)
    lines.push(`${female ? 'Daughter' : 'Son'} of ${parents.map(link).join(' and ')}.`)
  else lines.push(`${female ? 'Her' : 'His'} parents have not been found yet.`)
  if (children.length) lines.push(`${female ? 'Mother' : 'Father'} of ${children.map(link).join(', ')}, in the line of descent.`)
  // Several people can share a name (three generations of the same name): their paragraphs must also carry one of the
  // person's own years, or the page would quote another man's records.
  const namesake = Object.values(tree.people).filter((x) => x.name === p.name).length > 1
  const years = (p.life || '').match(/\b1[5-9]\d\d\b/g) || []
  const told = namesake && !years.length ? { text: '', notes: '' } : excerpt(home.body, p.name, namesake ? years : [])
  const body = [
    lines.join(' '),
    told.text ? `## What the records say\n\n${told.text}` : '',
    `The family's whole story is in [[${home.slug}|${home.title}]].`,
    told.notes ? `## Sources\n\n${told.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n\n')
  return {
    slug: p.slug!,
    title: p.name,
    kind: 'person',
    living: false,
    born: '',
    died: '',
    relation: k ? kinship(k).replace(/^./, (c) => c.toUpperCase()) : '',
    side: home.side,
    parents: parents.map((x) => tree.people[x].slug).filter((s): s is string => !!s),
    spouses: [],
    children: children.map((x) => tree.people[x].slug).filter((s): s is string => !!s),
    summary: `${p.name}${dates ? `, ${dates}` : ''}${where ? `, ${where}` : ''}.`,
    body,
  }
}

/** The paragraphs of a page that name someone (by first and last name), and the source notes they cite. */
function excerpt(body: string, name: string, years: string[] = []): { text: string; notes: string } {
  const plain = name.replace(/[“”"][^“”"]*[“”"]\s*/g, '').replace(/\s*\([^)]*\)/g, '').trim()
  const words = plain.split(/\s+/)
  const first = words[0]
  const last = words[words.length - 1]
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`${esc(plain)}|\\b${esc(first)}\\b[^.]{0,40}\\b${esc(last)}\\b`)
  const defs = new Map<string, string>()
  for (const m of body.matchAll(/^\[\^([^\]]+)\]:([^\n]*(?:\n(?!\[\^|\n|#).+)*)/gm)) defs.set(m[1], m[0])
  const blocks = body.split(/\n{2,}/).filter((b) => !/^\[\^|^#|^```|^\|/.test(b.trim()))
  const picked = blocks.filter((b) => re.test(b) && (!years.length || years.some((y) => b.includes(y)))).slice(0, 6)
  const keys = new Set<string>()
  for (const b of picked) for (const m of b.matchAll(/\[\^([^\]]+)\](?!:)/g)) keys.add(m[1])
  const notes = [...keys].map((k) => defs.get(k)).filter(Boolean).join('\n')
  return { text: picked.join('\n\n'), notes }
}
