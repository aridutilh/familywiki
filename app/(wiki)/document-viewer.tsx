'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'

/*
 * The reading-room viewer. With scripts off it is a plain image fitted to the stage. With scripts on it
 * zooms toward the pointer (wheel, trackpad pinch, two-finger pinch on touch), pans by dragging, zooms on
 * double-click or double-tap, and answers + - 0 and the arrow keys. Positions are written through the
 * CSSOM (element.style.transform), which the content security policy allows; no style attribute is ever
 * rendered into the markup.
 */

type Props = { file: string; w: number; h: number; alt: string; shape: string; prevHref?: string; nextHref?: string }

type Api = { zoomBy: (f: number) => void; fit: () => void; full: () => void }

const PAD = 16 // breathing room around the page at fit
const MAX = 3 // 300% of the scan's own pixels: enough to read any pen stroke, before it turns to grain.

export function DocumentViewer({ file, w, h, alt, shape, prevHref, nextHref }: Props) {
  const L = (s: string) => (s)
  const router = useRouter()
  const wrap = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const full = useRef<HTMLImageElement>(null)
  const mini = useRef<HTMLDivElement>(null)
  const miniRect = useRef<HTMLSpanElement>(null)
  const api = useRef<Api | null>(null)
  const [ready, setReady] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [pct, setPct] = useState(0)
  const [zoomed, setZoomed] = useState(false)
  const [atMax, setAtMax] = useState(false)
  const [isFull, setIsFull] = useState(false)
  const [canFull, setCanFull] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    const st = stage.current
    const cv = canvas.current
    const wr = wrap.current
    if (!st || !cv || !wr) return
    let W = st.clientWidth
    let H = st.clientHeight
    let fit = Math.min((W - PAD * 2) / w, (H - PAD * 2) / h)
    let s = fit
    let x = (W - w * s) / 2
    let y = (H - h * s) / 2
    let animTimer = 0

    cv.style.width = `${w}px`
    cv.style.height = `${h}px`
    if (mini.current) {
      mini.current.style.width = `${Math.round((112 * w) / Math.max(w, h))}px`
      mini.current.style.height = `${Math.round((112 * h) / Math.max(w, h))}px`
    }

    const clamp = () => {
      const iw = w * s
      const ih = h * s
      x = iw <= W ? (W - iw) / 2 : Math.min(0, Math.max(W - iw, x))
      y = ih <= H ? (H - ih) / 2 : Math.min(0, Math.max(H - ih, y))
    }
    const apply = (animate = false) => {
      clamp()
      if (animate) {
        st.classList.add('is-anim')
        window.clearTimeout(animTimer)
        animTimer = window.setTimeout(() => st.classList.remove('is-anim'), 320)
      }
      cv.style.transform = `translate(${x}px, ${y}px) scale(${s})`
      const z = s > fit * 1.02
      st.classList.toggle('is-zoomed', z)
      setZoomed(z)
      setAtMax(s >= MAX * 0.999)
      setPct(Math.round(s * 100))
      const r = miniRect.current
      if (r && mini.current) {
        const k = mini.current.clientWidth / w
        const vx = Math.max(0, -x / s)
        const vy = Math.max(0, -y / s)
        r.style.left = `${vx * k}px`
        r.style.top = `${vy * k}px`
        r.style.width = `${Math.min(w - vx, W / s) * k}px`
        r.style.height = `${Math.min(h - vy, H / s) * k}px`
      }
    }
    const zoomAt = (factor: number, px: number, py: number, animate = false) => {
      const ns = Math.min(MAX, Math.max(fit, s * factor))
      x = px - (px - x) * (ns / s)
      y = py - (py - y) * (ns / s)
      s = ns
      apply(animate)
    }
    const toFit = () => {
      s = fit
      apply(true)
    }
    const point = (e: { clientX: number; clientY: number }) => {
      const b = st.getBoundingClientRect()
      return [e.clientX - b.left, e.clientY - b.top] as const
    }
    const toggleZoomAt = (px: number, py: number) => {
      if (s > fit * 1.3) toFit()
      else zoomAt(Math.max(1, fit * 2.6) / s, px, py, true)
    }

    // Wheel and trackpad pinch (which arrives as a wheel event with ctrlKey).
    const onWheel = (e: WheelEvent) => {
      const zoomIn = e.deltaY < 0
      if (!e.ctrlKey && s <= fit * 1.001 && !zoomIn) return // at fit, scrolling down moves the page
      e.preventDefault()
      let d = e.deltaY
      if (e.deltaMode === 1) d *= 16
      const [px, py] = point(e)
      zoomAt(Math.exp(-d * (e.ctrlKey ? 0.012 : 0.0025)), px, py)
    }

    // Pointers: one drags, two pinch. Double-tap on touch, double-click with a mouse.
    const pts = new Map<number, { x: number; y: number }>()
    let last: { d: number; mx: number; my: number } | null = null
    let lastTap = { t: 0, x: 0, y: 0 }
    let moved = 0
    let lastType = 'mouse'
    const pair = () => {
      const [a, b] = [...pts.values()]
      return { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }
    }
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if ((e.target as HTMLElement).closest('.dv-minimap')) return
      st.setPointerCapture(e.pointerId)
      const [px, py] = point(e)
      pts.set(e.pointerId, { x: px, y: py })
      moved = 0
      lastType = e.pointerType
      if (pts.size === 2) last = pair()
      st.classList.add('is-dragging')
      if (e.pointerType === 'touch') setTouched(true)
    }
    const onMove = (e: PointerEvent) => {
      const p = pts.get(e.pointerId)
      if (!p) return
      const [px, py] = point(e)
      const dx = px - p.x
      const dy = py - p.y
      p.x = px
      p.y = py
      moved += Math.abs(dx) + Math.abs(dy)
      if (pts.size >= 2 && last) {
        const now = pair()
        x += now.mx - last.mx
        y += now.my - last.my
        zoomAt(now.d / last.d, now.mx, now.my)
        last = now
      } else if (pts.size === 1) {
        x += dx
        y += dy
        apply()
      }
    }
    const onUp = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return
      const [px, py] = point(e)
      pts.delete(e.pointerId)
      if (pts.size < 2) last = null
      if (!pts.size) st.classList.remove('is-dragging')
      if (e.pointerType !== 'mouse' && e.type === 'pointerup' && moved < 10 && !pts.size) {
        const now = performance.now()
        if (now - lastTap.t < 320 && Math.hypot(px - lastTap.x, py - lastTap.y) < 30) {
          toggleZoomAt(px, py)
          lastTap = { t: 0, x: 0, y: 0 }
        } else lastTap = { t: now, x: px, y: py }
      }
    }
    const onDbl = (e: MouseEvent) => {
      if (lastType !== 'mouse') return // touch has its own double-tap above
      const [px, py] = point(e)
      toggleZoomAt(px, py)
    }

    // The minimap: press or drag on it to move the view there.
    const onMini = (e: PointerEvent) => {
      const m = mini.current
      if (!m) return
      e.preventDefault()
      e.stopPropagation()
      const go = (ev: PointerEvent) => {
        const b = m.getBoundingClientRect()
        const k = m.clientWidth / w
        const ix = (ev.clientX - b.left) / k
        const iy = (ev.clientY - b.top) / k
        x = W / 2 - ix * s
        y = H / 2 - iy * s
        apply()
      }
      go(e)
      m.setPointerCapture(e.pointerId)
      const up = () => {
        m.removeEventListener('pointermove', go)
        m.removeEventListener('pointerup', up)
      }
      m.addEventListener('pointermove', go)
      m.addEventListener('pointerup', up)
    }

    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]')) return
      const t = e.target as HTMLElement | null
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      const cx = W / 2
      const cy = H / 2
      const z = s > fit * 1.02
      const pan = Math.max(60, Math.min(W, H) * 0.2)
      switch (e.key) {
        case '+':
        case '=':
          zoomAt(1.5, cx, cy, true)
          break
        case '-':
        case '_':
          zoomAt(1 / 1.5, cx, cy, true)
          break
        case '0':
          toFit()
          break
        case 'ArrowLeft':
          if (z) {
            x += pan
            apply(true)
          } else if (prevHref) router.push(prevHref)
          else return
          break
        case 'ArrowRight':
          if (z) {
            x -= pan
            apply(true)
          } else if (nextHref) router.push(nextHref)
          else return
          break
        case 'ArrowUp':
          if (!z) return
          y += pan
          apply(true)
          break
        case 'ArrowDown':
          if (!z) return
          y -= pan
          apply(true)
          break
        default:
          return
      }
      e.preventDefault()
    }

    const onResize = () => {
      const wasFit = s <= fit * 1.001
      const cx = (W / 2 - x) / s
      const cy = (H / 2 - y) / s
      W = st.clientWidth
      H = st.clientHeight
      fit = Math.min((W - PAD * 2) / w, (H - PAD * 2) / h)
      if (wasFit || s < fit) s = fit
      x = W / 2 - cx * s
      y = H / 2 - cy * s
      apply()
    }
    const ro = new ResizeObserver(onResize)
    ro.observe(st)

    const fsEl = () => document.fullscreenElement || (document as Document & { webkitFullscreenElement?: Element }).webkitFullscreenElement
    const onFs = () => setIsFull(fsEl() === wr)
    const el = wr as HTMLDivElement & { webkitRequestFullscreen?: () => void }
    setCanFull(Boolean(el.requestFullscreen || el.webkitRequestFullscreen))

    api.current = {
      zoomBy: (f) => zoomAt(f, W / 2, H / 2, true),
      fit: toFit,
      full: () => {
        if (fsEl()) {
          const d = document as Document & { webkitExitFullscreen?: () => void }
          if (d.exitFullscreen) d.exitFullscreen()
          else d.webkitExitFullscreen?.()
        } else if (el.requestFullscreen) el.requestFullscreen().catch(() => {})
        else el.webkitRequestFullscreen?.()
      },
    }

    st.addEventListener('wheel', onWheel, { passive: false })
    st.addEventListener('pointerdown', onDown)
    st.addEventListener('pointermove', onMove)
    st.addEventListener('pointerup', onUp)
    st.addEventListener('pointercancel', onUp)
    st.addEventListener('dblclick', onDbl)
    mini.current?.addEventListener('pointerdown', onMini)
    window.addEventListener('keydown', onKey)
    document.addEventListener('fullscreenchange', onFs)
    document.addEventListener('webkitfullscreenchange', onFs)
    const m = mini.current
    // Hand over from the plain image to the live one in the same frame, so nothing jumps.
    apply()
    setReady(true)
    if (full.current?.complete && full.current.naturalWidth) setLoaded(true)

    return () => {
      ro.disconnect()
      window.clearTimeout(animTimer)
      st.removeEventListener('wheel', onWheel)
      st.removeEventListener('pointerdown', onDown)
      st.removeEventListener('pointermove', onMove)
      st.removeEventListener('pointerup', onUp)
      st.removeEventListener('pointercancel', onUp)
      st.removeEventListener('dblclick', onDbl)
      m?.removeEventListener('pointerdown', onMini)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('fullscreenchange', onFs)
      document.removeEventListener('webkitfullscreenchange', onFs)
    }
  }, [w, h, prevHref, nextHref, router])

  return (
    <div ref={wrap} className={`dv ${shape}${isFull ? ' is-full' : ''}`}>
      <div
        ref={stage}
        className={`dv-stage${ready ? ' is-live' : ''}${loaded ? ' is-loaded' : ''}`}
        role="region"
        aria-label={`${alt}. Zoomable image: use plus and minus to zoom, 0 to fit, arrow keys to move.`}
        tabIndex={0}
      >
        <div ref={canvas} className="dv-canvas">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="dv-thumb" src={`/media/t-${file}`} alt="" width={w} height={h} draggable={false} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={full} className="dv-full" src={`/media/${file}`} alt={alt} width={w} height={h} draggable={false} onLoad={() => setLoaded(true)} />
        </div>
        <div ref={mini} className={`dv-minimap${zoomed ? ' is-on' : ''}`} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/media/t-${file}`} alt="" draggable={false} />
          <span ref={miniRect} className="dv-minimap-rect" />
        </div>
        {ready && !loaded ? <span className="dv-loading">{L('Loading the full image')}</span> : null}
        {ready ? (
          <span className={`dv-hint${zoomed || touched ? ' is-gone' : ''}`} aria-hidden="true">
            <span className="dv-hint-mouse">{L('Scroll to zoom, drag to move, double-click to zoom in')}</span>
            <span className="dv-hint-touch">{L('Pinch to zoom, double-tap to zoom in')}</span>
          </span>
        ) : null}
      </div>
      {ready ? (
        <div className="dv-toolbar" role="toolbar" aria-label={L('Image controls')}>
          <button type="button" onClick={() => api.current?.zoomBy(1 / 1.5)} disabled={!zoomed} title={L('Zoom out (-)')}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="M6 8.5h5M12.6 12.6 17 17" />
            </svg>
            <span>{L('Zoom out')}</span>
          </button>
          <span className="dv-pct" aria-live="polite">
            {pct}%
          </span>
          <button type="button" onClick={() => api.current?.zoomBy(1.5)} disabled={atMax} title={L('Zoom in (+)')}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="M6 8.5h5M8.5 6v5M12.6 12.6 17 17" />
            </svg>
            <span>{L('Zoom in')}</span>
          </button>
          <span className="dv-sep" aria-hidden="true" />
          <button type="button" onClick={() => api.current?.fit()} disabled={!zoomed} title={L('Fit (0)')}>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" />
            </svg>
            <span>{L('Fit')}</span>
          </button>
          {canFull ? (
            <button type="button" onClick={() => api.current?.full()} title={L(isFull ? 'Exit full screen' : 'Full screen')}>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                {isFull ? <path d="M7 3v4H3M13 3v4h4M17 13h-4v4M3 13h4v4" /> : <path d="M3 8V3h5M12 3h5v5M17 12v5h-5M8 17H3v-5" />}
              </svg>
              <span>{L(isFull ? 'Exit full screen' : 'Full screen')}</span>
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
