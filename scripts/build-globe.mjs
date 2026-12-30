// Writes world/globe.json: the world's land, largest lakes, country borders and larger rivers as simplified
// [lon, lat] lines, for the globe on the Places page and in the footer. State and province lines are kept only
// near the places in family/places.json, so the file stays small.
//
// Source: Natural Earth (public domain, naturalearthdata.com). Download these GeoJSON files into .ne/ (or point
// NE_DIR at another folder): ne_50m_land, ne_50m_lakes, ne_50m_admin_0_boundary_lines_land,
// ne_10m_admin_1_states_provinces_lines, ne_50m_rivers_lake_centerlines.
//
//   node scripts/build-globe.mjs
import fs from 'node:fs'
import path from 'node:path'
import { area, simplify } from './simplify.mjs'

const NE = process.env.NE_DIR || '.ne'
const FAMILY = process.env.FAMILY_DIR || 'family'
const load = (n) => JSON.parse(fs.readFileSync(path.join(NE, `${n}.geojson`), 'utf8')).features
const rings = (features, tol, minArea) => {
  const out = []
  for (const f of features) {
    const g = f.geometry
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
    for (const p of polys) {
      const r = p[0]
      if (area(r) < minArea) continue
      const s = simplify(r, tol).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10])
      if (s.length >= 4) out.push(s)
    }
  }
  return out
}
const land = rings(load('ne_50m_land'), 0.06, 0.08)
const lakes = rings(load('ne_50m_lakes'), 0.1, 2)

// Open lines (borders, rivers), simplified the same way; `keep` picks features, `box` clips to the given boxes.
const inBox = (box) => ([x, y]) => !box || box.some(([w, s, e, n]) => x >= w && x <= e && y >= s && y <= n)
const lines = (features, tol, keep = () => true, box = null) => {
  const out = []
  const ok = inBox(box)
  for (const f of features) {
    if (!keep(f.properties || {})) continue
    const g = f.geometry
    if (!g) continue
    const parts = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []
    for (const p of parts) {
      // Split a line where it leaves the box, so only the parts inside are kept.
      let run = []
      const flush = () => {
        if (run.length >= 2) {
          const s = simplify(run, tol).map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100])
          if (s.length >= 2 && Math.hypot(s[0][0] - s[s.length - 1][0], s[0][1] - s[s.length - 1][1]) + s.length * 0.01 > 0.06) out.push(s)
        }
        run = []
      }
      for (const pt of p) (ok(pt) ? run.push(pt) : flush())
      flush()
    }
  }
  return out
}

// A box of about 8 degrees around every place in the family bundle.
let places = []
try {
  places = JSON.parse(fs.readFileSync(path.join(FAMILY, 'places.json'), 'utf8')).places || []
} catch {}
const boxes = places.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).map((p) => [p.lon - 8, p.lat - 6, p.lon + 8, p.lat + 6])

const borders = lines(load('ne_50m_admin_0_boundary_lines_land'), 0.04)
const regions = boxes.length ? lines(load('ne_10m_admin_1_states_provinces_lines'), 0.04, () => true, boxes) : []
const rivers = lines(load('ne_50m_rivers_lake_centerlines'), 0.04, (p) => (p.scalerank ?? 9) <= 5)
fs.mkdirSync('world', { recursive: true })
fs.writeFileSync('world/globe.json', JSON.stringify({ land, lakes, borders, regions, rivers }))
console.log('land', land.length, 'rings; regions near', boxes.length, 'places; bytes', fs.statSync('world/globe.json').size)
