import fs from 'node:fs'
import { familyPath } from './family'

/**
 * The municipal boundaries around a place (OpenStreetMap, fetched by scripts/fetch-neighbors.mjs): each town's
 * name and outline as rings of [lon, lat]. Generated, but still checked: only numbers reach path data.
 */
export type Town = { name: string; rings: [number, number][][] }

export function loadNeighbors(id: string): Town[] {
  if (!/^[a-z0-9-]+$/.test(id)) return []
  try {
    const raw = JSON.parse(fs.readFileSync(familyPath('maps', 'neighbors', `${id}.json`), 'utf8'))
    if (!Array.isArray(raw)) return []
    const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n)
    return raw
      .map((t) => ({
        name: typeof t?.name === 'string' ? t.name.slice(0, 80) : '',
        rings: (Array.isArray(t?.rings) ? t.rings : [])
          .filter((r: unknown) => Array.isArray(r))
          .map((r: unknown[]) => r.filter((p): p is [number, number] => Array.isArray(p) && num(p[0]) && num(p[1])))
          .filter((r: unknown[]) => r.length >= 3),
      }))
      .filter((t) => t.rings.length)
  } catch {
    return []
  }
}

/** Natural Earth 10m land, lakes, rivers and main roads around a place (scripts/build-maps.py), as [lon, lat] lines. */
export type Basemap = {
  land: [number, number][][]
  lakes: [number, number][][]
  rivers: [number, number][][]
  roads: [number, number][][]
  /** Water areas (rivers, bays) that the towns' own boundaries run across, where fetched. */
  water?: [number, number][][]
  /** The box [west, south, east, north] inside which the towns cover all the land, so they are the coastline. */
  cover: [number, number, number, number] | null
}
export function loadBasemap(id: string): Basemap {
  const empty: Basemap = { land: [], lakes: [], rivers: [], roads: [], cover: null }
  if (!/^[a-z0-9-]+$/.test(id)) return empty
  try {
    const raw = JSON.parse(fs.readFileSync(familyPath('maps', 'basemap', `${id}.json`), 'utf8'))
    const num = (n: unknown) => typeof n === 'number' && Number.isFinite(n)
    const lines = (v: unknown) =>
      (Array.isArray(v) ? v : [])
        .filter((r: unknown) => Array.isArray(r))
        .map((r: unknown[]) => r.filter((p): p is [number, number] => Array.isArray(p) && num(p[0]) && num(p[1])))
        .filter((r: unknown[]) => r.length >= 2)
    const c = raw.cover
    const cover = Array.isArray(c) && c.length === 4 && c.every(num) ? (c as [number, number, number, number]) : null
    return { land: lines(raw.land), lakes: lines(raw.lakes), rivers: lines(raw.rivers), roads: lines(raw.roads), water: lines(raw.water), cover }
  } catch {
    return empty
  }
}
