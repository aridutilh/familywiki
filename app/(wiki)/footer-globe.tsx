'use client'

import { useEffect, useRef, useState } from 'react'
import { Globe, type GlobeJourney, type GlobePlace } from './globe'

type Data = {
  land: [number, number][][]
  lakes: [number, number][][]
  borders: [number, number][][]
  places: GlobePlace[]
  journeys: GlobeJourney[]
  start: { lon: number; lat: number }
  zoom: number
}

/**
 * The Places globe again, at the foot of every page: the same band view, swaying slowly until the reader takes hold
 * of it. Its data (about 300 KB before compression) is fetched only when the footer comes near, so no page pays for
 * it up front; until then the space stays empty.
 */
export function FooterGlobe() {
  const box = useRef<HTMLDivElement>(null)
  const [data, setData] = useState<Data | null>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    let done = false
    const io = new IntersectionObserver(
      (entries) => {
        if (done || !entries.some((e) => e.isIntersecting)) return
        done = true
        io.disconnect()
        fetch('/api/footer-globe', { credentials: 'same-origin' })
          .then((r) => (r.ok ? r.json() : null))
          .then((d: Data | null) => d && setData(d))
          .catch(() => {})
      },
      { rootMargin: '600px 0px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div className="foot-globe" ref={box}>
      {data ? (
        <Globe view="band" settle start={data.start} zoom={data.zoom} land={data.land} lakes={data.lakes} borders={data.borders} places={data.places} journeys={data.journeys} />
      ) : null}
    </div>
  )
}
