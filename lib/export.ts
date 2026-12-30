import { allArticles, type Article } from './content'
import { loadJourneys, loadMedia, loadPlaces, loadTimeline, mediaSize, readMedia } from './data'
import { family } from './family'
import { zip } from './zip'

/**
 * "Export all research": everything the wiki shows, as plain files the family can keep, publish
 * elsewhere and carry on under their own name.
 * The research (articles as Markdown, data as JSON) is one small archive; the document images come in parts
 * that each stay under the platform's 4.5 MB response limit.
 */
const PART_BYTES = 3_800_000

export const wikiName = () => family().title
const fileBase = () => wikiName().toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

const yaml = (v: string) => JSON.stringify(v)

/** One article as a standalone Markdown file: wiki links become links between the exported files. */
function toMarkdown(a: Article, titles: Map<string, string>): string {
  const body = a.body
    .replace(/\[\[([a-z0-9-]+)\|([^\]]+)\]\]/g, (_, slug: string, label: string) => (titles.has(slug) ? `[${label}](${slug}.md)` : label))
    .replace(/\[\[([a-z0-9-]+)\]\]/g, (_, slug: string) => (titles.has(slug) ? `[${titles.get(slug)}](${slug}.md)` : slug))
  const head = [
    '---',
    `title: ${yaml(a.title)}`,
    `kind: ${a.kind}`,
    ...(a.relation ? [`relation: ${yaml(a.relation)}`] : []),
    ...(a.born ? [`born: ${yaml(a.born)}`] : []),
    ...(a.died ? [`died: ${yaml(a.died)}`] : []),
    ...(a.summary ? [`summary: ${yaml(a.summary)}`] : []),
    '---',
    '',
  ]
  return `${head.join('\n')}# ${a.title}\n\n${body.trim()}\n`
}

function readme(parts: number, count: number): string {
  const name = wikiName()
  const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return `# ${name}\n\nThis folder holds all the research in the family wiki as it stood on ${today}: ${count} articles with their sources, and the data behind the timeline, the places and the crossings.\n\nIt is yours to keep and to carry on. The articles are plain Markdown files (in \`articles/\`) that open in any text editor and import as they are into Obsidian, Notion, a site of your own or another wiki; links between articles point from one file to the next. The data is JSON (in \`data/\`).\n\nThe document images download separately, in ${parts} part${parts === 1 ? '' : 's'}, from the wiki's home page. Put them in a \`documents/\` folder beside this one: \`data/documents.json\` gives each one's title, date, caption and source.\n`
}

/** The document images, grouped into parts small enough to download in one response. */
export function documentParts(): string[][] {
  const parts: string[][] = []
  let size = 0
  for (const m of loadMedia()) {
    const bytes = mediaSize(m.file)
    if (!bytes) continue
    if (!parts.length || size + bytes > PART_BYTES) {
      parts.push([])
      size = 0
    }
    parts[parts.length - 1].push(m.file)
    size += bytes
  }
  return parts
}

export function researchArchive(): { name: string; data: Buffer } {
  const articles = allArticles().filter((a) => a.slug !== 'index')
  const titles = new Map(articles.map((a) => [a.slug, a.title]))
  const parts = documentParts().length
  const files = [
    { name: 'README.md', data: readme(parts, articles.length) },
    ...articles.map((a) => ({ name: `articles/${a.slug}.md`, data: toMarkdown(a, titles) })),
    { name: 'data/timeline.json', data: JSON.stringify(loadTimeline(), null, 2) },
    { name: 'data/places.json', data: JSON.stringify(loadPlaces(), null, 2) },
    { name: 'data/crossings.json', data: JSON.stringify(loadJourneys(), null, 2) },
    { name: 'data/documents.json', data: JSON.stringify(loadMedia(), null, 2) },
  ]
  return { name: `${fileBase()}-research.zip`, data: zip(files) }
}

export function documentsArchive(part: number): { name: string; data: Buffer } | null {
  const parts = documentParts()
  const files = parts[part - 1]
  if (!files) return null
  return {
    name: `${fileBase()}-documents-${part}-of-${parts.length}.zip`,
    data: zip(files.map((f) => ({ name: `documents/${f}`, data: readMedia(f) as Buffer }))),
  }
}
