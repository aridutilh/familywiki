import Link from 'next/link'
import { requireUser } from '@/lib/auth'
import { allArticles } from '@/lib/content'
import { generationName, greats, layout, loadTree, numbers, relativeGroups, yearsIn } from '@/lib/tree'
import { Lineage } from './lineage'
import { rootFirstName } from '@/lib/family'

export const dynamic = 'force-dynamic'
export async function generateMetadata() {
  return { title: 'People' }
}

/** "father", "grandmother", "great-great-grandfather": the word for an ancestor g generations up. */
function kin(g: number, male: boolean): string {
  if (g === 0) return ''
  const base = male ? 'father' : 'mother'
  if (g === 1) return base
  return `${greats(g - 2)}grand${base}`
}

/** Two initials, from the first and last of the names actually used: nicknames in quotes and names in brackets are left out. */
function initials(name: string): string {
  const words = name
    .replace(/[“"(][^”")]*[”")]/g, ' ')
    .split(/\s+/)
    .filter((w) => /^[A-ZÀ-Ý]/.test(w) && !/^[A-Z]\.$/.test(w))
  if (!words.length) return name.slice(0, 1)
  return words.length === 1 ? words[0][0] : words[0][0] + words[words.length - 1][0]
}

/**
 * Where a life sits in time, read from the tree's short life line: "1931–2004", "b. 1965", "d. 1901",
 * "alive 1889", "m. Lyon 1899". A birth with no death fades out unless the person is likely living; a
 * death with no birth fades in; a single sighting is a tick.
 */
type Span = { from?: number; to?: number; living?: boolean; point?: number; approx?: boolean }
function span(life = ''): Span | null {
  const head = life.split(' · ')[0]
  const range = life.match(/(?:c\. )?(\d{4})\s*–\s*(?:by |c\. )?(\d{4})/)
  if (range) return { from: +range[1], to: +range[2], approx: /c\.|by /.test(range[0]) }
  const born = head.match(/^b\. (c\. )?(\d{4})/)
  const later = life.match(/\bd\. (\d{4})/)
  if (born) {
    const from = +born[2]
    if (later) return { from, to: +later[1], approx: true }
    return from >= 1930 ? { from, living: true } : { from, approx: !!born[1] }
  }
  const died = head.match(/^d\. (?:before )?(\d{4})/)
  if (died) return { to: +died[1] }
  const seen = yearsIn(life)
  return seen.length ? { point: seen[0] } : null
}

const NOW = new Date().getUTCFullYear()
const FADE = 45 // years a bar fades over where one end of a life is not on record

type Row = { id: string; name: string; slug?: string; side: string; kin: string; years: string; place: string; life?: string }

/** Everyone on the tree, generation by generation, as a register: a mark, name, relation, years, a bar on one shared time axis, and place. */
export default async function People() {
  await requireUser()
  const tree = loadTree()
  const known = new Map(allArticles().map((a) => [a.slug, a]))
  if (!tree) return <p className="empty">{'The family tree has not been compiled yet.'}</p>
  const { nodes, gens } = layout(tree)
  const male = new Set(Object.values(tree.people).map((p) => p.father).filter(Boolean))
  /** The life line split into the years shown in the register ("1931–2004", "b. 1965", "m. 1899") and the place. */
  const split = (life = '') => {
    const [first, place] = life.split(' · ')
    const head = (first || '').trim()
    const where = (place || '').trim().replace(/\s*\((?:index|probable)[^)]*\)/g, '') || (head.match(/, (.+)$/)?.[1] ?? '')
    if (!/\d{4}/.test(head)) return { years: '', place: where || head, note: where ? head : '' }
    const year = head.match(/\d{4}/)![0]
    const years = /^(m|d)\. (?!before|c\.)[^\d]/.test(head) ? `${head[0]}. ${year}` : head.replace(/, .+$/, '').replace(/\s*\([^)]*\)/g, '')
    return { years, place: where, note: '' }
  }
  const nums = numbers(tree)
  const rows: Row[][] = Array.from({ length: gens }, (_, g) =>
    nodes
      .filter((n) => n.gen === g)
      .sort((a, b) => a.row - b.row)
      .map((n) => ({
        id: n.id,
        name: n.person.name,
        slug: n.person.slug && known.has(n.person.slug) ? n.person.slug : undefined,
        side: n.side,
        ...split(n.person.life),
        kin: [kin(g, male.has(n.id)) || 'the person this record starts from', split(n.person.life).note].filter(Boolean).join(', '),
        life: n.person.life,
      })),
  )
  const groups = relativeGroups(tree)
  const relatives: Row[] = groups
    .flatMap((g) => g.items)
    .map((r, i) => ({ id: `r${i}`, name: r.name, slug: r.slug && known.has(r.slug) ? r.slug : undefined, side: r.side || 'none', kin: r.relation, years: r.life || '', place: '', life: r.life }))

  // One time axis for the whole register, so each generation sits visibly further back than the one before.
  const all = [...rows.flat(), ...relatives].map((r) => span(r.life)).filter((s): s is Span => !!s)
  const lo = Math.floor((Math.min(...all.flatMap((s) => [s.from ?? Infinity, (s.to ?? Infinity) - FADE, s.point ?? Infinity])) - 5) / 50) * 50
  const hi = Math.ceil((NOW + 4) / 10) * 10
  const x = (y: number) => `${Math.round(((Math.max(lo, Math.min(hi, y)) - lo) / (hi - lo)) * 10000) / 100}%`
  const ticks: number[] = []
  for (let t = Math.ceil(lo / 50) * 50; t <= hi; t += 50) ticks.push(t)

  const Bar = ({ r }: { r: Row }) => {
    const s = span(r.life)
    const gid = `pr-${r.id}`
    return (
      <svg className="pr-bar" width="100%" height="14" aria-hidden="true">
        <line x1="0" x2="100%" y1="7" y2="7" className="pr-track" />
        {ticks.map((t) => (
          <line key={t} x1={x(t)} x2={x(t)} y1={t % 100 === 0 ? 1 : 4} y2={t % 100 === 0 ? 13 : 10} className={`pr-grid${t % 100 === 0 ? ' major' : ''}`} />
        ))}
        {s?.from !== undefined && s.to !== undefined ? <rect x={x(s.from)} width={x(s.to - s.from + lo)} y="4" height="6" rx="1" className={`pr-life${s.approx ? ' approx' : ''}`} /> : null}
        {s?.from !== undefined && s.living ? (
          <>
            <rect x={x(s.from)} width={x(NOW - s.from + lo)} y="4" height="6" rx="1" className="pr-life" />
            <line x1={x(NOW)} x2={x(NOW)} y1="2" y2="12" className="pr-now" />
          </>
        ) : null}
        {s?.from !== undefined && s.to === undefined && !s.living ? (
          <>
            <defs>
              <linearGradient id={gid}>
                <stop offset="0" className="pr-stop" stopOpacity="1" />
                <stop offset="1" className="pr-stop" stopOpacity="0" />
              </linearGradient>
            </defs>
            <rect x={x(s.from)} width={x(FADE + lo)} y="4" height="6" fill={`url(#${gid})`} />
          </>
        ) : null}
        {s?.to !== undefined && s.from === undefined ? (
          <>
            <defs>
              <linearGradient id={gid}>
                <stop offset="0" className="pr-stop" stopOpacity="0" />
                <stop offset="1" className="pr-stop" stopOpacity="1" />
              </linearGradient>
            </defs>
            <rect x={x(s.to - FADE)} width={x(FADE + lo)} y="4" height="6" fill={`url(#${gid})`} />
          </>
        ) : null}
        {s?.point !== undefined ? <rect x={x(s.point)} width="3" y="2" height="10" rx="1" className="pr-life" /> : null}
      </svg>
    )
  }

  const Line = ({ r }: { r: Row }) => (
    <li className={`pr side-${r.side}${r.slug ? ' has-article' : ''}`}>
      <span className="pr-mono" aria-hidden="true">
        {initials(r.name)}
      </span>
      <span className="pr-who">
        {r.slug ? (
          <Link href={`/${r.slug}`} className="pr-name">
            {r.name}
          </Link>
        ) : (
          <span className="pr-name">{r.name}</span>
        )}
        <span className="pr-kin">
          {r.kin}
          {r.place ? <span className="pr-kin-place"> · {r.place}</span> : null}
        </span>
      </span>
      <span className="pr-years">{r.years}</span>
      <Bar r={r} />
      <span className="pr-place">{r.place}</span>
    </li>
  )

  const Axis = () => (
    <div className="pr-axis" aria-hidden="true">
      <svg width="100%" height="16">
        {ticks
          .filter((t) => t % 100 === 0)
          .map((t) => (
            <text key={t} x={x(t)} y="11" textAnchor={t === lo ? 'start' : 'middle'} className="pr-axis-t">
              {t}
            </text>
          ))}
      </svg>
    </div>
  )

  return (
    <div className="people-page">
      <header className="record-top people-head">
        {(
          <>
        <p className="kicker">
          {nodes.length} direct ancestors over {gens} generations
        </p>
        <h1 className="record-name">People</h1>
        <p className="dek">{`Everyone ${rootFirstName()} descends from, as far as the records reach, on one line of years: the father’s line above, the mother’s below, each generation further back in time.`}</p>
          </>
        )}
      </header>
      <Lineage tree={tree} span={span} known={new Set(known.keys())} />
      <h2 className="register-title">{'The register'}</h2>
      {rows.map((list, g) => (
        <section key={g} className="generation" aria-labelledby={`gen-${g}`}>
          <div className="generation-head">
            <span className="generation-n">{g === 0 ? '·' : g}</span>
            <h2 id={`gen-${g}`}>{generationName(g)}</h2>
            {g === 0 ? null : (
              <span className="generation-count">
                {g <= 5 ? (
                  <span className="gen-dots" aria-hidden="true">
                    {Array.from({ length: 2 ** g }, (_, i) => {
                      const half = 2 ** (g - 1)
                      const sideOf = i < half ? 'paternal' : 'maternal'
                      const have = list.filter((n) => n.side === sideOf).length
                      const filled = i < half ? i < have : i - half < have
                      return <i key={i} className={`${sideOf}${filled ? ' on' : ''}`} />
                    })}
                  </span>
                ) : null}
                {`${list.length} of ${2 ** g} known`}
              </span>
            )}
          </div>
          <Axis />
          <ol className="pr-list">
            {list.map((r) => (
              <Line key={r.id} r={r} />
            ))}
          </ol>
        </section>
      ))}
      {relatives.length ? (
        <section className="generation" aria-labelledby="gen-rel">
          <div className="generation-head">
            <span className="generation-n">+</span>
            <h2 id="gen-rel">{'Close relatives outside the direct line'}</h2>
          </div>
          <Axis />
          <ol className="pr-list">
            {relatives.map((r) => (
              <Line key={r.id} r={r} />
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  )
}
