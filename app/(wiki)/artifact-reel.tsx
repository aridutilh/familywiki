'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
/** A piece of the record for the reel: an image, its caption and the document it opens. */
export type Artifact = { id: string; src: string; w: number; h: number; caption: string; doc: string }

/**
 * One artifact at a time from the record, crossfading every few seconds. Pauses while pointed at or focused and when
 * the tab is hidden; does not turn by itself for readers who ask for less motion. On the main page each artifact
 * opens its document (link=false shows the images alone).
 */
export function ArtifactReel({ items, link = true }: { items: Artifact[]; link?: boolean }) {
  const [at, setAt] = useState(0)
  const [held, setHeld] = useState(false)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (held || items.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    timer.current = setInterval(() => {
      if (!document.hidden) setAt((i) => (i + 1) % items.length)
    }, 5200)
    return () => {
      if (timer.current) clearInterval(timer.current)
    }
  }, [held, items.length])

  const cur = items[at]
  return (
    <figure className="reel" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} aria-roledescription={'carousel'} aria-label={'From the record'}>
      <div className="reel-stage">
        {items.map((a, i) => {
          const img = (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={a.src} width={a.w} height={a.h} alt={a.caption} loading={i < 2 ? 'eager' : 'lazy'} draggable={false} />
          )
          return (
            <div key={a.id} className={`reel-item${i === at ? ' is-on' : ''}`} aria-hidden={i !== at}>
              {link ? (
                <Link href={`/documents/${a.doc}`} tabIndex={i === at ? 0 : -1}>
                  {img}
                </Link>
              ) : (
                img
              )}
            </div>
          )
        })}
      </div>
      <figcaption className="reel-foot">
        <span className="reel-caption" aria-live="polite">
          {cur.caption}
        </span>
        <span className="reel-dots">
          {items.map((a, i) => (
            <button key={a.id} type="button" className={i === at ? 'is-on' : ''} onClick={() => setAt(i)} aria-label={`Show ${i + 1} of ${items.length}`} aria-current={i === at} />
          ))}
        </span>
      </figcaption>
    </figure>
  )
}
