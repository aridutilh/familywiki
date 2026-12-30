'use client'

import { fold } from '@/lib/fold'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'

export type NavItem = { slug: string; title: string; kind: string; years: string }
export type NavGroup = { key: string; label: string; items: NavItem[] }


/** A long title splits at its colon: the name of the thing, then what it covers in a quieter line. */
function Title({ text }: { text: string }) {
  const i = text.indexOf(': ')
  if (i < 0 || text.length < 34) return <span>{text}</span>
  return (
    <span>
      {text.slice(0, i)}
      <span className="side-sub">{text.slice(i + 2)}</span>
    </span>
  )
}

/**
 * The index of articles, shown beside an article. Section pages (tree, timeline, places and so on) use the
 * full width and do not show it; the section bar and search reach everything from there.
 */
export function Sidebar({ groups, slugs }: { groups: NavGroup[]; slugs: string[] }) {
  const path = usePathname()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  if (!slugs.includes(path.slice(1))) return null
  const q = fold(query.trim())
  const shown = groups.map((g) => ({ ...g, items: q ? g.items.filter((i) => fold(i.title).includes(q)) : g.items })).filter((g) => g.items.length)

  return (
    <nav className={`sidebar${open ? ' open' : ''}`} aria-label="Articles">
      <button type="button" className="side-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide the index' : 'Index of articles'}
      </button>
      <div className="side-body">
        <form action="/search" method="get" role="search">
          <input
            type="search"
            name="q"
            className="side-search"
            placeholder={'Filter by name'}
            aria-label={'Filter the index by name; press Enter to search every page'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </form>
        {q ? (
          <Link href={`/search?q=${encodeURIComponent(query.trim())}`} className="side-fulltext" onClick={() => setOpen(false)}>
            {<>Search every page for “{query.trim()}”</>}
          </Link>
        ) : null}
        {shown.map((g) => (
          <div key={g.key} className={`side-group ${g.key}`}>
            <h2>{g.label}</h2>
            <ul>
              {g.items.map((a) => (
                <li key={a.slug}>
                  <Link href={`/${a.slug}`} className={path === `/${a.slug}` ? 'current' : ''} aria-current={path === `/${a.slug}` ? 'page' : undefined} onClick={() => setOpen(false)}>
                    <Title text={a.title} />
                    {a.years ? <small>{a.years}</small> : null}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {q && !shown.length ? <p className="side-empty">{'No title matches.'}</p> : null}
      </div>
    </nav>
  )
}
