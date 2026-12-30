import Link from 'next/link'
import { eventHref } from '@/lib/event-link'
import { sideNames } from '@/lib/family'
import { requireUser } from '@/lib/auth'
import { allArticles } from '@/lib/content'
import { formatDate, loadTimeline, type TimelineEvent } from '@/lib/data'
import { buildLifelines } from '@/lib/lifelines'
import { loadTree } from '@/lib/tree'
import { type CardData, Cards } from './cards'
import { KIND_PLURAL, KindGlyph } from './glyph'
import { lifelineData, Lifelines, LifelinesNarrow, WARS } from './lifelines'
import { DecadeRail } from './rail'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  await requireUser()
  return { title: 'Timeline' }
}

const SIDE_KEYS = ['', 'paternal', 'maternal', 'self']
const KINDS = ['birth', 'marriage', 'death', 'move', 'work', 'war', 'school', 'other']

/** General history only, never family facts: a heading placed before the decade the era begins in. */
const ERAS = [
  { from: 1792, to: 1804, title: 'The First French Republic', note: 'Its revolutionary calendar dates the oldest records here, in years of the Republic.' },
  { from: 1914, to: 1918, title: 'The First World War', note: '' },
  { from: 1939, to: 1945, title: 'The Second World War', note: '' },
]

const sideOf = (e: TimelineEvent) => (e.side === 'paternal' ? 'paternal' : e.side === 'maternal' ? 'maternal' : 'center')
const matchSide = (e: TimelineEvent, side: string) => !side || e.side === side || e.side === 'both'
const href = (side: string, kind: string) => {
  const q = new URLSearchParams()
  if (side) q.set('side', side)
  if (kind) q.set('kind', kind)
  const s = q.toString()
  return s ? `/timeline?${s}` : '/timeline'
}

