'use client'

import { fold } from '@/lib/fold'
import { usePathname, useRouter } from 'next/navigation'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PaletteItem } from '@/lib/palette'
import { currentTheme, setTheme, ThemeIcon, type ThemeChoice } from './theme-toggle'

/* ---------- Events the other frame pieces use to talk to the palette ---------- */

export const OPEN_PALETTE = 'wiki:palette'
export const OPEN_KEYS = 'wiki:keys'
export const openPalette = () => window.dispatchEvent(new Event(OPEN_PALETTE))

/** True when the reader is typing somewhere, so single-letter shortcuts must stay out of the way. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el || !el.tagName) return false
  return el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)
}

/** "⌘" on a Mac, "Ctrl" elsewhere. Settled after the first paint so the server and browser agree. */
export function useModKey(): string {
  const [mod, setMod] = useState('⌘')
  useEffect(() => {
    const p = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || ''
    if (!/mac|iphone|ipad/i.test(p)) setMod('Ctrl ')
  }, [])
  return mod
}

/* ---------- The item list, fetched once per page load ---------- */

/**
 * The list of everything the palette can jump to comes from /api/palette (signed-in only) rather than
 * riding along in every page. It is asked for when the browser is idle, when the reader points at the
 * search button, or when the palette opens, whichever comes first, and kept in memory for this tab.
 * Nothing is written to storage.
 */
let itemsPromise: Promise<PaletteItem[]> | null = null
export function loadPaletteItems(): Promise<PaletteItem[]> {
  if (!itemsPromise) {
    itemsPromise = fetch('/api/palette', { credentials: 'same-origin', redirect: 'manual', headers: { Accept: 'application/json' } })
      .then((res) => {
        if (!res.ok) throw new Error(`palette ${res.status}`)
        return res.json()
      })
      .then((v: unknown) => {
        if (!Array.isArray(v)) throw new Error('palette shape')
        return v as PaletteItem[]
      })
      .catch((err) => {
        itemsPromise = null // let the next open try again
        throw err
      })
  }
  return itemsPromise
}

/* ---------- The button that sits in the top bar ---------- */

/**
 * Looks like a search field. Before scripts load it is an ordinary link to the search page,
 * so it works even when JavaScript is slow or off.
 */
export function PaletteButton({ className = '' }: { className?: string }) {
  const mod = useModKey()
  return (
    <a
      href="/search"
      className={`pal-button ${className}`.trim()}
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K /"
      onPointerEnter={warm}
      onFocus={warm}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
        e.preventDefault()
        openPalette()
      }}
    >
      <Magnifier />
      <span className="pal-button-text">{'Search'}</span>
      <kbd className="pal-button-kbd">
        {mod}K
      </kbd>
    </a>
  )
}

const warm = () => void loadPaletteItems().catch(() => {})

export function Magnifier({ className = 'pal-glass' }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className={className}>
      <circle cx="6.8" cy="6.8" r="4.6" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.3 10.3l3.9 3.9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  )
}

/* ---------- Matching ---------- */

type Word = { start: number; text: string }
type Prepared = { folded: string; map: number[]; words: Word[]; initials: string }

/** Lowercase, accents gone, and for every folded letter the index of the letter it came from. */
function prep(s: string): Prepared {
  let folded = ''
  const map: number[] = []
  for (let i = 0; i < s.length; i++) {
    for (const c of fold(s[i])) {
      folded += c
      map.push(i)
    }
  }
  const words: Word[] = []
  for (const m of folded.matchAll(/[a-z0-9]+/g)) words.push({ start: m.index ?? 0, text: m[0] })
  return { folded, map, words, initials: words.map((w) => w.text[0]).join('') }
}

/** Edit distance with swapped neighbors counted as one slip. */
function slips(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}

type Range = [number, number]
type Hit = { score: number; ranges: Range[] }

