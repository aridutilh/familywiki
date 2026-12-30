'use client'

import { useEffect } from 'react'

/**
 * Notes you never have to chase. Pointing at, focusing or tapping a note number shows its source in a small card
 * beside it (a sheet from the bottom on a phone). The card is built by cloning the already-sanitized
 * <li id="fn-N"> from the page, never from a string. With scripts off the numbers are plain links to the list.
 */
export function NoteCards({ scope, fold }: { scope: string; fold: string }) {
  useEffect(() => {
    const root = document.getElementById(scope)
    if (!root) return
    const phone = window.matchMedia('(max-width: 640px), (pointer: coarse) and (max-width: 900px)')
    let card: HTMLElement | null = null
    let backdrop: HTMLElement | null = null
    let owner: HTMLElement | null = null
    let hideTimer = 0
    let showTimer = 0
    let pointer = 'mouse'

    const openFold = () => {
      const d = document.getElementById(fold)
      if (d instanceof HTMLDetailsElement) d.open = true
    }

    function close() {
      window.clearTimeout(hideTimer)
      window.clearTimeout(showTimer)
      card?.remove()
      backdrop?.remove()
      owner?.classList.remove('ref-open')
      card = backdrop = owner = null
      document.documentElement.classList.remove('note-sheet-open')
    }

    function build(n: string): HTMLElement | null {
      const li = document.getElementById(`fn-${n}`)
      if (!li) return null
      const el = document.createElement('span')
      el.className = 'note-card'
      el.setAttribute('role', 'note')
      el.id = 'note-card'
      const head = document.createElement('span')
      head.className = 'nc-head'
      const label = document.createElement('span')
      label.className = 'nc-label'
      label.textContent = `Note ${n}`
      head.append(label)
      const cited = li.querySelectorAll('.fn-back a').length
      if (cited > 1) {
        const c = document.createElement('span')
        c.className = 'nc-cited'
        c.textContent = `Cited ${cited} times`
        head.append(c)
      }
      const x = document.createElement('button')
      x.type = 'button'
      x.className = 'nc-close'
      x.setAttribute('aria-label', 'Close note')
      x.textContent = '×'
      x.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        close()
      })
      head.append(x)
      const body = document.createElement('span')
      body.className = 'nc-body'
      for (const node of Array.from(li.childNodes)) {
        if (node instanceof HTMLElement && node.classList.contains('fn-back')) continue
        const copy = node.cloneNode(true)
        if (copy instanceof HTMLElement) copy.removeAttribute('id')
        body.append(copy)
      }
      const foot = document.createElement('a')
      foot.className = 'nc-foot'
      foot.href = `#fn-${n}`
      foot.textContent = 'See it in the list of sources'
      foot.addEventListener('click', () => {
        openFold()
        close()
      })
      el.append(head, body, foot)
      el.addEventListener('mouseenter', () => window.clearTimeout(hideTimer))
      el.addEventListener('mouseleave', () => (hideTimer = window.setTimeout(close, 260)))
      return el
    }

    function open(sup: HTMLElement, asSheet: boolean) {
      const n = sup.querySelector('a')?.getAttribute('href')?.replace('#fn-', '')
      if (!n) return
      if (owner === sup && card) return
      close()
      const el = build(n)
      if (!el) return
      card = el
      owner = sup
      sup.classList.add('ref-open')
      if (asSheet) {
        el.classList.add('nc-sheet')
        const tone = Array.from(root!.closest('.art')?.classList || []).find((c) => c.startsWith('tone-'))
        if (tone) el.classList.add(tone)
        backdrop = document.createElement('span')
        backdrop.className = 'note-backdrop'
        backdrop.addEventListener('click', close)
        document.body.append(backdrop, el)
        document.documentElement.classList.add('note-sheet-open')
        if (pointer === 'key') (el.querySelector('.nc-close') as HTMLElement | null)?.focus({ preventScroll: true })
        return
      }
      sup.append(el)
      // Open toward the roomier side of the column, and upward near the foot of the window.
      const col = root!.getBoundingClientRect()
      const at = sup.getBoundingClientRect()
      el.classList.add(at.left - col.left > col.width * 0.55 ? 'nc-leftward' : 'nc-rightward')
      if (window.innerHeight - at.bottom < 260 && at.top > 300) el.classList.add('nc-up')
    }

    const refOf = (t: EventTarget | null) => (t instanceof Element ? (t.closest('sup.ref') as HTMLElement | null) : null)

    const onDown = (e: PointerEvent) => (pointer = e.pointerType || 'mouse')
    const onKey = (e: KeyboardEvent) => {
      pointer = 'key'
      if (e.key === 'Escape' && card) {
        const back = owner?.querySelector('a')
        close()
        back?.focus()
      }
    }
    const onOver = (e: MouseEvent) => {
      if (pointer !== 'mouse' || phone.matches) return
      const sup = refOf(e.target)
      if (!sup || !(e.target as Element).closest('sup.ref > a')) return
      window.clearTimeout(hideTimer)
      window.clearTimeout(showTimer)
      showTimer = window.setTimeout(() => open(sup, false), card ? 0 : 140)
    }
    const onOut = (e: MouseEvent) => {
      const sup = refOf(e.target)
      if (!sup) return
      window.clearTimeout(showTimer)
      if (card && !card.contains(e.relatedTarget as Node)) hideTimer = window.setTimeout(close, 260)
    }
    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as Element
      if (pointer !== 'key' || !t.matches?.('sup.ref > a')) return
      open(refOf(t)!, phone.matches)
    }
    const onFocusOut = (e: FocusEvent) => {
      if (!card || card.classList.contains('nc-sheet')) return
      const next = e.relatedTarget as Node | null
      if (next && (owner?.contains(next) || card.contains(next))) return
      hideTimer = window.setTimeout(close, 120)
    }
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.('sup.ref > a')
      if (!a) return
      // On touch, the first tap opens the note; the card links on to the list.
      if (pointer === 'touch' || pointer === 'pen' || phone.matches) {
        e.preventDefault()
        const sup = refOf(a)!
        if (owner === sup && card) close()
        else open(sup, phone.matches)
      } else openFold()
    }
    const onDocClick = (e: MouseEvent) => {
      if (card && !card.contains(e.target as Node) && !refOf(e.target)) close()
    }
    const onHash = () => {
      const h = location.hash.slice(1) // note ids are plain, so no decoding (a malformed escape would throw)
      if (!/^fn-\d+$/.test(h)) return
      openFold()
      requestAnimationFrame(() => document.getElementById(h)?.scrollIntoView({ block: 'center' }))
    }
    const onPrint = () => openFold()

    root.addEventListener('mouseover', onOver)
    root.addEventListener('mouseout', onOut)
    root.addEventListener('focusin', onFocusIn)
    root.addEventListener('focusout', onFocusOut)
    root.addEventListener('click', onClick)
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    document.addEventListener('click', onDocClick)
    window.addEventListener('hashchange', onHash)
    window.addEventListener('beforeprint', onPrint)
    onHash()
    return () => {
      close()
      root.removeEventListener('mouseover', onOver)
      root.removeEventListener('mouseout', onOut)
      root.removeEventListener('focusin', onFocusIn)
      root.removeEventListener('focusout', onFocusOut)
      root.removeEventListener('click', onClick)
      document.removeEventListener('pointerdown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
      document.removeEventListener('click', onDocClick)
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('beforeprint', onPrint)
    }
  }, [scope, fold])
  return null
}
