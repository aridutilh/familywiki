import { sideNames } from '@/lib/family'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { allArticles, render } from '@/lib/content'
import { loadJourneys, loadMedia, loadPlaces, type Place } from '@/lib/data'
import { globeFrame, loadGlobe } from '@/lib/globe'
import { glyphPath, journeyIds, km, linkPlaces, loadOutlines } from '@/lib/outlines'
import { PlaceGlyph } from '../../article-head'
import { Thumb } from '../../doc-thumb'
import { Globe } from '../../globe'

export const dynamic = 'force-dynamic'

/** The words for each side ("Lafont side"), from family.json. */
const SIDE = new Proxy({} as Record<string, string>, { get: (_o, k: string) => (sideNames() as Record<string, string>)[k] || sideNames().both })
const tone = (s: string) => (s === 'paternal' || s === 'maternal' ? s : 'self')

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  await requireUser()
  const { id } = await params
  const j = journeyIds(loadJourneys()).find((x) => x.id === id)
  const byId = new Map(loadPlaces().map((p) => [p.id, p.name]))
  return { title: j ? (`${byId.get(j.from)} to ${byId.get(j.to)}`) : 'Not found' }
}

const mentions = (text: string, p: Place) => new RegExp(`(?<![\\p{L}-])${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}]|-\\p{L})`, 'u').test(text)

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireUser()
  const { id } = await params
  const places = loadPlaces()
  const byId = new Map(places.map((p) => [p.id, p]))
  // Only crossings whose two ends are on record get a page, and only they appear in the pager.
  const all = journeyIds(loadJourneys())
    .filter((x) => byId.has(x.from) && byId.has(x.to))
    .sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999))
  const j = all.find((x) => x.id === id)
  if (!j) notFound()
  const from = byId.get(j.from)
  const to = byId.get(j.to)
  if (!from || !to) notFound()
  const outlines = loadOutlines()
  const notes = new Map(places.map((p) => [p.id, p.note]))
  const articles = allArticles()
  const titles = new Map(articles.map((a) => [a.slug, a.title]))
  const article = j.slug ? articles.find((a) => a.slug === j.slug) : undefined

  // What the record says: the paragraphs of the page that tell this crossing and name both ends of it, or
  // failing that, the ones that name where it ended.
  let passages: string[] = []
  if (article) {
    const paras = (render(article, titles).html.split(/<ol class="references">/)[0].match(/<p>[\s\S]*?<\/p>/g) || []).map((p) => p.replace(/<sup class="ref[^"]*"[^>]*>[\s\S]*?<\/sup>/g, ''))
    const text = (p: string) => p.replace(/<[^>]+>/g, '')
    const year = j.year ? String(j.year) : ''
    passages = paras.filter((p) => mentions(text(p), from) && mentions(text(p), to))
    if (!passages.length) passages = paras.filter((p) => mentions(text(p), to) && (!year || text(p).includes(year)))
    if (!passages.length) passages = paras.filter((p) => mentions(text(p), to))
    passages = passages.slice(0, 3).map((p) => linkPlaces(p, places, outlines, notes))
  }
  const docs = loadMedia().filter((m) => (j.slug ? m.slugs.includes(j.slug) : false) && (!j.year || Math.abs(m.year - j.year) <= 1) && /manifest|passenger|ship|list/i.test(`${m.kind} ${m.title}`))
  const i = all.indexOf(j)
  const prev = all[i - 1]
  const next = all[i + 1]
  const globe = loadGlobe()
  // The middle of the route on the sphere (so a crossing of the date line turns the right way), raised a little.
  const c = globeFrame([from, to])
  const mid = { lon: c.lon, lat: Math.max(-60, Math.min(60, c.lat + 6)) }
  const name = (x: typeof j) => (`${byId.get(x.from)?.name} to ${byId.get(x.to)?.name}`)
  const distance = Math.round(km(from, to) / 10) * 10

  return (
    <div className={`art journey-page side-${j.side} tone-${tone(j.side)}`} id="top">
      <div className="jp-grid">
        <header className={`record jp-head tone-${tone(j.side)}`}>
          <p className="kicker ph-crumbs">
            <Link href="/places">{'Places'}</Link>
            <span aria-hidden="true"> › </span>
            <span>{'Crossings'}</span>
            <span className="ph-side"> · {SIDE[j.side] || ''}</span>
          </p>
          <h1 className="record-name">
            {from.name} <span className="jp-to">{'to'}</span> {to.name}
          </h1>
          <p className="record-relation ph-note">{j.label}</p>
          <div className="ph-card">
            <div className="jp-ends">
              {[from, to].flatMap((p, k) => [
                ...(k ? [<span key="arrow" className="jp-arrow" aria-hidden="true">→</span>] : []),
                <Link key={p.id} href={`/place/${p.id}`} className={`jp-end tone-${tone(p.side)}`}>
                  <span className="label">{k ? 'To' : 'From'}</span>
                  <span className="jp-end-name">
                    <PlaceGlyph d={glyphPath(outlines[p.id], 16, 1)} size={18} />
                    {p.name}
                  </span>
                  <span className="jp-end-where">{[outlines[p.id]?.region !== p.name ? outlines[p.id]?.region : '', p.country].filter(Boolean).join(', ')}</span>
                </Link>,
              ])}
            </div>
            <dl className="facts ph-facts">
              <div className="facts-row">
                <dt className="label">{'Year'}</dt>
                <dd>{j.year || 'Not yet known'}</dd>
              </div>
              <div className="facts-row">
                <dt className="label">Distance</dt>
                <dd>{<>About {distance.toLocaleString('en-US')} km as the crow flies</>}</dd>
              </div>
              {article ? (
                <div className="facts-row">
                  <dt className="label">{'Told in'}</dt>
                  <dd>
                    <span className="rc-chips">
                      <Link href={`/${article.slug}`} className="rc-chip">
                        {article.title.split(':')[0]}
                      </Link>
                    </span>
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>
        </header>
        <div className="jp-globe">
          <Globe
            land={globe.land}
            lakes={globe.lakes}
            borders={globe.borders}
            regions={globe.regions}
            rivers={globe.rivers}
            still
            start={mid}
            focus={j.id}
            places={[from, to].map((p) => ({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, side: p.side, weight: 3, note: p.note }))}
            view="side"
            journeys={[{ id: j.id, from: [from.lat, from.lon] as [number, number], to: [to.lat, to.lon] as [number, number], side: j.side, year: j.year, title: name(j), label: j.label }]}
          />
        </div>
      </div>

      <div className="ph-body">
        {passages.length ? (
          <section className="ph-sec" aria-labelledby="jp-says">
            <h2 className="label ph-h" id="jp-says">
              {'What the record says'}
            </h2>
            {passages.map((html, k) => (
              <div key={k} className="ph-passage">
                <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
              </div>
            ))}
            {article ? (
              <p className="ph-from">
                {'From '}<Link href={`/${article.slug}`}>{article.title}</Link>
              </p>
            ) : null}
          </section>
        ) : null}
        {docs.length ? (
          <section className="ph-sec" aria-labelledby="jp-docs">
            <h2 className="label ph-h" id="jp-docs">
              {'Records'}
            </h2>
            <div className="docs small extra-docs">
              {docs.map((item) => (
                <Thumb key={item.file} item={item} />
              ))}
            </div>
          </section>
        ) : null}
        <nav className="jp-pager" aria-label={'Other crossings'}>
          {prev ? (
            <Link href={`/journey/${prev.id}`} className="jp-prev">
              <span className="label">{<>← Earlier crossing{prev.year ? ` · ${prev.year}` : ''}</>}</span>
              <span>{name(prev)}</span>
            </Link>
          ) : (
            <span />
          )}
          {next ? (
            <Link href={`/journey/${next.id}`} className="jp-next">
              <span className="label">{<>{next.year ? `Later crossing · ${next.year}` : 'Year unknown'} →</>}</span>
              <span>{name(next)}</span>
            </Link>
          ) : null}
        </nav>
      </div>
    </div>
  )
}
