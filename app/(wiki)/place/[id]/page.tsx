import { sideNames } from '@/lib/family'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { allArticles, render } from '@/lib/content'
import { formatDate, loadJourneys, loadMedia, loadPlaces, loadTimeline, type Place } from '@/lib/data'
import { glyphPath, journeyIds, loadOutlines, nameMatcher, nearby } from '@/lib/outlines'
import { loadTree } from '@/lib/tree'
import { PlaceGlyph } from '../../article-head'
import { Thumb } from '../../doc-thumb'
import { PlaceMap } from '../../place-map'

export const dynamic = 'force-dynamic'

/** The words for each side ("Lafont side"), from family.json. */
const SIDE = new Proxy({} as Record<string, string>, { get: (_o, k: string) => (sideNames() as Record<string, string>)[k] || sideNames().both })
const tone = (s: string) => (s === 'paternal' || s === 'maternal' ? s : 'self')

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  await requireUser()
  const { id } = await params
  return { title: loadPlaces().find((p) => p.id === id)?.name || 'Not found' }
}

/** The ways a place is written: its name and the short forms the articles use. */
const spellings = (p: Place) => [p.name, ...p.aliases]
const said = (text: string, p: Place) => spellings(p).some((n) => new RegExp(`(?<![\\p{L}-])${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}]|-\\p{L})`, 'u').test(text))

/**
 * The sentence of a paragraph that first names the place, found with the same matcher that links place names
 * (so aliases count, and guarded names count only after "in", "at" and the like). Cuts only between sentences
 * in the text, never after an initial or a title ("J.", "Mrs.", "St."), and never inside a tag.
 */
