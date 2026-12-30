'use client'

import { useEffect, useState } from 'react'

/** A small "Back to top" button that appears once the reader is well down a long page. */
export function BackToTop() {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const check = () => setShown(window.scrollY > window.innerHeight * 1.2)
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [])
  return (
    <button
      type="button"
      className={`to-top${shown ? ' is-shown' : ''}`}
      aria-hidden={!shown}
      tabIndex={shown ? 0 : -1}
      onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}
    >
      <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
        <path d="M6 10V2M2 6l4-4 4 4" />
      </svg>
      {'Back to top'}
    </button>
  )
}
