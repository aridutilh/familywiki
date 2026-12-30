'use client'

import { KIND_LABEL, KindGlyph } from './glyph'

/**
 * The event cards of one column. Rendered here from a compact list rather than as server markup:
 * the page then carries each event's words once in its data and once in the HTML, instead of the
 * whole card tree twice. The markup is the same either way, and with scripts off the HTML is complete.
 * Every word comes in as a prop from the signed-in page; nothing about the family is in this file.
 */
export type CardData = {
  /** year */
  y: number
  /** date as written ("12 March 1931", "about 1866") */
  w: string
  /** ISO date when known, else the year is used */
  dt?: string
  t: string
  /** article slug, only when the article exists */
  h?: string
  /** text */
  x?: string
  /** side as in timeline.json: paternal, maternal, self, both */
  s: string
  /** kind */
  k: string
  /** place in its segment, so a single column can restore date order */
  o: number
  /** approximate */
  a?: 1
  /** the first card of its year, which carries the year's anchor */
  f?: 1
  /** the marriage where the two sides meet */
  m?: 1
}

export function Cards({ cards }: { cards: CardData[] }) {
  const label = (k: string) => (KIND_LABEL[k] || 'Other')
  return (
    <>
      {cards.map((e, i) => (
        <li
          key={`${e.y}-${i}-${e.t}`}
          id={e.f ? `y${e.y}` : undefined}
          data-year={e.a ? `${'c.'} ${e.y}` : e.y}
          className={`ev side-${e.s === 'both' ? 'self' : e.s} kind-${e.k} o${Math.min(e.o, 39)}${e.a ? ' approx' : ''}${e.s === 'both' ? ' both' : ''}${e.m ? ' meet' : ''}`}
        >
          <div className="ev-meta">
            <span className="ev-glyph" title={label(e.k)}>
              <KindGlyph kind={e.k} />
            </span>
            <span className="ev-kind">{label(e.k)}</span>
            <time className="ev-date" dateTime={e.dt || String(e.y)}>
              {e.w}
            </time>
          </div>
          <h3 className="ev-title">{e.h ? <a href={e.h}>{e.t}</a> : e.t}</h3>
          {e.x ? <p className="ev-text">{e.x}</p> : null}
        </li>
      ))}
    </>
  )
}
