import type { Metadata } from 'next'
import { family } from '@/lib/family'
import { Credit } from '../(wiki)/credit'
import sheet1 from './wall/sheet-1.jpg'
import sheet2 from './wall/sheet-2.jpg'
import sheet3 from './wall/sheet-3.jpg'
import sheet4 from './wall/sheet-4.jpg'
import sheet5 from './wall/sheet-5.jpg'
import sheet6 from './wall/sheet-6.jpg'
import sheet7 from './wall/sheet-7.jpg'
import sheet8 from './wall/sheet-8.jpg'
import sheet9 from './wall/sheet-9.jpg'
import sheet10 from './wall/sheet-10.jpg'
import sheet11 from './wall/sheet-11.jpg'
import sheet12 from './wall/sheet-12.jpg'

export const dynamic = 'force-dynamic'

const MESSAGES: Record<string, string> = {
  '1': 'That passphrase was not recognized. Capitals, spaces and hyphens do not matter.',
  slow: 'Too many attempts. Wait fifteen minutes and try again.',
  x: 'That request could not be accepted.',
}

/**
 * The sign-in page is public, so it shows only the wiki's title and tagline and a wall of blank placeholder sheets
 * (app/login/wall/, drawn by scripts/make-demo-documents.py). If you put real record images there, blur every name
 * first: anyone with the address can see this page.
 */
const WALL = [
  [sheet1, sheet8, sheet4, sheet11],
  [sheet10, sheet5, sheet6, sheet7],
  [sheet12, sheet2, sheet9, sheet3],
]

type Search = { searchParams: Promise<{ e?: string }> }

export async function generateMetadata(): Promise<Metadata> {
  return { title: { absolute: `Sign in · ${family().title}` } }
}

export default async function Login({ searchParams }: Search) {
  const { e } = await searchParams
  const f = family()
  const message = e ? MESSAGES[e] || MESSAGES['1'] : ''
  return (
    <main className="gate">
      <div className="gate-side">
        <div className="gate-inner">
          <p className="kicker">A private family record</p>
          <h1>{f.title}</h1>
          <p className="dek">{f.tagline}</p>
          <form method="post" action="/api/login" className="card gate-card">
            <h2>Sign in</h2>
            <p>For family only. Enter your passphrase.</p>
            <div className="gate-row">
              <input id="password" name="password" type="password" aria-label="Passphrase" placeholder="Passphrase" autoComplete="current-password" autoCorrect="off" spellCheck={false} autoFocus required />
              <button type="submit">Enter</button>
            </div>
            {message ? (
              <p className="gate-error" role="alert">
                {message}
              </p>
            ) : (
              <p className="fine">Capitals, spaces and hyphens do not matter.</p>
            )}
          </form>
          <Credit />
        </div>
      </div>
      <figure className="gate-wall">
        <div className="wall-cols" aria-hidden="true">
          {WALL.map((col, i) => (
            <div key={i} className="wall-col">
              {/* each column runs three times: it drifts by one set (see wall-drift) and the other two fill a tall window */}
              {[...col, ...col, ...col].map((img, j) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={j} src={img.src} width={img.width} height={img.height} alt="" draggable={false} />
              ))}
            </div>
          ))}
        </div>
        <figcaption>Placeholder pages, not real records.</figcaption>
      </figure>
    </main>
  )
}
