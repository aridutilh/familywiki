import { requireUser } from '@/lib/auth'
import { sideNames } from '@/lib/family'
import { globeFrame } from '@/lib/globe'
import { family } from '@/lib/family'
import { loadJourneys, loadPlaces, type Place } from '@/lib/data'
import { loadGlobe } from '@/lib/globe'
import { glyphPath, journeyIds, loadOutlines, type Outline } from '@/lib/outlines'
import { Globe } from '../globe'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  await requireUser()
  return { title: 'Places' }
}

const tone = (side: string) => (side === 'paternal' || side === 'maternal' ? side : 'self')

function Shape({ o, size }: { o?: Outline; size: number }) {
  const d = glyphPath(o, 16, 1)
  return d ? (
    <svg className="pl-shape" viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
      <path d={d} />
    </svg>
  ) : (
    <span className="px-dot" aria-hidden="true" />
  )
}

function Key() {
  const n = sideNames()
  return (
    <div className="plate-key">
      <span className="pk side-paternal">
        <i /> {n.paternal}
      </span>
      <span className="pk side-maternal">
        <i /> {n.maternal}
      </span>
      <span className="pk side-self">
        <i /> {`${n.self}, or both sides`}
      </span>
    </div>
  )
}

/**
 * The Places page: the globe across the top, then the crossings in order and every place, grouped by the region
 * it is in, each with its outline. Everything links to its own page.
 */
export default async function Places() {
  await requireUser()
  const places = loadPlaces()
  const outlines = loadOutlines()
  const globe = loadGlobe()
  const byId = new Map(places.map((p) => [p.id, p]))
  const journeys = journeyIds(loadJourneys())
    .filter((j) => byId.has(j.from) && byId.has(j.to))
    .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999))

  // Regions, the busiest first; inside each, the home places first, then by name.
  const groups = new Map<string, { country: string; region: string; list: Place[] }>()
  for (const p of places) {
    const region = p.region || outlines[p.id]?.region || p.country
    const key = `${p.country}|${region}`
    if (!groups.has(key)) groups.set(key, { country: p.country, region, list: [] })
    groups.get(key)!.list.push(p)
  }
  // Regions with only a place or two are gathered by country, and the thinnest countries into one last group.
  const big = [...groups.values()].filter((g) => g.list.length >= 3)
  const small = new Map<string, Place[]>()
  for (const g of groups.values()) if (g.list.length < 3) small.set(g.country, [...(small.get(g.country) || []), ...g.list])
  const rest: Place[] = []
  for (const [country, list] of small) {
    if (list.length >= 3) big.push({ country, region: big.some((g) => g.country === country) ? `Elsewhere in ${country}` : country, list })
    else rest.push(...list)
  }
  if (rest.length) big.push({ country: '', region: 'Elsewhere', list: rest })
  const regions = big
    .map((g) => ({ ...g, list: g.list.sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name)) }))
    .sort((a, b) => (a.region === 'Elsewhere' ? 1 : 0) - (b.region === 'Elsewhere' ? 1 : 0) || b.list.reduce((s, p) => s + p.weight, 0) - a.list.reduce((s, p) => s + p.weight, 0))
  const countries = new Set(places.map((p) => p.country)).size
  const frame = globeFrame(places, family().globe)

  return (
    <div className="places-page px">
      <section className="globe-hero" aria-labelledby="globe-h">
        <Globe
          view="band"
          still
          start={{ lon: frame.lon, lat: frame.lat }}
          zoom={frame.zoom}
          land={globe.land}
          lakes={globe.lakes}
            borders={globe.borders}
            regions={globe.regions}
            rivers={globe.rivers}
          places={places.map((p) => ({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, side: p.side, weight: p.weight, note: p.note }))}
          journeys={journeys.map((j) => {
            const a = byId.get(j.from)!
            const b = byId.get(j.to)!
            return { id: j.id, from: [a.lat, a.lon] as [number, number], to: [b.lat, b.lon] as [number, number], side: j.side, year: j.year, title: `${a.name} to ${b.name}`, label: j.label }
          })}
        />
        <div className="gh-title">
          <p className="eyebrow">{`${places.length} places · ${journeys.length} crossings`}</p>
          <h1 className="page-title" id="globe-h">
            {'Places'}
          </h1>
        </div>
        <div className="gh-text">
          <p className="map-intro">
            {'Where the family lived, and the crossings between. Drag the globe to turn it, and select a place or a line to read its story.'}
          </p>
          <Key />
        </div>
      </section>

      {journeys.length ? (
        <section className="px-section" aria-labelledby="px-crossings">
          <header className="px-head">
            <h2 id="px-crossings">{'The crossings'}</h2>
            <p>{`${journeys.length} journeys, in the order they were made.`}</p>
          </header>
          <ol className="px-journeys">
            {journeys.map((j) => {
              const a = byId.get(j.from)!
              const b = byId.get(j.to)!
              return (
                <li key={j.id} className={`tone-${tone(j.side)}`}>
                  <a href={`/journey/${encodeURI(j.id)}`}>
                    <span className="px-year">{j.year || '—'}</span>
                    <span className="px-route">
                      <span className={`px-end tone-${tone(a.side)}`}>
                        <Shape o={outlines[a.id]} size={14} />
                        {a.name}
                      </span>
                      <span className="px-arrow" aria-hidden="true">
                        →
                      </span>
                      <span className={`px-end tone-${tone(b.side)}`}>
                        <Shape o={outlines[b.id]} size={14} />
                        {b.name}
                      </span>
                    </span>
                    <span className="px-label">{j.label}</span>
                  </a>
                </li>
              )
            })}
          </ol>
        </section>
      ) : null}

      <section className="px-section" aria-labelledby="px-every">
        <header className="px-head">
          <h2 id="px-every">{'Every place'}</h2>
          <p>{`${places.length} places in ${regions.length} regions of ${countries} countries, the home places first.`}</p>
        </header>
        {regions.map((g) => (
          <div key={`${g.country}|${g.region}`} className="px-region">
            <h3 className="px-region-name">
              {g.region}
              {g.country && g.region !== g.country && !g.region.endsWith(g.country) ? <span>{g.country}</span> : null}
              <em>{g.list.length}</em>
            </h3>
            <ul className="px-places">
              {g.list.map((p) => (
                <li key={p.id} className={`tone-${tone(p.side)} w${p.weight}`}>
                  <a href={`/place/${encodeURI(p.id)}`}>
                    <Shape o={outlines[p.id]} size={p.weight === 3 ? 44 : 28} />
                    <span className="px-name">{p.name}</span>
                    {p.years ? <span className="px-years">{p.years}</span> : null}
                    {p.weight === 3 && p.note ? <span className="px-note">{p.note}</span> : null}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    </div>
  )
}
