'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useMemo, useRef, useState, useLayoutEffect } from 'react'

/**
 * The globe at the head of the Places page: every place in the story and every crossing between them, on an
 * globe that turns under the pointer, seen through a camera (see View). A place or a crossing opens its own page. Drawn in SVG; the
 * path data is rebuilt each frame from [lon, lat] rings, so nothing is pre-projected and any face can be shown.
 */

export type GlobePlace = { id: string; name: string; lat: number; lon: number; side: string; weight: number; note: string }
export type GlobeJourney = { id: string; from: [number, number]; to: [number, number]; side: string; year?: number; title: string; label: string }

type Rot = { lon: number; lat: number }
type V3 = [number, number, number]
const RAD = Math.PI / 180
/**
 * The drawing and the camera looking at a globe of radius 1. The camera stands `dist` radii from the center,
 * raised `tilt` degrees south of the point the globe is turned to, and looks at `look`; `f` is the focal length
 * in drawing units and (cx, cy) where the line of sight lands. A far camera with no tilt is the plain globe.
 */
export type View = { w: number; h: number; dist: number; tilt: number; look: V3; f: number; cx: number; cy: number }
/** The whole globe in a square, seen from far off (as good as orthographic), 440 units in radius. */
const ROUND: View = { w: 1000, h: 1000, dist: 40, tilt: 0, look: [0, 0, 0], f: 440 * Math.sqrt(40 * 40 - 1), cx: 500, cy: 500 }
/** A band across the page: from low orbit over the Atlantic, looking north to the horizon, where the crossings run. */
/** Beside a journey's title: close in over the route, bleeding off the page's edge; f is fitted to the route. */
const SIDE: View = { w: 1000, h: 900, dist: 3, tilt: 18, look: [0, 0.05, 1], f: 2000, cx: 560, cy: 470 }
export const BAND: View = { w: 1600, h: 620, dist: 6, tilt: 40, look: [0, 0.6, 0.6], f: 4800, cx: 800, cy: 245 }
const r1 = (n: number) => Math.round(n * 10) / 10
const tone = (s: string) => (s === 'paternal' || s === 'maternal' ? s : 'self')

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / n, a[1] / n, a[2] / n]
}

type Box = [number, number, number, number]
type Cam = { C: V3; fwd: V3; right: V3; up: V3; f: number; cx: number; cy: number; hc: V3; hr: number; e1: V3; e2: V3; rpx: number; box: Box }
function camera(g: View): Cam {
  const C: V3 = [0, -g.dist * Math.sin(g.tilt * RAD), g.dist * Math.cos(g.tilt * RAD)]
  const fwd = unit(sub(g.look, C))
  const right = unit(cross(fwd, [0, 1, 0]))
  const up = cross(right, fwd)
  // The horizon: the circle of points whose tangent passes through the camera.
  const Ch = unit(C)
  const hc: V3 = [Ch[0] / g.dist, Ch[1] / g.dist, Ch[2] / g.dist]
  const hr = Math.sqrt(1 - 1 / (g.dist * g.dist))
  const e1: V3 = [1, 0, 0]
  const e2 = cross(Ch, e1)
  // Roughly how many drawing units a radian of turn moves the middle of the view: for dragging.
  const rpx = g.f / (g.dist - 1)
  // Shapes are cut to this box, a view's width beyond each edge: zoomed in, the land runs tens of thousands of
  // units off screen, and drawing all of it is what made the browser flash half-painted frames.
  const pad = Math.max(g.w, g.h)
  const box: Box = [-pad, -pad, g.w + pad, g.h + pad]
  return { C, fwd, right, up, f: g.f, cx: g.cx, cy: g.cy, hc, hr, e1, e2, rpx, box }
}