function matchToken(t: string, p: Prepared, ranged: boolean): Hit | null {
  let best: Hit | null = null
  const take = (score: number, ranges: Range[]) => {
    if (!best || score > best.score) best = { score, ranges: ranged ? ranges : [] }
  }
  p.words.forEach((w, k) => {
    if (w.text.startsWith(t)) take(100 + (k === 0 ? 10 : 0) + (w.text.length === t.length ? 15 : 0), [[w.start, w.start + t.length]])
  })
  if (best) return best
  if (t.length >= 2) {
    const at = p.folded.indexOf(t)
    if (at >= 0) return { score: 55, ranges: ranged ? [[at, at + t.length]] : [] }
  }
  // Small typos: one slip from four letters, two from seven. Hidden keywords only match plainly.
  if (!ranged) return null
  const allowed = t.length >= 7 ? 2 : t.length >= 4 ? 1 : 0
  if (allowed) {
    for (const w of p.words) {
      if (w.text.length < 3) continue
      const d = Math.min(slips(t, w.text.slice(0, t.length)), slips(t, w.text))
      if (d <= allowed) take(42 - d * 10, [[w.start, w.start + Math.min(w.text.length, t.length)]])
    }
    if (best) return best
  }
  // Letters in order inside one word ("smth" finds Smith).
  if (t.length >= 3) {
    for (const w of p.words) {
      const hits: Range[] = []
      let i = 0
      for (let j = 0; j < w.text.length && i < t.length; j++) if (w.text[j] === t[i]) hits.push([w.start + j, w.start + j + 1]), i++
      if (i === t.length && hits[0][0] === w.start) take(24, hits)
    }
  }
  return best
}

/** Initials: "jqa" is John Quincy Adams, "ca" is Charles Atwood. */
function matchInitials(q: string, p: Prepared): Hit | null {
  if (q.length < 2 || q.length > p.initials.length) return null
  const mark = (ks: number[]): Range[] => ks.map((k) => [p.words[k].start, p.words[k].start + 1])
  if (p.initials.startsWith(q)) return { score: 135 * q.length, ranges: mark(q.split('').map((_, k) => k)) }
  const ks: number[] = []
  let i = 0
  // Only short words ("J.", "of", "de") may be skipped.
  for (let k = 0; k < p.initials.length && i < q.length; k++) {
    if (p.initials[k] === q[i]) ks.push(k), i++
    else if (p.words[k].text.length > 2) break
  }
  if (i === q.length && ks[0] === 0) return { score: 95 * q.length, ranges: mark(ks) }
  return null
}

const tokens = (q: string) => prep(q).words.map((w) => w.text)

type Row = {
  key: string
  group: string
  title: string
  hint: string
  href?: string
  side?: string
  meta?: string
  thumb?: string
  kind: string
  act?: () => void
  marks?: boolean[]
  nav?: boolean
}
type Indexed = Row & { t: Prepared; k: Prepared }

function score(row: Indexed, parts: string[]): { score: number; marks: boolean[] } | null {
  let total = 0
  const ranges: Range[] = []
  let ok = true
  for (const part of parts) {
    const inTitle = matchToken(part, row.t, true)
    const inKeys = row.k.folded ? matchToken(part, row.k, false) : null
    const keyScore = inKeys ? inKeys.score * 0.45 : 0
    if (inTitle && inTitle.score >= keyScore) {
      total += inTitle.score
      ranges.push(...inTitle.ranges)
    } else if (inKeys) total += keyScore
    else ok = false
  }
  if (!ok) {
    const ini = matchInitials(parts.join(''), row.t)
    if (!ini) return null
    total = ini.score
    ranges.splice(0, ranges.length, ...ini.ranges)
  }
  const whole = parts.join(' ')
  if (row.t.folded.startsWith(whole)) total += 30
  else if (row.t.folded.includes(whole) && parts.length > 1) total += 30
  total -= row.title.length * 0.08
  if (row.nav) total += 6
  // People and their pages before the places and papers that share their name.
  total += ({ People: 60, Pages: 45, Places: 0, Timeline: -5, Documents: -5, Actions: 0 } as Record<string, number>)[row.group] ?? 0
  const marks = Array<boolean>(row.title.length).fill(false)
  for (const [s, e] of ranges) for (let j = s; j < e; j++) if (row.t.map[j] !== undefined) marks[row.t.map[j]] = true
  return { score: total, marks }
}

/* ---------- Recent places, kept for this tab only ---------- */

