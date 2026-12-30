import fs from 'node:fs'
import path from 'node:path'

/**
 * The world's land, lakes, borders and rivers as [lon, lat] rings, from world/globe.json (Natural Earth, public
 * domain; rebuild it with scripts/build-globe.mjs). This is not family data and ships with the starter.
 */
type Lines = [number, number][][]
export function loadGlobe(): { land: Lines; lakes: Lines; borders: Lines; regions: Lines; rivers: Lines } {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'world', 'globe.json'), 'utf8'))
    const ok = (r: unknown): r is [number, number][] => Array.isArray(r) && r.every((p) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n)))
    return { land: (raw.land || []).filter(ok), lakes: (raw.lakes || []).filter(ok), borders: (raw.borders || []).filter(ok), regions: (raw.regions || []).filter(ok), rivers: (raw.rivers || []).filter(ok) }
  } catch {
    return { land: [], lakes: [], borders: [], regions: [], rivers: [] }
  }
}

export type GlobeFrame = { lon: number; lat: number; zoom: number }
type Framed = { lat: number; lon: number; weight?: number }

/**
 * Where the globe first faces, and how close: the middle of the family's places, found as the mean of their unit
 * vectors (weighted by `weight`), so it works across the date line and in either hemisphere; then a zoom that fits
 * them all, closer for one country, the whole hemisphere for a family spread across oceans. Any of the three can be
 * fixed in family.json: "globe": { "lon": -60, "lat": -35, "zoom": 1.5 }.
 */
export function globeFrame(places: Framed[], fixed: Partial<GlobeFrame> = {}): GlobeFrame {
  const rad = Math.PI / 180
  const ok = places.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon))
  const unit = (p: { lat: number; lon: number }) => [Math.cos(p.lat * rad) * Math.cos(p.lon * rad), Math.cos(p.lat * rad) * Math.sin(p.lon * rad), Math.sin(p.lat * rad)]
  const weightOf = (p: Framed) => (p.weight && p.weight > 0 ? p.weight : 1)
  const mean = (list: Framed[]) => {
    let x = 0, y = 0, z = 0
    for (const p of list) {
      const [a, b, c] = unit(p)
      const w = weightOf(p)
      x += w * a
      y += w * b
      z += w * c
    }
    const len = Math.hypot(x, y, z)
    return len > 1e-9 ? { lon: Math.atan2(y, x) / rad, lat: Math.atan2(z, Math.hypot(x, y)) / rad } : { lon: 0, lat: 30 }
  }
  const angle = (a: number[], b: number[]) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / rad
  let center = ok.length ? mean(ok) : { lon: 0, lat: 30 }
  // Places spread round the world (say Argentina, South Africa and Australia) have a middle in empty ocean or
  // near a pole, with some places more than 70 degrees from it, out of sight. Then face the biggest cluster
  // instead: the place with the most weight within 50 degrees of it, and the middle of that group.
  const far = (m: { lat: number; lon: number }) => Math.max(0, ...ok.map((p) => angle(unit(p), unit(m))))
  if (ok.length && far(center) > 70) {
    let best: Framed[] = []
    let bestW = -1
    for (const p of ok) {
      const group = ok.filter((q) => angle(unit(p), unit(q)) <= 50)
      const w = group.reduce((n, q) => n + weightOf(q), 0)
      if (w > bestW) (bestW = w), (best = group)
    }
    center = mean(best)
  }
  const lon = Number.isFinite(fixed.lon) ? fixed.lon! : center.lon
  const lat = Number.isFinite(fixed.lat) ? fixed.lat! : center.lat
  // The widest angle between the center and any place: under about 30 degrees the globe comes closer.
  const c = unit({ lat, lon })
  let spread = 0
  for (const p of ok) spread = Math.max(spread, angle(unit(p), c))
  const auto = ok.length ? Math.max(1, Math.min(2, 20 / Math.max(spread, 8))) : 1
  const zoom = Number.isFinite(fixed.zoom) && fixed.zoom! > 0 ? Math.min(4, fixed.zoom!) : auto
  // The band looks across the globe from the south of the point it faces, so places south of that point sit low,
  // where the band fades out. Close up, turn a little further south so the whole group sits in the open middle.
  const tilt = Number.isFinite(fixed.lat) ? 0 : (zoom - 1) * spread * 0.6
  return { lon: Math.round(lon * 10) / 10, lat: Math.round(Math.max(-75, Math.min(75, lat - tilt)) * 10) / 10, zoom: Math.round(zoom * 100) / 100 }
}
