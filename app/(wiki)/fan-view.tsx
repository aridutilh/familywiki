'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { genOf, kinPath, kinship, sideOfSlot } from '@/lib/kin'

export type FanLabel =
  | { kind: 'center'; lines: string[]; size: number; life: string }
  | { kind: 'arc'; lines: { d: string; text: string; cls: string; size: number }[] }
  | { kind: 'radial'; x: number; y: number; rot: number; lines: { text: string; cls: string; size: number }[] }

/**
 * One wedge as the server sends it: only what cannot be worked out from the slot number `k`.
 * Generation, side, kinship words and the child's name are derived here (see `expand`), which keeps
 * the page data small; the names themselves still arrive only as props.
 */
export type FanWedge = {
  k: number
  d: string
  href?: string
  /** Absent for an ancestor not yet found. */
  name?: string
  life?: string
  cx: number
  cy: number
  label?: FanLabel
}
type Wedge = FanWedge & { gen: number; side: 'self' | 'paternal' | 'maternal'; known: boolean; life: string; kin: string; path: string; child?: string }

export type FanModel = {
  compact: boolean
  R: number
  rFull: number
  viewBox: string
  wedges: FanWedge[]
  /** Known people in the thin outer rings, listed under the fan: slot and short dates. */
  deep: { k: number; life: string }[]
  counts: { gen: number; x: number; paternal: number; maternal: number; possible: number }[]
  total: number
  sides: { paternal: number; maternal: number }
  /** Family names and places. They come from the server so that none of them is in the public script files. */
  names: { paternal: string; maternal: string; self: string; paternalNote: string; maternalNote: string; paternalLabel?: string; maternalLabel?: string }
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const sizeCls = (n: number) => `fs-${Math.round(n * 2)}` // type sizes come from a fixed set of classes in tree.css

function expand(model: FanModel): Wedge[] {
  const names = new Map(model.wedges.map((w) => [w.k, w.name]))
  return model.wedges.map((w) => {
    const gen = genOf(w.k)
    return { ...w, gen, side: sideOfSlot(w.k), known: w.name !== undefined, life: w.life || '', kin: gen === 0 ? '' : kinship(w.k), path: gen >= 2 ? kinPath(w.k) : '', child: gen > 0 ? names.get(w.k >> 1) : undefined }
  })
}

function Card({ w, self }: { w: Wedge; self: string }) {
  const male = w.k % 2 === 0
  const parentOf = w.child ? `${male ? 'Father' : 'Mother'} of ${w.child}` : ''
  return (
    <div className={`fan-card side-${w.side}${w.known ? '' : ' is-unknown'}`} aria-live="polite">
      <p className="eyebrow">{cap(w.kin) || 'The root of the tree'}</p>
      <p className="fan-card-name">{w.known ? w.name : 'Not yet found'}</p>
      {w.known && w.life ? <p className="fan-card-life">{w.life}</p> : null}
      {parentOf ? <p className="fan-card-rel">{parentOf}{w.path && w.gen > 2 ? <span>{self}&apos;s {w.path}</span> : null}</p> : null}
      {!w.known ? <p className="fan-card-note">No record gathered here names {male ? 'him' : 'her'} yet.</p> : null}
      {w.href ? (
        <a className="fan-card-open" href={w.href}>
          Open article
        </a>
      ) : null}
    </div>
  )
}

export function FanView({ model }: { model: FanModel }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [active, setActive] = useState<number | null>(null)
  const touch = useRef(false)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // On a phone the fan is wider than the screen: start with the center in the middle.
    const el = scroller.current
    if (el && el.scrollWidth > el.clientWidth) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  }, [])
  const wedges = useMemo(() => expand(model), [model])
  const byK = new Map(wedges.map((w) => [w.k, w]))
  const lit = new Set<number>()
  if (active) for (let k = active; k >= 1; k >>= 1) lit.add(k)
  const chain = active ? [...lit].map((k) => byK.get(k)).filter((w): w is Wedge => !!w) : []
  const activeW = active ? byK.get(active) : undefined

  const enter = (k: number) => () => {
    if (!touch.current) setActive(k)
  }
  const handlers = (w: Wedge) => ({
    onPointerEnter: (e: React.PointerEvent) => {
      touch.current = e.pointerType === 'touch'
      if (!touch.current) setActive(w.k)
    },
    onPointerDown: (e: React.PointerEvent) => {
      touch.current = e.pointerType === 'touch'
    },
    onFocus: enter(w.k),
    onClick: (e: React.MouseEvent) => {
      // On a touch screen the first tap shows the card and traces the line; the card's button opens the article.
      if (touch.current && active !== w.k) {
        e.preventDefault()
        setActive(w.k)
      }
    },
  })

  const wedge = (w: Wedge) => {
    const size = w.label?.kind === 'center' ? w.label.size : 15
    const cls = `fan-w g${w.gen} ${w.side}${w.known ? ' known' : ' unknown'}${lit.has(w.k) ? ' is-lit' : ''}${active === w.k ? ' is-active' : ''}`
    const body = (
      <>
        <path d={w.d} className="fan-shape" />
        {w.label?.kind === 'center' ? (
          <text className="fan-t-center" textAnchor="middle">
            {w.label.lines.map((l, i, all) => (
              <tspan key={i} x={0} y={-24 - (all.length - 1 - i) * 18} className={`fan-t-name ${sizeCls(size)}`}>
                {l}
              </tspan>
            ))}
          </text>
        ) : null}
        {w.label?.kind === 'arc'
          ? w.label.lines.map((l, i) => (
              <g key={i}>
                <path id={`${uid}a${w.k}l${i}`} d={l.d} className="fan-guide" />
                <text className={`${l.cls} ${sizeCls(l.size)}`} textAnchor="middle">
                  <textPath href={`#${uid}a${w.k}l${i}`} startOffset="50%">
                    {l.text}
                  </textPath>
                </text>
              </g>
            ))
          : null}
        {w.label?.kind === 'radial' ? (
          <text transform={`translate(${w.label.x} ${w.label.y}) rotate(${w.label.rot})`} textAnchor="middle">
            {w.label.lines.map((l, i, all) => {
              const lh = (all[0].size || 12) * 1.08
              return (
                <tspan key={i} x={0} y={(i - (all.length - 1) / 2) * lh + l.size * 0.34} className={`${l.cls} ${sizeCls(l.size)}`}>
                  {l.text}
                </tspan>
              )
            })}
          </text>
        ) : null}
      </>
    )
    const title = w.known ? `${w.name}${w.kin ? `, ${w.kin}` : ''}${w.life ? ` (${w.life})` : ''}` : `Not yet found: ${w.kin}${w.child ? `, parent of ${w.child}` : ''}`
    if (w.href)
      return (
        <a key={w.k} href={w.href} className={cls} aria-label={title} {...handlers(w)}>
          {body}
        </a>
      )
    return (
      <g key={w.k} className={cls} {...handlers(w)} role="img" aria-label={title}>
        {body}
      </g>
    )}

  const trace = chain.length > 1 ? `M${chain.map((w) => `${w.cx},${w.cy}`).join(' L')}` : ''
  const R = model.R
  const center = byK.get(1)

  return (
    <figure className={`fan${model.compact ? ' compact' : ''}${active ? ' has-focus' : ''}`} onPointerLeave={() => !touch.current && setActive(null)}>
      <div className="fan-stage">
        <p className="fan-swipe" aria-hidden="true">
          <span>{model.names.paternal}</span>{' Swipe to see both sides '}<span>{model.names.maternal}</span>
        </p>
        <div className="fan-scroll" ref={scroller}>
          <svg className="fan-svg" viewBox={model.viewBox} xmlns="http://www.w3.org/2000/svg" role="group" aria-label={`Fan chart of ${model.names.self}'s ancestors. ${model.names.self} is at the center, the father's side to the left and the mother's side to the right, one ring per generation.`}>
            <defs>
              <pattern id={`${uid}hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="7" stroke="currentColor" strokeWidth="1.1" />
              </pattern>
            </defs>
            <g className="fan-hatch-src">
              {wedges
                .filter((w) => !w.known)
                .map((w) => (
                  <path key={`h${w.k}`} d={w.d} fill={`url(#${uid}hatch)`} className="fan-hatch" />
                ))}
            </g>
            <g className="fan-wedges">{wedges.map(wedge)}</g>
            {trace ? (
              <g className="fan-trace" aria-hidden="true">
                <path d={trace} />
                {chain.map((w) => (
                  <circle key={w.k} cx={w.cx} cy={w.cy} r={w.k === active ? 4.5 : 3} />
                ))}
              </g>
            ) : null}
            <line x1={-R - 8} x2={R + 8} y1={0.5} y2={0.5} className="fan-base" />
            {center?.label?.kind === 'center' && center.label.life ? (
              <text x={0} y={24} textAnchor="middle" className="fan-t-under">
                {center.label.life}
              </text>
            ) : null}
            {model.counts.map((c) => (
              <g key={c.gen} className="fan-count">
                <text x={-c.x} y={28} textAnchor="middle" className="fan-count-n paternal">
                  {c.paternal}
                  <tspan className="fan-count-of"> / {c.possible / 2}</tspan>
                </text>
                <text x={c.x} y={28} textAnchor="middle" className="fan-count-n maternal">
                  {c.maternal}
                  <tspan className="fan-count-of"> / {c.possible / 2}</tspan>
                </text>
                <line x1={-c.x} x2={-c.x} y1={4} y2={12} className="fan-tick" />
                <line x1={c.x} x2={c.x} y1={4} y2={12} className="fan-tick" />
              </g>
            ))}
            <text x={-model.rFull - 4} y={52} textAnchor="start" className="fan-side-total paternal">
              {<>{model.sides.paternal} known on the {model.names.paternal} side</>}
            </text>
            <text x={model.rFull + 4} y={52} textAnchor="end" className="fan-side-total maternal">
              {<>{model.sides.maternal} known on the {model.names.maternal} side</>}
            </text>
          </svg>
        </div>
        <div className={`fan-corner left side-paternal${activeW && activeW.side === 'paternal' ? ' has-card' : ''}`}>
          {activeW && activeW.side === 'paternal' ? (
            <Card w={activeW} self={model.names.self} />
          ) : (
            <div className="fan-corner-head">
              <p className="eyebrow">{model.names.paternalLabel || (<>Father&apos;s side</>)}</p>
              <p className="fan-corner-title">{model.names.paternal}</p>
              <p className="fan-corner-note">{model.names.paternalNote}</p>
            </div>
          )}
        </div>
        <div className={`fan-corner right side-maternal${activeW && activeW.side === 'maternal' ? ' has-card' : ''}`}>
          {activeW && activeW.side === 'maternal' ? (
            <Card w={activeW} self={model.names.self} />
          ) : (
            <div className="fan-corner-head">
              <p className="eyebrow">{model.names.maternalLabel || (<>Mother&apos;s side</>)}</p>
              <p className="fan-corner-title">{model.names.maternal}</p>
              <p className="fan-corner-note">{model.names.maternalNote}</p>
            </div>
          )}
        </div>
        <div className="fan-mobile-card">{activeW && activeW.k !== 1 ? <Card w={activeW} self={model.names.self} /> : <p className="fan-mobile-hint">{<>Tap a name to see who they are and trace the line down to {model.names.self}.</>}</p>}</div>
      </div>
      {model.deep.length ? (
        <div className="fan-deep">
          <p className="eyebrow">{'Further back, in the thin outer rings'}</p>
          <ul>
            {model.deep.map((d) => {
              const w = byK.get(d.k)!
              const inner = (
                <>
                  <span className="fan-deep-name">{w.name}</span>
                  <span className="fan-deep-life">
                    {d.life ? `${d.life}, ` : ''}
                    {w.kin}
                  </span>
                </>
              )
              return (
                <li key={d.k} className={`${w.side}${lit.has(d.k) ? ' is-lit' : ''}`}>
                  {w.href ? (
                    <a href={w.href} {...handlers(w)}>
                      {inner}
                    </a>
                  ) : (
                    <span>{inner}</span>
                  )}
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}
      <figcaption className="fan-key">
        <span>
          <span className="key paternal" /> {<>{model.names.paternal} side</>}
        </span>
        <span>
          <span className="key maternal" /> {<>{model.names.maternal} side</>}
        </span>
        <span>
          <span className="key hatch" />{' Not yet found'}
        </span>
        <span className="fan-key-hint">{<>Point at a name to trace the line down to {model.names.self}. Names open their article.</>}</span>
      </figcaption>
    </figure>
  )
}