const RECENT = 'wiki-palette-recent'
function readRecent(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(RECENT) || '[]')
    return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string').slice(0, 6) : []
  } catch {
    return []
  }
}
function remember(href: string) {
  try {
    sessionStorage.setItem(RECENT, JSON.stringify([href, ...readRecent().filter((h) => h !== href)].slice(0, 6)))
  } catch {
    /* storage can be unavailable; recents are a nicety */
  }
}

/* ---------- The palette ---------- */

const ORDER = ['Recent', 'Go to', 'Pages', 'People', 'Places', 'Documents', 'Timeline', 'Actions']

const KIND: Record<string, string> = { Pages: 'page', People: 'person', Places: 'place', Documents: 'doc', Timeline: 'decade' }

function ActionIcon({ name }: { name: string }) {
  if (name === 'light' || name === 'dark' || name === 'system') return <ThemeIcon kind={name} />
  if (name === 'print')
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="theme-icon">
        <path d="M4.5 6V2.5h7V6M4.5 11.5h-2V6h11v5.5h-2M4.5 9.5h7v4h-7Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    )
  if (name === 'keys')
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="theme-icon">
        <rect x="1.8" y="4" width="12.4" height="8" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M4.5 6.6h.01M7 6.6h.01M9.5 6.6h.01M12 6.6h-.5M5.5 9.4h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    )
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="theme-icon">
      <path d="M9.5 2.5h-6v11h6M7 8h7M11.5 5.5 14 8l-2.5 2.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Drawn marks for the main sections, so the "Go to" list is not six identical pages. */
