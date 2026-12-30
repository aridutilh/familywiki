import { lasting } from './lasting'
import { getArticle } from './content'
import type { TimelineEvent } from './data'

const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** An article's text as it reads on the page, one paragraph a line: links become their words, footnotes and markup go. */
const proseFor = lasting((slug: string): string[] => {
  const a = getArticle(slug)
  if (!a) return []
  return a.body
    .split(/^## Sources\s*$/m)[0]
    .split(/\n\s*\n/)
    .filter((p) => !/^\s*(#|\[\^|[-*] |\|)/.test(p))
    .map((p) =>
      p
        // A footnote shows on the page as a number, so it breaks a run of words rather than vanishing.
        .replace(/\[\^[^\]]+\]/g, ' ¶ ')
        .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
        .replace(/\[\[([^\]]+)\]\]/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`]/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
})
const proseOf = (slug: string): string[] => proseFor(slug)

/** A word the browser will find as typed: letters and digits only, so no quote or dash the page may set differently. */
const plainWord = (w: string) => /^[\p{L}\p{N}]+[.,;:]?$/u.test(w)

/**
 * Where to read more about a dated event: the sentence in its article that tells it, as a link that scrolls to and
 * highlights those words (a text fragment), or the event's year on the timeline when no sentence clearly matches.
 */
export function eventHref(e: TimelineEvent, known: Set<string>): string {
  // Without a sentence to point at, the article itself; without an article, the event's year on the timeline.
  if (!known.has(e.slug)) return `/timeline#y${e.year}`
  const fallback = `/${e.slug}`
  const [, m, d] = (e.date || '').split('-').map(Number)
  const days = m && d ? [`${d} ${EN[m - 1]} ${e.year}`] : []
  const names = (e.title.match(/(?<!\p{L})\p{Lu}[\p{L}'-]{3,}/gu) || []).filter((n) => !EN.includes(n))
  let best: { words: string[]; at: number; score: number } | null = null
  for (const para of proseOf(e.slug)) {
    for (const s of para.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) {
      if (!s.includes(String(e.year))) continue
      const score = (days.some((x) => new RegExp(`(?<!\\d)${x}`).test(s)) ? 3 : 0) + names.filter((n) => s.includes(n)).length + 1
      if (!best || score > best.score) {
        const words = s.split(' ')
        best = { words, at: Math.max(0, words.findIndex((w) => w.includes(String(e.year)))), score }
      }
    }
  }
  if (!best || best.score < 2) return fallback
  // A run of plain words around the year that crosses no punctuation (the browser matches it exactly), up to eight.
  const { words, at } = best
  const ends = (w: string) => /[.,;:]$/.test(w)
  let lo = at
  let hi = at
  while (lo > 0 && plainWord(words[lo - 1]) && !ends(words[lo - 1]) && hi - lo < 7) lo--
  while (!ends(words[hi]) && hi < words.length - 1 && plainWord(words[hi + 1]) && hi - lo < 7) hi++
  const run = words.slice(lo, hi + 1).map((w, i, all) => (i === all.length - 1 ? w.replace(/[.,;:]$/, '') : w))
  if (!run.every((w) => /^[\p{L}\p{N}]+$/u.test(w)) || run.length < 3) return fallback
  const enc = (s: string) => encodeURIComponent(s).replace(/-/g, '%2D')
  return `/${e.slug}#:~:text=${enc(run.join(' '))}`
}
