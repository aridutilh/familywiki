import { fold } from '@/lib/fold'
import type { Place } from '@/lib/data'
import { glyphPath, type Outline } from '@/lib/outlines'
import { loadBasemap, loadNeighbors } from '@/lib/neighbors'

/**
 * The head of a place page: a band of map across the top of the page with the place in the middle, filled, its
 * neighbors outlined and named, fading out above the title; and the place's own outline beside the title
 * (PlaceShape). Every outline and the map come from the same projection, so the lines meet.
 */

const W = 1600
const H = 560
const r1 = (n: number) => Math.round(n * 10) / 10
/** Where the place sits: across the middle, a little below, so the land runs away from it to the horizon. */
const AT: [number, number] = [W * 0.5, H * 0.6]
/** Ground scale at the place: about 90 km across the near part of the view, the same on every page. */
const PX_PER_KM = W / 90
/** The camera: pitched down at TILT, D ground-pixels away. The horizon sits D / tan(TILT) above the place. */
const TILT = (42 * Math.PI) / 180
const D = 760
const SIN = Math.sin(TILT)
const COS = Math.cos(TILT)
/** Nothing nearer the camera than this depth is drawn (the ground passes under the viewer). */
const NEAR = D * 0.42
const YMAX = (D - NEAR) / SIN

