'use client'

/**
 * The two drawings of the lifelines (the wide SVG chart and the phone list), rendered from one compact
 * list of lives. The server works out who is on the chart and hands over names, years and labels as
 * props (see lifelines.tsx), so this file holds geometry and wording only, nothing about the family.
 * Rendering here rather than as server markup keeps every bar's coordinates out of the page data:
 * the page carries the list once, the HTML carries the drawing once.
 */

export type LifeEnd = [year: number, approx: 0 | 1]
export type LifeData = {
  key: string
  name: string
  slug?: string
  side: 'paternal' | 'maternal' | 'self'
  rel?: 1
  relation?: string
  b?: LifeEnd
  d?: LifeEnd
  living?: 1
  alive?: number
  /** whole years lived (or so far), worked out on the server from full dates where known */
  age?: LifeEnd
}
export type LifeGroupData = { side: LifeData['side']; gen: number; label: string; lives: LifeData[] }
export type Bin = [year: number, paternal: number, maternal: number, self: number]
export type Crossing = { year: number; approx?: 1; side: string; title: string; west: boolean }
export type LifelineLabels = {
  /** The two side headings, in the chart and in the phone list */
  paternal: string
  maternal: string
  /** the chart's accessible name */
  chart: string
}
type War = { from: number; to: number; label: string }

const W = 1110
const GUTTER = 168
const RIGHT = 14
const Y0 = 1780
const ROW = 19
const BAR = 13
const FADE = 40

/** Two decimals is a hundredth of a pixel: enough for any screen, and much shorter in the page. */
const r2 = (n: number) => Math.round(n * 100) / 100

const fmt = (e: LifeEnd) => (e[1] ? `about ${e[0]}` : String(e[0]))
function describe(l: LifeData): string {
  const a = l.age
  const ageText = a ? `${a[1] ? 'about ' : ''}${a[0]}` : ''
  if (l.b && l.d) return `${fmt(l.b)} to ${fmt(l.d)}${a ? `, aged ${ageText}` : ''}`
  if (l.b && l.living) return `born ${fmt(l.b)}, ${ageText} today`
  if (l.b) return `born ${fmt(l.b)}, death year not yet found`
  if (l.d) return `died ${fmt(l.d)}, birth year not yet found`
  if (l.alive) return `known to be alive in ${l.alive}`
  return ''
}

function detailFor(life: LifeData) {
  const d = describe(life)
  return life.rel && life.relation ? `${life.relation}, ${d}` : d
}

/** "1866 to c. 1931, aged about 65" in as few words as a phone row allows. */
function shortDetail(life: LifeData) {
  const c = (e: LifeEnd) => (e[1] ? `c. ${e[0]}` : String(e[0]))
  const a = life.age
  const n = a ? `${a[1] ? '~' : ''}${a[0]}` : ''
  const rel = life.rel && life.relation ? `${life.relation} · ` : ''
  if (life.b && life.d) return `${rel}${c(life.b)}–${c(life.d)}${a ? `, aged ${n}` : ''}`
  if (life.b && life.living) return `${rel}born ${c(life.b)}, ${n} today`
  if (life.b) return `${rel}born ${c(life.b)}`
  if (life.d) return `${rel}died ${c(life.d)}`
  return life.alive ? `${rel}alive in ${life.alive}` : rel
}

