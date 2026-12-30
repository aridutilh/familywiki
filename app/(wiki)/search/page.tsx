import { fold } from '@/lib/fold'
import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { allArticles } from '@/lib/content'
import { loadMedia, loadPlaces, loadTimeline } from '@/lib/data'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  return { title: 'Search' }
}

/** Markdown down to readable text: link targets, footnote marks and symbols removed. */
const plain = (md: string) =>
  md
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[\^[^\]]+\]:?/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[#*_`>|]/g, '')
    .replace(/\s+/g, ' ')

/** The words around a match, with the match itself marked. Folding keeps one character per character, so offsets line up. */
function Snippet({ text, q }: { text: string; q: string }) {
  const at = fold(text).indexOf(q)
  if (at < 0) return <>{text.slice(0, 200)}</>
  const start = Math.max(0, text.lastIndexOf(' ', Math.max(0, at - 90)))
  const end = Math.min(text.length, at + q.length + 130)
  return (
    <>
      {start > 0 ? '… ' : ''}
      {text.slice(start, at)}
      <mark>{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length, end)}
      {end < text.length ? ' …' : ''}
    </>
  )
}

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await requireUser()
  const raw = (await searchParams).q
  const query = (Array.isArray(raw) ? raw[0] : raw || '').trim().slice(0, 80)
  const q = fold(query)
  const usable = q.length >= 2

  const pages = usable
    ? allArticles()
        .filter((a) => a.slug !== 'index')
        .map((a) => {
          const body = plain(a.body)
          const folded = fold(body)
          let count = 0
          for (let i = folded.indexOf(q); i >= 0 && count < 500; i = folded.indexOf(q, i + q.length)) count++
          const score = (fold(a.title).includes(q) ? 1000 : 0) + (fold(a.summary).includes(q) ? 100 : 0) + count
          return { a, body, count, score }
        })
        .filter((r) => r.score > 0)
        .sort((x, y) => y.score - x.score)
    : []
  const events = usable ? loadTimeline().filter((e) => fold(`${e.title} ${e.text}`).includes(q)).slice(0, 12) : []
  const places = usable ? loadPlaces().filter((p) => fold(`${p.name} ${p.note}`).includes(q)).slice(0, 12) : []
  const docs = usable ? loadMedia().filter((m) => fold(`${m.title} ${m.caption}`).includes(q)).slice(0, 12) : []
  const total = pages.length + events.length + places.length + docs.length

  const kinds = [
    { href: '/people', label: 'People' },
    { href: '/timeline', label: 'Timeline' },
    { href: '/places', label: 'Places' },
    { href: '/documents', label: 'Documents' },
  ]
  const side = events.length || places.length || docs.length

  return (
    <div className="search-page">
      <header className="article-head">
        <p className="eyebrow">{usable ? `${total} ${total === 1 ? 'result' : 'results'} for “${query}”` : 'Every page, event, place and document'}</p>
        <h1 className="page-title">{'Search'}</h1>
      </header>
      <form action="/search" method="get" className="search-form" role="search">
        <input type="search" name="q" defaultValue={query} placeholder={'A name, a village, a year, a trade'} aria-label={'Search the wiki'} autoFocus={!usable} />
        <button type="submit">{'Search'}</button>
      </form>
      {!usable ? (
        <p className="search-hint">
          {(
            <>
              Accents and capitals do not matter. Press <kbd>/</kbd> anywhere on the wiki to search without leaving the page.
            </>
          )}
        </p>
      ) : null}
      {usable && !total ? (
        <div className="empty-state">
          <h2>{<>Nothing matches “{query}”</>}</h2>
          <p>{'Accents and capitals do not matter. Try a shorter word, a surname alone, or a year. Or browse instead:'}</p>
          <ul>
            {kinds.map((k) => (
              <li key={k.href}>
                <Link href={k.href}>{k.label}</Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {total ? (
        <div className={`search-results${side && pages.length ? ' has-side' : ''}`}>
          {pages.length ? (
            <section aria-label="Articles">
              <p className="label search-group-label">
                Articles <span>{pages.length}</span>
              </p>
              <ol className="results">
                {pages.map(({ a, body, count }) => (
                  <li key={a.slug} className={`side-${a.side}`}>
                    <Link href={`/${a.slug}`} className="result-title">
                      {a.title}
                    </Link>
                    <span className="result-count">{count ? `${count} ${count === 1 ? 'mention' : 'mentions'}` : 'title'}</span>
                    <p>{count ? <Snippet text={body} q={q} /> : a.summary}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {side ? (
            <div className="search-side">
              {events.length ? (
                <section className="result-group">
                  <h2>
                    {'Timeline '}<span>{events.length}</span>
                  </h2>
                  <ul>
                    {events.map((e, i) => (
                      <li key={i} className={`side-${e.side}`}>
                        <span className="result-year">{e.year}</span>
                        <Link href={`/timeline#d${Math.floor(e.year / 10) * 10}`}>{e.title}</Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {places.length ? (
                <section className="result-group">
                  <h2>
                    {'Places '}<span>{places.length}</span>
                  </h2>
                  <ul>
                    {places.map((p) => (
                      <li key={p.id}>
                        <Link href={`/place/${p.id}`}>{p.name}</Link> <small>{p.note}</small>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
              {docs.length ? (
                <section className="result-group">
                  <h2>
                    Documents <span>{docs.length}</span>
                  </h2>
                  <ul className="result-docs">
                    {docs.map((m) => (
                      <li key={m.file}>
                        <Link href={`/documents/${m.file.replace(/\.(jpe?g|png)$/, '')}`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={`/media/t-${m.file}`} alt="" loading="lazy" />
                          <span>{m.title}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
