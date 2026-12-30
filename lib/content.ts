import fs from 'node:fs'
import path from 'node:path'
import matter from 'gray-matter'
import { createHash } from 'node:crypto'
import { marked } from 'marked'
import sanitizeHtml from 'sanitize-html'
import { lasting } from './lasting'
import { madePages } from './people'
import { familyPath } from './family'

const DIR = familyPath('articles')

export type Article = {
  slug: string
  title: string
  kind: string
  living: boolean | null
  born: string
  died: string
  relation: string
  side: string
  parents: string[]
  spouses: string[]
  children: string[]
  summary: string
  body: string
}

const list = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter(Boolean) : [])
const text = (v: unknown): string => (v == null ? '' : String(v))

function read(file: string): Article | null {
  try {
    // Only YAML front matter is ever parsed. gray-matter would otherwise run "---js" blocks as code.
    const refuse = { parse: () => ({}), stringify: () => '' }
    const { data, content } = matter(fs.readFileSync(path.join(DIR, file), 'utf8'), {
      language: 'yaml',
      engines: { js: refuse, javascript: refuse, coffee: refuse, coffeescript: refuse },
    })
    const slug = text(data.slug) && /^[a-z0-9-]+$/.test(text(data.slug)) ? text(data.slug) : file.replace(/\.md$/, '')
    return {
      slug,
      title: text(data.title) || slug,
      kind: text(data.kind) || 'topic',
      living: data.living === true ? true : data.living === false ? false : null,
      born: text(data.born),
      died: text(data.died),
      relation: text(data.relation),
      side: text(data.side) || 'none',
      parents: list(data.parents),
      spouses: list(data.spouses),
      children: list(data.children),
      summary: text(data.summary),
      body: content,
    }
  } catch {
    return null
  }
}

function written(): Article[] {
  if (!fs.existsSync(DIR)) return []
  return fs
    .readdirSync(DIR)
    .filter((f) => /^[a-z0-9-]+\.md$/.test(f))
    .map(read)
    .filter((a): a is Article => a !== null)
}
/** The pages made for people told only inside a family page (lib/people.ts). */
function made(pages: Article[]): Article[] {
  const by = new Map(pages.map((a) => [a.slug, a]))
  const have = new Set(by.keys())
  return madePages((slug) => by.get(slug) || null).filter((a) => !have.has(a.slug))
}

/** Every article, built once and kept (lib/lasting.ts). */
const everything = lasting((): Article[] => {
  const pages = written()
  return [...pages, ...made(pages)].sort((a, b) => a.title.localeCompare(b.title))
})
export function allArticles(): Article[] {
  return [...everything()]
}

export function getArticle(slug: string): Article | null {
  // Slugs are matched against a strict pattern, so a request can never reach outside the articles folder.
  if (!/^[a-z0-9-]+$/.test(slug)) return null
  return allArticles().find((x) => x.slug === slug) || null
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const anchor = (s: string) => s.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Articles quote the open web, so rendered markdown is reduced to plain formatting tags and http(s) or in-site links. */
function clean(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ['p', 'br', 'hr', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'em', 'strong', 'del', 'sup', 'sub', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td'],
    allowedAttributes: { a: ['href'], sup: ['class'], th: ['align'], td: ['align'] },
    allowedClasses: { sup: ['ref'] },
    allowedSchemes: ['http', 'https'],
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
  })
}

/**
 * True quotation marks and apostrophes. Runs on sanitized HTML and changes text between tags only, never a tag
 * or an attribute, and leaves code, preformatted text and web addresses alone.
 */
function typeset(html: string): string {
  let prev = ' ' // the last character of text seen, across tags, so a quote can open before <em> and close after it
  let skip = 0 // depth inside <code> or <pre>
  return html
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        if (/^<(code|pre)\b/i.test(part)) skip++
        else if (/^<\/(code|pre)>/i.test(part)) skip = Math.max(0, skip - 1)
        // A block starts or ends: the next quote opens.
        if (/^<\/?(p|li|h\d|td|th|blockquote|br|hr|ul|ol|tr|table|sup)\b/i.test(part)) prev = ' '
        return part
      }
      if (!part) return part
      if (skip) {
        prev = part.slice(-1)
        return part
      }
      return part
        .split(/(https?:\/\/[^\s<]+)/)
        .map((piece, i) => {
          if (i % 2) {
            prev = piece.slice(-1)
            return piece
          }
          let out = ''
          const text = piece.replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
          for (let j = 0; j < text.length; j++) {
            const c = text[j]
            const next = text[j + 1] || ''
            const opens = /[\s([{\u2014\u2013\u201c\u2018-]/.test(prev) || prev === ''
            if (c === '"') out += opens ? '\u201c' : '\u201d'
            else if (c === "'") {
              // An apostrophe inside or after a word, or before a year ("'90s"); otherwise an opening single quote.
              if (/[\p{L}\p{N}.,!?;:)\]]/u.test(prev) || (opens && /\d/.test(next))) out += '\u2019'
              else out += opens ? '\u2018' : '\u2019'
            } else out += c
            prev = c
          }
          return out
        })
        .join('')
    })
    .join('')
}

export type Rendered = { html: string; toc: { id: string; text: string }[] }

const RENDERED = new Map<string, Rendered>()
export const digest = (s: string) => createHash('sha1').update(s).digest('base64')
/**
 * An article as HTML. In production the result is kept per article (content is fixed for a
 * deployment); callers get their own copy of the contents list.
 */