/** A polygon on screen cut to the box (Sutherland-Hodgman). */
function clipPoly(pts: [number, number][], [x0, y0, x1, y1]: Box): [number, number][] {
  if (pts.every(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) return pts
  const edges: [(p: [number, number]) => boolean, (a: [number, number], b: [number, number]) => [number, number]][] = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((x0 - a[0]) / (b[0] - a[0])) * (b[1] - a[1])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((x1 - a[0]) / (b[0] - a[0])) * (b[1] - a[1])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((y0 - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((y1 - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), y1]],
  ]
  let out = pts
  for (const [inside, at] of edges) {
    if (!out.length) break
    const next: [number, number][] = []
    for (let i = 0; i < out.length; i++) {
      const a = out[(i + out.length - 1) % out.length]
      const b = out[i]
      if (inside(b)) {
        if (!inside(a)) next.push(at(a, b))
        next.push(b)
      } else if (inside(a)) next.push(at(a, b))
    }
    out = next
  }
  return out
}

/** Path data for polylines on screen, each segment cut to the box (Liang-Barsky); null breaks a line. */
function clipLines(pts: ([number, number] | null)[], [x0, y0, x1, y1]: Box): string {
  let d = ''
  let pen: [number, number] | null = null
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if (!a || !b) continue
    let t0 = 0
    let t1 = 1
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const ok = ([p, q]: [number, number]) => {
      if (p === 0) return q >= 0
      const r = q / p
      if (p < 0) {
        if (r > t1) return false
        if (r > t0) t0 = r
      } else {
        if (r < t0) return false
        if (r < t1) t1 = r
      }
      return true
    }
    if (!([[-dx, a[0] - x0], [dx, x1 - a[0]], [-dy, a[1] - y0], [dy, y1 - a[1]]] as [number, number][]).every(ok)) continue
    const s0: [number, number] = [a[0] + t0 * dx, a[1] + t0 * dy]
    const s1: [number, number] = [a[0] + t1 * dx, a[1] + t1 * dy]
    if (!pen || pen[0] !== s0[0] || pen[1] !== s0[1]) d += `M${r1(s0[0])} ${r1(s0[1])}`
    d += `L${r1(s1[0])} ${r1(s1[1])}`
    pen = t1 === 1 ? b : null
  }
  return d
}
function screen(P: V3, k: Cam): [number, number] {
  const d = sub(P, k.C)
  const z = dot(d, k.fwd)
  return [k.cx + (k.f * dot(d, k.right)) / z, k.cy - (k.f * dot(d, k.up)) / z]
}
/** On the near side of the horizon. */
const seen = (P: V3, k: Cam, margin = 0) => dot(P, k.C) > 1 + margin
const horizonAt = (t: number, k: Cam): V3 => [0, 1, 2].map((i) => k.hc[i] + k.hr * (Math.cos(t) * k.e1[i] + Math.sin(t) * k.e2[i])) as V3
const horizonAngle = (P: V3, k: Cam) => Math.atan2(dot(P, k.e2), dot(P, k.e1))
/** The outline of the globe as the camera sees it. */
function silhouette(k: Cam): string {
  const pts = clipPoly(Array.from({ length: 180 }, (_, i) => screen(horizonAt((i / 180) * 2 * Math.PI, k), k)), k.box)
  if (pts.length < 3) return ''
  return 'M' + pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + 'Z'
}

/** Rotated unit vector: x right, y up, z out of the page toward the camera. */
function vec(lon: number, lat: number, rot: Rot): V3 {
  const l = (lon - rot.lon) * RAD
  const p = lat * RAD
  const p0 = rot.lat * RAD
  const cosP = Math.cos(p)
  return [cosP * Math.sin(l), Math.cos(p0) * Math.sin(p) - Math.sin(p0) * cosP * Math.cos(l), Math.sin(p0) * Math.sin(p) + Math.cos(p0) * cosP * Math.cos(l)]
}
/** The [lon, lat] under a point of the drawing, or null off the globe: the camera ray's first hit on the sphere. */
function unproject(x: number, y: number, rot: Rot, k: Cam): [number, number] | null {
  const a = (x - k.cx) / k.f
  const b = -(y - k.cy) / k.f
  const d = unit([0, 1, 2].map((i) => k.fwd[i] + a * k.right[i] + b * k.up[i]) as V3)
  const cd = dot(k.C, d)
  const disc = cd * cd - (dot(k.C, k.C) - 1)
  if (disc < 0) return null
  const t = -cd - Math.sqrt(disc)
  const P = [0, 1, 2].map((i) => k.C[i] + t * d[i]) as V3
  const p0 = rot.lat * RAD
  const sinP = Math.max(-1, Math.min(1, Math.cos(p0) * P[1] + Math.sin(p0) * P[2]))
  const l = Math.atan2(P[0], -Math.sin(p0) * P[1] + Math.cos(p0) * P[2])
  return [rot.lon + l / RAD, Math.asin(sinP) / RAD]
}
function proj(lon: number, lat: number, rot: Rot, k: Cam): [number, number, boolean] {
  const P = vec(lon, lat, rot)
  const [x, y] = screen(P, k)
  return [x, y, seen(P, k, 0.02)]
}

