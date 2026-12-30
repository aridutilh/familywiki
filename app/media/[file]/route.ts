import { cookies } from 'next/headers'
import { COOKIE, verifySession } from '@/lib/session'
import { readMedia } from '@/lib/data'

export const dynamic = 'force-dynamic'

/** Document images. They live in family/documents/, outside public/, so nothing is served without a session. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
  const user = verifySession((await cookies()).get(COOKIE)?.value)
  if (!user) return notFound()
  const { file } = await params
  const bytes = readMedia(file)
  if (!bytes) return notFound()
  const type = /\.png$/i.test(file) ? 'image/png' : 'image/jpeg'
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': type, 'Cache-Control': 'private, no-store', 'Content-Disposition': 'inline' },
  })
}
