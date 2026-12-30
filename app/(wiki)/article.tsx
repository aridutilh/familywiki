import Link from 'next/link'
import { allArticles, digest, render, type Article } from '@/lib/content'
import { loadMedia, loadPlaces, type Place } from '@/lib/data'
import { linkPlaces, loadOutlines } from '@/lib/outlines'
import { family, sideNames } from '@/lib/family'
import { lineTo, loadTree, peopleOn, type TreeData, type TreePerson } from '@/lib/tree'
import { countWords, initials, parseLife, parseSpan, roman, splitSections, type Part } from './article-facts'
import { Chips, coords, LifeBar, Lineage, LivesChart, PlaceChips } from './article-head'
import { ArticleRail, PrintButton, SectionsBar, type RailItem } from './article-rail'
import { Thumb } from './doc-thumb'
import { NoteCards } from './note-cards'
import { TreeChart } from './tree-chart'

const sides = (): Record<string, string> => sideNames()
const KIND: Record<string, string> = { person: 'Person', family: 'Family line', place: 'Place', topic: 'Topic', meta: 'About the wiki' }
/** A woman's page, read from her relation to the root person. */
const FEMALE = /\b(mother|daughter|sister|wife|aunt|niece|grandmother)\b/i
const tone = (s: string) => (s === 'paternal' || s === 'maternal' || s === 'self' ? s : 'both')
const fmt = (n: number) => n.toLocaleString('en-US')
const isSources = (p: Part) => /^sources$/i.test(p.title.trim())
const isQuestions = (p: Part) => /^open questions$/i.test(p.title.trim())

type Known = Map<string, Article>

