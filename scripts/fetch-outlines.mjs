// Fetches the boundary of every place in family/places.json and writes family/maps/outlines.json.
//   node scripts/fetch-outlines.mjs [--only id,id]
// France: the commune that contains the place's point, from geo.api.gouv.fr (official IGN contours).
// Elsewhere: the OpenStreetMap boundary named like the place near its point, from Nominatim (1 request a second).
// Each outline is simplified and stored as [lon, lat] rings, rounded to about 10 m.
import fs from 'node:fs'
import path from 'node:path'
import { area, simplify } from './simplify.mjs'

const UA = 'family-wiki-outline-fetch/1.0'
const FAMILY = process.env.FAMILY_DIR || 'family'
const places = JSON.parse(fs.readFileSync(path.join(FAMILY, 'places.json'), 'utf8')).places
fs.mkdirSync(path.join(FAMILY, 'maps'), { recursive: true })
const outFile = path.join(FAMILY, 'maps', 'outlines.json')
const out = fs.existsSync(outFile) ? JSON.parse(fs.readFileSync(outFile, 'utf8')) : {}
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Keeps the outer rings only, drops slivers, simplifies to ~1/250 of the shape's size. */
function tidy(geom) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.type === 'MultiPolygon' ? geom.coordinates : []
  let rings = polys.map((p) => p[0]).filter(Boolean)
  if (!rings.length) return null
  const biggest = Math.max(...rings.map(area))
  rings = rings.filter((r) => area(r) > biggest * 0.02)
  const xs = rings.flat().map((p) => p[0]), ys = rings.flat().map((p) => p[1])
  const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
  return rings.map((r) => simplify(r, size / 250).map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4])).filter((r) => r.length >= 4)
}

function inside(pt, rings) {
  return rings.some((r) => {
    let c = false
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j]
      if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c
    }
    return c
  })
}

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
  if (!res.ok) throw new Error(`${res.status} ${url}`)
  return res.json()
}

async function france(p) {
  const j = await get(`https://geo.api.gouv.fr/communes?lat=${p.lat}&lon=${p.lon}&fields=nom,code,contour,departement&format=geojson&geometry=contour`)
  const f = j.features?.[0]
  return f ? { rings: tidy(f.geometry), region: f.properties.departement?.nom || '', source: `IGN commune ${f.properties.code} ${f.properties.nom}` } : null
}

async function osm(p) {
  const d = 0.35
  const q = encodeURIComponent(p.name)
  const box = [p.lon - d, p.lat + d, p.lon + d, p.lat - d].join(',')
  const list = await get(`https://nominatim.openstreetmap.org/search?q=${q}&format=jsonv2&polygon_geojson=1&polygon_threshold=0.0002&viewbox=${box}&bounded=1&limit=8&addressdetails=1`)
  await sleep(1100)
  const cands = list
    .filter((r) => r.geojson && /Polygon/.test(r.geojson.type))
    .map((r) => ({ r, rings: tidy(r.geojson) }))
    .filter((c) => c.rings?.length)
  // Prefer the boundary that holds the point; among those, a city or town over a county.
  const rank = (c) => (inside([p.lon, p.lat], c.rings) ? 0 : 10) + (c.r.addresstype === 'county' || c.r.addresstype === 'state' ? 5 : 0) + (c.r.category === 'boundary' ? 0 : 2)
  cands.sort((a, b) => rank(a) - rank(b))
  const c = cands[0]
  return c ? { rings: c.rings, region: c.r.address?.state || c.r.address?.county || '', source: `OSM ${c.r.osm_type}/${c.r.osm_id} ${c.r.display_name.split(',').slice(0, 3).join(',')}`, held: inside([p.lon, p.lat], c.rings) } : null
}

for (const p of places) {
  if (only ? !only.includes(p.id) : out[p.id]) continue
  try {
    const r = p.country === 'France' ? await france(p) : await osm(p)
    if (!r) { console.log('NONE', p.id); continue }
    out[p.id] = { rings: r.rings, region: r.region, source: r.source }
    console.log(r.held === false ? 'FAR ' : 'ok  ', p.id.padEnd(26), r.rings.reduce((s, x) => s + x.length, 0), r.source)
  } catch (e) {
    console.log('ERR ', p.id, e.message)
  }
  if (p.country === 'France') await sleep(150)
  fs.writeFileSync(outFile, JSON.stringify(out))
}
