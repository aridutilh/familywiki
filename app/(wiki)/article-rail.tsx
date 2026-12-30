'use client'

import { useEffect, useState } from 'react'

export type RailItem = { id: string; text: string; n?: string; count?: number }

/** Marks the section being read in the rail and in the phone "Sections" bar. The links work without it. */
function useCurrent(ids: string[]) {
  const [current, setCurrent] = useState('')
  useEffect(() => {
    let frame = 0
    const check = () => {
      frame = 0
      const line = Math.min(window.innerHeight * 0.3, 220)
      let at = ''
      for (const id of ids) {
        const el = document.getElementById(id)
        if (el && el.getBoundingClientRect().top < line) at = id
      }
      setCurrent(at)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(check)
    }
    check()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [ids])
  return current
}

export function ArticleRail({ sections, extras, title, label = 'On this page' }: { sections: RailItem[]; extras: RailItem[]; title: string; label?: string }) {
  const ids = [...sections, ...extras].map((s) => s.id)
  const [key] = useState(() => ids.join('|'))
  const current = useCurrent(key.split('|'))
  return (
    <nav className="rail" aria-label={label}>
      <div className="rail-progress" aria-hidden="true">
        <span />
      </div>
      <a href="#top" className="rail-title">
        <span className="label">{label}</span>
        <span className="rail-name">{title}</span>
      </a>
      <ol className="rail-list">
        {sections.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} className={current === s.id ? 'is-current' : undefined} aria-current={current === s.id ? 'location' : undefined}>
              <span className="rail-n">{s.n}</span>
              <span className="rail-t">{s.text}</span>
            </a>
          </li>
        ))}
      </ol>
      {extras.length ? (
        <ul className="rail-extras">
          {extras.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`} className={current === s.id ? 'is-current' : undefined} aria-current={current === s.id ? 'location' : undefined}>
                <span className="rail-t">{s.text}</span>
                {s.count ? <span className="rail-count">{s.count}</span> : null}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </nav>
  )
}

/** The phone and tablet version: a bar that names the current section and folds open into the list. */
export function SectionsBar({ sections, extras }: { sections: RailItem[]; extras: RailItem[] }) {
  const ids = [...sections, ...extras].map((s) => s.id)
  const [key] = useState(() => ids.join('|'))
  const current = useCurrent(key.split('|'))
  const [open, setOpen] = useState(false)
  const all = [...sections, ...extras]
  const now = all.find((s) => s.id === current)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  return (
    <details className="sections-bar" open={open} onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>
        <span className="label">Sections</span>
        <span className="sb-now">{now ? now.text : 'Introduction'}</span>
        <svg className="sb-chev" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
          <path d="M2.5 4.5 L6 8 L9.5 4.5" />
        </svg>
        <span className="sb-progress" aria-hidden="true">
          <span />
        </span>
      </summary>
      <ol className="sb-list">
        {all.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`} onClick={() => setOpen(false)} className={current === s.id ? 'is-current' : undefined}>
              {s.n ? <span className="rail-n">{s.n}</span> : <span className="rail-n" />}
              <span>{s.text}</span>
              {s.count ? <span className="rail-count">{s.count}</span> : null}
            </a>
          </li>
        ))}
      </ol>
    </details>
  )
}

export function PrintButton({ label = 'Print' }: { label?: string }) {
  return (
    <button type="button" className="print-button" onClick={() => window.print()}>
      <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
        <path d="M4 6V1.5h8V6M4 12H2.5A1 1 0 0 1 1.5 11V7a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H12M4 9.5h8v5H4z" />
      </svg>
      {label}
    </button>
  )
}