/** Articles about people and families that this text links to, most often first. */
function peopleIn(article: Article, known: Known): string[] {
  const counts = new Map<string, number>()
  const main = article.body.split(/^## Sources\s*$/m)[0]
  for (const m of main.matchAll(/\[\[([a-z0-9-]+)[\]|]/g)) {
    const a = known.get(m[1])
    if (!a || a.slug === article.slug || (a.kind !== 'person' && a.kind !== 'family')) continue
    counts.set(a.slug, (counts.get(a.slug) || 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s)
}

/** The two names of a couple page, from its title: "Jean and Louise Lafont" -> Jean Lafont, Louise Lafont. */
function coupleNames(title: string): [string, string] | null {
  if (/^the\s/i.test(title)) return null
  const m = title.split(',')[0].match(/^(.+?)\s+and\s+(.+)$/)
  if (!m) return null
  let [a, b] = [m[1].trim(), m[2].trim()]
  if (!a.includes(' ') && b.includes(' ')) a = `${a} ${b.split(' ').pop()}`
  return [a, b]
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="facts-row">
      <dt className="label">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/* ---------------- The head ---------------- */

function RecordHead({ article, known, tree, places, words, notes, docs }: { article: Article; known: Known; tree: TreeData | null; places: Place[]; words: number; notes: number; docs: number }) {
  const kind = article.kind
  const side = tone(article.side)
  const here = tree ? peopleOn(tree, article.slug) : []
  // The line to the root person runs from the earliest person on this page who is their ancestor.
  const lines = tree && article.side !== 'self' ? here.map((id) => ({ id, line: lineTo(tree, id) })).filter((l) => l.line && l.line.length > 1) : []
  const best = lines.sort((a, b) => (b.line?.length || 0) - (a.line?.length || 0))[0]
  let chain: string[] = []
  if (tree && best) {
    // lineTo returns people; walk the keys the same way so links and genders can be read.
    const keys: string[] = []
    let at: string | undefined = best.id
    const down = (id: string): string | undefined => Object.keys(tree.people).find((k) => tree.people[k].father === id || tree.people[k].mother === id)
    while (at && keys.length <= Object.keys(tree.people).length) {
      keys.push(at)
      if (at === tree.root) break
      at = down(at)
    }
    if (keys[keys.length - 1] === tree.root) chain = keys
  }
  const minutes = Math.max(1, Math.round(words / 230))
  const sideLabel = sides()[article.side] || ''
  const eyebrow = [KIND[kind] || '', sideLabel].filter(Boolean)
  const life = kind === 'person' ? parseLife(article.born, article.died, article.living) : null
  const couple = kind === 'family' ? coupleNames(article.title) : null
  const featured = places.filter((p) => p.slugs.includes(article.slug)).sort((a, b) => b.weight - a.weight || a.slugs.indexOf(article.slug) - b.slugs.indexOf(article.slug))
  const mainPlace = kind === 'place' ? featured.find((p) => article.title.toLowerCase().startsWith(p.name.toLowerCase())) || featured[0] : undefined
  const cast = kind === 'person' ? [] : peopleIn(article, known).filter((s) => !article.parents.includes(s) && !article.children.includes(s)).slice(0, 10)
  const otherPlaces = featured.filter((p) => p !== mainPlace)
  const family = kind === 'family' && tree ? here.map((id) => ({ id, person: tree.people[id], span: parseSpan(tree.people[id].life), depth: lineTo(tree, id)?.length ?? 0 })) : []
  if (kind === 'family' && tree) {
    tree.relatives.forEach((r, i) => {
      if (r.slug === article.slug && r.life && !/\band\b/.test(r.life) && parseSpan(r.life)?.from) family.push({ id: `rel${i}`, person: { name: r.name, life: r.life } as TreePerson, span: parseSpan(r.life), depth: 0 })
    })
  }

  return (
    <header className={`record record-${kind} tone-${side}`}>
      {/* Kicker, title, standfirst, byline: the head every page shares. */}
      <div className="record-top">
        <p className="kicker">{eyebrow.join(' · ')}</p>
        <h1 className="record-name">{article.title}</h1>
        {article.relation ? <p className="dek">{article.relation}</p> : null}
        <p className="by">
          {[`${fmt(words)} ${'words'}`, `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ${'to read'}`, notes ? `${notes} ${notes === 1 ? 'source' : 'sources'}` : '', docs ? (`${docs} original ${docs === 1 ? 'document' : 'documents'}`) : '']
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>

      {life ? <LifeBar life={life} side={side} female={FEMALE.test(article.relation)} /> : null}
      {kind === 'family' && family.length > 1 ? <LivesChart rows={family} side={side} /> : null}
      {mainPlace ? (
        <div className="gazetteer">
          <span className="gz-coords">{coords(mainPlace.lat, mainPlace.lon)}</span>
          <span className="gz-note">
            {[mainPlace.country, mainPlace.years].filter(Boolean).join(' · ')}
            {mainPlace.note ? <span className="gz-line">{mainPlace.note}</span> : null}
          </span>
        </div>
      ) : null}

      <dl className="facts">
        {life?.birth || article.born ? (
          <Row label="Born">
            <span className="facts-when">{life?.birth?.when || article.born}</span>
            {life?.birth?.place ? <span className="facts-where">{life.birth.place}</span> : null}
          </Row>
        ) : null}
        {kind === 'person' && (life?.death || article.died) ? (
          <Row label="Died">
            <span className="facts-when">{life?.death?.when || article.died}</span>
            {life?.death?.place ? <span className="facts-where">{life.death.place}</span> : null}
          </Row>
        ) : kind === 'person' && life?.living ? (
          <Row label="Living">
            <span className="facts-when">{life.age !== null ? `${'Aged'} ${life.age}${'Aged' === 'Aged' ? '' : ' ans'}` : 'Yes'}</span>
          </Row>
        ) : null}
        {article.parents.length ? <Row label={kind === 'person' ? (article.parents.length > 1 || known.get(article.parents[0])?.kind === 'family' ? 'Parents' : 'Parent') : 'Generation before'}>{<Chips slugs={article.parents} known={known} />}</Row> : null}
        {article.spouses.length ? <Row label={article.spouses.length > 1 ? 'Spouses' : 'Spouse'}>{<Chips slugs={article.spouses} known={known} />}</Row> : null}
        {article.children.length ? <Row label={kind === 'person' ? 'Children' : 'Generation after'}>{<Chips slugs={article.children} known={known} />}</Row> : null}
        {cast.length ? <Row label="People">{<Chips slugs={cast} known={known} />}</Row> : null}
        {otherPlaces.length ? <Row label={kind === 'place' ? 'Nearby on the map' : 'Places'}>{<PlaceChips places={otherPlaces} max={kind === 'place' ? 12 : 7} />}</Row> : null}
      </dl>

      {tree && chain.length > 1 ? <Lineage tree={tree} chain={chain} current={article.slug} known={known} /> : null}

    </header>
  )
}

/* ---------------- Body parts ---------------- */

function SectionBody({ part, n }: { part: Part; n: number }) {
  return (
    <section className="art-section" aria-labelledby={part.id}>
      <h2 id={part.id}>
        <span className="sec-n" aria-hidden="true">
          {roman(n)}
        </span>
        <span className="sec-t" dangerouslySetInnerHTML={{ __html: part.heading }} />
      </h2>
      <div dangerouslySetInnerHTML={{ __html: part.html }} />
    </section>
  )
}

function Extra({ id, kicker, title, note, children, className = '' }: { id: string; kicker: string; title: string; note?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`extra ${className}`} id={id} aria-labelledby={`${id}-h`}>
      <div className="extra-head">
        <p className="label">{kicker}</p>
        <h2 id={`${id}-h`}>{title}</h2>
        {note ? <p className="extra-note">{note}</p> : null}
      </div>
      {children}
    </section>
  )
}

/* ---------------- Pages ---------------- */

export function ArticleView({ article }: { article: Article }) {
  if (article.kind === 'meta') return <MetaView article={article} />
  const everything = allArticles()
  const known: Known = new Map(everything.map((a) => [a.slug, a]))
  const titles = new Map(everything.map((a) => [a.slug, a.title]))
  const mentions = everything
    .filter((a) => a.slug !== article.slug && a.slug !== 'index' && a.kind !== 'meta' && new RegExp(`\\[\\[${article.slug}[\\]|]`).test(a.body))
    .sort((a, b) => a.title.localeCompare(b.title))
  const documents = loadMedia().filter((m) => m.slugs.includes(article.slug))
  const tree = loadTree()
  const here = tree && article.side !== 'self' ? peopleOn(tree, article.slug) : []
  const chartRoot = tree ? here.find((id) => tree.people[id].father || tree.people[id].mother) : undefined
  const chartSide = article.side === 'maternal' ? 'maternal' : 'paternal'
  const places = loadPlaces()
  const { html: raw } = render(article, titles)
  const linked = placesLinked(article.slug, raw, places)
  const html = linked
  const { intro, parts } = splitSections(html)
  const sources = parts.find(isSources)
  const questions = parts.find(isQuestions)
  const body = parts.filter((p) => p !== sources && p !== questions)
  const notes = (sources?.html.match(/<li id="fn-\d+">/g) || []).length
  const asked = (questions?.html.match(/<li>/g) || []).length
  const words = countWords(article.body)

  const up = article.parents.filter((s) => known.has(s))
  const down = article.children.filter((s) => known.has(s))

  const railSections: RailItem[] = body.map((p, i) => ({ id: p.id, text: p.title, n: roman(i + 1) }))
  const extras: RailItem[] = [
    ...(questions ? [{ id: 'open-questions', text: 'Open questions', count: asked }] : []),
    ...(documents.length ? [{ id: 'documents', text: 'Original documents', count: documents.length }] : []),
    ...(chartRoot ? [{ id: 'ancestors', text: 'Ancestors on record' }] : []),
    ...(sources ? [{ id: 'sources', text: 'Sources', count: notes }] : []),
    ...(mentions.length ? [{ id: 'mentioned-in', text: 'Mentioned in', count: mentions.length }] : []),
  ]

  return (
    <div className={`art side-${article.side} tone-${tone(article.side)}`} id="top">
      <RecordHead article={article} known={known} tree={tree} places={places} words={words} notes={notes} docs={documents.length} />
      {railSections.length + extras.length > 2 ? <SectionsBar sections={railSections} extras={extras} /> : null}
      <div className="art-grid">
        <article className="art-main">

          <div className="prose" id="article-text">
            {intro ? <div className="article-intro" dangerouslySetInnerHTML={{ __html: intro }} /> : null}
            {body.map((p, i) => (p.id ? <SectionBody key={p.id} part={p} n={i + 1} /> : <div key={i} dangerouslySetInnerHTML={{ __html: p.html }} />))}
            <p className="end-mark" aria-hidden="true">
              <svg viewBox="0 0 60 12" width="60" height="12">
                <path d="M0 6 H22 M38 6 H60" />
                <path d="M30 1 L35 6 L30 11 L25 6 Z" />
              </svg>
            </p>
          </div>

          {questions ? (
            <section className="questions-panel" id="open-questions" aria-labelledby="open-questions-h">
              <div className="qp-mark" aria-hidden="true">
                ?
              </div>
              <div className="qp-body">
                <p className="label">{'Can you answer one of these?'}</p>
                <h2 id="open-questions-h">{'Open questions'}</h2>
                <p className="qp-lede">{'What the records leave open. A sentence from someone who remembers can settle any of them.'}</p>
                <div className="qp-list" dangerouslySetInnerHTML={{ __html: questions.html }} />
                <p className="qp-foot">
                  <Link href="/questions" className="qp-cta">
                    {'See all the questions for the family'}
                    <span aria-hidden="true"> →</span>
                  </Link>
                  <span>{'Answers go into the article, credited to whoever gave them.'}</span>
                </p>
              </div>
            </section>
          ) : null}

          {documents.length ? (
            <Extra id="documents" kicker={'In the archive'} title={'Original documents'} note={
                <>
                  {documents.length} {documents.length === 1 ? 'record' : 'records'} on this page.<span className="screen-only"> Open one to read it full size.</span>
                </>}>
              <div className="docs small extra-docs">
                {documents.map((item) => (
                  <Thumb key={item.file} item={item} />
                ))}
              </div>
            </Extra>
          ) : null}

          {chartRoot ? (
            <Extra id="ancestors" kicker={'From the family tree'} title={'Ancestors on record'} className={`side-${chartSide}`} note={'From this page back, one generation per column, as far as the family tree goes.'}>
              <div className="extra-chart">
                <TreeChart root={chartRoot} side={chartSide} />
              </div>
            </Extra>
          ) : null}

          {sources ? (
            <Extra id="sources" kicker="Notes" title="Sources" note={
                <>
                  {notes} numbered {notes === 1 ? 'note' : 'notes'}.<span className="screen-only"> Point at or tap a number in the text to read its source there.</span>
                </>}>
              <details className="sources-fold" id="sources-fold" suppressHydrationWarning>
                <summary>
                  {(
                    <span className="sf-open">Show all {notes} sources</span>
                  )}
                  <span className="sf-close">{'Hide the sources'}</span>
                </summary>
                <div className="sources-list" dangerouslySetInnerHTML={{ __html: sources.html }} />
              </details>
            </Extra>
          ) : null}

          {mentions.length ? (
            <Extra id="mentioned-in" kicker={'Links here'} title={'Mentioned in'} note={`${mentions.length} other ${mentions.length === 1 ? 'page names' : 'pages name'} ${article.title.split(':')[0]}.`}>
              <ul className="mention-cards">
                {mentions.map((a) => (
                  <li key={a.slug}>
                    <Link href={`/${a.slug}`} className={`mention tone-${tone(a.side)}`}>
                      <span className="label">{[KIND[a.kind], sides()[a.side]].filter(Boolean).map((x) => x).join(' · ')}</span>
                      <span className="mention-title">{a.title}</span>
                      {a.summary ? <span className="mention-summary">{a.summary}</span> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </Extra>
          ) : null}

          {up.length || down.length ? (
            <nav className="line-nav" aria-label={'In this family line'}>
              <div className="ln-col ln-up">
                {up.length ? (
                  <>
                    <p className="label">
                      <span aria-hidden="true">← </span>{'The generation before'}
                    </p>
                    {up.map((s) => (
                      <Link key={s} href={`/${s}`} className={`ln-link tone-${tone(known.get(s)!.side)}`}>
                        {known.get(s)!.title}
                      </Link>
                    ))}
                  </>
                ) : null}
              </div>
              <div className="ln-col ln-down">
                {down.length ? (
                  <>
                    <p className="label">
                      {'The generation after'}<span aria-hidden="true"> →</span>
                    </p>
                    {down.map((s) => (
                      <Link key={s} href={`/${s}`} className={`ln-link tone-${tone(known.get(s)!.side)}`}>
                        {known.get(s)!.title}
                      </Link>
                    ))}
                  </>
                ) : null}
              </div>
            </nav>
          ) : null}
        </article>

        {railSections.length + extras.length > 2 ? <ArticleRail sections={railSections} extras={extras} title={article.title.split(':')[0]} /> : null}
      </div>
      <NoteCards scope="article-text" fold="sources-fold" />
    </div>
  )}

const LINKED = new Map<string, string>()
/** An article's HTML with its places linked; kept in production, like the rendering itself. */
function placesLinked(slug: string, raw: string, places: Place[]): string {
  const make = () => linkPlaces(raw, places, loadOutlines(), new Map(places.map((p) => [p.id, p.note])))
  if (process.env.NODE_ENV !== 'production') return make()
  const key = [slug, digest(raw), places.length].join('\u0000')
  let out = LINKED.get(key)
  if (out === undefined) LINKED.set(key, (out = make()))
  return out
}

/** About and Questions: plain pages, set like a printed leaflet. Questions prints one relative per sheet. */
function MetaView({ article }: { article: Article }) {
  const titles = new Map(allArticles().map((a) => [a.slug, a.title]))
  const { html } = render(article, titles)
  const { intro, parts } = splitSections(html)
  const isAsk = article.slug === 'questions'
  const count = (html.match(/<li>/g) || []).length
  return (
    <div className={`art meta meta-${article.slug}`} id="top">
      <header className="meta-head">
        <p className="eyebrow">{isAsk ? 'For the family' : 'About the wiki'}</p>
        <h1 className="record-name">{article.title}</h1>
        {article.summary ? <p className="record-relation">{article.summary}</p> : null}
        {isAsk ? (
          <div className="meta-actions">
            <PrintButton label={'Print the questions'} />
            {(
              <span>
                {count} questions in {parts.length} sheets. Each sheet prints on its own page, with room to write the answers.
              </span>
            )}
          </div>
        ) : null}
        {isAsk ? (
          <p className="ask-print-sign" aria-hidden="true">
            <span>{'Answered by'}</span>
            <span>Date</span>
          </p>
        ) : null}
        {parts.length > 2 ? (
          <nav className="meta-toc" aria-label={'On this page'}>
            {parts.map((p, i) => (
              <a key={p.id} href={`#${p.id}`}>
                <span className="rail-n">{roman(i + 1)}</span>
                {p.title}
              </a>
            ))}
          </nav>
        ) : null}
      </header>
      <div className="prose meta-prose">
        {intro ? <div className="article-intro" dangerouslySetInnerHTML={{ __html: intro }} /> : null}
        {parts.map((p, i) =>
          isAsk ? (
            <section key={p.id || i} className="ask-sheet" aria-labelledby={p.id}>
              <p className="ask-print-head" aria-hidden="true">
                <span>{`Questions for the family · ${family().title}`}</span>
                {(
                  <span>
                    Sheet {roman(i + 1)} of {roman(parts.length)}
                  </span>
                )}
              </p>
              <h2 id={p.id}>
                <span className="sec-n" aria-hidden="true">
                  {roman(i + 1)}
                </span>
                <span className="sec-t" dangerouslySetInnerHTML={{ __html: p.heading }} />
              </h2>
              <div dangerouslySetInnerHTML={{ __html: p.html }} />
              <p className="ask-print-foot" aria-hidden="true">
                {'Answers go into the wiki, credited to you. Thank you.'}
              </p>
            </section>
          ) : (
            <SectionBody key={p.id || i} part={p} n={i + 1} />
          ),
        )}
      </div>
    </div>
  )
}
