import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { allArticles, render, type Article } from '@/lib/content'
import { genOf, generationName, loadTree, numbers, peopleOn, type TreeData } from '@/lib/tree'
import { roman } from '../article-facts'
import { family, rootPossessive, sideNames } from '@/lib/family'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  return { title: 'The whole record, for printing' }
}

/** The parts of the book: the root person, each side, then what both sides share. */
function partsOf() {
  const n = sideNames()
  return [
    { key: 'self', label: n.self, note: 'Where the record starts.' },
    { key: 'paternal', label: n.paternalGroup, note: 'The father’s family, nearest generation first.' },
    { key: 'maternal', label: n.maternalGroup, note: 'The mother’s family, nearest generation first.' },
    { key: 'other', label: 'Both sides', note: 'What the two families share.' },
  ]
}
const part = (a: Article) => (['self', 'paternal', 'maternal'].includes(a.side) ? a.side : 'other')
const isPlace = (a: Article) => a.kind === 'place' || a.kind === 'topic'

/**
 * How many generations back from the root person an article's people stand: from the family tree when its people are
 * in it, otherwise read from the relation line ("great-great-aunt" is three back, "half-sister" none).
 */
function generation(a: Article, tree: TreeData | null, slot: Map<string, number>): number {
  if (tree) {
    const gens = peopleOn(tree, a.slug)
      .map((id) => slot.get(id))
      .filter((k): k is number => k !== undefined)
      .map(genOf)
    if (gens.length) return Math.min(...gens)
  }
  const m = a.relation.toLowerCase().match(/((?:great-)*)(grand)?(parent|father|mother|aunt|uncle|sister|brother|cousin|self)/)
  if (!m) return 99
  const greats = (m[1].match(/great-/g) || []).length
  const base = m[2] ? 2 : /parent|father|mother|aunt|uncle/.test(m[3]) ? 1 : 0
  return base + greats
}

/**
 * Every article on one page, in reading order, so the whole record can be printed or saved as a PDF:
 * a title page, the contents, then each part (the root person, each side, both sides) with its
 * people nearest generation first and its places and topics after them. Each chapter starts a new sheet.
 * Anchors are prefixed with the article's slug so that notes and headings do not collide, and links
 * between articles become jumps within the page.
 */
export default async function Book() {
  await requireUser()
  const all = allArticles()
  const known = new Map(all.map((a) => [a.slug, a.title]))
  const tree = loadTree()
  const slot = tree ? numbers(tree) : new Map<string, number>()
  const gen = new Map(all.map((a) => [a.slug, generation(a, tree, slot)]))
  const order = (a: Article, b: Article) =>
    Number(isPlace(a)) - Number(isPlace(b)) || (isPlace(a) ? 0 : (gen.get(a.slug) ?? 99) - (gen.get(b.slug) ?? 99)) || Number(a.kind === 'family') - Number(b.kind === 'family') || a.title.localeCompare(b.title)
  const parts = partsOf().map((p) => ({ ...p, items: all.filter((a) => a.slug !== 'index' && a.kind !== 'meta' && part(a) === p.key).sort(order) })).filter((p) => p.items.length)
  const articles = parts.flatMap((p) => p.items)
  const number = new Map(articles.map((a, i) => [a.slug, i + 1]))
  const html = (a: Article) =>
    render(a, known)
      // The printed record does not need what only helps on screen, and this page is several megabytes
      // already: no hover summaries on links, no "back to the citation" arrows (print hides them anyway)
      // and so no citation anchors for them to point at.
      .html.replace(/(<a href="[^"]*") title="[^"]*"/g, '$1')
      .replace(/ <span class="fn-back">.*?<\/span>| <a class="fn-back"[^>]*>↑<\/a>/g, '')
      .replace(/(<sup class="ref[^"]*") id="cite-\d+-\d+"/g, '$1')
      .replace(/ id="/g, ` id="${a.slug}--`)
      .replace(/ href="#/g, ` href="#${a.slug}--`)
      .replace(/ href="\/([a-z0-9-]+)"/g, (m, slug) => (known.has(slug) && slug !== 'index' ? ` href="#a-${slug}"` : m))
  const words = articles.reduce((n, a) => n + a.body.split(/\s+/).length, 0)
  const today = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  const genLabel = (a: Article) => {
    const g = gen.get(a.slug) ?? 99
    if (isPlace(a)) return a.kind === 'place' ? 'Place' : 'Topic'
    if (a.side === 'self') return ''
    if (g === 0) return `${rootPossessive()} generation`
    if (g === 99) return a.kind === 'family' ? 'Family' : ''
    return generationName(g)}

  return (
    <div className="book">
      <header className="book-title">
        <p className="eyebrow">{'A family record'}</p>
        <h1 className="book-name">
          {family().title}
        </h1>
        {(
          <>
        <p className="book-sub">
          {articles.length} chapters in {parts.length} parts, about {Math.round(words / 1000)},000 words, with their sources
        </p>
        <p className="book-date">Printed from the family wiki, {today}</p>
        <p className="book-note">
          The whole record on one page, for printing or saving as a PDF (File, then Print). Each chapter starts on a new sheet. The <Link href="/tree">family tree</Link>,{' '}
          <Link href="/timeline">timeline</Link> and <Link href="/places">maps</Link> print from their own pages.
        </p>
          </>
        )}
      </header>

      <nav className="book-contents" aria-labelledby="contents-h">
        <h2 id="contents-h" className="book-contents-h">
          {'Contents'}
        </h2>
        {parts.map((p, pi) => (
          <div key={p.key} className={`book-part-list side-${p.key === 'other' ? 'both' : p.key}`}>
            <h3>
              <span>{<>Part {roman(pi + 1)}</>}</span> {p.label}
            </h3>
            <ol>
              {p.items.map((a) => (
                <li key={a.slug}>
                  <span className="bc-n">{number.get(a.slug)}</span>
                  <a href={`#a-${a.slug}`}>{a.title}</a>
                  <span className="bc-gen">{genLabel(a)}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </nav>

      {parts.map((p, pi) => (
        <section key={p.key} className={`book-part side-${p.key === 'other' ? 'both' : p.key}`} aria-labelledby={`part-${p.key}`}>
          <header className="book-part-head">
            <p className="eyebrow">{<>Part {roman(pi + 1)}</>}</p>
            <h2 id={`part-${p.key}`}>{p.label}</h2>
            <p>{p.note}</p>
          </header>
          {p.items.map((a) => (
            <article key={a.slug} id={`a-${a.slug}`} className={`chapter side-${a.side} tone-${['self', 'paternal', 'maternal'].includes(a.side) ? a.side : 'both'}`}>
              <header className="chapter-head">
                <span className="chapter-n">{number.get(a.slug)}</span>
                <p className="eyebrow">{[genLabel(a), p.label].filter(Boolean).join(' · ')}</p>
                <h1 className="chapter-title">{a.title}</h1>
                {a.relation ? <p className="chapter-relation">{a.relation}</p> : null}
                {a.born || a.died ? <p className="chapter-dates">{([a.born && `Born ${a.born}`, a.died && `Died ${a.died}`]).filter(Boolean).join('. ')}</p> : null}
              </header>
              <div className="prose" dangerouslySetInnerHTML={{ __html: html(a) }} />
            </article>
          ))}
        </section>
      ))}
    </div>
  )
}
