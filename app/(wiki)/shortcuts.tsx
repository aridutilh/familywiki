'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { isTyping, OPEN_KEYS, useModKey } from './command-palette'

/** "g" then a letter. Kept short so the sheet, the hint and the handler cannot disagree. */
const GO: { key: string; href: string; label: string }[] = [
  { key: 'h', href: '/', label: 'Main page' },
  { key: 't', href: '/tree', label: 'Family tree' },
  { key: 'l', href: '/timeline', label: 'Timeline' },
  { key: 'p', href: '/places', label: 'Places' },
  { key: 'd', href: '/documents', label: 'Documents' },
  { key: 'q', href: '/questions', label: 'Questions for the family' },
]

/** Section headings on an article, and the one the reader is in. */
function jump(dir: 1 | -1) {
  const heads = [...document.querySelectorAll<HTMLElement>('.prose h2[id]')]
  if (!heads.length) return
  // Where a heading comes to rest when scrolled to: the page's scroll padding plus its own margin.
  const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
  const tops = heads.map((h) => h.getBoundingClientRect().top - pad - (parseFloat(getComputedStyle(h).scrollMarginTop) || 0))
  const target = dir === 1 ? heads[tops.findIndex((t) => t > 4)] : heads[tops.findLastIndex((t) => t < -4)]
  if (!target) return
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  target.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
  history.replaceState(history.state, '', `#${target.id}`)
  // Move focus too, so a screen reader follows and Tab carries on from the new section.
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1')
  target.focus({ preventScroll: true })
}

/**
 * Site-wide keys and the sheet that lists them. "?" opens the sheet. Nothing fires while the reader
 * is typing, while a dialog is open, or while Command, Control or Option is held.
 */
export function Shortcuts() {
  const L = (s: string) => (s)
  const router = useRouter()
  const mod = useModKey()
  const sheet = useRef<HTMLDialogElement>(null)
  const opener = useRef<Element | null>(null)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const show = useCallback(() => {
    if (sheet.current?.open) return
    opener.current = document.activeElement
    setOpen(true)
  }, [])

  useEffect(() => {
    const d = sheet.current
    if (!d) return
    if (open && !d.open) d.showModal()
    else if (!open && d.open) {
      d.close()
      const back = opener.current as HTMLElement | null
      if (back && document.contains(back) && back !== document.body && !document.querySelector('dialog[open]')) back.focus({ preventScroll: true })
    }
  }, [open])

  useEffect(() => {
    let chord = false
    const stop = () => {
      chord = false
      setPending(false)
      window.clearTimeout(timer.current)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return stop()
      if (document.querySelector('dialog[open]')) return stop()
      if (chord) {
        const to = GO.find((g) => g.key === e.key)
        stop()
        if (to) {
          e.preventDefault()
          router.push(to.href)
        }
        return
      }
      if (e.key === '?') {
        e.preventDefault()
        show()
      } else if (e.key === 'g' && !e.shiftKey) {
        chord = true
        setPending(true)
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(stop, 1600)
      } else if ((e.key === ']' || e.key === '[') && !e.shiftKey) {
        if (!document.querySelector('.prose h2[id]')) return
        e.preventDefault()
        jump(e.key === ']' ? 1 : -1)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener(OPEN_KEYS, show)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener(OPEN_KEYS, show)
      window.clearTimeout(timer.current)
    }
  }, [router, show])

  const Row = ({ keys, label, then = false }: { keys: string[]; label: string; then?: boolean }) => (
    <li className="keys-row">
      <span className="keys-label">{L(label)}</span>
      <span className="keys-keys">
        {keys.map((k, i) => (
          <span key={i} className="keys-step">
            {i > 0 ? <span className="keys-then">{L(then ? 'then' : 'or')}</span> : null}
            <kbd>{k}</kbd>
          </span>
        ))}
      </span>
    </li>
  )

  return (
    <>
      <div className={`keys-chord${pending ? ' is-on' : ''}`} aria-hidden="true">
        <span className="keys-chord-lead">
          <kbd>g</kbd>{' Go to'}
        </span>
        {GO.map((g) => (
          <span key={g.key} className="keys-chord-item">
            <kbd>{g.key}</kbd> {L(g.label).replace(' for the family', '').replace(' pour la famille', '')}
          </span>
        ))}
      </div>
      <dialog
        ref={sheet}
        className="keys"
        aria-labelledby="keys-title"
        onCancel={(e) => {
          e.preventDefault()
          setOpen(false)
        }}
        onClose={() => open && setOpen(false)}
        onClick={(e) => e.target === sheet.current && setOpen(false)}
      >
        {open ? (
          <div className="keys-sheet">
            <header className="keys-head">
              <p className="eyebrow">{L('Keyboard')}</p>
              <h2 id="keys-title" tabIndex={-1} autoFocus>
                {L('Shortcuts')}
              </h2>
              <button type="button" className="keys-close" onClick={() => setOpen(false)}>
                {L('Close')}
              </button>
            </header>
            <div className="keys-cols">
              <section>
                <h3 className="keys-sub">{L('Anywhere')}</h3>
                <ul>
                  <Row keys={[`${mod}K`, '/']} label="Search" />
                  <Row keys={['?']} label="This list" />
                  {GO.map((g) => (
                    <Row key={g.key} keys={['g', g.key]} label={g.label} then />
                  ))}
                </ul>
              </section>
              <section>
                <h3 className="keys-sub">{L('On an article')}</h3>
                <ul>
                  <Row keys={['[']} label="Previous section" />
                  <Row keys={[']']} label="Next section" />
                </ul>
                <h3 className="keys-sub">{L('In search')}</h3>
                <ul>
                  <Row keys={['↑', '↓']} label="Move" />
                  <Row keys={['Tab']} label="Next group" />
                  <Row keys={['↵']} label="Open" />
                  <Row keys={['esc']} label="Close" />
                </ul>
                <p className="keys-note">{L('Letter keys rest while you type in a field.')}</p>
              </section>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  )
}