type Piece = { t: 'solid' | 'in' | 'out' | 'dot' | 'open'; a: number; b: number }
/** The shapes of one bar, in years: solid where both ends are known, fading where an end is unknown or approximate. */
function geometry(life: LifeData, now: number): { pieces: Piece[]; left: number; right: number; solidL: number; solidR: number } {
  const SOFT = 4
  const P: Piece[] = []
  const b = life.b ? life.b[0] + 0.5 : 0
  const d = life.d ? life.d[0] + 0.5 : 0
  const bApprox = !!life.b?.[1]
  const dApprox = !!life.d?.[1]
  if (life.b && (life.d || life.living)) {
    const a0 = bApprox ? b + SOFT : b
    const a1 = life.d ? (dApprox ? d - SOFT : d) : now
    if (bApprox) P.push({ t: 'in', a: b - SOFT, b: a0 })
    P.push({ t: 'solid', a: a0, b: a1 })
    if (life.d && dApprox) P.push({ t: 'out', a: a1, b: d + SOFT })
    if (life.living) P.push({ t: 'open', a: now, b: now })
    return { pieces: P, left: bApprox ? b - SOFT : a0, right: life.d && dApprox ? d + SOFT : a1, solidL: a0, solidR: a1 }
  }
  if (life.b) {
    const lead = bApprox ? 0 : 6
    if (bApprox) P.push({ t: 'in', a: b - SOFT, b })
    P.push({ t: 'solid', a: b, b: b + lead }, { t: 'out', a: b + lead, b: b + FADE })
    return { pieces: P, left: bApprox ? b - SOFT : b, right: b + FADE, solidL: b, solidR: b + FADE * 0.5 }
  }
  if (life.d) {
    const lead = dApprox ? 0 : 6
    P.push({ t: 'in', a: d - FADE, b: d - lead }, { t: 'solid', a: d - lead, b: d })
    if (dApprox) P.push({ t: 'out', a: d, b: d + SOFT })
    return { pieces: P, left: d - FADE, right: dApprox ? d + SOFT : d, solidL: d - FADE * 0.5, solidR: d }
  }
  const a = (life.alive || 0) + 0.5
  P.push({ t: 'in', a: a - 18, b: a }, { t: 'out', a, b: a + 18 }, { t: 'dot', a, b: a })
  return { pieces: P, left: a - 18, right: a + 18, solidL: a - 9, solidR: a + 9 }
}

function Pieces({ pieces, x, y, h, side, prefix }: { pieces: Piece[]; x: (y: number) => number; y: number; h: number; side: string; prefix: string }) {
  return (
    <>
      {pieces.map((p, i) =>
        p.t === 'solid' ? (
          x(p.b) - x(p.a) > 0.4 ? <rect key={i} className="ll-bar" x={r2(x(p.a))} y={y} width={r2(x(p.b) - x(p.a))} height={h} rx={Math.min(1.6, h / 4)} /> : null
        ) : p.t === 'dot' ? (
          <circle key={i} className="ll-dot" cx={r2(x(p.a))} cy={y + h / 2} r={r2(h / 3.5)} />
        ) : p.t === 'open' ? (
          <path key={i} className="ll-open" d={`M${r2(x(p.a) + 3)} ${y} L${r2(x(p.a) + 3 + h / 2.2)} ${y + h / 2} L${r2(x(p.a) + 3)} ${y + h}`} />
        ) : (
          <rect key={i} className="ll-fade" x={r2(x(p.a))} y={y} width={r2(x(p.b) - x(p.a))} height={h} fill={`url(#${prefix}${p.t}-${side})`} />
        ),
      )}
    </>
  )
}

