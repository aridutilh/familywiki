/*
 * Kinship arithmetic on Ahnentafel slot numbers (1 is the root, 2k the father of k, 2k+1 the mother).
 * Pure functions with generic words only, so client components may use them: no names, no files.
 */

export type Side = 'self' | 'paternal' | 'maternal'

export const genOf = (k: number) => 31 - Math.clz32(k)

/** Which side of the family a slot sits on: its first step up from the root. */
export function sideOfSlot(k: number): Side {
  const g = genOf(k)
  if (g === 0) return 'self'
  return k - (1 << g) < 1 << (g - 1) ? 'paternal' : 'maternal'
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`
/** "", "great-", "great-great-", "3rd great-", ... */
export function greats(n: number): string {
  if (n <= 0) return ''
  if (n === 1) return 'great-'
  if (n === 2) return 'great-great-'
  return `${ordinal(n)} great-`
}

/** "father", "paternal grandmother", "maternal great-great-grandfather", "paternal 4th great-grandmother". */
export function kinship(k: number, withSide = true): string {
  const g = genOf(k)
  if (g === 0) return 'self'
  const male = k % 2 === 0
  const base = g === 1 ? (male ? 'father' : 'mother') : `${greats(g - 2)}grand${male ? 'father' : 'mother'}`
  return withSide && g >= 2 ? `${sideOfSlot(k)} ${base}` : base
}

/** The path from the root as words: "father's mother's father". */
export function kinPath(k: number): string {
  const g = genOf(k)
  const steps: string[] = []
  for (let b = g - 1; b >= 0; b--) steps.push((k >> b) & 1 ? 'mother' : 'father')
  return steps.join("'s ")
}

/** The dates of a life line, without the places: "1870–1932 · Brignais, Lyon" gives "1870–1932". */
export function lifeDates(life?: string): string {
  if (!life) return ''
  const head = life.split(' · ')[0]
  if (!/\d/.test(head)) return ''
  return head.split(', ')[0].trim()
}

/** The places of a life line: "1870–1932 · Brignais, Lyon" gives "Brignais, Lyon". */
export function lifePlaces(life?: string): string {
  if (!life) return ''
  const [head, ...rest] = life.split(' · ')
  if (rest.length) return rest.join(' · ')
  if (!/\d/.test(head)) return head
  const i = head.indexOf(', ')
  return i >= 0 ? head.slice(i + 2) : ''
}
