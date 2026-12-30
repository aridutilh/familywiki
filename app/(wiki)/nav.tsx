'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'

export type NavLink = { href: string; label: string }

/** The section bar under the masthead. A section stays marked while you are on any page beneath it. */
export function Nav({ links }: { links: NavLink[] }) {
  const path = usePathname()
  const bar = useRef<HTMLDivElement>(null)
  const on = (href: string) => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`))
  // On a phone the bar scrolls sideways; bring the current section into view so it is never cut off at the edge.
  useEffect(() => {
    const el = bar.current
    const current = el?.querySelector<HTMLElement>('a.on')
    if (!el || !current || el.scrollWidth <= el.clientWidth) return
    const left = current.offsetLeft - (el.clientWidth - current.offsetWidth) / 2
    el.scrollTo({ left: Math.max(0, left), behavior: 'auto' })
  }, [path])
  return (
    <nav className="nav" aria-label="Sections">
      <div className="nav-inner" ref={bar}>
        {links.map((l) => (
          <Link key={l.href} href={l.href} className={on(l.href) ? 'on' : ''} aria-current={on(l.href) ? 'page' : undefined}>
            {l.label}
          </Link>
        ))}
      </div>
    </nav>
  )
}
