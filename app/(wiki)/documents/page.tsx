import Link from 'next/link'
import { sideNames } from '@/lib/family'
import { requireUser } from '@/lib/auth'
import { allArticles } from '@/lib/content'
import { loadMedia, type MediaItem } from '@/lib/data'
import { docPath, lede, readSource, sideLabel, smart, Typeset } from '../doc-lib'
import { DocRibbon } from '../doc-ribbon'
import { kindLabel, kindPlural, Tile } from '../doc-thumb'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Documents' }


type Filters = { side: string; kind: string; who: string }
type Params = Promise<Record<string, string | string[] | undefined>>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || ''

const matches = (m: MediaItem, f: Filters) => (!f.side || m.side === f.side) && (!f.kind || m.kind === f.kind) && (!f.who || m.slugs.includes(f.who))

function href(f: Filters, change: Partial<Filters>): string {
  const next = { ...f, ...change }
  const q = new URLSearchParams()
  for (const k of ['side', 'kind', 'who'] as const) if (next[k]) q.set(k, next[k])
  const s = q.toString()
  return s ? `/documents?${s}#records` : '/documents#records'
}

/** "The Lafont forebears: Lyon and the Monts du Lyonnais" reads "The Lafont forebears" in a chip. */
const short = (title: string) => title.split(/[:,]/)[0].trim()

const range = (list: MediaItem[]) => {
  const ys = list.map((m) => m.year).filter(Boolean)
  if (!ys.length) return ''
  const a = Math.min(...ys)
  const b = Math.max(...ys)
  return a === b ? `${a}` : `${a} to ${b}`}

