import type { TreeData } from '@/lib/tree'
import { sideNames } from '@/lib/family'
import { LineageHover } from './lineage-hover'

/**
 * The whole family on one line of years: every ancestor a lifeline at their real dates, the rows in pedigree order
 * (father's line above, mother's below, as the fan chart turned on its side), so the root person sits in the middle and each
 * generation stands further back in time. A thin rule rises from each birth to a mark on each parent's lifeline:
 * how old they were when the child came. Pointing at anyone lights the line from them down to the root person.
 */
export type LifeSpan = { from?: number; to?: number; living?: boolean; point?: number; approx?: boolean }

const W = 1240
const ROW = 15
const TOP = 34
const NAME_GAP = 7

export function Lineage({ tree, span, known }: { tree: TreeData; span: (life?: string) => LifeSpan | null; known: Set<string> }) {
  const NOW = new Date().getUTCFullYear()
  // Pedigree order: father's subtree, the person, mother's subtree.
  const order: { id: string; gen: number; side: string }[] = []
  const walk = (id: string | undefined, gen: number, side: string) => {
    const p = id ? tree.people[id] : undefined
    if (!id || !p) return
    walk(p.father, gen + 1, gen === 0 ? 'paternal' : side)
    order.push({ id, gen, side })
    walk(p.mother, gen + 1, gen === 0 ? 'maternal' : side)
  }
  walk(tree.root, 0, 'self')
  const rowOf = new Map(order.map((o, i) => [o.id, i]))
  const spans = new Map(order.map((o) => [o.id, span(tree.people[o.id].life)]))

  // The line from each person down to the root person, for the hover.
  const childOf = new Map<string, string>()
  for (const [id, p] of Object.entries(tree.people)) {
    if (p.father) childOf.set(p.father, id)
    if (p.mother) childOf.set(p.mother, id)
  }
  const chain = (id: string) => {
    const out = [id]
    for (let c = childOf.get(id); c; c = childOf.get(c)) out.push(c)
    return out
  }

  const years = [...spans.values()].flatMap((s) => (s ? [s.from, s.to, s.point].filter((v): v is number => v !== undefined) : []))
  const lo = Math.floor((Math.min(...years) - 70) / 50) * 50
  const hi = NOW + 6
  const x = (y: number) => ((y - lo) / (hi - lo)) * W
  const y = (i: number) => TOP + i * ROW + ROW / 2
  const H = TOP + order.length * ROW + 28
  const FADE = 40

  const ticks: number[] = []
  for (let t = Math.ceil((lo + 20) / 50) * 50; t <= hi; t += 50) ticks.push(t) // none so near the edge its label is cut

  const bars = order.map((o, i) => {
    const s = spans.get(o.id)
    const p = tree.people[o.id]
    const tone = o.side
    let x0: number, x1: number, fill = `url(#ln-solid-${tone})`, lead: number
    if (!s) return null
    if (s.from !== undefined && s.to !== undefined) [x0, x1] = [x(s.from), x(s.to)]
    else if (s.from !== undefined && s.living) [x0, x1] = [x(s.from), x(NOW)]
    else if (s.from !== undefined) ((x0 = x(s.from)), (x1 = x(s.from + FADE)), (fill = `url(#ln-out-${tone})`))
    else if (s.to !== undefined) ((x0 = x(s.to - FADE)), (x1 = x(s.to)), (fill = `url(#ln-in-${tone})`))
    else ((x0 = x(s.point!) - 1.5), (x1 = x(s.point!) + 1.5))
    lead = s.from !== undefined ? x(s.from) : x0
    const linked = p.slug && known.has(p.slug)
    const name = (
      <text className="ln-name" x={lead - NAME_GAP} y={y(i) + 4}>
        {p.name}
        {s.from !== undefined ? <tspan className="ln-yr">{`  ${s.from}`}</tspan> : null}
      </text>
    )
    return (
      <g key={o.id} className={`ln-row side-${tone}${o.gen === 0 ? ' is-root' : ''}`} data-id={o.id} data-chain={chain(o.id).join(' ')}>
        <rect className="ln-hit" x={0} y={y(i) - ROW / 2} width={W} height={ROW} />
        <rect className="ln-bar" x={x0} y={y(i) - 2.6} width={Math.max(3, x1 - x0)} height={5.2} rx={2.6} fill={fill} />
        {s.living ? <circle className="ln-now" cx={x(NOW)} cy={y(i)} r={2.6} /> : null}
        {linked ? <a href={`/${p.slug}`}>{name}</a> : name}
      </g>
    )
  })

  // Births: from the child's row up or down to each parent's, with a mark where the parent's lifeline was that year.
  const births = order.flatMap((o) => {
    const s = spans.get(o.id)
    const p = tree.people[o.id]
    if (s?.from === undefined) return []
    const bx = x(s.from)
    return (['father', 'mother'] as const).flatMap((k) => {
      const pid = p[k]
      if (!pid || !rowOf.has(pid)) return []
      const ps = spans.get(pid)
      const age = ps?.from !== undefined ? s.from! - ps.from : null
      const parentName = tree.people[pid].name.split(' ')[0].replace(/[“"]/g, '')
      const childName = p.name.split(' ')[0].replace(/[“"]/g, '')
      return [
        <g key={`${o.id}-${k}`} className={`ln-birth side-${orderSide(order, pid)}`} data-a={o.id} data-b={pid}>
          <line x1={bx} x2={bx} y1={y(rowOf.get(o.id)!)} y2={y(rowOf.get(pid)!)} />
          <circle cx={bx} cy={y(rowOf.get(pid)!)} r={2.2}>
            <title>{age !== null ? `${parentName} was ${age} when ${childName} was born, ${s.from}` : `${childName} born ${s.from}`}</title>
          </circle>
        </g>,
      ]
    })
  })

  return (
    <figure className="lineage">
      <div className="lineage-scroll" tabIndex={0} aria-label={'The family on one line of years; scrolls sideways on small screens'}>
        <svg className="lineage-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${order.length} people on one line of years, from ${lo + 50} to ${NOW}`}>
          <defs>
            {['self', 'paternal', 'maternal'].map((t) => (
              <g key={t}>
                <linearGradient id={`ln-solid-${t}`} className={`ln-grad side-${t}`}>
                  <stop offset="0" />
                  <stop offset="1" />
                </linearGradient>
                <linearGradient id={`ln-out-${t}`} className={`ln-grad side-${t}`}>
                  <stop offset="0" />
                  <stop offset="1" stopOpacity="0" />
                </linearGradient>
                <linearGradient id={`ln-in-${t}`} className={`ln-grad side-${t}`}>
                  <stop offset="0" stopOpacity="0" />
                  <stop offset="1" />
                </linearGradient>
              </g>
            ))}
          </defs>
          {ticks.map((t) => (
            <g key={t} className={`ln-tick${t % 100 === 0 ? ' is-century' : ''}`}>
              <line x1={x(t)} x2={x(t)} y1={TOP - 10} y2={H - 18} />
              <text x={x(t)} y={TOP - 16}>
                {t}
              </text>
              <text x={x(t)} y={H - 4}>
                {t}
              </text>
            </g>
          ))}
          <g className="ln-births">{births}</g>
          <g className="ln-rows">{bars}</g>
        </svg>
      </div>
      {(
      <figcaption className="lineage-key">
        <span>
          <i className="k-bar side-paternal" /> {sideNames().paternal}, above
        </span>
        <span>
          <i className="k-bar side-maternal" /> {sideNames().maternal}, below
        </span>
        <span>
          <i className="k-fade" /> a faded end: a date not on record
        </span>
        <span>
          <i className="k-birth" /> a birth, marked on each parent&apos;s life
        </span>
        <span className="lineage-hint">Point at anyone to light their line down to {sideNames().self}; names open their article.</span>
      </figcaption>
      )}
      <LineageHover />
    </figure>
  )
}

function orderSide(order: { id: string; side: string }[], id: string) {
  return order.find((o) => o.id === id)?.side || 'self'
}