/**
 * A filled ring clipped at the horizon: each edge that crosses it is cut where it does, and the cut ends are
 * joined along the horizon the short way round, so a shape running behind the globe never draws chords across it.
 */
function ringPath(ring: [number, number][], rot: Rot, k: Cam): string {
  const v = ring.map(([lon, lat]) => vec(lon, lat, rot))
  const s = v.map((p) => dot(p, k.C) - 1)
  const start = s.findIndex((x) => x > 0)
  if (start < 0) return ''
  const out: [number, number][] = []
  const cut = (p: V3, q: V3, sp: number, sq: number) => {
    const t = sp / (sp - sq)
    return horizonAngle([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])], k)
  }
  let exit: number | null = null
  const n = v.length
  for (let i0 = 0; i0 <= n; i0++) {
    const i = (start + i0) % n
    const j = (i + 1) % n
    if (s[i] > 0) out.push(screen(v[i], k))
    if (i0 === n) break
    if (s[i] > 0 && s[j] <= 0) {
      exit = cut(v[i], v[j], s[i], s[j])
      out.push(screen(horizonAt(exit, k), k))
    } else if (s[i] <= 0 && s[j] > 0) {
      const entry = cut(v[j], v[i], s[j], s[i])
      if (exit !== null) {
        let d = entry - exit
        while (d > Math.PI) d -= 2 * Math.PI
        while (d < -Math.PI) d += 2 * Math.PI
        const steps = Math.ceil(Math.abs(d) / (3 * RAD))
        for (let st = 1; st < steps; st++) out.push(screen(horizonAt(exit + (d * st) / steps, k), k))
      }
      out.push(screen(horizonAt(entry, k), k))
      exit = null
    }
  }
  const cut2 = clipPoly(out, k.box)
  if (cut2.length < 3) return ''
  return 'M' + cut2.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + 'Z'
}

/** A line on the surface, broken wherever it passes behind. */
function linePath(pts: [number, number][], rot: Rot, k: Cam): string {
  return clipLines(
    pts.map(([lon, lat]) => {
      const [x, y, on] = proj(lon, lat, rot, k)
      return on ? ([x, y] as [number, number]) : null
    }),
    k.box,
  )
}

/** Points along the great circle between two places, raised above the surface in the middle like a flight. */
function arcPoints(a: [number, number], b: [number, number], liftScale = 1, n = 64): [number, number, number][] {
  const v = ([lat, lon]: [number, number]) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)]
  const A = v(a)
  const B = v(b)
  const dot = Math.min(1, Math.max(-1, A[0] * B[0] + A[1] * B[1] + A[2] * B[2]))
  const w = Math.acos(dot)
  if (w < 1e-6) return []
  const lift = Math.min(0.3, 0.05 + w * 0.2) * liftScale
  const out: [number, number, number][] = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const s = Math.sin(w) || 1
    const k1 = Math.sin((1 - t) * w) / s
    const k2 = Math.sin(t * w) / s
    const p = [A[0] * k1 + B[0] * k2, A[1] * k1 + B[1] * k2, A[2] * k1 + B[2] * k2]
    const lat = Math.atan2(p[2], Math.hypot(p[0], p[1])) / RAD
    const lon = Math.atan2(p[1], p[0]) / RAD
    out.push([lon, lat, 1 + lift * Math.sin(Math.PI * t)])
  }
  return out
}

