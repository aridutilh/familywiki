import { requireUser } from '@/lib/auth'
import { loadJourneys, loadPlaces } from '@/lib/data'
import { globeFrame, loadGlobe } from '@/lib/globe'
import { family } from '@/lib/family'
import { journeyIds } from '@/lib/outlines'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * The data for the globe at the foot of every page (footer-globe.tsx), fetched only when the reader scrolls near it:
 * the land, lakes and country borders, and the family's places and crossings, the same as the Places page.
 */
export async function GET() {
  await requireUser()
  const places = loadPlaces()
  const byId = new Map(places.map((p) => [p.id, p]))
  const journeys = journeyIds(loadJourneys())
    .filter((j) => byId.has(j.from) && byId.has(j.to))
    .map((j) => {
      const a = byId.get(j.from)!
      const b = byId.get(j.to)!
      return { id: j.id, from: [a.lat, a.lon], to: [b.lat, b.lon], side: j.side, year: j.year, title: `${a.name} to ${b.name}`, label: j.label }
    })
  const { land, lakes, borders } = loadGlobe()
  const frame = globeFrame(places, family().globe)
  const body = {
    land,
    lakes,
    borders,
    places: places.map((p) => ({ id: p.id, name: p.name, lat: p.lat, lon: p.lon, side: p.side, weight: p.weight, note: p.note })),
    journeys,
    start: { lon: frame.lon, lat: frame.lat },
    zoom: frame.zoom,
  }
  return Response.json(body, { headers: { 'Cache-Control': 'private, max-age=600' } })
}
