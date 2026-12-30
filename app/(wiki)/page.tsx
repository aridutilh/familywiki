import Link from 'next/link'
import { documentParts } from '@/lib/export'
import { eventHref } from '@/lib/event-link'
import { requireUser } from '@/lib/auth'
import { allArticles, getArticle, render, type Article } from '@/lib/content'
import { formatDate, loadMedia, loadPlaces, loadTimeline } from '@/lib/data'
import { layout, lifeDates, loadTree, type Placed } from '@/lib/tree'
import { years } from './layout'
import { DocumentStrip } from './document-strip'
import { ArtifactReel } from './artifact-reel'
import { family, rootFirstName, sideNames } from '@/lib/family'
import type { Place } from '@/lib/data'
import { FanChart } from './fan-chart'

export const dynamic = 'force-dynamic'

const rank = (kind: string) => ({ person: 0, family: 1, place: 2, topic: 3 })[kind] ?? 4
const born = (a: Article) => Number(a.born.match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1]) || 0
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const KIND: Record<string, string> = { family: 'Family line', place: 'Place', topic: 'Topic' }
/** One line of the index: a name, what it is, and its years, set like an entry in a register. */
const REGISTER_SHOWN = 8

function Entry({ a }: { a: Article }) {
  const note = a.kind === 'person' ? a.relation.replace(/\s*\(.*\)$/, '') : KIND[a.kind] || ''
  const summary = a.summary
  return (
    <li>
      <Link href={`/${a.slug}`} title={summary}>
        <span className="entry-name">{a.title}</span>
        <span className="entry-dots" aria-hidden="true" />
        <span className="entry-note">{[note, years(a)].filter(Boolean).join(', ')}</span>
      </Link>
    </li>
  )
}

function Glyph({ name }: { name: string }) {
  const common = { width: 44, height: 44, viewBox: '0 0 44 44', 'aria-hidden': true, className: 'glyph' } as const
  if (name === 'tree')
    return (
      <svg {...common}>
        <path d="M22 38V26M22 26c0-6-10-4-10-12M22 26c0-6 10-4 10-12M12 14V8M32 14V8M22 26V10" />
        <circle cx="12" cy="6" r="2" /><circle cx="22" cy="8" r="2" /><circle cx="32" cy="6" r="2" /><circle cx="22" cy="39" r="2.4" />
      </svg>
    )
  if (name === 'timeline')
    return (
      <svg {...common}>
        <path d="M6 22h32" />
        <path d="M10 22v-8M17 22v6M24 22v-12M31 22v9M36 22v-5" />
        <circle cx="10" cy="13" r="2" /><circle cx="17" cy="29" r="2" /><circle cx="24" cy="9" r="2" /><circle cx="31" cy="32" r="2" /><circle cx="36" cy="16" r="2" />
      </svg>
    )
  if (name === 'places')
    return (
      <svg {...common}>
        <path d="M5 30c6-10 9 4 15-6s7-10 19-6" />
        <path d="M30 8c-3.3 0-6 2.6-6 6 0 4.5 6 10 6 10s6-5.5 6-10c0-3.4-2.7-6-6-6Z" />
        <circle cx="30" cy="14" r="2" />
        <circle cx="10" cy="36" r="1.6" /><circle cx="18" cy="34" r="1.6" />
      </svg>
    )
  if (name === 'documents')
    return (
      <svg {...common}>
        <path d="M11 6h16l7 7v25H11Z" /><path d="M27 6v7h7" />
        <path d="M15 19c3-2 5 2 8 0s4-1 7 0M15 25c3-2 5 2 8 0s4-1 7 0M15 31c3-2 5 2 8 0" />
      </svg>
    )
  if (name === 'questions')
    return (
      <svg {...common}>
        <path d="M8 9h28v20H21l-8 7v-7H8Z" />
        <path d="M18 17c0-5 8-5 8 0 0 3-4 2.5-4 6" /><circle cx="22" cy="26" r="0.8" />
      </svg>
    )
  return (
    <svg {...common}>
      <path d="M8 8h13c2 0 1 3 1 3s-1-3 1-3h13v26H23c-1 0-1 2-1 2s0-2-1-2H8Z" /><path d="M22 11v23" />
      <path d="M12 15h6M12 20h6M12 25h6M26 15h6M26 20h6M26 25h6" />
    </svg>
  )
}

/** Split a paragraph of markdown after its first sentence, so the opening line can be set larger. */
function firstSentence(md: string): [string, string] {
  const m = md.match(/^([\s\S]+?[.!?])\s+(?=[A-Z])/)
  return m ? [m[1], md.slice(m[0].length)] : [md, '']
}

