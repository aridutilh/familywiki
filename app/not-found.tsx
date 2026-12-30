import Link from 'next/link'
import { headers } from 'next/headers'
import { requireUser } from '@/lib/auth'
import { fold } from '@/lib/fold'
import { allArticles } from '@/lib/content'

/** Lowercase, no accents, words only: "Saint-Étienne" and "saint etienne" compare equal. */
const plain = (s: string) => fold(s).replace(/[^a-z0-9]+/g, ' ').trim()
/** Letter-trigram likeness (0 to 1), forgiving of typos: "henri-lafnot" still finds "henri-lafont". */
function likeness(a: string, b: string): number {
  const grams = (s: string) => {
    const t = `  ${s} `
    const out = new Set<string>()
    for (let i = 0; i < t.length - 2; i++) out.add(t.slice(i, i + 3))
    return out
  }
  const A = grams(a)
  const B = grams(b)
  if (!A.size || !B.size) return 0
  let n = 0
  for (const g of A) if (B.has(g)) n++
  return (2 * n) / (A.size + B.size)
}
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)

export default async function NotFound() {
  await requireUser()
  const path = (await headers()).get('x-wiki-path') || ''
  {
    const asked = plain(decodeURIComponent(path.replace(/^\/+/, '').replace(/^(place|journey|documents)\//, '')))
    const articles = allArticles().filter((a) => a.slug !== 'index' && a.kind !== 'meta')
    const near = asked
      ? articles
          .map((a) => ({ a, score: Math.max(likeness(asked, plain(a.slug)), likeness(asked, plain(a.title))) }))
          .filter((x) => x.score >= 0.3)
          .sort((x, y) => y.score - x.score)
          .slice(0, 3)
          .map((x) => x.a)
      : []
    const people = articles.filter((a) => a.kind === 'person')
    const someone = people.length ? people[hash(path) % people.length] : null
    // The entries either side of the missing one are real: family members born before and after it, in the register's order.
    const dated = people
      .map((a) => ({ a, y: Number((a.born.match(/\b(1[5-9]\d\d|20\d\d)\b/) || [])[1]) }))
      .filter((x) => x.y && x.a.slug !== someone?.slug)
      .sort((x, y) => x.y - y.y)
    const at = dated.length > 3 ? 1 + (hash(path + '.') % (dated.length - 3)) : 0
    const around = dated.slice(at - 1 < 0 ? 0 : at - 1, at + 3)
    const row = (x: { a: { title: string }; y: number } | undefined, n: number) => (
      <div className="nf-row" key={n}>
        <span>{n}</span>
        <span>{x ? x.y : '—'}</span>
        <span className="nf-ink">{x ? x.a.title : ''}</span>
        <span className="nf-ink nf-small">{x ? ('birth') : ''}</span>
      </div>
    )
    const shown = path.length > 48 ? `${path.slice(0, 46)}…` : path || '/'
    const words = asked.split(' ').filter((w) => w.length > 2).join(' ')
    return (
      <main className="nf">
        <div className="nf-sheet" aria-hidden="true">
          <div className="nf-head">
            <span>{'No.'}</span>
            <span>{'Date'}</span>
            <span>{'Name'}</span>
            <span>{'Remarks'}</span>
          </div>
          {row(around[0], 402)}
          {row(around[1], 403)}
          <div className="nf-row nf-this">
            <span>404</span>
            <span>{'unknown'}</span>
            <span className="nf-hand">{shown}</span>
            <span />
          </div>
          {row(around[2], 405)}
          <span className="nf-stamp">{'Not on record'}</span>
        </div>

        <div className="nf-text">
          <p className="kicker">{'Entry no. 404'}</p>
          <h1>{'This page is missing from the register'}</h1>
          <p className="nf-dek">
            {'The old registers are full of gaps like this one: a leaf lost to a fire or a flood, a clerk who never wrote the act down. This one, at least, we can find our way around.'}
          </p>

          {near.length ? (
            <div className="nf-near">
              <p className="label">{'Perhaps you meant'}</p>
              <ul>
                {near.map((a) => (
                  <li key={a.slug}>
                    <Link href={`/${a.slug}`}>{a.title}</Link>
                    {a.summary ? <span>{a.summary.length > 110 ? `${a.summary.slice(0, 108).replace(/\s+\S*$/, '')}…` : a.summary}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <form className="nf-search" action="/search" method="get" role="search">
            <label htmlFor="nf-q" className="label">{'Search the record'}</label>
            <div>
              <input id="nf-q" name="q" type="search" defaultValue={words} placeholder={'A name, a place, a year'} />
              <button type="submit">{'Search'}</button>
            </div>
          </form>

          <p className="nf-go">
            <Link href="/">{'Back to the main page'}</Link>
            {someone ? (
              <Link href={`/${someone.slug}`}>{`Or meet ${someone.title}`}</Link>
            ) : null}
          </p>
        </div>
      </main>
    )
  }
}
