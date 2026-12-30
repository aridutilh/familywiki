import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { Cormorant_Garamond, Inter } from 'next/font/google'
import './globals.css'

// Downloaded at build time and served from this site, so no reader's browser ever calls a font service.
// One serif for everything read (Cormorant Garamond), Inter for the apparatus. Both are under the SIL Open Font
// License; next/font downloads them when the site is built, so no font files ship in this repository.
const display = Cormorant_Garamond({ subsets: ['latin', 'latin-ext'], weight: ['400', '500', '600'], style: ['normal', 'italic'], variable: '--font-display', display: 'swap' })
const sans = Inter({ subsets: ['latin', 'latin-ext'], variable: '--font-sans', display: 'swap' })

export const metadata: Metadata = {
  title: { default: 'Family Wiki', template: '%s' },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false, noimageindex: true } },
  referrer: 'same-origin',
  icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }] },
  // The link preview (iMessage, Slack): public, so it names no one. Set SITE_URL to your address when you deploy.
  metadataBase: new URL(process.env.SITE_URL || 'http://localhost:3000'),
  openGraph: { type: 'website', title: 'Family Wiki', description: 'A private family record.', images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Family Wiki' }] },
  twitter: { card: 'summary_large_image', title: 'Family Wiki', description: 'A private family record.', images: ['/og.png'] },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // The reader's choice of light or dark, if they have made one. It says nothing about them, so it is read before sign-in too.
  const choice = (await cookies()).get('theme')?.value
  // Light unless the reader picked dark, or asked to follow the system ('system' leaves the attribute off).
  const theme = choice === 'dark' ? 'dark' : choice === 'system' ? undefined : 'light'
  return (
    <html lang="en" className={`${display.variable} ${sans.variable}`} data-theme={theme}>
      <body>{children}</body>
    </html>
  )
}