/** One person in the small pedigree at the top of the main page. */
function Kin({ n, label, known }: { n?: Placed; label: string; known: Set<string> }) {
  if (!n) return <div className="pm-cell pm-empty"><span className="pm-kin">{label}</span><span className="pm-name">{'Not yet found'}</span></div>
  const slug = n.person.slug && known.has(n.person.slug) ? n.person.slug : ''
  const body = (
    <>
      <span className="pm-kin">{label}</span>
      <span className="pm-name">{n.person.name}</span>
      <span className="pm-life">{lifeDates(n.person.life)}</span>
    </>
  )
  return slug ? (
    <Link href={`/${slug}`} className={`pm-cell side-${n.side}`}>{body}</Link>
  ) : (
    <div className={`pm-cell side-${n.side}`}>{body}</div>
  )
}

/** "Lyon and Villeurbanne, France": the two places on a side that come up most, for the side's panel. */
function whereOf(places: Place[], side: string): string {
  const top = places.filter((p) => p.side === side).sort((a, b) => b.weight - a.weight || b.slugs.length - a.slugs.length).slice(0, 3)
  if (!top.length) return ''
  const countries = [...new Set(top.map((p) => p.country).filter(Boolean))]
  const names = top.map((p) => p.name)
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0]
  return countries.length ? `${list}; ${countries.join(' and ')}` : list
}

