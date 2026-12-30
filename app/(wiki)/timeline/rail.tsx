'use client'

import { useEffect, useRef } from 'react'

/**
 * A mini-map of the decades along the right edge of the event list: each decade a link, with a tick
 * as long as its share of events. With scripts on, the decade being read is marked as you scroll.
 */
export function DecadeRail({ decades }: { decades: { decade: number; count: number; w: number }[] }) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = ref.current
    if (!nav) return
    const sections = [...document.querySelectorAll<HTMLElement>('.tl-decade')]
    let frame = 0
    let current = ''
    // The decade being read is the last one whose top has passed a line a third of the way down the window.
    const mark = () => {
      frame = 0
      const line = window.innerHeight / 3
      let id = ''
      for (const s of sections) if (s.getBoundingClientRect().top < line) id = s.id
      if (id === current) return
      current = id
      for (const a of nav.querySelectorAll('a')) {
        const on = a.getAttribute('href') === `#${id}`
        a.classList.toggle('here', on)
        if (on && nav.scrollWidth > nav.clientWidth) nav.scrollTo({ left: a.offsetLeft - nav.clientWidth / 2 + a.clientWidth / 2 })
      }
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(mark)
    }
    mark()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [])
  return (
    <nav ref={ref} className="tl-rail" aria-label={'Jump to a decade'}>
      <ol>
        {decades.map((d) => (
          <li key={d.decade}>
            {d.count ? (
              <a href={`#d${d.decade}`} title={`${d.decade}s: ${d.count} event${d.count === 1 ? '' : 's'}`}>
                <span className="tl-rail-year">{d.decade % 50 === 0 || d.decade === decades[0].decade ? d.decade : `’${String(d.decade).slice(2)}`}</span>
                <span className={`tl-rail-tick w${Math.max(1, Math.round(d.w / 10))}`} />
              </a>
            ) : (
              <span className="off">
                <span className="tl-rail-year">{d.decade % 50 === 0 ? d.decade : `’${String(d.decade).slice(2)}`}</span>
                <span className="tl-rail-tick w0" />
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