function fromSentence(html: string, p: Place, m: ReturnType<typeof nameMatcher>): string {
  const inner = html.replace(/^<p>/, '').replace(/<\/p>$/, '')
  const text = (s: string) => s.replace(/<[^>]+>/g, '')
  const starts = [0]
  let depth = 0
  const STOP = /<[^>]+>|(?<!(?:^|[\s(])(?:\p{Lu}|Mrs?|Mme|Mlle|Dr|St|Ste|Jr|Sr|Mt|Rev|Capt|Gen|Lt|Col|No|Fr))[.?!][\u201d\u2019"]?\s+(?=[\p{Lu}\u201c])/gu
  for (const x of inner.matchAll(STOP)) {
    if (x[0].startsWith('<')) depth += x[0].startsWith('</') ? -1 : x[0].endsWith('/>') ? 0 : 1
    else if (depth === 0) starts.push((x.index || 0) + x[0].length)
  }
  const plain = text(inner)
  let at = -1
  for (const x of plain.matchAll(m.re)) {
    const i = x.index || 0
    if (m.idFor(x[1], plain.slice(Math.max(0, i - 24), i)) === p.id) {
      at = i
      break
    }
  }
  if (at < 0) return html
  const hit = starts.filter((i) => text(inner.slice(0, i)).length <= at).pop() || 0
  const end = starts.find((i) => i > hit) ?? inner.length
  return `<p>${inner.slice(hit, end).trim()}</p>`
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="facts-row">
      <dt className="label">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  await requireUser()
  const { id } = await params
  const places = loadPlaces()
  const place = places.find((p) => p.id === id)
  if (!place) notFound()
  const outlines = loadOutlines()
  const outline = outlines[place.id]
  const notes = new Map(places.map((p) => [p.id, p.note]))
  const articles = allArticles()
  const titles = new Map(articles.map((a) => [a.slug, a.title]))
  const known = new Map(articles.map((a) => [a.slug, a]))
  const matcher = nameMatcher(places)
  const { idFor, re } = matcher

  // People: everyone in the tree whose life is set here, in the order of the tree (the root person outward).
  const tree = loadTree()
  const people = tree
    ? Object.entries(tree.people)
        .filter(([, p]) => p.life && said(p.life, place))
        .map(([key, p]) => ({ key, name: p.name, slug: p.slug }))
    : []

  // Told in: the pages the place file names. Only when it names none, the pages that mention the place.
  const named = place.slugs.filter((s) => known.has(s))
  const mentioning = articles.filter((a) => a.kind !== 'meta' && a.slug !== 'index' && !named.includes(a.slug) && said(a.body.split(/^## Sources\s*$/m)[0], place)).map((a) => a.slug)
  const toldIn = named.length ? named : mentioning

  // What the record says: the first sentence that names the place, one a page, from the pages it belongs to
  // and then the others that mention it.
  // Pages often tell the same fact in nearly the same words; such a passage is shown once, credited to every page.
  const passages: { slugs: string[]; html: string; words: Set<string> }[] = []
  const wordsOf = (html: string) => new Set(html.replace(/<[^>]+>/g, ' ').toLowerCase().match(/[a-zà-ÿ]{3,}/g) || [])
  const alike = (a: Set<string>, b: Set<string>) => {
    let n = 0
    for (const w of a) if (b.has(w)) n++
    return n / Math.min(a.size, b.size) >= 0.6
  }
  for (const slug of [...toldIn, ...mentioning.filter((s) => !toldIn.includes(s))]) {
    const a = known.get(slug)
    if (!a || passages.length >= 5) break
    const { html } = render(a, titles)
    const paras = (html.split(/<ol class="references">/)[0].match(/<p>[\s\S]*?<\/p>/g) || []).filter((p) => {
      const text = p.replace(/<[^>]+>/g, '')
      for (const m of text.matchAll(re)) if (idFor(m[1], text.slice(Math.max(0, (m.index || 0) - 24), m.index)) === place.id) return true
      return false
    })
    const p = paras[0]
    if (p) {
      const html = fromSentence(p.replace(/<sup class="ref[^"]*"[^>]*>[\s\S]*?<\/sup>/g, ''), place, matcher)
      const words = wordsOf(html)
      const same = passages.find((q) => alike(q.words, words))
      if (same) same.slugs.push(slug)
      else passages.push({ slugs: [slug], html, words })
    }
  }

  const events = loadTimeline()
    .filter((e) => said(`${e.title} ${e.text}`, place))
    .reverse()
  const journeys = journeyIds(loadJourneys()).filter((j) => (j.from === place.id || j.to === place.id) && places.some((p) => p.id === j.from) && places.some((p) => p.id === j.to))
  const documents = loadMedia().filter((m) => said(`${m.title} ${m.caption}`, place))
  const near = nearby(place, places)
  const byId = new Map(places.map((p) => [p.id, p]))
  const region = place.region && place.region !== place.name ? place.region : outline?.region && outline.region !== place.name ? outline.region : ''

  return (
    <div className={`art place-page side-${place.side} tone-${tone(place.side)}`} id="top">
      <PlaceMap place={place} outlines={outlines} places={places} />
      <header className={`record record-place ph-head tone-${tone(place.side)}`}>
        <div className="record-top ph-top">
          <p className="kicker ph-crumbs">
            <Link href="/places">{'Places'}</Link>
            <span aria-hidden="true"> › </span>
            <span>{place.country}</span>
            {region ? (
              <>
                <span aria-hidden="true"> › </span>
                <span>{region}</span>
              </>
            ) : null}
            <span className="ph-side"> · {SIDE[place.side] || ''}</span>
          </p>
          <div className="ph-title">
            <div>
              <h1 className="record-name">{place.name}</h1>
              {place.note ? <p className="record-relation ph-note">{place.note}</p> : null}
            </div>
          </div>
        </div>

        <div className="ph-card">
          {place.years ? (
            <div className="ph-years">
              <p className="label">{'In the record'}</p>
              <p className="ph-span">{place.years}</p>
            </div>
          ) : null}
          <dl className="facts ph-facts">
            {people.length ? (
              <Row label="People">
                <span className="rc-chips">
                  {people.map((p) =>
                    p.slug ? (
                      <Link key={p.key} href={`/${p.slug}`} className="rc-chip">
                        {p.name}
                      </Link>
                    ) : (
                      <span key={p.key} className="rc-chip rc-plain">
                        {p.name}
                      </span>
                    ),
                  )}
                </span>
              </Row>
            ) : null}
            {near.length ? (
              <Row label="Nearby">
                <span className="rc-chips">
                  {near.map((p) => (
                    <Link key={p.id} href={`/place/${p.id}`} className={`rc-chip rc-place tone-${tone(p.side)}`} title={p.note || undefined}>
                      <PlaceGlyph d={glyphPath(outlines[p.id], 16, 1)} />
                      {p.name}
                    </Link>
                  ))}
                </span>
              </Row>
            ) : null}
            {toldIn.length ? (
              <Row label="Told in">
                <span className="rc-chips">
                  {toldIn.map((s) => (
                    <Link key={s} href={`/${s}`} className="rc-chip">
                      {titles.get(s)?.split(':')[0]}
                    </Link>
                  ))}
                </span>
              </Row>
            ) : null}
          </dl>
        </div>
        <p className="ph-gmaps">
          <a href={`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lon}`} target="_blank" rel="noopener noreferrer nofollow">
            {'View on Google Maps'} ↗
          </a>
        </p>
      </header>

      <div className="ph-body">
        {passages.length ? (
          <section className="ph-sec" aria-labelledby="ph-says">
            <h2 className="label ph-h" id="ph-says">
              {'What the record says'}
            </h2>
            {passages.map((p, i) => (
              <div key={i} className="ph-passage">
                <div className="prose" dangerouslySetInnerHTML={{ __html: p.html }} />
                <p className="ph-from">
                  {'From '}
                  {p.slugs.map((slug, j) => (
                    <span key={slug}>
                      {j ? (j === p.slugs.length - 1 ? (' and ') : ', ') : ''}
                      <Link href={`/${slug}`}>{titles.get(slug)}</Link>
                    </span>
                  ))}
                </p>
              </div>
            ))}
          </section>
        ) : null}

        {journeys.length ? (
          <section className="ph-sec" aria-labelledby="ph-journeys">
            <h2 className="label ph-h" id="ph-journeys">
              {'Journeys'}
            </h2>
            <ul className="ph-events">
              {journeys.map((j) => (
                <li key={j.id}>
                  <span className="ph-when">{j.year || 'Year unknown'}</span>
                  <Link href={`/journey/${j.id}`}>
                    {<>{byId.get(j.from)?.name} to {byId.get(j.to)?.name}</>}
                    <small>{j.label}</small>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {events.length ? (
          <section className="ph-sec" aria-labelledby="ph-dated">
            <h2 className="label ph-h" id="ph-dated">
              {'Dated events'}
            </h2>
            <ul className="ph-events">
              {events.map((e, i) => (
                <li key={i}>
                  <span className="ph-when">{formatDate(e)}</span>
                  {e.slug ? <Link href={`/${e.slug}`}>{e.title}</Link> : <span>{e.title}</span>}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {documents.length ? (
          <section className="ph-sec" aria-labelledby="ph-docs">
            <h2 className="label ph-h" id="ph-docs">
              {'Records'}
            </h2>
            <div className="docs small extra-docs">
              {documents.map((item) => (
                <Thumb key={item.file} item={item} />
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  )
}
