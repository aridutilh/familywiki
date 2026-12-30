import { requireUser } from '@/lib/auth'
import { documentsArchive, researchArchive } from '@/lib/export'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * GET /api/export?part=research  or  ?part=documents-<n>: the whole wiki as a ZIP (see lib/export.ts).
 * Signed-in only, never cached outside the browser that asked.
 */
export async function GET(req: Request) {
  await requireUser()
  const part = new URL(req.url).searchParams.get('part') || 'research'
  const m = /^documents-(\d{1,3})$/.exec(part)
  const out = part === 'research' ? researchArchive() : m ? documentsArchive(Number(m[1])) : null
  if (!out) return new Response('Not found', { status: 404 })
  return new Response(new Uint8Array(out.data), {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${out.name}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
