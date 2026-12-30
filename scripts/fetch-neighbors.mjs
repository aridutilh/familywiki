#!/usr/bin/env node
/**
 * The town lines around every place, for the map at the head of its page: every municipality (OpenStreetMap
 * admin_level 8, the commune, comune or town) within about 15 km, from the Overpass API, simplified.
 * Writes family/maps/neighbors/<id>.json as [{ name, rings: [[lon, lat], ...][] }].
 *
 *   node scripts/fetch-neighbors.mjs            every place that has no file yet
 *   node scripts/fetch-neighbors.mjs --only a,b these places, again
 */
import fs from 'node:fs'
import path from 'node:path'
import { simplify, area } from './simplify.mjs'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..')
const FAMILY = path.resolve(ROOT, process.env.FAMILY_DIR || 'family')
const OUT = path.join(FAMILY, 'maps', 'neighbors')
// The main server is often overloaded; ask the mirrors in turn.
const APIS = ['https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass-api.de/api/interpreter']
const KM = 15
fs.mkdirSync(OUT, { recursive: true })

const places = JSON.parse(fs.readFileSync(path.join(FAMILY, 'places.json'), 'utf8')).places
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null
const todo = places.filter((p) => (only ? only.includes(p.id) : !fs.existsSync(path.join(OUT, `${p.id}.json`))))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Joins a relation's outer ways end to end into closed rings. */
function rings(rel) {
  const ways = rel.members.filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry?.length > 1).map((m) => m.geometry.map((g) => [g.lon, g.lat]))
  const out = []
  const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7
  while (ways.length) {
    let ring = ways.shift()
    let grew = true
    while (!same(ring[0], ring[ring.length - 1]) && grew) {
      grew = false
      for (let i = 0; i < ways.length; i++) {
        const w = ways[i]
        const end = ring[ring.length - 1]
        if (same(end, w[0])) ring = ring.concat(w.slice(1))
        else if (same(end, w[w.length - 1])) ring = ring.concat(w.slice(0, -1).reverse())
        else continue
        ways.splice(i, 1)
        grew = true
        break
      }
    }
    if (same(ring[0], ring[ring.length - 1]) && ring.length > 3) out.push(ring.slice(0, -1))
  }
  return out
}

async function query(p, level = 8) {
  const dLat = KM / 111.2
  const dLon = KM / (111.2 * Math.cos((p.lat * Math.PI) / 180))
  const bbox = [p.lat - dLat, p.lon - dLon, p.lat + dLat, p.lon + dLon].map((n) => n.toFixed(4)).join(',')
  const q = `[out:json][timeout:120];relation["boundary"="administrative"]["admin_level"="${level}"](${bbox});out geom;`
  for (let attempt = 0; attempt < 6; attempt++) {
    const API = APIS[attempt % APIS.length]
    const res = await fetch(API, { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'User-Agent': 'family-wiki-map-fetch/1.0' } })
    const body = await res.text()
    if (res.ok) {
      try {
        return JSON.parse(body)
      } catch {}
    }
    console.log(`  ${res.status} ${body.slice(0, 60).replace(/\s+/g, ' ')} from ${new URL(API).host}`)
    await sleep(5000 * (attempt + 1))
  }
  throw new Error('Overpass kept refusing')
}

async function fetchTowns(p, level) {
  const data = await query(p, level)
  const out = []
  for (const rel of data.elements.filter((e) => e.type === 'relation')) {
    const rs = rings(rel)
      .map((r) => simplify(r, 0.0005))
      .filter((r) => r.length >= 4 && Math.abs(area(r)) > 1e-6)
      .map((r) => r.map(([x, y]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4]))
    if (rs.length) out.push({ name: (/[^\u0000-\u024f\s'’-]/.test(rel.tags?.name || '') && (rel.tags?.['name:fr'] || rel.tags?.['name:en'])) || rel.tags?.name || '', rings: rs })
  }
  return out
}

for (const p of todo) {
  try {
    // Towns are admin level 8 in most of Europe and New England; where a country cuts its map another way,
    // or a place has few level-8 neighbors, take the next level up as well, then the next one down.
    let towns_ = await fetchTowns(p, 8)
    if (towns_.length < 3 || p.lon < -50) towns_ = [...towns_, ...(await fetchTowns(p, 7))]
    // Some countries draw only a few large districts at level 8 (Ireland's municipal districts; its electoral
    // divisions are level 9): when level 8 is that sparse, take the finer level if it has more.
    if (towns_.length < 6) {
      await sleep(4000)
      const finer = await fetchTowns(p, 9)
      if (finer.length > towns_.length) towns_ = finer
    }
    const towns = towns_
    fs.writeFileSync(path.join(OUT, `${p.id}.json`), JSON.stringify(towns))
    console.log(`${p.id}: ${towns.length} towns`)
  } catch (e) {
    console.log(`${p.id}: FAILED ${e.message}`)
  }
  await sleep(4000)
}