type Pt = [number, number]
const area = (r: Pt[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1] }, 0) / 2
function centroid(r: Pt[]): Pt {
  const a = area(r)
  if (!a) return r[0]
  let x = 0
  let y = 0
  r.forEach((p, i) => {
    const q = r[(i + 1) % r.length]
    const c = p[0] * q[1] - q[0] * p[1]
    x += (p[0] + q[0]) * c
    y += (p[1] + q[1]) * c
  })
  return [x / (6 * a), y / (6 * a)]
}
function convexHull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const lo: Pt[] = []
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop()
    lo.push(q)
  }
  const hi: Pt[] = []
  for (const q of p.reverse()) {
    while (hi.length >= 2 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop()
    hi.push(q)
  }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)]
}
const inside = ([x, y]: Pt, r: Pt[]) => {
  let hit = false
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i]
    const [xj, yj] = r[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

/** Cut a flat ring or line at the near plane (Y = YMAX), so nothing passes behind the camera. */
function nearClip(pts: Pt[], closed: boolean): Pt[][] {
  if (closed) {
    const out: Pt[] = []
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length]
      const b = pts[i]
      const ina = a[1] <= YMAX
      const inb = b[1] <= YMAX
      if (inb) {
        if (!ina) out.push([a[0] + ((YMAX - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), YMAX])
        out.push(b)
      } else if (ina) out.push([a[0] + ((YMAX - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), YMAX])
    }
    return out.length > 2 ? [out] : []
  }
  const segs: Pt[][] = []
  let cur: Pt[] = []
  for (const p of pts) {
    if (p[1] <= YMAX) cur.push(p)
    else {
      if (cur.length > 1) segs.push(cur)
      cur = []
    }
  }
  if (cur.length > 1) segs.push(cur)
  return segs
}

export function PlaceMap({ place, outlines }: { place: Place; outlines: Record<string, Outline>; places?: Place[] }) {
  const towns = loadNeighbors(place.id)
  const base = loadBasemap(place.id)
  const own = outlines[place.id]
  if (!towns.length && !own && !base.land.length) return null
  // The town that is the place itself, filled, from the same boundaries as its neighbors so the lines meet: the
  // one of its name; otherwise the towns whose middle lies inside its outline (a city split into districts);
  // otherwise its own outline (a village inside a bigger town).
  const norm = (n: string) => fold(n).replace(/[^a-z]/g, '')
  const here =
    towns.find((t) => norm(t.name) === norm(place.name) && t.rings.some((r) => inside([place.lon, place.lat], r))) ||
    towns.find((t) => norm(t.name) === norm(place.name))
  const parts = here || !own ? [] : towns.filter((t) => {
    const big = t.rings.reduce((x, y) => (Math.abs(area(y)) > Math.abs(area(x)) ? y : x))
    return (own.rings as Pt[][]).some((r) => inside(centroid(big), r))
  })
  const hereRings = here?.rings || (parts.length ? parts.flatMap((t) => t.rings) : (own?.rings as Pt[][]) || [])
  const isHere = (t: (typeof towns)[number]) => t === here || parts.includes(t)

  // Flat ground first (pixels east and south of the place), sized so a city fits; then the camera.
  const kx = 111.32 * Math.cos((place.lat * Math.PI) / 180)
  const ky = 110.57
  const extent = Math.max(0, ...hereRings.flat().map(([lon, lat]) => Math.max(Math.abs(lon - place.lon) * kx, Math.abs(lat - place.lat) * ky * 1.6)))
  const s = extent ? Math.min(PX_PER_KM, (W * 0.16) / extent) : PX_PER_KM
  const flat = ([lon, lat]: Pt): Pt => [(lon - place.lon) * kx * s, -(lat - place.lat) * ky * s]
  const depth = (Y: number) => D - Y * SIN
  const cam = ([X, Y]: Pt): Pt => {
    const k = D / depth(Y)
    return [AT[0] + X * k, AT[1] + Y * COS * k]
  }
  const shape = (rings: Pt[][], closed: boolean) =>
    rings
      .flatMap((r) => nearClip(r.map(flat), closed))
      // Whole pixels: the map is drawn at 1600 wide, finer than any screen shows it.
      .map((r) => 'M' + r.map((p) => cam(p).map(Math.round).join(' ')).join('L') + (closed ? 'Z' : ''))
      .join('')
  const horizon = AT[1] - (COS / SIN) * D
  const cv = base.cover
  const coverD = cv && towns.length ? shape([[[cv[0], cv[1]], [cv[2], cv[1]], [cv[2], cv[3]], [cv[0], cv[3]]]], true) : ''

  // Names: the place's neighbors where they have room, nearer ones first, smaller with distance.
  const others = towns.filter((t) => !isHere(t))
  const nameable = (n: string) => n.length > 0
  const labels: { name: string; at: Pt; size: number }[] = []
  const taken: [number, number, number, number][] = []
  const own0 = cam(flat([place.lon, place.lat]))
  taken.push([own0[0] - 60, own0[1] - 20, own0[0] + 60, own0[1] + 20])
  const ranked = others
    .map((t) => {
      const big = t.rings.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a))
      const c = flat(centroid(big))
      const f = big.map(flat)
      const wKm = (Math.max(...f.map((p) => p[0])) - Math.min(...f.map((p) => p[0]))) / s
      return { name: t.name, c, wKm, d: Math.hypot(c[0], c[1]) }
    })
    .filter((t) => t.c[1] <= YMAX * 0.8)
    .sort((a, b) => a.d - b.d)
  for (const t of ranked) {
    if (!t.name || !nameable(t.name) || labels.length >= 16) continue
    const k = D / depth(t.c[1])
    const size = Math.max(8, Math.min(14, 12.5 * k))
    const [x, y] = cam(t.c)
    const w = t.name.length * size * 0.55
    if (x - w / 2 < 30 || x + w / 2 > W - 30 || y < horizon + 30 || y > H * 0.74) continue
    // A town has to be wide enough on the ground to carry its name at this distance.
    if (t.wKm * s * k < w * 0.9) continue
    const box: [number, number, number, number] = [x - w / 2 - 8, y - size, x + w / 2 + 8, y + size * 0.6]
    if (taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue
    taken.push(box)
    labels.push({ name: t.name, at: [x, y], size })
  }

  return (
    <svg className="ph-map" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="ph-fade-y" x1="0" y1="0" x2="0" y2="1">
          <stop offset={Math.max(0, (horizon + 10) / H)} stopColor="#fff" stopOpacity="0" />
          <stop offset={Math.max(0.2, (horizon + 120) / H)} stopColor="#fff" stopOpacity="1" />
          <stop offset="0.7" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.97" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ph-fade-x" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.16" stopColor="#fff" stopOpacity="1" />
          <stop offset="0.84" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        {coverD ? (
          <mask id="ph-mask-cover" maskUnits="userSpaceOnUse" x={-W} y={-H} width={3 * W} height={3 * H}>
            <rect x={-W} y={-H} width={3 * W} height={3 * H} fill="#fff" />
            <path d={coverD} fill="#000" />
          </mask>
        ) : null}
        <mask id="ph-mask-y" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          <rect width={W} height={H} fill="url(#ph-fade-y)" />
        </mask>
        <mask id="ph-mask-x" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}>
          <rect width={W} height={H} fill="url(#ph-fade-x)" />
        </mask>
      </defs>
      <g mask="url(#ph-mask-y)">
        <g mask="url(#ph-mask-x)">
          <rect className="ph-sea" x={0} y={r1(Math.max(0, horizon))} width={W} height={r1(H - Math.max(0, horizon))} />
          {/* Far off, the coarse coastline; near the place, where the towns cover all the land, the towns are the
              land and whatever they leave is water. */}
          <path className="ph-land" d={shape(base.land as Pt[][], true)} mask={coverD ? 'url(#ph-mask-cover)' : undefined} />
          <path className="ph-towns" d={shape(towns.flatMap((t) => t.rings) as Pt[][], true)} />
          <path className="ph-lake" d={shape(base.lakes as Pt[][], true)} />
          <path className="ph-other" d={shape(others.flatMap((t) => t.rings) as Pt[][], true)} />
          <path className="ph-river" d={shape(base.rivers as Pt[][], false)} />
          <path className="ph-road" d={shape(base.roads as Pt[][], false)} />
          {hereRings.length ? <path className="ph-here" d={shape(hereRings, true)} /> : null}
          {/* Rivers and bays inside the towns' own boundaries, where a basemap carries them as `water`,
              drawn over the place too, so an island city reads as islands. */}
          {base.water ? <path className="ph-lake ph-water" d={shape(base.water as Pt[][], true)} /> : null}
          {labels.map((l, i) => (
            <text key={i} className="ph-town" x={r1(l.at[0])} y={r1(l.at[1])} fontSize={r1(l.size)} textAnchor="middle">
              {l.name}
            </text>
          ))}
        </g>
      </g>
    </svg>
  )
}

/** The place's own outline, large, beside the title. */
export function PlaceShape({ outline }: { outline?: Outline }) {
  const d = glyphPath(outline, 120, 2)
  if (!d) return null
  return (
    <svg className="ph-specimen" viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}