function Gradients({ prefix }: { prefix: string }) {
  return (
    <>
      {(['paternal', 'maternal', 'self'] as const).map((s) => (
        <g key={s} className={`ll-ink-${s}`}>
          <linearGradient id={`${prefix}in-${s}`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="currentColor" stopOpacity="0" />
            <stop offset="1" stopColor="currentColor" stopOpacity="1" />
          </linearGradient>
          <linearGradient id={`${prefix}out-${s}`} x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="currentColor" stopOpacity="1" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </g>
      ))}
    </>
  )
}

function LifeRow({ life, y, x, now }: { life: LifeData; y: number; x: (y: number) => number; now: number }) {
  const s = life.side
  const by = y + (ROW - BAR) / 2
  const g = geometry(life, now)
  const [left, right, solidL, solidR] = [x(g.left), x(g.right) + (life.living ? 9 : 0), x(g.solidL), x(g.solidR)]

  // Name inside the bar when it fits, else beside it on whichever side has room.
  const est = life.name.length * 6.3 + 6
  let label: { x: number; anchor: 'start' | 'end'; inside: boolean }
  if (solidR - solidL >= est + 8) label = { x: solidL + 5, anchor: 'start', inside: true }
  else if (right + 6 + est < W - RIGHT - 4 && right < x(1985)) label = { x: right + 6, anchor: 'start', inside: false }
  else label = { x: left - 6, anchor: 'end', inside: false }
  const occL = Math.min(left, label.anchor === 'end' ? label.x - est : left)
  const occR = Math.max(right, label.anchor === 'start' && !label.inside ? label.x + est : right)
  const detailText = detailFor(life)
  const dEst = detailText.length * 5.6
  const detailAt = occR + 14 + dEst < W - RIGHT ? { x: occR + 14, anchor: 'start' as const } : occL - 14 - dEst > GUTTER ? { x: occL - 14, anchor: 'end' as const } : { x: W - RIGHT, anchor: 'end' as const }

  const body = (
    <>
      <title>{`${life.name}: ${detailText}`}</title>
      <rect className="ll-band" x={GUTTER - 6} y={y} width={W - GUTTER - RIGHT + 12} height={ROW} rx={3} />
      <Pieces pieces={g.pieces} x={x} y={by} h={BAR} side={s} prefix="f" />
      <text className={label.inside ? 'll-name in' : 'll-name'} x={r2(label.x)} y={by + BAR - 3} textAnchor={label.anchor}>
        {life.name}
      </text>
      <text className="ll-detail" x={r2(detailAt.x)} y={by + BAR - 3} textAnchor={detailAt.anchor}>
        {detailText}
      </text>
    </>
  )
  const cls = `ll-row side-${s}${life.rel ? ' rel' : ''}`
  return life.slug ? (
    <a href={`/${life.slug}`} className={cls}>
      {body}
    </a>
  ) : (
    <g className={cls} tabIndex={0}>
      {body}
    </g>
  )
}

/** The wide chart: the shared year axis, the density header, the war bands, the crossings and one bar per person. */
export function LifelinesChart({
  groups,
  bins,
  cross,
  wars,
  now,
  labels,
  caption,
}: {
  groups: LifeGroupData[]
  bins: Bin[]
  cross: Crossing[]
  wars: War[]
  now: number
  labels: LifelineLabels
  caption: React.ReactNode
}) {
  const Y1 = Math.ceil((now + 3) / 10) * 10
  const span = W - GUTTER - RIGHT
  const x = (y: number) => Math.max(GUTTER - 4, GUTTER + ((y - Y0) / (Y1 - Y0)) * span)
  const tx = r2(x(now))

  // Density header: events per five years, stacked by side.
  const DENS_TOP = 34
  const DENS_H = 58
  const base = DENS_TOP + DENS_H
  const maxBin = Math.max(1, ...bins.map(([, p, m, s]) => p + m + s))
  const unit = (DENS_H - 4) / maxBin
  const binW = (5 / (Y1 - Y0)) * span

  // Crossings strip and the lifelines below it.
  const AXIS_Y = base + 20
  const CROSS_Y = AXIS_Y + 22
  let y = CROSS_Y + 30
  type Placed = { life: LifeData; y: number }
  const placed: { group: LifeGroupData; top: number; rows: Placed[]; sideStart: boolean }[] = []
  let lastSide = ''
  for (const g of groups) {
    const sideStart = g.side !== lastSide
    y += sideStart && lastSide ? 22 : placed.length ? 8 : 0
    if (sideStart && g.side !== 'self') y += 14
    const top = y
    const rows = g.lives.map((life) => {
      const r = { life, y }
      y += ROW
      return r
    })
    placed.push({ group: g, top, rows, sideStart })
    lastSide = g.side
  }
  const LIFE_TOP = CROSS_Y + 18
  const bottom = y + 6
  const H = bottom + 34

  const decades: number[] = []
  for (let d = Math.ceil(Y0 / 10) * 10; d <= Y1; d += 10) decades.push(d)

  return (
    <figure className="lifelines" aria-labelledby="lifelines-caption">
      <div className="ll-scroll">
        <svg className="ll-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={labels.chart}>
          <defs>
            <Gradients prefix="f" />
            <pattern id="ll-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="5" stroke="currentColor" strokeWidth="1.2" />
            </pattern>
          </defs>

          {/* Decade grid */}
          {decades.map((d) => (
            <line key={d} className={d % 50 === 0 ? 'll-grid strong' : 'll-grid'} x1={r2(x(d))} x2={r2(x(d))} y1={AXIS_Y + 6} y2={bottom} />
          ))}

          {/* The two world wars */}
          {wars.map((w) => (
            <g key={w.label} className="ll-war">
              <rect className="ll-war-band" x={r2(x(w.from))} y={DENS_TOP - 6} width={r2(x(w.to) - x(w.from))} height={bottom - DENS_TOP + 6} />
              <line className="ll-war-edge" x1={r2(x(w.from))} x2={r2(x(w.from))} y1={DENS_TOP - 6} y2={bottom} />
              <line className="ll-war-edge" x1={r2(x(w.to))} x2={r2(x(w.to))} y1={DENS_TOP - 6} y2={bottom} />
              <text className="ll-war-label" x={r2(w.from < 1930 ? x(w.from) - 5 : x(w.to) + 5)} y={DENS_TOP - 1} textAnchor={w.from < 1930 ? 'end' : 'start'}>
                {w.label}
              </text>
            </g>
          ))}

          {/* Gutter headings */}
          <text className="ll-gutter-head" x={0} y={base - 22}>
            {'Recorded events'}
          </text>
          <text className="ll-gutter-note" x={0} y={base - 8}>
            {'per five years'}
          </text>
          <text className="ll-gutter-head" x={0} y={CROSS_Y + 4}>
            {'Atlantic crossings'}
          </text>

          {/* Density bars, each a link to its decade in the list */}
          {bins.map(([b, paternal, maternal, self]) => {
            let top = base
            const c = { paternal, maternal, self }
            const total = paternal + maternal + self
            return (
              <a key={b} href={`#d${Math.floor(b / 10) * 10}`} className="ll-bin">
                <title>{`${b} to ${b + 4}: ${total} event${total === 1 ? '' : 's'}`}</title>
                <rect className="ll-bin-hit" x={r2(x(b))} y={DENS_TOP} width={r2(binW)} height={DENS_H} />
                {(['paternal', 'maternal', 'self'] as const).map((s) => {
                  const h = c[s] * unit
                  top -= h
                  return h ? <rect key={s} className={`ll-bin-bar ${s}`} x={r2(x(b) + 1)} y={r2(top)} width={r2(binW - 2)} height={r2(Math.max(1, h - 1))} rx={0.8} /> : null
                })}
              </a>
            )
          })}
          <line className="ll-axis" x1={GUTTER} x2={W - RIGHT} y1={base} y2={base} />

          {/* Year labels, top and bottom */}
          {decades
            .filter((d) => d % 50 === 0)
            .map((d) => (
              <g key={d}>
                <text className="ll-year" x={r2(x(d))} y={AXIS_Y} textAnchor="middle">
                  {d}
                </text>
                <text className="ll-year" x={r2(x(d))} y={H - 14} textAnchor="middle">
                  {d}
                </text>
              </g>
            ))}
          {decades
            .filter((d) => d % 50 !== 0)
            .map((d) => (
              <text key={d} className="ll-year minor" x={r2(x(d))} y={AXIS_Y} textAnchor="middle">
                {String(d).slice(2)}
              </text>
            ))}

          {/* Today */}
          <line className="ll-today" x1={tx} x2={tx} y1={AXIS_Y + 6} y2={bottom} />
          <text className="ll-today-label" x={tx} y={H - 14} textAnchor="middle">
            {'Today'}
          </text>

          {/* Atlantic crossings */}
          <line className="ll-cross-rule" x1={GUTTER} x2={W - RIGHT} y1={CROSS_Y} y2={CROSS_Y} />
          {cross.map((e, i) => {
            const cx = r2(x(e.year + 0.5))
            return (
              <g key={i} className={`ll-cross side-${e.side === 'both' ? 'self' : e.side}`} tabIndex={0}>
                <title>{`${e.approx ? 'About ' : ''}${e.year}: ${e.title}`}</title>
                <line className="ll-cross-line" x1={cx} x2={cx} y1={CROSS_Y + 8} y2={bottom} />
                <circle className="ll-cross-hit" cx={cx} cy={CROSS_Y} r={7.5} />
                <path className="ll-cross-mark" d={e.west ? `M${r2(cx + 2)} ${CROSS_Y - 3.5} L${r2(cx - 2)} ${CROSS_Y} L${r2(cx + 2)} ${CROSS_Y + 3.5}` : `M${r2(cx - 2)} ${CROSS_Y - 3.5} L${r2(cx + 2)} ${CROSS_Y} L${r2(cx - 2)} ${CROSS_Y + 3.5}`} />
                <text className="ll-cross-label" x={r2(cx < W - 300 ? cx + 10 : cx - 10)} y={CROSS_Y - 9} textAnchor={cx < W - 300 ? 'start' : 'end'}>
                  {`${e.year}: ${e.title}`}
                </text>
              </g>
            )
          })}

          {/* Lifelines */}
          {placed.map(({ group, top, rows, sideStart }, gi) => (
            <g key={`${group.side}-${group.gen}`} className={`ll-group side-${group.side}`}>
              {gi % 2 ? <rect className="ll-gen-band" x={GUTTER - 6} y={top - 4} width={W - GUTTER - RIGHT + 12} height={rows.length * ROW + 8} rx={4} /> : null}
              {sideStart && group.side !== 'self' ? (
                <text className="ll-side-head" x={0} y={top - 12}>
                  {group.side === 'paternal' ? labels.paternal : labels.maternal}
                </text>
              ) : null}
              {!sideStart || group.side !== 'self' ? <line className="ll-group-rule" x1={0} x2={GUTTER - 14} y1={top - 4} y2={top - 4} /> : null}
              <text className="ll-gen" x={0} y={top + ROW - 5}>
                {group.label}
              </text>
              {rows.map(({ life, y: ry }) => (
                <LifeRow key={life.key} life={life} y={ry} x={x} now={now} />
              ))}
            </g>
          ))}
          <line className="ll-axis" x1={GUTTER} x2={W - RIGHT} y1={bottom} y2={bottom} />
          <text className="ll-top-anchor" x={0} y={LIFE_TOP} />
        </svg>
      </div>
      {caption}
    </figure>
  )
}

/**
 * The narrow version for phones: the same bars, one person per row, the name and years written out
 * beside each bar instead of on hover. Each row is a full-height touch target linking to the article.
 */
export function LifelinesList({ groups, wars, now, labels }: { groups: LifeGroupData[]; wars: War[]; now: number; labels: LifelineLabels }) {
  const Y1 = Math.ceil((now + 3) / 10) * 10
  const BW = 120
  const x = (y: number) => ((y - Y0) / (Y1 - Y0)) * (BW - 6)
  let lastSide = ''
  return (
    <div className="lln" aria-label={'Lifelines, one row per person'}>
      <svg className="lln-defs" width="0" height="0" aria-hidden="true">
        <defs>
          <Gradients prefix="n" />
        </defs>
      </svg>
      <div className="lln-axis" aria-hidden="true">
        <span />
        <svg viewBox={`0 0 ${BW} 14`} className="lln-svg">
          {[1800, 1850, 1900, 1950, 2000].map((d) => (
            <text key={d} className="lln-year" x={r2(x(d))} y={10} textAnchor="middle">
              {d % 100 === 0 ? d : `’${String(d).slice(2)}`}
            </text>
          ))}
        </svg>
      </div>
      {groups.map((g) => {
        const head = g.side !== lastSide && g.side !== 'self' ? (g.side === 'paternal' ? labels.paternal : labels.maternal) : ''
        lastSide = g.side
        return (
          <section key={`${g.side}-${g.gen}`} className={`lln-group side-${g.side}`}>
            {head ? <h3 className="lln-side">{head}</h3> : null}
            <h4 className="lln-gen">{g.label}</h4>
            <ol>
              {g.lives.map((life) => {
                const geo = geometry(life, now)
                const inner = (
                  <>
                    <span className="lln-text">
                      <span className="lln-name">{life.name}</span>
                      <span className="lln-detail">{shortDetail(life)}</span>
                    </span>
                    <svg viewBox={`0 0 ${BW} 16`} className="lln-svg" aria-hidden="true">
                      {wars.map((w) => (
                        <rect key={w.label} className="lln-war" x={r2(x(w.from))} y={0} width={r2(x(w.to) - x(w.from))} height={16} />
                      ))}
                      <line className="lln-track" x1={0} x2={BW} y1={8} y2={8} />
                      <Pieces pieces={geo.pieces} x={x} y={3.5} h={9} side={life.side} prefix="n" />
                    </svg>
                  </>
                )
                const cls = `lln-row side-${life.side}${life.rel ? ' rel' : ''}`
                return (
                  <li key={life.key}>
                    {life.slug ? (
                      <a className={cls} href={`/${life.slug}`}>
                        {inner}
                      </a>
                    ) : (
                      <div className={cls}>{inner}</div>
                    )}
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
    </div>
  )
}
