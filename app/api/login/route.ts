import { NextResponse } from 'next/server'
import { COOKIE, MAX_AGE, checkPassword, createSession } from '@/lib/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Best-effort throttle. Each server instance keeps its own counts, so the real
// defences are the long random passphrase and the slow hash; this just slows a
// script hammering one instance. A platform firewall rule sits in front as well.
const WINDOW = 15 * 60 * 1000
const PER_IP = 8
const hits = new Map<string, number[]>()

function throttled(key: string, limit: number): boolean {
  const now = Date.now()
  const list = (hits.get(key) || []).filter((t) => now - t < WINDOW)
  list.push(now)
  hits.set(key, list)
  if (hits.size > 5000) hits.clear()
  return list.length > limit
}

const back = (req: Request, code: string) =>
  NextResponse.redirect(new URL(`/login?e=${code}`, req.url), { status: 303, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: Request) {
  // Refuse cross-site form posts.
  const origin = req.headers.get('origin')
  const host = req.headers.get('host')
  // Browsers say where a form post came from in two ways. Trust Sec-Fetch-Site when present;
  // otherwise compare Origin with our own host. "Origin: null" alone proves nothing either way.
  const site = req.headers.get('sec-fetch-site')
  if (site) {
    if (site !== 'same-origin' && site !== 'none') return back(req, 'x')
  } else if (origin && origin !== 'null') {
    let originHost = ''
    try {
      originHost = new URL(origin).host
    } catch {}
    if (!host || originHost !== host) return back(req, 'x')
  }

  const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',')[0].trim()
  // No limit on your own machine while you work; it applies everywhere else.
  if (process.env.NODE_ENV !== 'development' && throttled(`ip:${ip}`, PER_IP)) return back(req, 'slow')

  let password = ''
  try {
    const form = await req.formData()
    password = String(form.get('password') || '')
  } catch {
    return back(req, '1')
  }
  if (!password || password.length > 200) return back(req, '1')

  await new Promise((r) => setTimeout(r, 350))
  const user = checkPassword(password)
  if (!user) {
    console.warn(`[wiki] failed login from ${ip}`)
    return back(req, '1')
  }

  console.log(`[wiki] login ok: ${user} from ${ip}`)
  const res = NextResponse.redirect(new URL('/', req.url), { status: 303, headers: { 'Cache-Control': 'no-store' } })
  res.cookies.set(COOKIE, createSession(user), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  })
  return res
}
