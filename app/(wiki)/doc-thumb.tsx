import Link from 'next/link'
import type { MediaItem } from '@/lib/data'
import { arClass, docPath, smart } from './doc-lib'

import { kindLabel } from '@/lib/doc-kinds'
export { kindLabel, kindPlural } from '@/lib/doc-kinds'

/* The images come from the signed-in-only /media route, so next/image is not used. */

/** A small tile for article pages: a toned scan in a fixed frame, its kind and year, its title. */
export function Thumb({ item }: { item: MediaItem }) {
  return (
    <Link href={docPath(item.file)} className={`doc side-${item.side}`}>
      <span className="doc-frame scan">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/media/t-${item.file}`} alt="" loading="lazy" width={item.w} height={item.h} />
      </span>
      <span className="doc-meta">
        {kindLabel(item.kind)}
        {item.year ? <span className="doc-year"> · {item.year}</span> : null}
      </span>
      <span className="doc-title">{smart(item.title)}</span>
    </Link>
  )
}

/** A gallery tile that keeps the scan's own proportions; laid out in justified rows by `.dj`. */
export function Tile({ item, priority = false }: { item: MediaItem; priority?: boolean }) {
  return (
    <Link href={docPath(item.file)} className={`dj-tile side-${item.side} ${arClass(item)}`}>
      <span className="dj-frame scan">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/media/t-${item.file}`} alt="" loading={priority ? 'eager' : 'lazy'} width={item.w} height={item.h} />
        <span className="dj-year">{item.year || ''}</span>
      </span>
      <span className="dj-meta">{kindLabel(item.kind)}</span>
      <span className="dj-title">{smart(item.title)}</span>
    </Link>
  )
}