/** A raised arc; hidden where the globe stands between it and the camera. */
function arcPath(pts: [number, number, number][], rot: Rot, k: Cam): string {
  const out: ([number, number] | null)[] = []
  for (const [lon, lat, h] of pts) {
    const u = vec(lon, lat, rot)
    const Q: V3 = [u[0] * h, u[1] * h, u[2] * h]
    // Does the line from the camera to the point meet the globe first?
    const dv = sub(Q, k.C)
    const A = dot(dv, dv)
    const B = 2 * dot(k.C, dv)
    const Cc = dot(k.C, k.C) - 1
    const disc = B * B - 4 * A * Cc
    const t = disc < 0 ? 2 : (-B - Math.sqrt(disc)) / (2 * A)
    out.push(t > 0.999 ? screen(Q, k) : null)
  }
  return clipLines(out, k.box)
}

function graticule(): [number, number][][] {
  const lines: [number, number][][] = []
  for (let lon = -180; lon < 180; lon += 15) lines.push(Array.from({ length: 73 }, (_, i) => [lon, -90 + i * 2.5] as [number, number]))
  for (let lat = -75; lat <= 75; lat += 15) lines.push(Array.from({ length: 145 }, (_, i) => [-180 + i * 2.5, lat] as [number, number]))
  return lines
}

