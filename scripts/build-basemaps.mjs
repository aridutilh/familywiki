// Writes family/maps/basemap/<id>.json for every place in family/places.json: the coastline, lakes and larger
// rivers around it, clipped to a box about 300 km across, for the town map at the head of each place page. With
// no basemap the map is drawn from the town outlines alone (or not at all, if there are none).
//
// Source: Natural Earth (public domain, naturalearthdata.com). Download these GeoJSON files into .ne/ (or point
// NE_DIR at another folder): ne_10m_land, ne_50m_lakes, ne_50m_rivers_lake_centerlines.
//
//   node scripts/build-basemaps.mjs              every place that has no basemap yet
//   node scripts/build-basemaps.mjs --only a,b   these places, again
import fs from 'node:fs'
import path from 'node:path'
import { simplify } from './simplify.mjs'

const NE = process.env.NE_DIR || '.ne'
const FAMILY = process.env.FAMILY_DIR || 'family'
const OUT = path.join(FAMILY, 'maps', 'basemap')
const R = 1.4 // half the box, in degrees of latitude
fs.mkdirSync(OUT, { recursive: true })
const load = (n) => JSON.parse(fs.readFileSync(path.join(NE, `${n}.geojson`), 'utf8')).features
const places = JSON.parse(fs.readFileSync(path.join(FAMILY, 'places.json'), 'utf8')).places || []
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null
const todo = places.filter((p) => (only ? only.includes(p.id) : !fs.existsSync(path.join(OUT, `${p.id}.json`))))
if (!todo.length) process.exit(0)

const polys = (features) => features.flatMap((f) => (f.geometry?.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiPolygon' ? f.geometry.coordinates : []))
const linesOf = (features) => features.flatMap((f) => (f.geometry?.type === 'LineString' ? [f.geometry.coordinates] : f.geometry?.type === 'MultiLineString' ? f.geometry.coordinates : []))
const land = polys(load('ne_10m_land'))
const lakes = polys(load('ne_50m_lakes'))
const rivers = linesOf(load('ne_50m_rivers_lake_centerlines'))
const round = (r) => r.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4])

/** Sutherland-Hodgman: a closed ring clipped to the box [w, s, e, n]. */
function clipRing(ring, [w, s, e, n]) {
  const edges = [
    [(p) => p[0] >= w, (a, b) => [w, a[1] + ((w - a[0]) * (b[1] - a[1])) / (b[0] - a[0])]],
    [(p) => p[0] <= e, (a, b) => [e, a[1] + ((e - a[0]) * (b[1] - a[1])) / (b[0] - a[0])]],
    [(p) => p[1] >= s, (a, b) => [a[0] + ((s - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), s]],
    [(p) => p[1] <= n, (a, b) => [a[0] + ((n - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), n]],
  ]
  let out = ring
  for (const [inside, cut] of edges) {
    const src = out
    out = []
    for (let i = 0; i < src.length; i++) {
      const a = src[(i + src.length - 1) % src.length]
      const b = src[i]
      if (inside(b)) {
        if (!inside(a)) out.push(cut(a, b))
        out.push(b)
      } else if (inside(a)) out.push(cut(a, b))
    }
    if (!out.length) break
  }
  return out
}
const hits = (ring, [w, s, e, n]) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const [x, y] of ring) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y))
  return x1 >= w && x0 <= e && y1 >= s && y0 <= n
}
function clipLine(line, [w, s, e, n]) {
  const out = []
  let run = []
  for (const p of line) {
    if (p[0] >= w && p[0] <= e && p[1] >= s && p[1] <= n) run.push(p)
    else {
      if (run.length > 1) out.push(run)
      run = []
    }
  }
  if (run.length > 1) out.push(run)
  return out
}

for (const p of todo) {
  const dLon = R / Math.cos((p.lat * Math.PI) / 180)
  const box = [p.lon - dLon, p.lat - R, p.lon + dLon, p.lat + R]
  const area = (polys) =>
    polys
      .map((poly) => poly[0])
      .filter((r) => hits(r, box))
      .map((r) => clipRing(r, box))
      .filter((r) => r.length >= 3)
      .map((r) => round(simplify(r, 0.002)))
  const out = {
    land: area(land),
    lakes: area(lakes),
    rivers: rivers.filter((l) => hits(l, box)).flatMap((l) => clipLine(l, box)).map((l) => round(l)),
    roads: [],
    cover: null,
  }
  fs.writeFileSync(path.join(OUT, `${p.id}.json`), JSON.stringify(out))
  console.log(p.id.padEnd(20), out.land.length, 'land', out.lakes.length, 'lakes', out.rivers.length, 'rivers')
}
