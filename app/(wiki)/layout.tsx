import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { requireUser } from '@/lib/auth'
import { allArticles, type Article } from '@/lib/content'
import { loadMedia, loadPlaces, loadTimeline } from '@/lib/data'
import { BackToTop } from './back-to-top'
import { CommandPalette, PaletteButton } from './command-palette'
import { Nav, type NavLink } from './nav'
import { Shortcuts } from './shortcuts'
import { Sidebar, type NavGroup } from './sidebar'
import { ThemeToggle } from './theme-toggle'
import { FooterGlobe } from './footer-globe'
import { Credit } from './credit'
import { family, sideNames } from '@/lib/family'

export const dynamic = 'force-dynamic'

/** The browser tab says the wiki's title (family.json). */
export async function generateMetadata(): Promise<Metadata> {
  await requireUser()
  const name = family().title
  return { title: { default: name, template: `%s · ${name}` }, icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }] } }
}

export const bucket = (side: string) => (['self', 'maternal', 'paternal'].includes(side) ? side : 'other')
const rank = (kind: string) => ({ person: 0, family: 1, place: 2, topic: 3 })[kind] ?? 4
const year = (s: string) => Number(s.match(/\b(1[5-9]\d\d|20\d\d)\b/)?.[1]) || 0
/** "1931–2004", "b. 1965", or nothing: the years a register would put beside a name. */
export function years(a: Pick<Article, 'born' | 'died' | 'kind'>): string {
  if (a.kind !== 'person') return ''
  const b = year(a.born)
  // A death known only within a range ("between 2013 and 2026") is shown as unknown, not as its first year.
  const d = /between|before|after|unknown/i.test(a.died || '') ? '?' : year(a.died)
  return b && d ? `${b}–${d}` : b ? `b. ${b}` : d && d !== '?' ? `d. ${d}` : ''
}

export default async function WikiLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser()
  const theme = (await cookies()).get('theme')?.value
  const themeInitial = theme === 'dark' || theme === 'system' ? theme : 'light'
  const everything = allArticles()
  const articles = everything.filter((a) => a.slug !== 'index' && a.kind !== 'meta')
  const names = sideNames()
  const GROUPS = [
    { key: 'self', label: names.self },
    { key: 'paternal', label: names.paternalGroup },
    { key: 'maternal', label: names.maternalGroup },
    { key: 'other', label: 'Places and topics' },
  ]
  // People nearest to the root person first, then family lines, then places and topics.
  const groups: NavGroup[] = GROUPS.map((g) => ({
    ...g,
    items: articles
      .filter((a) => bucket(a.side) === g.key)
      .sort((a, b) => rank(a.kind) - rank(b.kind) || year(b.born) - year(a.born) || a.title.localeCompare(b.title))
      .map((a) => ({ slug: a.slug, title: a.title, kind: a.kind, years: years(a) })),
  })).filter((g) => g.items.length)
  const timeline = loadTimeline()
  const has = (slug: string) => everything.some((a) => a.slug === slug)
  const links: NavLink[] = [
    { href: '/', label: 'Home' },
    { href: '/people', label: 'People' },
    { href: '/tree', label: 'Tree' },
    ...(timeline.length ? [{ href: '/timeline', label: 'Timeline' }] : []),
    ...(loadPlaces().length ? [{ href: '/places', label: 'Places' }] : []),
    ...(loadMedia().length ? [{ href: '/documents', label: 'Documents' }] : []),
    ...(has('questions') ? [{ href: '/questions', label: 'Questions' }] : []),
    ...(has('about') ? [{ href: '/about', label: 'About' }] : []),
  ]
  // The wordmark: the two family names joined by an ampersand, as on a printed title page.
  const f = family()

  return (
    <>
      <header className="top">
        <Link href="/" className="wordmark">
          {f.surnames.paternal} <i>&amp;</i> {f.surnames.maternal}
        </Link>
        <Nav links={links.filter((l) => l.href !== '/')} />
        <div className="top-tools">
          <PaletteButton />
          <ThemeToggle initial={themeInitial} />
        </div>
      </header>
      <div className="shell">
        <Sidebar groups={groups} slugs={articles.map((a) => a.slug)} />
        <main className="content">{children}</main>
      </div>
      <footer className="foot">
        <p>Private. Please do not share pages, screenshots or your passphrase outside the family.</p>
        <p>
          <Link href="/about">About this wiki</Link> · <Link href="/book">The whole record, for printing</Link>
        </p>
        <form method="post" action="/api/logout" className="foot-signout">
          <span>Signed in as {user.charAt(0).toUpperCase() + user.slice(1)}.</span> <button type="submit">Sign out</button>
        </form>
        <Credit />
      </footer>
      <FooterGlobe />
      <CommandPalette />
      <BackToTop />
      <Shortcuts />
    </>
  )
}