export default async function Timeline({ searchParams }: { searchParams: Promise<{ side?: string; kind?: string }> }) {
  await requireUser()
  const params = await searchParams
  const names = sideNames()
  const SIDES = [
    { key: '', label: 'Everyone' },
    { key: 'paternal', label: names.paternal },
    { key: 'maternal', label: names.maternal },
    { key: 'self', label: names.self },
  ]
  const side = SIDE_KEYS.includes(params.side || '') ? params.side || '' : ''
  const kind = KINDS.includes(params.kind || '') ? params.kind || '' : ''
  const all = loadTimeline()
  const articles = allArticles()
  const known = new Set(articles.map((a) => a.slug))
  const today = new Date()
  const groups = buildLifelines(loadTree(), articles, all)
  const lives = lifelineData(groups, today)

  // Newest first: the record is read from today back to the earliest act.
  const events = all.filter((e) => matchSide(e, side) && (!kind || e.kind === kind)).reverse()
  const sideCount = (k: string) => all.filter((e) => matchSide(e, k) && (!kind || e.kind === kind)).length
  const kindCount = (k: string) => all.filter((e) => matchSide(e, side) && (!k || e.kind === k)).length
  const meet = all.find((e) => e.side === 'both' && e.kind === 'marriage')?.year ?? Infinity
  const solo = !!side

  // Decades, each cut into segments: a run of paternal and maternal events told in two parallel columns,
  // or a run of the root person's and shared events on the line itself.
  type Seg = { center: boolean; year: number; paternal: TimelineEvent[]; maternal: TimelineEvent[]; events: TimelineEvent[] }
  const decades = new Map<number, Seg[]>()
  for (const e of events) {
    const d = Math.floor(e.year / 10) * 10
    const list = decades.get(d) || []
    const c = sideOf(e) === 'center'
    let seg = list[list.length - 1]
    if (!seg || seg.center !== c || (c && seg.year !== e.year)) list.push((seg = { center: c, year: e.year, paternal: [], maternal: [], events: [] }))
    seg.events.push(e)
    if (!c) seg[e.side === 'paternal' ? 'paternal' : 'maternal'].push(e)
    decades.set(d, list)
  }
  const first = all.length ? Math.floor(all[0].year / 10) * 10 : 0
  const last = all.length ? Math.floor(all[all.length - 1].year / 10) * 10 : 0
  const rail: { decade: number; count: number }[] = []
  for (let d = last; d >= first; d -= 10) rail.push({ decade: d, count: decades.get(d)?.reduce((n, sg) => n + sg.events.length, 0) || 0 })
  const maxRail = Math.max(1, ...rail.map((r) => r.count))
  const inWar = (y: number) => WARS.some((w) => y >= Math.floor(w.from) && y <= Math.floor(w.to))
  const shown = kind ? KIND_PLURAL[kind].toLowerCase() : 'events'
  const kindPlural = (k: string) => (KIND_PLURAL[k])
  const eras = ERAS
  const whose = side === 'paternal' ? `on the ${names.paternal}` : side === 'maternal' ? `on the ${names.maternal}` : side === 'self' ? `in ${names.self}’s own life` : 'on both sides'

  // `o` is the event's place in its segment, so a single column (phones) can restore strict date order.
  // Cards travel to the client renderer as compact data (see cards.tsx); the markup is unchanged.
  const seen = new Set<number>()
  const card = (e: TimelineEvent, o: number): CardData => {
    const c: CardData = { y: e.year, w: formatDate(e), t: e.title, s: e.side, k: e.kind, o }
    if (e.date) c.dt = e.date
    if (known.has(e.slug)) c.h = eventHref(e, known)
    if (e.text) c.x = e.text
    if (e.approx) c.a = 1
    if (!seen.has(e.year)) c.f = 1
    if (e.side === 'both' && e.kind === 'marriage' && e.year === meet) c.m = 1
    seen.add(e.year)
    return c
  }

  return (
    <div className={`timeline-page${solo ? ' solo' : ''}`}>
      <header className="article-head tl-head">
        <p className="eyebrow">{all.length ? `${all.length} dated events, ${all[0].year} to ${all[all.length - 1].year}` : 'Dated events'}</p>
        <h1 className="page-title">{'Timeline'}</h1>
        <p className="map-intro">
          {`Two family stories, told side by side: ${names.paternalGroup.replace(/^The /, 'the ')} on the left, ${names.maternalGroup.replace(/^The /, 'the ')} on the right. They meet in ${meet === Infinity ? names.self : meet}.`}
        </p>
      </header>
      {!all.length ? (
        <p className="empty">{'The timeline has not been compiled yet.'}</p>
      ) : (
        <>
          {groups.length ? (
            <section className="tl-section tl-lives" aria-labelledby="lives-h">
              <div className="section-head">
                <h2 id="lives-h">{'Lifelines'}</h2>
                <Link href="/people">{'The register of people'}</Link>
                <p className="section-note">{<>{groups.reduce((n, g) => n + g.lives.length, 0)} people whose years are known</>}</p>
              </div>
              <Lifelines groups={lives} events={all} today={today} />
              <LifelinesNarrow groups={lives} today={today} />
            </section>
          ) : null}

          <section className="tl-section tl-events" aria-labelledby="events-h">
            <div className="section-head">
              <h2 id="events-h">{'Events'}</h2>
              <Link href="/documents">{'The records behind them'}</Link>
              <p className="section-note">
                {<>{events.length} {events.length === 1 ? shown.replace(/s$/, '') : shown} {whose}</>}
              </p>
            </div>
            <nav className="tl-filters" aria-label={'Filter events'}>
              <div className="tl-filter-row">
                <span className="label">{'Side'}</span>
                <div className="tl-chips">
                  {SIDES.map((f) => {
                    const n = sideCount(f.key)
                    return (
                      <Link key={f.key} href={href(f.key, kind)} scroll={false} className={`chip side-${f.key || 'all'}${f.key === side ? ' on' : ''}`} aria-current={f.key === side ? 'true' : undefined}>
                        {f.key ? <i className="chip-dot" /> : null}
                        {f.label}
                        <span className="chip-n">{n}</span>
                      </Link>
                    )
                  })}
                </div>
              </div>
              <div className="tl-filter-row">
                <span className="label">{'Kind'}</span>
                <div className="tl-chips">
                  <Link href={href(side, '')} scroll={false} className={`chip${!kind ? ' on' : ''}`} aria-current={!kind ? 'true' : undefined}>
                    {'All kinds'}<span className="chip-n">{kindCount('')}</span>
                  </Link>
                  {KINDS.map((k) => {
                    const n = kindCount(k)
                    return n ? (
                      <Link key={k} href={href(side, k)} scroll={false} className={`chip${k === kind ? ' on' : ''}`} aria-current={k === kind ? 'true' : undefined}>
                        <KindGlyph kind={k} />
                        {kindPlural(k)}
                        <span className="chip-n">{n}</span>
                      </Link>
                    ) : (
                      <span key={k} className="chip off">
                        <KindGlyph kind={k} />
                        {kindPlural(k)}
                        <span className="chip-n">0</span>
                      </span>
                    )
                  })}
                </div>
              </div>
            </nav>

            {!solo ? (
              <div className="tl-colheads" aria-hidden="true">
                <span className="side-paternal">{`The ${names.paternal}`}</span>
                <span className="side-self">{`${names.self}, and both`}</span>
                <span className="side-maternal">{`The ${names.maternal}`}</span>
              </div>
            ) : null}

            <div className="tl-body">
              <div className="tl-spine">
                {!events.length ? <p className="empty">{'Nothing of this kind on this side yet.'}</p> : null}
                {[...decades.entries()].map(([d, segs]) => (
                  <section key={d} id={`d${d}`} className={`tl-decade ${d + 9 < meet ? 'split' : d >= meet ? 'joined' : 'meeting'}`} aria-label={`${d}s`}>
                    {/* Read newest first, a period of history is met at its end. */}
                    {eras.filter((era) => Math.floor(era.to / 10) * 10 === d).map((era) => (
                      <div key={era.from} className="tl-era">
                        <p className="tl-era-years">
                          {<>{era.from} to {era.to}</>}
                        </p>
                        <p className="tl-era-title">{era.title}</p>
                        {era.note ? <p className="tl-era-note">{era.note}</p> : null}
                      </div>
                    ))}
                    <h2 className="tl-decade-mark">
                      <span>{<>{d}s</>}</span>
                    </h2>
                    {segs.map((sg, si) =>
                      sg.center ? (
                        <div key={`c${si}`} className={`tl-seg center ${sg.year < meet ? 'split' : 'joined'}${sg.year === meet ? ' meet' : ''}${inWar(sg.year) ? ' war' : ''}`}>
                          {sg.year === meet && !solo ? (
                            <svg className="tl-merge" viewBox="0 0 60 44" aria-hidden="true">
                              <path className="p" d="M23 0 C23 24 30 20 30 44" />
                              <path className="m" d="M37 0 C37 24 30 20 30 44" />
                            </svg>
                          ) : null}
                          <ol className="tl-col center">
                            <Cards cards={sg.events.map((e, i) => card(e, i))} />
                          </ol>
                        </div>
                      ) : (
                        <div key={`p${si}`} className={`tl-seg pair ${sg.year < meet ? 'split' : 'joined'}${sg.events.some((e) => inWar(e.year)) ? ' war' : ''}`}>
                          <ol className="tl-col paternal">
                            <Cards cards={sg.paternal.map((e) => card(e, sg.events.indexOf(e)))} />
                          </ol>
                          <ol className="tl-col maternal">
                            <Cards cards={sg.maternal.map((e) => card(e, sg.events.indexOf(e)))} />
                          </ol>
                        </div>
                      ),
                    )}
                  </section>
                ))}
              </div>
              <DecadeRail decades={rail.map((r) => ({ ...r, w: Math.round(Math.sqrt(r.count / maxRail) * 100) }))} />
            </div>
          </section>
        </>
      )}
    </div>
  )}
