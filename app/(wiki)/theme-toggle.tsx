'use client'

import { useEffect, useRef, useState } from 'react'

export type ThemeChoice = 'light' | 'dark' | 'system'
const EVENT = 'wiki:theme'

/** The choice in force right now, read from <html data-theme>. */
export function currentTheme(): ThemeChoice {
  const t = document.documentElement.dataset.theme
  return t === 'light' || t === 'dark' ? t : 'system'
}

/**
 * Applies a choice everywhere: the attribute on <html>, the `theme` cookie the server reads (so the next
 * page arrives already in the right colors) and every toggle on the page. "system" removes both.
 */
export function setTheme(choice: ThemeChoice) {
  const apply = () => {
    const root = document.documentElement
    if (choice === 'system') {
      root.removeAttribute('data-theme')
      document.cookie = 'theme=system; path=/; max-age=31536000; SameSite=Lax'
    } else {
      root.setAttribute('data-theme', choice)
      document.cookie = `theme=${choice}; path=/; max-age=31536000; SameSite=Lax`
    }
  }
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // A soft crossfade where the browser supports it; an instant switch everywhere else.
  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => { ready?: Promise<unknown>; finished?: Promise<unknown>; updateCallbackDone?: Promise<unknown> }
  }
  if (!calm && doc.startViewTransition && choice !== currentTheme()) {
    // A transition the browser abandons (hidden tab, another one starting) rejects these; the theme is applied either way.
    const t = doc.startViewTransition(apply)
    t?.ready?.catch(() => {})
    t?.finished?.catch(() => {})
    t?.updateCallbackDone?.catch(() => {})
  }
  else apply()
  window.dispatchEvent(new CustomEvent(EVENT, { detail: choice }))
}

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

export function ThemeIcon({ kind }: { kind: ThemeChoice }) {
  if (kind === 'light')
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="theme-icon">
        <circle cx="8" cy="8" r="2.9" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <g stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
          <path d="M8 1.6v1.5M8 12.9v1.5M1.6 8h1.5M12.9 8h1.5M3.5 3.5l1 1M11.5 11.5l1 1M3.5 12.5l1-1M11.5 4.5l1-1" />
        </g>
      </svg>
    )
  if (kind === 'dark')
    return (
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="theme-icon">
        <path d="M13.2 10.1A5.6 5.6 0 0 1 5.9 2.8a5.6 5.6 0 1 0 7.3 7.3Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    )
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" className="theme-icon">
      <circle cx="8" cy="8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 2.4a5.6 5.6 0 0 1 0 11.2Z" fill="currentColor" />
    </svg>
  )
}

/** Light, dark or the system setting. The layout passes the server's reading of the cookie as `initial`. */

export function ThemeToggle({ initial, className = '' }: { initial: ThemeChoice; className?: string }) {
  const L = (s: string) => (s)
  const [choice, setChoice] = useState<ThemeChoice>(initial)
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    const sync = (e: Event) => setChoice((e as CustomEvent<ThemeChoice>).detail)
    window.addEventListener(EVENT, sync)
    return () => window.removeEventListener(EVENT, sync)
  }, [])

  const pick = (value: ThemeChoice) => {
    setChoice(value)
    setTheme(value)
  }

  // Arrow keys move along the group, as in any set of radio buttons.
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (i + step + OPTIONS.length) % OPTIONS.length
    pick(OPTIONS[next].value)
    refs.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={'Color theme'} className={`theme-toggle ${className}`.trim()} data-choice={choice}>
      <span className="theme-thumb" aria-hidden="true" />
      {OPTIONS.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el
          }}
          type="button"
          role="radio"
          aria-checked={choice === o.value}
          tabIndex={choice === o.value ? 0 : -1}
          title={L(o.value === 'system' ? 'Use system setting' : o.label)}
          className="theme-option"
          onClick={() => {
            // Folded to one button on a phone: tapping the shown choice steps to the next one.
            if (choice === o.value && window.matchMedia('(max-width: 720px)').matches) {
              const next = (i + 1) % OPTIONS.length
              pick(OPTIONS[next].value)
              window.requestAnimationFrame(() => refs.current[next]?.focus())
            } else pick(o.value)
          }}
          onKeyDown={(e) => onKey(e, i)}
        >
          <ThemeIcon kind={o.value} />
          <span className="pal-sr">{L(o.value === 'system' ? 'Use system setting' : o.label)}</span>
        </button>
      ))}
    </div>
  )
}
