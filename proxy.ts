import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { COOKIE, verifySession } from './lib/session'

const PUBLIC = new Set(['/login', '/api/login', '/robots.txt', '/og.png', '/icon.svg']) // og.png and icon.svg name no one

const DEV = process.env.NODE_ENV === 'development' // anything else gets the strict policy

/** A fresh nonce per request: only scripts Next itself emits may run, and pages may only talk to this site. */
function csp(nonce: string): string {
  return [
    "default-src 'none'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEV ? " 'unsafe-eval'" : ''}`,
    `style-src 'self'${DEV ? " 'unsafe-inline'" : ''}`,
    "img-src 'self'",
    "font-src 'self'",
    `connect-src 'self'${DEV ? ' ws:' : ''}`,
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    ...(DEV ? ["frame-src 'self'"] : []),
    DEV ? "frame-ancestors 'self'" : "frame-ancestors 'none'", // local preview frames a page at phone width
  ].join('; ')
}

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl
  const policy = csp(Buffer.from(crypto.randomUUID()).toString('base64'))
  const forward = new Headers(req.headers)
  forward.set('Content-Security-Policy', policy) // Next reads the nonce from here
  forward.set('x-wiki-path', pathname) // the not-found page suggests pages near the address asked for
  const pass = () => {
    const res = NextResponse.next({ request: { headers: forward } })
    res.headers.set('Content-Security-Policy', policy)
    return res
  }
  const user = verifySession(req.cookies.get(COOKIE)?.value)

  if (PUBLIC.has(pathname)) {
    if (user && pathname === '/login') return NextResponse.redirect(new URL('/', req.url))
    return pass()
  }

  if (!user) {
    if (pathname.startsWith('/api/') || req.method !== 'GET') {
      return new NextResponse('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } })
    }
    const res = NextResponse.redirect(new URL('/login', req.url))
    res.headers.set('Cache-Control', 'no-store')
    return res
  }

  const res = pass()
  res.headers.set('Cache-Control', 'private, no-store')
  return res
}

export const config = {
  // Everything is gated except the framework's own hashed assets, which hold no article text.
  matcher: ['/((?!_next/static/).*)'],
}
