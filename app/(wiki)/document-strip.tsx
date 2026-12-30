import Link from 'next/link'
import { loadMedia } from '@/lib/data'
import { docPath, smart } from './doc-lib'

/*
 * A band of handwriting for the main page: a slice of each document's thumbnail, shown at its own size
 * (object-fit: none) and cut by the c-auto class in documents.css, so no full-size image is loaded.
 */
export function DocumentStrip({ count = 8 }: { count?: number }) {
  const media = new Map(loadMedia().map((m) => [m.file, m]))
  const slices = [...media.keys()].map((file) => ({ file, crop: 'c-auto' })).slice(0, Math.max(1, count))
  if (!slices.length) return null
  return (
    <nav className="doc-strip" aria-label={'Handwriting from the original records'}>
      <ul>
        {slices.map(({ file, crop }) => {
          const m = media.get(file)!
          return (
            <li key={file}>
              <Link href={docPath(file)} className={`doc-slice ${crop}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/media/t-${file}`} alt="" loading="lazy" draggable={false} />
                {/* A caption that rises inside the slice on hover or focus, in place of the browser's tooltip. */}
                <span className="slice-cap">
                  <span className="slice-title">{smart(m.title)}</span>
                  {m.year && !smart(m.title).includes(String(m.year)) ? <span className="slice-year">{m.year}</span> : null}
                  <span className="slice-open" aria-hidden="true">
                    {'Open the document →'}
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
