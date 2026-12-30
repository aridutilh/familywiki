'use client'

import { useEffect, useRef } from 'react'

/** Lights the line from the person under the pointer (or focused) down to the root person, and the births along it. */
export function LineageHover() {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const svg = ref.current?.closest('.lineage')?.querySelector<SVGSVGElement>('.lineage-svg')
    if (!svg) return
    let cur = ''
    const set = (row: Element | null) => {
      const ids = row?.getAttribute('data-chain') || ''
      if (ids === cur) return
      cur = ids
      const on = new Set(ids.split(' ').filter(Boolean))
      svg.classList.toggle('has-focus', on.size > 0)
      svg.querySelectorAll('.ln-row').forEach((r) => r.classList.toggle('is-on', on.has(r.getAttribute('data-id') || '')))
      svg.querySelectorAll('.ln-birth').forEach((b) => b.classList.toggle('is-on', on.has(b.getAttribute('data-a') || '') && on.has(b.getAttribute('data-b') || '')))
    }
    const over = (e: Event) => set((e.target as Element).closest('.ln-row'))
    const out = (e: PointerEvent) => {
      if (!svg.contains(e.relatedTarget as Node)) set(null)
    }
    svg.addEventListener('pointerover', over)
    svg.addEventListener('pointerout', out)
    svg.addEventListener('focusin', over)
    svg.addEventListener('focusout', () => set(null))
    return () => {
      svg.removeEventListener('pointerover', over)
      svg.removeEventListener('pointerout', out)
      svg.removeEventListener('focusin', over)
    }
  }, [])
  return <span ref={ref} hidden />
}