export function render(article: Article, known: Map<string, string>): Rendered {
  if (process.env.NODE_ENV !== 'production') return renderNow(article, known)
  // The text itself is in the key (hashed): the home page renders several passages under one article's name.
  const key = [article.slug, article.title, digest(article.body), known.size].join('\u0000')
  let out = RENDERED.get(key)
  if (!out) RENDERED.set(key, (out = renderNow(article, known)))
  return { html: out.html, toc: out.toc.map((t) => ({ ...t })) }
}

function renderNow(article: Article, known: Map<string, string>): Rendered {
  let md = article.body.replace(/^\s*#\s+.*\n/, '') // the page prints its own title

  // Set fenced code aside so link and footnote rewriting cannot touch it.
  const fences: string[] = []
  md = md.replace(/^```[\s\S]*?^```[ \t]*$/gm, (block) => `@@FENCE${fences.push(block) - 1}@@`)

  // [[place:id|Name]]: a link to a place page.
  md = md.replace(/\[\[place:([a-z0-9-]+)(?:\|([^\]]+))?\]\]/g, (_, id: string, label?: string) => `[${(label || id).trim()}](/place/${id})`)
  // [[slug|Name]] and [[slug]]
  md = md.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target: string, label?: string) => {
    const slug = target.trim()
    // A page that does not exist keeps its label, or its name spelled out from the slug.
    const shown = (label || known.get(slug) || slug.split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')).trim()
    return known.has(slug) ? `[${shown}](/${slug === 'index' ? '' : slug})` : shown
  })

  // Footnotes: collect "[^n]: text" definitions, number them in order of first use.
  const defs = new Map<string, string>()
  let placed = false
  md = md.replace(/^\[\^([^\]]+)\]:[ \t]*(.*(?:\n(?!\[\^|\n|#).+)*)/gm, (_, key: string, body: string) => {
    defs.set(key, body.replace(/\n\s*/g, ' ').trim())
    if (placed) return ''
    placed = true
    return '@@REFS@@'
  })
  const order: string[] = []
  md = md.replace(/\[\^([^\]]+)\]/g, (_, key: string) => {
    if (!defs.has(key)) return ''
    if (!order.includes(key)) order.push(key)
    const n = order.indexOf(key) + 1
    return `<sup class="ref"><a href="#fn-${n}">${n}</a></sup>`
  })

  md = md.replace(/@@FENCE(\d+)@@/g, (_, i: string) => fences[Number(i)])
  let html = typeset(clean(marked.parse(md, { async: false, gfm: true }) as string))

  // Everything below works on sanitized output and only adds markup this file writes itself.
  // Each citation gets an id ("cite-3-2" is the second place note 3 is cited) so a note can link back to it.
  const cites = new Map<number, number>()
  html = html.replace(/(<\/sup>)?<sup class="ref"><a href="#fn-(\d+)">/g, (_, close: string | undefined, n: string) => {
    const k = (cites.get(Number(n)) || 0) + 1
    cites.set(Number(n), k)
    // A note number set right after another one is marked, so the page can put a comma between them.
    return `${close || ''}<sup class="ref${close ? ' ref-more' : ''}" id="cite-${n}-${k}"><a href="#fn-${n}" aria-label="Note ${n}">`
  })
  const letter = (i: number): string => (i < 26 ? String.fromCharCode(97 + i) : letter(Math.floor(i / 26) - 1) + letter(i % 26))
  const back = (n: number) => {
    const k = cites.get(n) || 0
    if (!k) return ''
    if (k === 1) return ` <a class="fn-back" href="#cite-${n}-1" aria-label="Back to where note ${n} is cited">↑</a>`
    const links = Array.from({ length: k }, (_, i) => `<a href="#cite-${n}-${i + 1}" aria-label="Back to citation ${i + 1} of note ${n}">${letter(i)}</a>`)
    return ` <span class="fn-back">↑ ${links.join(' ')}</span>`
  }
  const refs = order.length
    ? `<ol class="references">${order
        .map((key, i) => `<li id="fn-${i + 1}">${typeset(clean(marked.parseInline(defs.get(key) || '', { async: false }) as string))}${back(i + 1)}</li>`)
        .join('')}</ol>`
    : ''
  html = html.includes('@@REFS@@') ? html.replace(/<p>\s*@@REFS@@\s*<\/p>|@@REFS@@/, refs) : html + refs

  const toc: Rendered['toc'] = []
  html = html.replace(/<h2>(.*?)<\/h2>/g, (_, inner: string) => {
    const id = anchor(inner)
    toc.push({ id, text: inner.replace(/<[^>]+>/g, '') })
    return `<h2 id="${esc(id)}">${inner}</h2>`
  })
  // Outside links open in a new tab and never send this site's address along.
  html = html.replace(/<a href="(https?:[^"]+)"/g, '<a href="$1" target="_blank" rel="noopener noreferrer nofollow"')
  // A link to another article says what that article is when the pointer rests on it.
  const summaries = new Map(allArticles().map((a) => [a.slug, a.summary]))
  html = html.replace(/<a href="\/([a-z0-9-]+)"/g, (m, slug: string) => {
    const summary = summaries.get(slug)
    return summary ? `<a href="/${slug}" title="${esc(summary)}"` : m
  })
  return { html, toc }
}
