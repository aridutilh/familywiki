import type { TimelineEvent } from '@/lib/data'
import { sideNames } from '@/lib/family'
import { age, generationName, type End, type Life, type LifeGroup } from '@/lib/lifelines'
import { type Bin, type Crossing, type LifeData, type LifeEnd, type LifeGroupData, type LifelineLabels, LifelinesChart, LifelinesList } from './lifelines-view'

/**
 * The whole family at a glance: one bar per person from birth to death on a shared year axis,
 * the paternal side cascading down to the root person and the maternal side climbing back up, with the record's
 * density per five years as a header, the two world wars as bands and the Atlantic crossings marked.
 * Pure SVG and CSS: hover (or focus) a bar to read its years and age.
 *
 * This file decides what is drawn and supplies every name and label; lifelines-view.tsx draws it,
 * once as the wide chart and once as the phone list, from the same compact data.
 */

export const WARS = [
  { from: 1914.58, to: 1918.86, label: 'First World War', short: 'WWI' },
  { from: 1939.67, to: 1945.67, label: 'Second World War', short: 'WWII' },
]
const wars = () => (WARS)

/** Moves in the record that took someone across an ocean or a border, by their own titles ("sails from Cobh to Boston"). */
const CROSSING = /\b(sails?|emigrates?|crosses|lands? in|arrives? in the United States|arrives? in America)\b/i
export function crossings(events: TimelineEvent[]) {
  return events.filter((e) => e.kind === 'move' && CROSSING.test(e.title))
}

const labels = (): LifelineLabels => ({
  paternal: `The ${sideNames().paternal}`,
  maternal: `The ${sideNames().maternal}`,
  chart: `Lifelines: one bar per person from birth to death, ${sideNames().paternal} above, ${sideNames().maternal} below`,
})

const end = (e: End | undefined): LifeEnd | undefined => (e ? [e.year, e.approx ? 1 : 0] : undefined)

/** The compact list both drawings share. Build it once per request and pass the same object to both: the page data then holds it once. */
export function lifelineData(groups: LifeGroup[], today: Date): LifeGroupData[] {
  return groups.map((g) => ({
    side: g.side,
    gen: g.gen,
    label: generationName(g.gen),
    lives: g.lives.map((l: Life) => {
      const d: LifeData = { key: l.key, name: l.name, side: l.side }
      if (l.slug) d.slug = l.slug
      if (l.relative) d.rel = 1
      if (l.relative && l.relation) d.relation = l.relation
      if (l.born) d.b = end(l.born)
      if (l.died) d.d = end(l.died)
      if (l.living) d.living = 1
      if (l.alive) d.alive = l.alive
      const a = age(l, today)
      if (a) d.age = [a.n, a.approx ? 1 : 0]
      return d}),
  }))
}

const nowOf = (today: Date) => today.getUTCFullYear() + today.getUTCMonth() / 12

/** The wide chart (hidden on phones). */
export function Lifelines({ groups, events, today }: { groups: LifeGroupData[]; events: TimelineEvent[]; today: Date }) {
  const counts = new Map<number, Bin>()
  for (const e of events) {
    const b = Math.floor(e.year / 5) * 5
    const c = counts.get(b) || [b, 0, 0, 0]
    c[e.side === 'paternal' ? 1 : e.side === 'maternal' ? 2 : 3]++
    counts.set(b, c)
  }
  const cross: Crossing[] = crossings(events).map((e) => ({
    year: e.year,
    ...(e.approx ? { approx: 1 as const } : {}),
    side: e.side,
    title: e.title,
    west: /United States|America|Canada|Boston/i.test(e.title),
  }))
  return <LifelinesChart groups={groups} bins={[...counts.values()]} cross={cross} wars={wars()} now={nowOf(today)} labels={labels()} caption={<Key />} />
}

/** The phone version. */
export function LifelinesNarrow({ groups, today }: { groups: LifeGroupData[]; today: Date }) {
  return <LifelinesList groups={groups} wars={wars()} now={nowOf(today)} labels={labels()} />
}

function Key() {
  return (
    <figcaption id="lifelines-caption" className="ll-key">
      <span className="ll-key-item">
        <svg viewBox="0 0 30 10" className="ll-key-svg side-paternal" aria-hidden="true">
          <rect x="0" y="1" width="30" height="8" rx="1.5" />
        </svg>
        {sideNames().paternal}
      </span>
      <span className="ll-key-item">
        <svg viewBox="0 0 30 10" className="ll-key-svg side-maternal" aria-hidden="true">
          <rect x="0" y="1" width="30" height="8" rx="1.5" />
        </svg>
        {sideNames().maternal}
      </span>
      <span className="ll-key-item">
        <svg viewBox="0 0 30 10" className="ll-key-svg side-self" aria-hidden="true">
          <rect x="0" y="1" width="30" height="8" rx="1.5" />
        </svg>
        {sideNames().self}
      </span>
      <span className="ll-key-item">
        <svg viewBox="0 0 30 10" className="ll-key-svg side-paternal rel" aria-hidden="true">
          <rect x="0.5" y="1.5" width="29" height="7" rx="1.5" />
        </svg>
        {'Brother, sister, aunt or uncle'}
      </span>
      <span className="ll-key-item">
        <svg viewBox="0 0 30 10" className="ll-key-svg side-maternal" aria-hidden="true">
          <rect x="0" y="1" width="12" height="8" />
          <rect className="fade" x="12" y="1" width="18" height="8" />
        </svg>
        {'Year not known'}
      </span>
      <span className="ll-key-item">
        <svg viewBox="0 0 30 10" className="ll-key-svg side-self" aria-hidden="true">
          <rect x="0" y="1" width="22" height="8" />
          <path d="M24 1.5 28.5 5 24 8.5" className="open" />
        </svg>
        {'Living'}
      </span>
      <span className="ll-key-item">
        <svg viewBox="0 0 14 10" className="ll-key-svg war" aria-hidden="true">
          <rect x="0" y="0" width="14" height="10" />
        </svg>
        {'World wars'}
      </span>
      <span className="ll-key-item">
        <svg viewBox="0 0 12 10" className="ll-key-svg cross" aria-hidden="true">
          <path d="M9 1 3 5l6 4" />
        </svg>
        {'Atlantic crossing, west or east'}
      </span>
      <span className="ll-key-note">{'Hover a bar for years and age; select it to open the article. Select a column of the event chart to jump to that decade.'}</span>
    </figcaption>
  )
}