export function Globe({
  land,
  lakes,
  borders = [],
  regions = [],
  rivers = [],
  places,
  journeys,
  start = { lon: 0, lat: 30 },
  focus,
  still = false,
  settle = true,
  view = 'round',
  zoom = 1,
}: {
  land: [number, number][][]
  lakes: [number, number][][]
  /** Country borders, regional borders and rivers: drawn once the globe is close enough to read them. */
  borders?: [number, number][][]
  regions?: [number, number][][]
  rivers?: [number, number][][]
  places: GlobePlace[]
  journeys: GlobeJourney[]
  start?: Rot
  /** A journey to show alone, the rest faint (the journey pages). */
  focus?: string
  /** No drift: the journey pages hold still until dragged. */
  still?: boolean
  /** Drift back to the starting view a few seconds after the reader lets go (on by default). */
  settle?: boolean
  /** round: the whole globe. band: its northern crescent across the page. */
  view?: 'round' | 'band' | 'side'
  /** Closer in than the view's own framing (1 is the view's own). */
  zoom?: number
}) {
  // Own ids for the gradients and the clip: the Places page shows two globes (its head and the footer).
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const base0 = view === 'band' ? BAND : view === 'side' ? SIDE : ROUND
  const base = zoom === 1 ? base0 : { ...base0, f: base0.f * zoom }
  // The side view zooms until the route fills about half the picture: a crossing of the ocean and a move
  // between neighboring towns both read at a glance.
  const g = useMemo(() => {
    if (view !== 'side' || !journeys.length) return base
    // Fit the route's ends into the open part of the picture (the page's fades hide the left and the
    // bottom), then move the line of sight so the route sits in the middle of that open part.
    const k0 = camera(base)
    const pts = journeys.flatMap((j) => [j.from, j.to]).map(([lat, lon]) => screen(vec(lon, lat, start), k0))
    const xs = pts.map((p) => p[0] - base.cx)
    const ys = pts.map((p) => p[1] - base.cy)
    const spanX = Math.max(...xs) - Math.min(...xs)
    const spanY = Math.max(...ys) - Math.min(...ys)
    const s = Math.max(spanX / (base.w * 0.3), spanY / (base.h * 0.22), 1e-6)
    const f = Math.min(16000, Math.max(1100, base.f / s))
    const r = f / base.f
    const midX = ((Math.max(...xs) + Math.min(...xs)) / 2) * r
    const midY = ((Math.max(...ys) + Math.min(...ys)) / 2) * r
    return { ...base, f, cx: base.w * 0.62 - midX, cy: base.h * 0.42 - midY }
  }, [view, journeys, start.lat, start.lon, zoom])
  // Zoom by wheel or trackpad pinch, over the globe only: the page keeps scrolling everywhere else.
  const [wz, setWz] = useState(1)
  const k = useMemo(() => camera(wz === 1 ? g : { ...g, f: g.f * wz }), [g, wz])
  const disc = useMemo(() => silhouette(k), [k])
  const router = useRouter()
  const [rot, setRot] = useState<Rot>(start)
  // The zoom animation works from refs, so wheel events between renders build on the latest state.
  const zoomTo = useRef(1)
  const zoomNow = useRef(1)
  const zoomRaf = useRef(0)
  const anchor = useRef<{ x: number; y: number; lon: number; lat: number } | null>(null)
  const rotNow = useRef<Rot>(start)
  const camNow = useRef(k)
  rotNow.current = rot
  camNow.current = k
  const [hover, setHover] = useState<{ kind: 'place' | 'journey'; id: string } | null>(null)
  const drag = useRef<{ x: number; y: number; rot: Rot; moved: boolean } | null>(null)
  const touched = useRef(false)
  const lastTouch = useRef(0)
  const paused = useRef(false)
  const svg = useRef<SVGSVGElement>(null)
  // Fit each label's tag to the text as drawn (the estimate above is only for the first paint).
  useLayoutEffect(() => {
    svg.current?.querySelectorAll<SVGAElement>('.gl-label').forEach((a) => {
      const t = a.querySelector('text')
      const r = a.querySelector('rect')
      if (!t || !r) return
      const b = t.getBBox()
      r.setAttribute('x', String(b.x - 4))
      r.setAttribute('y', String(b.y - 1))
      r.setAttribute('width', String(b.width + 8))
      r.setAttribute('height', String(b.height + 2))
    })
  })
  const sea = useRef<SVGPathElement>(null)
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const path = sea.current
      const m = el.getScreenCTM()
      if (!path || !m) return
      const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse())
      if (!path.isPointInFill(p)) return
      e.preventDefault()
      touched.current = true
      lastTouch.current = performance.now()
      // Pixels for a mouse wheel, lines for some; a pinch arrives as a wheel with ctrlKey and small deltas.
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY
      const rate = e.ctrlKey ? 0.01 : 0.0015
      const z = zoomTo.current
      zoomTo.current = Math.min(view === 'side' ? 4 : 12, Math.max(view === 'round' ? 0.6 : 0.4, z * Math.exp(-dy * rate)))
      // Zoom toward the pointer: the place under it stays under it as the globe grows.
      const at = unproject(p.x, p.y, rotNow.current, camNow.current)
      anchor.current = at ? { x: p.x, y: p.y, lon: at[0], lat: at[1] } : null
      if (!zoomRaf.current) zoomRaf.current = requestAnimationFrame(zoomStep)
    }
    // Each frame closes a fifth of the gap to the target zoom, then turns the globe so the anchor sits under the pointer.
    const zoomStep = () => {
      zoomRaf.current = 0
      const cur = zoomNow.current
      const target = zoomTo.current
      const next = Math.abs(target - cur) < cur * 0.002 ? target : cur + (target - cur) * 0.22
      zoomNow.current = next
      const kNext = camera(next === 1 ? g : { ...g, f: g.f * next })
      let r = rotNow.current
      const an = anchor.current
      if (an) {
        for (let i = 0; i < 3; i++) {
          const [sx, sy] = screen(vec(an.lon, an.lat, r), kNext)
          r = { lon: r.lon + ((sx - an.x) / kNext.rpx) * 57, lat: Math.max(-80, Math.min(80, r.lat - ((sy - an.y) / kNext.rpx) * 57)) }
        }
      }
      rotNow.current = r
      setRot(r)
      setWz(next)
      if (next !== target) zoomRaf.current = requestAnimationFrame(zoomStep)
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      cancelAnimationFrame(zoomRaf.current)
      zoomRaf.current = 0
    }
  }, [view, g])
  const grat = useMemo(graticule, [])
  const arcs = useMemo(() => journeys.map((j) => ({ j, pts: arcPoints(j.from, j.to, view === 'band' ? 0.35 : view === 'side' ? 0.6 : 1) })), [journeys, view])

  // A slow sway around the starting point until the reader takes hold of the globe.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // A still globe (the journey pages) doesn't sway, but still drifts home after being turned.
    const amp = still ? 0 : 14
    let raf = 0
    // The sway's own clock only runs while it moves, so stopping under the pointer and starting again pick up from
    // the same spot; the speed eases down to a stop and back up over about a second instead of jumping.
    let phase = 0
    let speed = 1
    let last = performance.now()
    const tick = (t: number) => {
      const dt = Math.min(t - last, 100)
      last = t
      const free = !touched.current && !drag.current
      speed += ((free && !paused.current ? 1 : 0) - speed) * Math.min(1, dt / 350)
      if (free && speed > 0.001 && !still) {
        phase += dt * speed
        setRot({ lon: start.lon + (Math.sin(phase / 9000) * amp) / zoom, lat: start.lat })
      } else if (settle && touched.current && !drag.current && !paused.current && t - lastTouch.current > 2500) {
        // Left alone after a drag or zoom: ease the turn and the zoom back to where the sway is, then let it sway on.
        const a = Math.min(1, dt / 600)
        const r = rotNow.current
        let dl = start.lon + (Math.sin(phase / 9000) * amp) / zoom - r.lon
        while (dl > 180) dl -= 360
        while (dl < -180) dl += 360
        const next = { lon: r.lon + dl * a, lat: r.lat + (start.lat - r.lat) * a }
        const z = zoomNow.current + (1 - zoomNow.current) * a
        zoomNow.current = zoomTo.current = Math.abs(z - 1) < 0.002 ? 1 : z
        rotNow.current = next
        setRot(next)
        setWz(zoomNow.current)
        if (Math.abs(dl) < 0.05 && Math.abs(next.lat - start.lat) < 0.05 && zoomNow.current === 1) {
          touched.current = false
          speed = 0
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [settle, start.lon, start.lat, still, zoom])

  const scale = useCallback(() => {
    const el = svg.current
    if (!el) return 1
    const b = el.getBoundingClientRect()
    // The drawing fills the box and is cut at the sides when the box is narrower (slice).
    return Math.min(g.w / b.width, g.h / b.height)
  }, [])

  const onDown = (e: React.PointerEvent) => {
    // No pointer capture yet: a plain click must still reach the place or crossing under it.
    drag.current = { x: e.clientX, y: e.clientY, rot, moved: false }
  }
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const px = scale()
    const dx = (e.clientX - d.x) * px
    const dy = (e.clientY - d.y) * px
    if (!d.moved && Math.hypot(dx, dy) > 4) {
      d.moved = true
      touched.current = true
      lastTouch.current = performance.now()
      ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    }
    if (d.moved) setRot({ lon: d.rot.lon - (dx / k.rpx) * 57, lat: Math.max(-80, Math.min(80, d.rot.lat + (dy / k.rpx) * 57)) })
  }
  const onUp = () => {
    setTimeout(() => (drag.current = null), 0)
  }
  /** A click opens a page, unless it ended a drag. */
  const go = (href: string) => (e: React.MouseEvent) => {
    e.preventDefault()
    if (drag.current?.moved) return
    router.push(href)
  }

  const visible = places
    .map((p) => ({ p, at: proj(p.lon, p.lat, rot, k) }))
    .filter(({ at }) => at[2])
    .sort((a, b) => a.p.weight - b.p.weight)
  // Names for the home places, kept apart from one another.
  const labels: { p: GlobePlace; x: number; y: number; w: number }[] = []
  const order = new Map(places.map((p, i) => [p.id, i]))
  const ranked = [...visible].sort((a, b) => b.p.weight - a.p.weight || (order.get(a.p.id) ?? 0) - (order.get(b.p.id) ?? 0))
  if (hover?.kind === 'place') ranked.sort((a, b) => Number(b.p.id === hover.id) - Number(a.p.id === hover.id))
  for (const { p, at } of ranked) {
    if (p.weight < (view === 'band' ? 2 : view === 'side' ? 0 : 3) && !(hover?.kind === 'place' && hover.id === p.id)) continue
    const wide = p.name.length * 8 + 16
    if (labels.some((l) => at[0] < l.x + l.w && at[0] + wide > l.x - 6 && Math.abs(l.y - at[1]) < 20)) continue
    labels.push({ p, x: at[0], y: at[1], w: wide })
  }
  const lit = hover?.kind === 'journey' ? hover.id : focus
  const caption = hover?.kind === 'place' ? places.find((p) => p.id === hover.id) : undefined
  const capJourney = hover?.kind === 'journey' ? journeys.find((j) => j.id === hover.id) : focus ? journeys.find((j) => j.id === focus) : undefined

  const mapLayer = useMemo(
    () => (
      <>
        <defs>
          <radialGradient id={`gl-shade-${uid}`} cx="0.38" cy="0.32" r="0.75">
            <stop offset="0" className="gl-s0" />
            <stop offset="1" className="gl-s1" />
          </radialGradient>
          <clipPath id={`gl-base-disc-${uid}`}>
            <path d={disc} />
          </clipPath>
        </defs>
        {/* The blurred halo only while the horizon is near the view: zoomed in, the disc is tens of thousands of
            pixels across and a blur that size makes the browser drop the layer for a frame (the flashing band). */}
        {k.rpx < 1400 ? <path d={disc} className="gl-halo" /> : null}
        <path ref={sea} d={disc} className="gl-sea" />
        <g clipPath={`url(#gl-base-disc-${uid})`}>
          {grat.map((l, i) => (
            <path key={i} d={linePath(l, rot, k)} className="gl-grat" />
          ))}
          <path d={land.map((r) => ringPath(r, rot, k)).join('')} className="gl-land" />
          <path d={lakes.map((r) => ringPath(r, rot, k)).join('')} className="gl-lake" />
          {/* k.rpx is pixels per radian of the near surface: borders from a continent's width (whole globe is ~450), regions and rivers once a country fills the view. */}
          {k.rpx >= 700 ? <path d={borders.map((l) => linePath(l, rot, k)).join('')} className="gl-border" /> : null}
          {k.rpx >= 2000 ? <path d={regions.map((l) => linePath(l, rot, k)).join('')} className="gl-region" /> : null}
          {k.rpx >= 2000 ? <path d={rivers.map((l) => linePath(l, rot, k)).join('')} className="gl-river" /> : null}
        </g>
        <path d={disc} fill={`url(#gl-shade-${uid})`} className="gl-light" />
        <path d={disc} className="gl-rim" />

      </>
    ),
    [rot, k, disc, land, lakes, borders, regions, rivers, grat, uid],
  )

  return (
    <div className={`globe globe-${view}${focus ? ' globe-focus' : ''}`}>
      {/* Two layers: the map underneath never changes on hover, so the browser keeps it painted, and only the
          small layer of lines, dots and names on top repaints. (One layer flashed when zoomed in: hovering repainted
          a map tens of thousands of pixels wide.) */}
      <svg viewBox={`0 0 ${g.w} ${g.h}`} preserveAspectRatio={view === 'round' ? 'xMidYMid meet' : view === 'side' ? 'xMinYMid slice' : 'xMidYMin slice'} className="globe-svg gl-base" aria-hidden="true">
        {mapLayer}
      </svg>
      <svg
        ref={svg}
        viewBox={`0 0 ${g.w} ${g.h}`}
        preserveAspectRatio={view === 'round' ? 'xMidYMid meet' : view === 'side' ? 'xMinYMid slice' : 'xMidYMin slice'}
        className="globe-svg gl-over"
        role="img"
        aria-label={"A globe of the places in the family's story and the crossings between them. Drag to turn it; scroll over it to zoom."}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerEnter={() => (paused.current = true)}
        onPointerLeave={() => {
          paused.current = false
          lastTouch.current = performance.now()
        }}
      >
        <defs>
          <clipPath id={`gl-disc-${uid}`}>
            <path d={disc} />
          </clipPath>
        </defs>
        <g className="gl-arcs" clipPath={view !== 'round' ? `url(#gl-disc-${uid})` : undefined}>
          {arcs.map(({ j, pts }) => {
            const d = arcPath(pts, rot, k)
            if (!d) return null
            const on = lit === j.id
            return (
              <a key={j.id} href={`/journey/${j.id}`} onClick={go(`/journey/${j.id}`)} onMouseEnter={() => setHover({ kind: 'journey', id: j.id })} onMouseLeave={() => setHover(null)} onFocus={() => setHover({ kind: 'journey', id: j.id })} onBlur={() => setHover(null)} aria-label={`${j.title}${j.year ? `, ${j.year}` : ''}`} className={`gl-arc tone-${tone(j.side)}${on ? ' on' : ''}${lit && !on ? ' dim' : ''}`}>
                <path d={d} className="gl-arc-hit" />
                <path d={d} className="gl-arc-line" />
              </a>
            )
          })}
        </g>

        <g className="gl-dots">
          {visible.map(({ p, at }) => (
            <a key={p.id} href={`/place/${p.id}`} onClick={go(`/place/${p.id}`)} onMouseEnter={() => setHover({ kind: 'place', id: p.id })} onMouseLeave={() => setHover(null)} onFocus={() => setHover({ kind: 'place', id: p.id })} onBlur={() => setHover(null)} aria-label={p.name} className={`gl-dot tone-${tone(p.side)} w${p.weight}${hover?.kind === 'place' && hover.id === p.id ? ' on' : ''}`}>
              <g transform={`translate(${r1(at[0])} ${r1(at[1])})`}>
                <circle r={14} className="gl-dot-hit" />
              <circle r={p.weight === 3 ? 5.5 : p.weight === 2 ? 4 : 3} className="gl-dot-mark" />
              </g>
            </a>
          ))}
        </g>
        <g className="gl-labels" aria-hidden="true">
          {labels.map(({ p, x, y }) => (
            // The name opens the place too; the dot stays the keyboard stop, so the name is skipped by Tab.
            <a key={p.id} href={`/place/${p.id}`} tabIndex={-1} onClick={go(`/place/${p.id}`)} onMouseEnter={() => setHover({ kind: 'place', id: p.id })} onMouseLeave={() => setHover(null)} className={`gl-label${hover?.kind === 'place' && hover.id === p.id ? ' on' : ''}`}>
              {(() => {
                // A soft tag behind the name, so crossing lines pass under the text and never through it.
                const fs = view === 'band' ? (p.weight === 3 ? 14.5 : 13) : view === 'side' ? 16 : 15
                const tx = x + (view === 'band' ? 4 : 9)
                const ty = y + (view === 'band' ? 20 : 4.5)
                const w = p.name.length * fs * 0.52
                return <rect x={r1(tx - 4)} y={r1(ty - fs * 0.82)} width={r1(w + 8)} height={r1(fs * 1.12)} rx={4} className="gl-label-bg" />
              })()}
              <text x={r1(x + (view === 'band' ? 4 : 9))} y={r1(y + (view === 'band' ? 20 : 4.5))} className={p.weight === 3 ? 'gl-l3' : undefined}>
                {p.name}
              </text>
            </a>
          ))}
        </g>
      </svg>
      <div className="globe-cap" aria-live="polite">
        {caption ? (
          <>
            <p className={`label tone-${tone(caption.side)}`}>{'Place'}</p>
            <p className="gc-title">{caption.name}</p>
            {caption.note ? <p className="gc-note">{caption.note}</p> : null}
          </>
        ) : capJourney ? (
          <>
            <p className={`label tone-${tone(capJourney.side)}`}>{capJourney.year ? `Crossing · ${capJourney.year}` : 'Crossing · year unknown'}</p>
            <p className="gc-title">{capJourney.title}</p>
            <p className="gc-note">{capJourney.label}</p>
          </>
        ) : (
          <p className="gc-hint">{'Drag to turn the globe. Select a place or a crossing to open its page.'}</p>
        )}
      </div>
    </div>
  )
}
