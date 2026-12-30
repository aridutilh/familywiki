import { createHmac, scryptSync, timingSafeEqual, randomBytes } from 'node:crypto'

// The __Host- prefix means no other subdomain of your domain can plant or overwrite this cookie.
export const COOKIE = '__Host-wiki_session'
export const MAX_AGE = 60 * 60 * 24 * 30 // 30 days

type Payload = { u: string; k: string; iat: number; exp: number }

function secret(): string {
  const s = process.env.SESSION_SECRET
  // Fail closed: with no secret configured nobody gets in.
  if (!s || s.length < 32) throw new Error('SESSION_SECRET is missing or too short')
  return s
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url')

/** Ties a session to the passphrase it was opened with: change the passphrase and old sessions die. */
function fingerprint(stored: string): string {
  return createHmac('sha256', secret()).update(`fp:${stored}`).digest('base64url').slice(0, 16)
}

function sign(body: string): string {
  return createHmac('sha256', secret()).update(body).digest('base64url')
}

export function createSession(user: string): string {
  const now = Math.floor(Date.now() / 1000)
  const body = b64(JSON.stringify({ u: user, k: fingerprint(users()[user] || ''), iat: now, exp: now + MAX_AGE } satisfies Payload))
  return `${body}.${sign(body)}`
}

/** Returns the user name for a valid, unexpired, unrevoked session, otherwise null. Never throws. */
export function verifySession(token: string | undefined | null): string | null {
  try {
    if (!token) return null
    const [body, mac] = token.split('.')
    if (!body || !mac) return null
    const expected = Buffer.from(sign(body))
    const given = Buffer.from(mac)
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
    const p = JSON.parse(Buffer.from(body, 'base64url').toString()) as Payload
    if (typeof p.u !== 'string' || typeof p.exp !== 'number') return null
    if (p.exp < Math.floor(Date.now() / 1000)) return null
    // A login that has been removed from WIKI_USERS, or whose passphrase changed, stops working at once.
    const all = users()
    if (!Object.hasOwn(all, p.u) || p.k !== fingerprint(String(all[p.u]))) return null
    return p.u
  } catch {
    return null
  }
}

/**
 * WIKI_USERS is JSON: { "name": "scrypt:<salt b64url>:<hash b64url>" }, one entry per login. Make an entry with
 * `npm run hash -- "your passphrase"`. Only the hash is ever stored; the passphrase itself is never kept anywhere.
 */
export function users(): Record<string, string> {
  try {
    const parsed = JSON.parse(process.env.WIKI_USERS || '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, string>) : {}
  } catch {
    return {}
  }
}

/**
 * Passphrases are random words. Only their letters count: capitals, spaces, hyphens, dashes and line
 * breaks picked up when copying are all ignored. The words carry all the strength; none is lost here.
 */
export function tidy(password: string): string {
  return password.toLowerCase().replace(/[^a-z0-9]/g, '')
}

const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 }

/**
 * A passphrase must still be long once tidied; one made of symbols or non-Latin letters would tidy to nothing.
 * The demo passphrase ("demo-family") is 10 letters. For your own family, use four or more random words.
 */
export const MIN_LETTERS = 10

export function hashPassword(password: string): string {
  if (tidy(password).length < MIN_LETTERS) throw new Error(`a passphrase needs at least ${MIN_LETTERS} plain letters`)
  const salt = randomBytes(16)
  const hash = scryptSync(tidy(password), salt, 32, SCRYPT)
  return `scrypt:${b64(salt)}:${b64(hash)}`
}

/** Checks the passphrase against every login. Always does the same amount of work. */
export function checkPassword(password: string): string | null {
  let match: string | null = null
  const short = tidy(password).length < MIN_LETTERS // never matches; the hashing below still runs so timing says nothing
  const entries = Object.entries(users())
  // Burn one hash even when no logins exist, so timing says nothing.
  if (entries.length === 0) scryptSync(password, 'no-users-configured', 32, SCRYPT)
  for (const [name, stored] of entries) {
    const [scheme, saltB64, hashB64] = String(stored).split(":")
    if (scheme !== 'scrypt' || !saltB64 || !hashB64) continue
    const want = Buffer.from(hashB64, 'base64url')
    if (want.length < 16) continue // a damaged entry decodes to (nearly) nothing, and an empty hash would match anything
    const got = scryptSync(tidy(password), Buffer.from(saltB64, 'base64url'), want.length, SCRYPT)
    if (!short && want.length === got.length && timingSafeEqual(want, got)) match = name
  }
  return match
}
