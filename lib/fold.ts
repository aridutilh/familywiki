/**
 * Lower case with accents taken off ("Élise Brûlé" → "elise brule"), for slugs and for matching names typed in
 * search. Done with a table rather than Unicode decomposition so it behaves the same everywhere.
 */
const TABLE: Record<string, string> = {}
const ADD = (to: string, from: string) => { for (const c of from) TABLE[c] = to }
ADD('a', 'àáâãäåāăą'); ADD('c', 'çćĉċč'); ADD('d', 'ďđ'); ADD('e', 'èéêëēĕėęě'); ADD('g', 'ĝğġģ'); ADD('h', 'ĥħ')
ADD('i', 'ìíîïĩīĭįı'); ADD('j', 'ĵ'); ADD('k', 'ķ'); ADD('l', 'ĺļľŀł'); ADD('n', 'ñńņňŉ'); ADD('o', 'òóôõöøōŏő')
ADD('r', 'ŕŗř'); ADD('s', 'śŝşšș'); ADD('t', 'ţťŧț'); ADD('u', 'ùúûüũūŭůűų'); ADD('w', 'ŵ'); ADD('y', 'ýÿŷ'); ADD('z', 'źżž')
ADD('ae', 'æ'); ADD('oe', 'œ'); ADD('ss', 'ß')

export function fold(s: string): string {
  let out = ''
  for (const c of s.toLowerCase()) out += TABLE[c] ?? c
  return out
}
