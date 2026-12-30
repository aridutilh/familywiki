import { requireUser } from '@/lib/auth'
import { paletteItems } from '@/lib/palette'

export const dynamic = 'force-dynamic'

/**
 * The command palette's item list, fetched once when the palette first opens or when the browser is idle.
 * Signed-in only, never cached anywhere but in the page that asked.
 */
export async function GET() {
  await requireUser()
  return Response.json(paletteItems(), { headers: { 'Cache-Control': 'private, no-store' } })
}