const NAV_ICON: Record<string, string> = {
  '/': 'M2.5 7.2 8 2.8l5.5 4.4M4 6.2v7.3h8V6.2M6.6 13.5V9.6h2.8v3.9',
  '/tree': 'M8 13.5V8.6M8 8.6 4.2 5.4M8 8.6l3.8-3.2M4.2 5.4V2.6M11.8 5.4V2.6M2.6 2.6h3.2M10.2 2.6h3.2M5.6 13.5h4.8',
  '/timeline': 'M2 8h12M4 6v4M8 5v6M12 6.5v3',
  '/places': 'M8 14s-4.3-4.2-4.3-7.3a4.3 4.3 0 0 1 8.6 0C12.3 9.8 8 14 8 14ZM8 8.4a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4Z',
  '/documents': 'M4 1.8h5.4L12.5 5v9.2H4ZM9.2 1.8V5h3.3M6 8h4.4M6 10.4h4.4',
  '/about': 'M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4ZM8 7.2v4M8 4.9v.1',
  '/questions': 'M8 14.2A6.2 6.2 0 1 0 8 1.8a6.2 6.2 0 0 0 0 12.4ZM6.2 6.3a1.9 1.9 0 1 1 2.6 1.8c-.5.2-.8.6-.8 1.1v.5M8 11.4v.1',
}
function NavIcon({ href }: { href: string }) {
  return (
    <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true" className="theme-icon">
      <path d={NAV_ICON[href]} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function signOut() {
  const form = document.createElement('form')
  form.method = 'post'
  form.action = '/api/logout'
  form.hidden = true
  document.body.appendChild(form)
  form.submit()
}

function Title({ text, marks }: { text: string; marks?: boolean[] }) {
  if (!marks || !marks.some(Boolean)) return <>{text}</>
  const out: React.ReactNode[] = []
  let i = 0
  while (i < text.length) {
    const on = marks[i]
    let j = i
    while (j < text.length && marks[j] === on) j++
    out.push(on ? <b key={i} className="pal-hit">{text.slice(i, j)}</b> : <Fragment key={i}>{text.slice(i, j)}</Fragment>)
    i = j
  }
  return <>{out}</>
}

const NO_ITEMS: PaletteItem[] = []

export function CommandPalette() {
  const L = (s: string) => (s)
  const [items, setItems] = useState<PaletteItem[] | null>(null)
  const [failed, setFailed] = useState(false)
  const fetchItems = useCallback(() => {
    setFailed(false)
    loadPaletteItems().then(setItems, () => setFailed(true))
  }, [])
  const router = useRouter()
  const pathname = usePathname()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const opener = useRef<Element | null>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [recent, setRecent] = useState<string[]>([])
  const [theme, setThemeState] = useState<ThemeChoice>('system')

  const show = useCallback(() => {
    if (dialog.current?.open) return
    opener.current = document.activeElement
    setQuery('')
    setActive(0)
    setRecent(readRecent())
    setThemeState(currentTheme())
    setOpen(true)
  }, [])

  // Fetch the list once the page has settled, so the first open is usually instant.
  useEffect(() => {
    if (items) return
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void }
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(fetchItems, { timeout: 4000 })
      return () => w.cancelIdleCallback?.(id)
    }
    const id = window.setTimeout(fetchItems, 1500)
    return () => window.clearTimeout(id)
  }, [items, fetchItems])
  // Opening it before then (or after a failed try) asks right away.
  useEffect(() => {
    if (open && !items) fetchItems()
  }, [open, items, fetchItems])
  const hide = useCallback(() => setOpen(false), [])

  // Open and close the real dialog; put focus back where it was.
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      input.current?.focus()
    } else if (!open && d.open) {
      d.close()
      const back = opener.current as HTMLElement | null
      if (back && document.contains(back) && back !== document.body) back.focus({ preventScroll: true })
    }
  }, [open])

  // Cmd-K or Ctrl-K anywhere; "/" when no field has focus.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (dialog.current?.open) hide()
        else if (!document.querySelector('dialog[open]')) show()
        return
      }
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !isTyping(e.target) && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        show()
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener(OPEN_PALETTE, show)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(OPEN_PALETTE, show)
    }
  }, [show, hide])

  // Every page visited in this tab counts as a recent place.
  useEffect(() => {
    if (pathname) remember(pathname)
  }, [pathname])

  const indexed: Indexed[] = useMemo(
    () =>
      (items || NO_ITEMS).map((it, i) => ({
        key: `i${i}`,
        group: it.group,
        title: it.title,
        hint: it.hint,
        href: it.href,
        side: it.side,
        meta: it.meta,
        thumb: it.thumb,
        nav: it.nav,
        kind: KIND[it.group] || 'page',
        t: prep(it.title),
        k: prep(it.keywords || ''),
      })),
    [items],
  )

  const actions: Indexed[] = useMemo(() => {
    const a: [string, string, string, string, () => void][] = [
      ['dark', 'Switch to dark', 'Ink on dark paper', 'theme night mode', () => setTheme('dark')],
      ['light', 'Switch to light', 'Ink on light paper', 'theme day mode', () => setTheme('light')],
      ['system', 'Use system setting', 'Follow this device', 'theme auto automatic', () => setTheme('system')],
      ['keys', 'Keyboard shortcuts', 'Every key the site listens for', 'help keys hotkeys', () => window.dispatchEvent(new Event(OPEN_KEYS))],
      ['print', 'Print this page', 'Or save it as a PDF', 'paper pdf', () => window.setTimeout(() => window.print(), 80)],
      ['out', 'Sign out', 'End this session on this device', 'log out logout leave', signOut],
    ]
    return a.map(([icon, title, hint, keywords, act]) => ({
      key: `a-${icon}`,
      group: 'Actions',
      title: L(title),
      hint: L(hint),
      kind: `act-${icon}`,
      meta: icon === theme ? L('Current') : '',
      act,
      t: prep(L(title)),
      k: prep(keywords),
    }))
  }, [theme]) // eslint-disable-line react-hooks/exhaustive-deps

  const q = query.trim()
  const groups = useMemo(() => {
    const out: { name: string; rows: Row[]; total: number }[] = []
    if (!q) {
      const byHref = new Map<string, Indexed>()
      for (const it of indexed) if (it.href && !byHref.has(it.href)) byHref.set(it.href, it)
      const rec = recent
        .filter((h) => h !== pathname)
        .map((h) => byHref.get(h))
        .filter((r): r is Indexed => !!r)
        .slice(0, 4)
        .map((r) => ({ ...r, key: `r-${r.key}` }))
      if (rec.length) out.push({ name: 'Recent', rows: rec, total: rec.length })
      const go = indexed.filter((r) => r.nav).map((r) => ({ ...r, meta: '' }))
      if (go.length) out.push({ name: 'Go to', rows: go, total: go.length })
      out.push({ name: 'Actions', rows: actions, total: actions.length })
      return out
    }
    const parts = tokens(q)
    if (!parts.length) return out
    const scored = new Map<string, { row: Row; s: number }[]>()
    for (const r of [...indexed, ...actions]) {
      const m = score(r, parts)
      if (!m) continue
      const g = scored.get(r.group) || []
      g.push({ row: { ...r, marks: m.marks }, s: m.score })
      scored.set(r.group, g)
    }
    const ranked = [...scored.entries()].map(([name, rows]) => {
      rows.sort((a, b) => b.s - a.s)
      return { name, rows, best: rows[0].s }
    })
    ranked.sort((a, b) => b.best - a.best || ORDER.indexOf(a.name) - ORDER.indexOf(b.name))
    const cap = ranked.length === 1 ? 14 : 5
    for (const g of ranked) out.push({ name: g.name, rows: g.rows.slice(0, cap).map((x) => x.row), total: g.rows.length })
    return out
  }, [q, indexed, actions, recent, pathname])

  const fullText: Row | null = q ? { key: 'full', group: '', title: `Search every page for “${q}”`, hint: '', href: `/search?q=${encodeURIComponent(q)}`, kind: 'full' } : null
  const flat: Row[] = useMemo(() => [...groups.flatMap((g) => g.rows), ...(fullText ? [fullText] : [])], [groups, fullText?.href]) // eslint-disable-line react-hooks/exhaustive-deps
  const starts = useMemo(() => {
    const s: number[] = []
    let n = 0
    for (const g of groups) s.push(n), (n += g.rows.length)
    if (fullText) s.push(n)
    return s
  }, [groups, fullText?.href]) // eslint-disable-line react-hooks/exhaustive-deps
  const at = Math.min(active, Math.max(0, flat.length - 1))

  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`#pal-opt-${at}`)?.scrollIntoView({ block: 'nearest' })
  }, [at, open])

  const choose = (row: Row | undefined) => {
    if (!row) return
    hide()
    if (row.act) return void window.setTimeout(row.act, 0)
    if (row.href) {
      remember(row.href)
      router.push(row.href)
    }
  }

  const onKey = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    const n = flat.length
    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key === 'n')) {
      e.preventDefault()
      setActive(n ? (at + 1) % n : 0)
    } else if (e.key === 'ArrowUp' || (e.ctrlKey && e.key === 'p')) {
      e.preventDefault()
      setActive(n ? (at - 1 + n) % n : 0)
    } else if (e.key === 'Tab') {
      e.preventDefault()
      if (!starts.length) return
      const g = starts.reduce((acc, s, i) => (s <= at ? i : acc), 0)
      const next = e.shiftKey ? (starts[g] < at ? g : (g - 1 + starts.length) % starts.length) : (g + 1) % starts.length
      setActive(starts[next])
    } else if (e.key === 'Home' && e.ctrlKey) {
      setActive(0)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(flat[at])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      hide()
    }
  }

  let index = -1
  const option = (row: Row) => {
    index++
    const i = index
    const selected = i === at
    const cls = `pal-row${row.nav && row.href && NAV_ICON[row.href] ? ' is-nav' : ''}${selected ? ' is-active' : ''}${row.side ? ` side-${row.side}` : ''}`
    const body = (
      <>
        <span className={`pal-mark pal-mark-${row.kind}`} aria-hidden="true">
          {row.nav && row.href && NAV_ICON[row.href] ? (
            <NavIcon href={row.href} />
          ) : row.thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={row.thumb} alt="" loading="lazy" decoding="async" width="40" height="30" />
          ) : row.kind.startsWith('act-') ? (
            <ActionIcon name={row.kind.slice(4)} />
          ) : row.kind === 'full' ? (
            <Magnifier />
          ) : row.kind === 'decade' ? (
            <span className="pal-decade">{row.title.replace(/\D/g, '').slice(2)}</span>
          ) : null}
        </span>
        <span className="pal-text">
          <span className="pal-title">
            <Title text={row.title} marks={row.marks} />
          </span>
          {row.hint ? <span className="pal-hint">{row.hint}</span> : null}
        </span>
        <span className="pal-meta">
          {row.meta ? <span className="pal-meta-text">{row.meta}</span> : null}
          <span className="pal-enter" aria-hidden="true">
            ↵
          </span>
        </span>
      </>
    )
    const common = {
      id: `pal-opt-${i}`,
      role: 'option' as const,
      'aria-selected': selected,
      className: cls,
      onMouseMove: () => i !== at && setActive(i),
    }
    return row.href ? (
      <a
        key={row.key}
        {...common}
        href={row.href}
        tabIndex={-1}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
          e.preventDefault()
          choose(row)
        }}
      >
        {body}
      </a>
    ) : (
      <div key={row.key} {...common} onClick={() => choose(row)}>
        {body}
      </div>
    )
  }

  const count = flat.length - (fullText ? 1 : 0)

  return (
    <dialog
      ref={dialog}
      className="pal"
      aria-label={L('Search the wiki')}
      onCancel={(e) => {
        e.preventDefault()
        hide()
      }}
      onClose={() => open && setOpen(false)}
      onClick={(e) => e.target === dialog.current && hide()}
    >
      {open ? (
        <div className="pal-sheet">
          <div className="pal-field">
            <Magnifier className="pal-field-glass" />
            <input
              ref={input}
              className="pal-input"
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls="pal-list"
              aria-activedescendant={flat.length ? `pal-opt-${at}` : undefined}
              aria-autocomplete="list"
              aria-label={L('Search people, places, pages and records')}
              placeholder={L('Search people, places, records…')}
              autoComplete="off"
              autoCorrect="off"
             
              spellCheck={false}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              onKeyDown={onKey}
            />
            <button type="button" className="pal-close" onClick={hide}>
              <span aria-hidden="true">esc</span>
              <span className="pal-sr">{L('Close')}</span>
            </button>
          </div>
          <div className="pal-list" id="pal-list" role="listbox" aria-label={L('Results')} ref={list}>
            {!items ? (
              <p className="pal-empty" role="status">
                {failed ? (
                  <>
                    {'The list of pages did not load. '}<span>{L(q ? 'Press Enter to search the full text of every page.' : 'Type to search the full text of every page.')}</span>
                  </>
                ) : (
                  L('Loading the list of pages…')
                )}
              </p>
            ) : null}
            {groups.map((g) => (
              <div key={g.name} role="group" aria-labelledby={`pal-g-${g.name.replace(/\W/g, '')}`} className="pal-group">
                <div className="pal-group-head" id={`pal-g-${g.name.replace(/\W/g, '')}`}>
                  <span>{L(g.name)}</span>
                  <span className="pal-group-count" aria-hidden="true">
                    {q ? (g.total > g.rows.length ? (`${g.rows.length} of ${g.total}`) : g.total) : ''}
                  </span>
                </div>
                {g.rows.map(option)}
              </div>
            ))}
            {q && !count && items ? (
              <p className="pal-empty">
                {'Nothing by that name. '}<span>{L('Try fewer letters, or search the full text of every page.')}</span>
              </p>
            ) : null}
            {fullText ? (
              <div role="group" aria-label={L('Full text')} className="pal-group pal-group-full">
                {option(fullText)}
              </div>
            ) : null}
          </div>
          <div className="pal-foot" aria-hidden="true">
            <span>
              <kbd>↑</kbd>
              <kbd>↓</kbd>{' Move'}
            </span>
            <span>
              <kbd>↵</kbd>{' Open'}
            </span>
            <span>
              <kbd>Tab</kbd>{' Next group'}
            </span>
            <span>
              <kbd>esc</kbd>{' Close'}
            </span>
            <button type="button" className="pal-foot-keys" tabIndex={-1} onClick={() => (hide(), window.setTimeout(() => window.dispatchEvent(new Event(OPEN_KEYS)), 0))}>
              <kbd>?</kbd>{' All shortcuts'}
            </button>
          </div>
          <p className="pal-sr" aria-live="polite">
            {q ? (`${count} ${count === 1 ? 'result' : 'results'}`) : ''}
          </p>
        </div>
      ) : null}
    </dialog>
  )
}
