'use client'

import { useEffect, useRef, useState } from 'react'

/**
 * A sideways scroller for wide charts: fades at the edges that have more to show, drag to pan
 * with a mouse, and a "Fit to width" switch. With scripts off it is a plain scrolling box.
 */
export function PanScroll({ children, label, className = '' }: { children: React.ReactNode; label: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false, wide: false })
  const [fit, setFit] = useState(false)
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const max = el.scrollWidth - el.clientWidth
      setEdges({ start: el.scrollLeft <= 2, end: el.scrollLeft >= max - 2, wide: max > 4 })
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
    }
  }, [fit])

  const cls = ['pan', className, edges.wide ? 'is-wide' : '', edges.start ? 'at-start' : '', edges.end ? 'at-end' : '', fit ? 'is-fit' : ''].filter(Boolean).join(' ')
  return (
    <div className={cls}>
      <div
        ref={ref}
        className="pan-scroll"
        role="region"
        aria-label={label}
        tabIndex={0}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0 || !ref.current) return
          drag.current = { x: e.clientX, left: ref.current.scrollLeft, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !ref.current) return
          const dx = e.clientX - d.x
          if (Math.abs(dx) > 4) {
            d.moved = true
            ref.current.classList.add('is-dragging')
          }
          if (d.moved) ref.current.scrollLeft = d.left - dx
        }}
        onPointerUp={() => {
          ref.current?.classList.remove('is-dragging')
          setTimeout(() => (drag.current = null), 0)
        }}
        onPointerLeave={() => {
          ref.current?.classList.remove('is-dragging')
          drag.current = null
        }}
        onClickCapture={(e) => {
          if (drag.current?.moved) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
      >
        {children}
      </div>
      {edges.wide || fit ? (
        <div className="pan-tools">
          <span className="pan-hint">{fit ? 'Whole chart shown' : 'Drag or scroll sideways for older generations'}</span>
          <button type="button" className="pan-fit" onClick={() => setFit(!fit)} aria-pressed={fit}>
            {fit ? 'Actual size' : 'Fit to width'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
