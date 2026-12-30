import { notFound } from 'next/navigation'
import { requireUser } from '@/lib/auth'
import { getArticle } from '@/lib/content'
import { ArticleView } from '../article'
import { PlaceMap } from '../place-map'
import { loadPlaces } from '@/lib/data'
import { loadOutlines } from '@/lib/outlines'
import { family } from '@/lib/family'

/**
 * The About page opens on a map of the family's home ground, fading into the page: the place named `home` in
 * family.json, or else the first place on the root person's own side.
 */
function AboutMap() {
  const places = loadPlaces()
  const home = family().home
  const place = (home && places.find((p) => p.id === home)) || places.find((p) => p.side === 'self')
  if (!place) return null
  const tone = place.side === 'paternal' || place.side === 'maternal' ? place.side : 'self'
  return (
    <div className={`tone-${tone}`}>
      <PlaceMap place={place} outlines={loadOutlines()} places={places} />
    </div>
  )}

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  // Titles are only revealed to signed-in readers.
  await requireUser()
  const { slug } = await params
  return { title: getArticle(slug)?.title || 'Not found' }
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  await requireUser()
  const { slug } = await params
  const article = getArticle(slug)
  if (!article) notFound()
  if (slug === 'about')
    return (
      <div className="about-page">
        <AboutMap />
        <div className="about-body">
          <ArticleView article={article} />
        </div>
      </div>
    )
  return <ArticleView article={article} />
}
