// Usage: npm run hash -- "<passphrase>"   prints a WIKI_USERS line to put in .env.local
// Optional second argument: the login name (default "family").
import { scryptSync, randomBytes } from 'node:crypto'
const pw = process.argv[2]
const name = process.argv[3] || 'family'
if (!pw) { console.error('pass the passphrase as the first argument'); process.exit(1) }
// Keep in step with tidy() and MIN_LETTERS in lib/session.ts.
const letters = pw.toLowerCase().replace(/[^a-z0-9]/g, '')
if (letters.length < 10) { console.error('a passphrase needs at least 10 plain letters (a to z); accents and symbols do not count'); process.exit(1) }
const salt = randomBytes(16)
const hash = scryptSync(letters, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 })
const value = `scrypt:${salt.toString('base64url')}:${hash.toString('base64url')}`
console.log(`WIKI_USERS='${JSON.stringify({ [name]: value })}'`)