export default async function Documents({ searchParams }: { searchParams: Params }) {
  await requireUser()
  const sp = await searchParams
  const items = loadMedia()
  const titles = new Map(allArticles().map((a) => [a.slug, a.title]))

  const sides = [...new Set(items.map((m) => m.side))].filter((s): s is 'paternal' | 'maternal' | 'self' => s === 'paternal' || s === 'maternal' || s === 'self') as string[]
  const kinds = [...new Set(items.map((m) => m.kind))].sort((a, b) => items.filter((m) => m.kind === b).length - items.filter((m) => m.kind === a).length)
  const whoAll = [...new Set(items.flatMap((m) => m.slugs))].filter((s) => titles.has(s))
  const f: Filters = {
    side: sides.includes(one(sp.side)) ? one(sp.side) : '',
    kind: kinds.includes(one(sp.kind)) ? one(sp.kind) : '',
    who: whoAll.includes(one(sp.who)) ? one(sp.who) : '',
  }
  const filtered = f.side || f.kind || f.who
  const shown = items.filter((m) => matches(m, f))
  // Facet counts: how many records each choice would show, given the other filters.
  const count = (change: Partial<Filters>) => items.filter((m) => matches(m, { ...f, ...change })).length
  const who = whoAll
    .map((s) => ({ slug: s, n: items.filter((m) => m.slugs.includes(s)).length }))
    .sort((a, b) => b.n - a.n || short(titles.get(a.slug)!).localeCompare(short(titles.get(b.slug)!)))

  // The record shown large at the top when nothing is filtered: the oldest one.
  const featured = items[0]
  const groups = kinds.map((k) => ({ kind: k, list: shown.filter((m) => m.kind === k) })).filter((g) => g.list.length)

  if (!items.length) {
    return (
      <div className="dg">
        <header className="article-head">
          <p className="eyebrow">{'Original records'}</p>
          <h1 className="page-title">Documents</h1>
        </header>
        <p className="empty">{'No documents have been added yet.'}</p>
      </div>
    )
  }

  const src = featured ? readSource(featured.source) : null

  return (
    <div className="dg">
      <header className="article-head dg-head">
        <p className="eyebrow">
          {<>{items.length} original records, {range(items)}</>}
        </p>
        <h1 className="page-title">Documents</h1>
        {(
          <p className="map-intro">
            The pages the family story is built on, as the archives hold them. Each one says where it comes from and which article relies on it.
          </p>
        )}
      </header>

      {featured && !filtered ? (
        <section className={`dg-feature side-${featured.side}`} aria-label={'Featured record'}>
          <Link href={docPath(featured.file)} className="dg-feature-image scan" tabIndex={-1} aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/media/${featured.file}`} alt="" width={featured.w} height={featured.h} />
          </Link>
          <div className="dg-feature-text">
            <p className="eyebrow">
              {<>Featured record · {kindLabel(featured.kind)} · {featured.year}</>}
            </p>
            <h2>
              <Link href={docPath(featured.file)}>{smart(featured.title)}</Link>
            </h2>
            <p className="dg-feature-lede">
              <Typeset text={lede(featured.caption, 260)} />
            </p>
            {src?.archive ? <p className="dg-feature-source">{src.archive}</p> : null}
            <Link href={docPath(featured.file)} className="dg-button">
              {'Read the document'}
            </Link>
          </div>
        </section>
      ) : null}

      <section className="dg-time" aria-labelledby="dg-time-h">
        <div className="dg-section-head">
          <h2 id="dg-time-h">{'When they were written'}</h2>
          {(
          <span>
            Each slip is one record. <span className="key paternal" />
            {`${sideNames().paternal} `}<span className="key maternal" />
            {sideNames().maternal}
          </span>
          )}
        </div>
        <div className="ribbon-scroll">
          <DocRibbon items={items} on={filtered ? new Set(shown.map((m) => m.file)) : undefined} />
          <DocRibbon items={items} on={filtered ? new Set(shown.map((m) => m.file)) : undefined} compact />
        </div>
      </section>

      <nav className="dg-filters" id="records" aria-label={'Filter the documents'}>
        <div className="dg-facet">
          <span className="dg-facet-label">{'Side'}</span>
          <ul>
            {sides.map((s) => {
              const n = count({ side: s })
              const active = f.side === s
              return (
                <li key={s}>
                  <Chip href={href(f, { side: active ? '' : s })} active={active} n={n} className={`side-${s}`}>
                    <span className={`key ${s}`} />
                    {sideLabel(s, sideNames())}
                  </Chip>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="dg-facet">
          <span className="dg-facet-label">{'Kind of record'}</span>
          <ul>
            {kinds.map((k) => {
              const active = f.kind === k
              return (
                <li key={k}>
                  <Chip href={href(f, { kind: active ? '' : k })} active={active} n={count({ kind: k })}>
                    {kindPlural(k)}
                  </Chip>
                </li>
              )
            })}
          </ul>
        </div>
        <div className="dg-facet">
          <span className="dg-facet-label">{'People and families'}</span>
          <ul>
            {who.map(({ slug }) => {
              const active = f.who === slug
              return (
                <li key={slug}>
                  <Chip href={href(f, { who: active ? '' : slug })} active={active} n={count({ who: slug })}>
                    {short(titles.get(slug)!)}
                  </Chip>
                </li>
              )
            })}
          </ul>
        </div>
      </nav>

      <div className="dg-results">
        <p className="dg-count" aria-live="polite">
          {filtered && filtered ? (
            <>
              Showing <strong>{shown.length}</strong> of {items.length} records
              {f.who ? (
                <>
                  {' '}
                  concerning <Link href={`/${f.who}`}>{short(titles.get(f.who)!)}</Link>
                </>
              ) : null}
              . <Link href="/documents#records">Clear filters</Link>
            </>
          ) : (
            <>
              All <strong>{items.length}</strong> records, by kind, oldest first
            </>
          )}
        </p>
        {groups.length ? (
          groups.map((g, gi) => (
            <section key={g.kind} className="dg-group" aria-labelledby={`dg-${g.kind}`}>
              <div className="dg-section-head">
                <h2 id={`dg-${g.kind}`}>
                  {g.list.length === 1 ? kindLabel(g.kind) : kindPlural(g.kind)} <span className="dg-n">{g.list.length}</span>
                </h2>
                <span>{range(g.list)}</span>
              </div>
              <div className="dj">
                {g.list.map((m, i) => (
                  <Tile key={m.file} item={m} priority={gi === 0 && i < 4} />
                ))}
              </div>
            </section>
          ))
        ) : (
          <p className="empty">
            {'No record matches all of these. '}<Link href="/documents#records">{'Clear filters'}</Link>
          </p>
        )}
      </div>
    </div>
  )
}

function Chip({ href, active, n, className = '', children }: { href: string; active: boolean; n: number; className?: string; children: React.ReactNode }) {
  const cls = `dg-chip ${className}${active ? ' is-active' : ''}`
  if (!n && !active)
    return (
      <span className={`${cls} is-empty`} aria-disabled="true">
        {children}
        <span className="dg-chip-n">0</span>
      </span>
    )
  return (
    <Link href={href} className={cls} aria-current={active ? 'true' : undefined} scroll={false}>
      {children}
      <span className="dg-chip-n">{n}</span>
      {active ? <span className="dg-chip-x" aria-label={'Remove this filter'}>×</span> : null}
    </Link>
  )
}
