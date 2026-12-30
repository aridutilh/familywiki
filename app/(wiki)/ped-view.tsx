'use client'

import { lifeDates, lifePlaces } from '@/lib/kin'
import { PanScroll } from './pan-scroll'

/*
 * The two drawings of a pedigree (the wide SVG chart and the indented phone list), rendered from one
 * compact description built on the server by tree-chart.tsx. Every name, date and label arrives as a
 * prop; this file holds geometry and markup only. Rendering here rather than as server markup keeps the
 * page data to the list of people instead of every box, curve and label of both drawings.
 */

type Side = 'self' | 'paternal' | 'maternal'
export type PedPerson = { name: string; life?: string; slug?: string; kin: string }
/** One person in the phone list, with their parents nested beneath. */
export type PedItem = [id: string, side: Side, parents?: PedItem[]]
export type PedData = {
  people: Record<string, PedPerson>
  /** Placed boxes, in drawing order. */
  nodes: [id: string, gen: number, row: number, side: Side][]
  /** Child to parent. */
  links: [child: string, parent: string][]
  /** People with no parents on record, short of the chart's last column. */
  stubs: string[]
  /** Column headings: the generation's name and its count line. */
  heads: [title: string, count: string][]
  rows: number
  /** Narrower cards, for the main page and article pages. */
  narrow: boolean
  label: string
  pan: string
  list: PedItem
  /** The two frontier labels, father then mother, when they are not in English. */
  missing?: [string, string]
}

const TOP = 52 // room for the generation headings
const PAD = 2

/** Fits a name on one line, or two, at the largest of a few sizes. */
function fitName(name: string, width: number): { lines: string[]; cls: string } {
  for (const [size, cls] of [[15, 'n15'], [14, 'n14'], [13, 'n13'], [12.5, 'n12']] as const) if (name.length * size * 0.53 <= width) return { lines: [name], cls }
  const words = name.split(' ')
  let best = 1
  let bestDiff = Infinity
  for (let i = 1; i < words.length; i++) {
    const diff = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length)
    if (diff < bestDiff) {
      bestDiff = diff
      best = i
    }
  }
  return { lines: [words.slice(0, best).join(' '), words.slice(best).join(' ')], cls: 'n14' }
}

export function PedigreeView({ data }: { data: PedData }) {
  const { people, nodes, narrow } = data
  const gens = data.heads.length
  const W = narrow ? 192 : 216
  const H = 64
  const ROW = 76
  const COL = W + (narrow ? 44 : 58)
  const width = PAD * 2 + (gens - 1) * COL + W
  const height = TOP + data.rows * ROW + PAD
  const x = (gen: number) => PAD + gen * COL
  const y = (row: number) => TOP + row * ROW + (ROW - H) / 2
  const mid = (row: number) => y(row) + H / 2
  const at = new Map(nodes.map((n) => [n[0], n]))

  const card = ([id, gen, row, side]: PedData['nodes'][number]) => {
    const p = people[id]
    const name = fitName(p.name, W - 24)
    const dates = lifeDates(p.life)
    const places = lifePlaces(p.life)
    const life = [dates, places].filter(Boolean).join(' · ')
    const two = name.lines.length > 1
    const cx = x(gen)
    const cy = y(row)
    const body = (
      <g className={`ped-card ${side}${p.slug ? ' linked' : ''}${gen === 0 ? ' is-root' : ''}`}>
        <rect x={cx} y={cy} width={W} height={H} rx={6} className="ped-box" />
        <rect x={cx} y={cy + 8} width={3} height={H - 16} rx={1.5} className="ped-bar" />
        <text x={cx + 15} y={cy + 17} className="ped-kin">
          {p.kin}
        </text>
        <text x={cx + 15} y={cy + (two ? 33 : 37)} className={`ped-name ${name.cls}`}>
          {name.lines.map((l, i) => (
            <tspan key={i} x={cx + 15} dy={i === 0 ? 0 : 14}>
              {l}
            </tspan>
          ))}
        </text>
        {life && !two ? (
          <text x={cx + 15} y={cy + 54} className="ped-life">
            {life.length > (narrow ? 29 : 33) ? dates || life.slice(0, narrow ? 27 : 31) + '…' : life}
          </text>
        ) : null}
        <title>{`${p.name}${p.life ? `, ${p.life}` : ''}`}</title>
      </g>
    )
    return p.slug ? (
      <a key={id} href={`/${p.slug}`} className="ped-link">
        {body}
      </a>
    ) : (
      <g key={id}>{body}</g>
    )
  }

  const chart = (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} xmlns="http://www.w3.org/2000/svg" className="ped-svg" role="img" aria-label={data.label}>
      {data.heads.map(([title, count], g) => (
        <g key={g} className="ped-head">
          <text x={x(g)} y={16} className="ped-gen">
            {title}
          </text>
          <text x={x(g)} y={34} className="ped-count">
            {count}
          </text>
          <line x1={x(g)} x2={x(g) + W} y1={42.5} y2={42.5} className="ped-rule" />
        </g>
      ))}
      {data.links.map(([c, p]) => {
        const child = at.get(c)!
        const parent = at.get(p)!
        const x1 = x(child[1]) + W
        const y1 = mid(child[2])
        const x2 = x(parent[1])
        const y2 = mid(parent[2])
        const m = (x1 + x2) / 2
        return <path key={`${c}-${p}`} d={`M${x1},${y1} C${m},${y1} ${m},${y2} ${x2},${y2}`} className={`ped-line ${parent[3]}`} />
      })}
      {data.stubs.map((id) => {
        const [, gen, row] = at.get(id)!
        const x1 = x(gen) + W
        const x2 = x(gen + 1)
        const c = mid(row)
        const sh = 24
        return (
          <g key={`stub-${id}`} className="ped-stub">
            {[-1, 1].map((s) => {
              const sy = c + s * 15
              const m = (x1 + x2) / 2
              return (
                <g key={s}>
                  <path d={`M${x1},${c} C${m},${c} ${m},${sy} ${x2},${sy}`} className="ped-stub-line" />
                  <rect x={x2} y={sy - sh / 2 + 0.5} width={W * 0.72} height={sh - 1} rx={12} className="ped-stub-box" />
                  <text x={x2 + 14} y={sy + 4} className="ped-stub-text">
                    {data.missing ? data.missing[s < 0 ? 0 : 1] : <>{s < 0 ? 'Father' : 'Mother'} not yet found</>}
                  </text>
                </g>
              )
            })}
          </g>
        )
      })}
      {nodes.map(card)}
    </svg>
  )

  return (
    <>
      <div className="ped-wide">
        <PanScroll label={data.pan}>{chart}</PanScroll>
      </div>
      <div className="ped-narrow">
        <ol className="ped-list">
          <Item item={data.list} people={people} />
        </ol>
      </div>
    </>
  )
}

function Item({ item: [id, side, parents], people }: { item: PedItem; people: PedData['people'] }) {
  const p = people[id]
  const inner = (
    <>
      <span className="ped-li-kin">{p.kin}</span>
      <span className="ped-li-name">{p.name}</span>
      {p.life ? <span className="ped-li-life">{p.life}</span> : null}
    </>
  )
  return (
    <li className={`ped-li ${side}`}>
      {p.slug ? (
        <a href={`/${p.slug}`} className="ped-li-card">
          {inner}
        </a>
      ) : (
        <div className="ped-li-card">{inner}</div>
      )}
      {parents?.length ? (
        <ol>
          {parents.map((it) => (
            <Item key={it[0]} item={it} people={people} />
          ))}
        </ol>
      ) : null}
    </li>
  )
}
