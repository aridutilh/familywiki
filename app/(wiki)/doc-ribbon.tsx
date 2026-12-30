import type { MediaItem } from '@/lib/data'
import { docPath, smart } from './doc-lib'
import { kindLabel } from './doc-thumb'

/*
 * A chronological ribbon: one paper slip per record, standing on a line of years, stacked when a year has
 * several. Drawn in SVG so every position is an attribute, never an inline style.
 */
const WARS = [
  { from: 1914, to: 1918, label: 'First World War' },
  { from: 1939, to: 1945, label: 'Second World War' },
]

export function DocRibbon({
  items,
  on,
  current,
  compact = false,
}: {
  items: MediaItem[]
  /** Records drawn at full strength; the rest are faint. Defaults to all. */
  on?: Set<string>
  /** The record being read, drawn larger with its year. */
  current?: string
  compact?: boolean
}) {
  const dated = items.filter((m) => m.year)
  if (!dated.length) return null
  const warName = (w: string) => (w)
  const y0 = Math.floor(Math.min(...dated.map((m) => m.year)) / 10) * 10
  const y1 = Math.ceil((Math.max(...dated.map((m) => m.year)) + 1) / 10) * 10
  const W = compact ? 360 : 1000
  const H = compact ? 92 : 132
  const pad = compact ? 12 : 18
  const base = compact ? 62 : 92
  const slipW = compact ? 5 : 8
  const slipH = compact ? 11 : 16
  const step = slipH + (compact ? 2 : 3)
  const x = (year: number) => pad + ((year - y0) / (y1 - y0)) * (W - pad * 2)
  const seen = new Map<number, number>()
  const decades: number[] = []
  for (let d = y0; d <= y1; d += 10) decades.push(d)
  const cur = dated.find((m) => m.file === current)
  // The current record's year sits just above its own slip; when its stack is too tall for that, beside it.
  let label: { x: number; y: number; anchor: 'middle' | 'start' | 'end' } | null = null
  if (cur) {
    const k = dated.filter((m) => m.year === cur.year).findIndex((m) => m.file === cur.file)
    const top = base - 2 - (k + 1) * step - 5
    const cx = x(cur.year + 0.5)
    if (top - 5 >= (compact ? 11 : 15)) label = { x: Math.min(Math.max(cx, 16), W - 16), y: top - 5, anchor: 'middle' }
    else label = cx > W - 60 ? { x: cx - slipW, y: top + 12, anchor: 'end' } : { x: cx + slipW + 1, y: top + 12, anchor: 'start' }
  }

  return (
    <svg className={`ribbon${compact ? ' compact' : ''}`} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={'When each record was written'}>
      {WARS.filter((w) => w.from < y1 && w.to > y0).map((w) => (
        <g key={w.from} className="rb-war">
          <rect x={x(w.from)} y={compact ? 6 : 8} width={x(w.to + 1) - x(w.from)} height={base - (compact ? 6 : 8)} />
          {compact ? null : (
            <text x={x(w.from) + 4} y={22}>
              {warName(w.label)}
            </text>
          )}
        </g>
      ))}
      <line className="rb-base" x1={pad} x2={W - pad} y1={base + 0.5} y2={base + 0.5} />
      {decades.map((d) => (
        <g key={d} className="rb-decade">
          <line x1={x(d)} x2={x(d)} y1={base} y2={base + (compact ? 5 : 7)} />
          {compact && d % 20 !== 0 ? null : (
            <text x={x(d)} y={base + (compact ? 20 : 26)} textAnchor="middle">
              {d}
            </text>
          )}
        </g>
      ))}
      {dated.map((m) => {
        const k = seen.get(m.year) || 0
        seen.set(m.year, k + 1)
        const isCur = m.file === current
        const lit = isCur || !on || on.has(m.file)
        const w = isCur ? slipW + 3 : slipW
        const h = isCur ? slipH + 5 : slipH
        return (
          <a key={m.file} href={docPath(m.file)} className={`rb-slip side-${m.side}${lit ? '' : ' is-off'}${isCur ? ' is-current' : ''}`}>
            <title>{`${m.year}: ${smart(m.title)} (${kindLabel(m.kind)})`}</title>
            <rect x={x(m.year + 0.5) - w / 2} y={base - 2 - (k + 1) * step - (isCur ? 5 : 0)} width={w} height={h} rx={1.2} />
          </a>
        )
      })}
      {cur && label ? (
        <text className="rb-current" x={label.x} y={label.y} textAnchor={label.anchor}>
          {cur.year}
        </text>
      ) : null}
    </svg>
  )
}