export default async function Home() {
  await requireUser()
  const f = family()
  const names = sideNames()
  const me = rootFirstName()
  const all = allArticles()
  const index = getArticle('index')
  const articles = all.filter((a) => a.slug !== 'index' && a.kind !== 'meta')
  const known = new Map(all.map((a) => [a.slug, a.title]))
  const slugs = new Set(known.keys())
  // The optional articles/index.md: its opening paragraphs are the introduction. The first is about the wiki, the
  // second about the paternal side, the third about the maternal side. Without it, family.json's intro and tagline.
  const paragraphs = (index?.body.split(/^## /m)[0] || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
  const shell: Article = index || { slug: 'index', title: f.title, kind: 'meta', living: null, born: '', died: '', relation: '', side: 'none', parents: [], spouses: [], children: [], summary: '', body: '' }
  const html = (md: string) => render({ ...shell, body: md }, known).html
  const [lede = f.intro || f.tagline, paternalText, maternalText, ...rest] = paragraphs
  const [ledeFirst, ledeRest] = firstSentence(lede || '')

  const timeline = loadTimeline()
  const places = loadPlaces()
  const media = loadMedia()
  const tree = loadTree()
  const people = Math.max(0, Object.keys(tree?.people || {}).length - 1)
  const placed = tree ? layout(tree) : null
  const generations = placed ? placed.gens - 1 : 0
  const sources = all.reduce((n, a) => n + (a.body.match(/^\[\^[^\]]+\]:/gm) || []).length, 0)
  const words = articles.reduce((n, a) => n + a.body.split(/\s+/).length, 0)

  const gen = (g: number) => (placed ? placed.nodes.filter((n) => n.gen === g).sort((a, b) => a.row - b.row) : [])
  const [root] = gen(0)
  const rootYear = (root?.person.life || '').match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1] || ''

  const now = new Date()
  const thisMonth = timeline.filter((e) => e.date.length >= 7 && Number(e.date.slice(5, 7)) === now.getMonth() + 1 && e.year < now.getFullYear()).slice(0, 8)
  const questions = (getArticle('questions')?.body.match(/^\d+\. \*\*(.+?)\*\*/gm) || []).map((q) => q.replace(/^\d+\. \*\*|\*\*$/g, '').replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1').replace(/\[\[([^\]]+)\]\]/g, '$1'))
  const dayOfYear = Math.floor((now.getTime() - new Date(now.getFullYear(), 0, 0).getTime()) / 86400000)
  const question = questions.length ? questions[dayOfYear % questions.length] : ''
  const featured = media.length ? media[dayOfYear % media.length] : null

  const side = (...keys: string[]) => articles.filter((a) => keys.includes(a.side)).sort((a, b) => rank(a.kind) - rank(b.kind) || born(b) - born(a) || a.title.localeCompare(b.title))
  const other = articles.filter((a) => !['self', 'paternal', 'maternal'].includes(a.side)).sort((a, b) => rank(a.kind) - rank(b.kind) || a.title.localeCompare(b.title))
  const lines = (key: string) => side(key).filter((a) => a.kind === 'family' || a.kind === 'place')
  const parts = documentParts()
  const reel = media.map((m) => ({ id: m.file, src: `/media/t-${m.file}`, w: m.w, h: m.h, caption: m.title, doc: m.file.replace(/\.(jpe?g|png)$/, '') }))
  const countries = [...new Set(places.map((p) => p.country).filter(Boolean))]
  const explore = [
    { href: '/tree', glyph: 'tree', title: 'Family tree', note: people ? `${people} ancestors over ${generations} generations, drawn from ${me} outward.` : `${me} and the ancestors found so far.` },
    timeline.length ? { href: '/timeline', glyph: 'timeline', title: 'Timeline', note: `${timeline.length} dated events from ${timeline[0].year} to today, both sides side by side.` } : null,
    places.length ? { href: '/places', glyph: 'places', title: 'Places', note: `${places.length} towns and villages${countries.length ? ` in ${countries.length === 1 ? countries[0] : `${countries.slice(0, -1).join(', ')} and ${countries[countries.length - 1]}`}` : ''}.` } : null,
    media.length ? { href: '/documents', glyph: 'documents', title: 'Documents', note: `${media.length} original records: registers, censuses, passenger lists and letters.` } : null,
    getArticle('questions') ? { href: '/questions', glyph: 'questions', title: 'Questions for the family', note: 'What no archive can answer, and a relative might.' } : null,
    { href: '/book', glyph: 'book', title: 'The whole record', note: `Every article on one page, about ${Math.max(1, Math.round(words / 1000))},000 words, laid out to print.` },
  ].filter((e): e is { href: string; glyph: string; title: string; note: string } => e !== null)

  return (
    <div className="home">
      <header className="home-head">
        <p className="kicker">A private family record{timeline.length ? `, ${timeline[0].year} to today` : ''}</p>
        <h1>{f.title}</h1>
        {ledeFirst ? <div className="dek" dangerouslySetInnerHTML={{ __html: html(ledeFirst) }} /> : null}
        <p className="by">
          {articles.length} articles · {people} ancestors · {sources.toLocaleString('en-US')} source notes · about {(Math.max(1, Math.round(words / 1000)) * 1000).toLocaleString('en-US')} words
        </p>
      </header>

      {reel.length ? <ArtifactReel items={reel} /> : null}

      {ledeRest ? <div className="prose home-intro" dangerouslySetInnerHTML={{ __html: html(ledeRest) }} /> : null}
      <p className="home-go">
        {root?.person.slug && slugs.has(root.person.slug) ? <Link href={`/${root.person.slug}`}>Begin with {me}</Link> : null}
        <Link href="/tree">Open the family tree</Link>
        <Link href="/timeline">Read the timeline</Link>
      </p>

      {media.length ? <div className="wide"><DocumentStrip /></div> : null}
      <dl className="nums">
        {people ? <div><dt>{people}</dt><dd>ancestors found, over {generations} generations</dd></div> : null}
        {timeline.length ? <div><dt>{timeline[0].year}</dt><dd>the earliest record, {now.getFullYear() - timeline[0].year} years ago</dd></div> : null}
        {places.length ? <div><dt>{places.length}</dt><dd>towns and villages on the maps</dd></div> : null}
        {media.length ? <div><dt>{media.length}</dt><dd>original documents, read and transcribed</dd></div> : null}
      </dl>

      <section className="two-sides" aria-label="The two sides of the family">
        <div className="side-panel side-paternal">
          <div>
            <p className="label">The father&apos;s side</p>
            <h2>{names.paternalGroup}</h2>
            <p className="side-where">{whereOf(places, 'paternal')}</p>
            {paternalText ? <div className="prose" dangerouslySetInnerHTML={{ __html: html(paternalText) }} /> : null}
          </div>
          {lines('paternal').length ? (
            <ul className="side-lines" aria-label="Family lines and places on the father's side">
              {lines('paternal').map((a) => (
                <li key={a.slug}><Link href={`/${a.slug}`}>{a.title.split(': ')[0]}</Link></li>
              ))}
            </ul>
          ) : null}
        </div>
        <Link href={root?.person.slug && slugs.has(root.person.slug) ? `/${root.person.slug}` : '/tree'} className="confluence side-self" title={root?.person.name || me}>
          <span className="confluence-line" aria-hidden="true" />
          <span className="confluence-mark">
            <b>{me}</b>
            {rootYear ? <small>{rootYear}</small> : null}
          </span>
          <span className="confluence-line" aria-hidden="true" />
        </Link>
        <div className="side-panel side-maternal">
          <div>
            <p className="label">The mother&apos;s side</p>
            <h2>{names.maternalGroup}</h2>
            <p className="side-where">{whereOf(places, 'maternal')}</p>
            {maternalText ? <div className="prose" dangerouslySetInnerHTML={{ __html: html(maternalText) }} /> : null}
          </div>
          {lines('maternal').length ? (
            <ul className="side-lines" aria-label="Family lines and places on the mother's side">
              {lines('maternal').map((a) => (
                <li key={a.slug}><Link href={`/${a.slug}`}>{a.title.split(': ')[0]}</Link></li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <h2>Five generations</h2>
          <Link href="/tree">Open the full tree</Link>
        </div>
        <FanChart compact />
      </section>

      {thisMonth.length || question ? (
        <section className="home-section">
          <div className="section-head">
            <h2>This month in the family</h2>
            {thisMonth.length ? <Link href="/timeline">The whole timeline</Link> : null}
          </div>
          <div className="today">
            {thisMonth.length ? (
              <div className="today-col">
                <div className="today-leaf" aria-hidden="true">
                  <span>{MONTHS[now.getMonth()]}</span>
                  <b>{thisMonth.length}</b>
                  <small>{thisMonth.length === 1 ? 'dated event' : 'dated events'}</small>
                </div>
                <ol className="today-list">
                  {thisMonth.map((e, i) => (
                    <li key={i} className={`side-${e.side}`}>
                      <span className="today-day">{formatDate(e).replace(/ \d{4}$/, '')}</span>
                      <span className="today-year">{e.year}</span>
                      <span className="today-what">
                        {/* A plain link: the browser only follows a text fragment on a full page load. */}
                        <a href={eventHref(e, slugs)}>{e.title}</a>
                        <small>{now.getFullYear() - e.year} years ago</small>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : null}
            <div className="today-col today-side">
              {question ? (
                <Link href="/questions" className="ask">
                  <span className="label">A question someone could answer</span>
                  <span className="ask-text">{question}</span>
                  <span className="ask-more">All the questions for the family</span>
                </Link>
              ) : null}
              {featured ? (
                <Link href={`/documents/${featured.file.replace(/\.(jpe?g|png)$/, '')}`} className={`feature side-${featured.side}`}>
                  <span className="feature-frame">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/media/t-${featured.file}`} alt="" loading="lazy" width={featured.w} height={featured.h} />
                  </span>
                  <span className="label">From the documents{featured.year ? `, ${featured.year}` : ''}</span>
                  <span className="feature-title">{featured.title}</span>
                </Link>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      <section className="home-section">
        <div className="section-head">
          <h2>Explore</h2>
        </div>
        <div className="tiles">
          {explore.map((e) => (
            <Link key={e.href} href={e.href} className="tile">
              <Glyph name={e.glyph} />
              <span className="tile-title">{e.title}</span>
              <span className="tile-note">{e.note}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="home-section">
        <div className="section-head">
          <h2>Everyone and everything</h2>
          <Link href="/people">The register of people</Link>
        </div>
        <div className="register">
          {[
            { key: 'paternal', label: names.paternal.replace(/^./, (c) => c.toUpperCase()), items: side('paternal') },
            { key: 'maternal', label: names.maternal.replace(/^./, (c) => c.toUpperCase()), items: side('maternal') },
            { key: 'self', label: `${me}, places and topics`, items: [...side('self'), ...other] },
          ].map((col) => (
            <div key={col.key} className={`side-${col.key}`}>
              <p className="label register-head">
                {col.label}
                <span>{col.items.length}</span>
              </p>
              <ul>
                {/* The nearest generations only; everyone else is a click away in the register. */}
                {col.items.slice(0, REGISTER_SHOWN).map((a) => <Entry key={a.slug} a={a} />)}
                {col.items.length > REGISTER_SHOWN ? (
                  <li className="register-more">
                    <Link href="/people">{`And ${col.items.length - REGISTER_SHOWN} more in the register`}</Link>
                  </li>
                ) : null}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Everything in the wiki, as plain files the family can keep and carry on elsewhere (lib/export.ts). */}
      <section className="home-section home-export">
        <div className="section-head">
          <h2>Take it with you</h2>
        </div>
        <p className="home-export-lede">
          Everything here is yours to keep: every article, source note, date and place, as plain files. Put it on a site of your own, import it into another family-tree or notes app, or carry the research on under your own name.
        </p>
        <div className="home-export-actions">
          <a className="export-button" href="/api/export?part=research" download>
            Download all research
            <span>Articles and data, .zip</span>
          </a>
          {parts.map((_, i) => (
            <a key={i} className="export-button export-button-quiet" href={`/api/export?part=documents-${i + 1}`} download>
              {`Document images, part ${i + 1} of ${parts.length}`}
              <span>.zip</span>
            </a>
          ))}
        </div>
      </section>

      {rest.length ? (
        <footer className="home-note">
          <div className="prose" dangerouslySetInnerHTML={{ __html: html(rest.join('\n\n')) }} />
        </footer>
      ) : null}
    </div>
  )
}
