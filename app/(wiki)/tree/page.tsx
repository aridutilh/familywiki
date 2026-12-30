import Link from 'next/link'
import { sideNames } from '@/lib/family'
import { requireUser } from '@/lib/auth'
import { generationName, lifeDates, loadTree, reach, relativeGroups } from '@/lib/tree'
import { FanChart } from '../fan-chart'
import { TreeChart } from '../tree-chart'

export const dynamic = 'force-dynamic'

export async function generateMetadata() {
  await requireUser()
  return { title: 'Family tree' }
}

export default async function Tree() {
  await requireUser()
  const data = loadTree()
  if (!data) return <p className="empty">{'The family tree has not been drawn yet.'}</p>
  const r = reach(data)
  const deepest = r.gens.length
  const earliest = Math.min(...r.sides.map((s) => s.earliest?.year || Infinity))
  const groups = relativeGroups(data)
  const person = (id: string) => data.people[id]
  const names = sideNames()
  const father = data.people[data.root]?.father
  const mother = data.people[data.root]?.mother
  const first = (id?: string) => (id && data.people[id] ? data.people[id].name.split(/\s+/)[0] : '')

  return (
    <div className="tree-page">
      <header className="article-head tree-head">
        <p className="eyebrow">{`${names.self}\u2019s direct ancestors`}</p>
        <h1 className="page-title">{'Family tree'}</h1>
        {(
        <p className="tree-standfirst">
          {r.total} ancestors are on record, reaching back {deepest} generations and to the year {earliest}. Each wedge of the fan is one ancestor; the hatched ones are the people the records have not named yet.
        </p>
        )}
      </header>

      <section className="tree-fan-section" aria-label={'Fan chart'}>
        <FanChart />
      </section>

      <section className="home-section tree-reach" aria-labelledby="reach-h">
        <div className="section-head">
          <h2 id="reach-h">{'How far back'}</h2>
          <Link href="/people">{'The register of people'}</Link>
          <p className="section-note">{'Known ancestors in each generation, out of everyone who must have lived'}</p>
        </div>
        <div className="reach">
          <ol className="reach-gens">
            {r.gens.map((g) => (
              <li key={g.gen} className="reach-row">
                <span className="reach-name">
                  <span className="reach-num">{g.gen}</span>
                  {generationName(g.gen)}
                </span>
                <svg className="reach-bar" viewBox={`0 0 ${Math.min(g.possible, 64) * 8} 14`} preserveAspectRatio="none" aria-hidden="true">
                  {Array.from({ length: Math.min(g.possible, 64) }, (_, i) => {
                    const cells = Math.min(g.possible, 64)
                    const half = cells / 2
                    const paternal = i < half
                    const per = g.possible / cells
                    const knownCells = Math.round((paternal ? g.paternal : g.maternal) / per)
                    const idx = paternal ? i : i - half
                    const on = idx < knownCells
                    return <rect key={i} x={i * 8 + (paternal ? 0 : 0)} y={0} width={g.possible <= 32 ? 6.5 : 7.2} height={14} rx={g.possible <= 32 ? 1.5 : 0.5} className={on ? `on ${paternal ? 'paternal' : 'maternal'}` : 'off'} />
                  })}
                </svg>
                <span className="reach-count">
                  <strong>{g.known}</strong>{<> of {g.possible}</>}
                </span>
              </li>
            ))}
          </ol>
          <div className="reach-sides">
            {r.sides.map((s) => (
              <div key={s.side} className={`reach-side side-${s.side}`}>
                <p className="eyebrow">{s.side === 'paternal' ? names.paternal : names.maternal}</p>
                <dl>
                  <div>
                    <dt>{'Earliest year on record'}</dt>
                    <dd>
                      <span className="reach-big">{s.earliest?.year ?? 'None'}</span>
                      {s.earliest ? <span className="reach-who">{person(s.earliest.id).name}</span> : null}
                    </dd>
                  </div>
                  <div>
                    <dt>{<>Oldest named {s.deepest.length > 1 ? 'ancestors' : 'ancestor'}</>}</dt>
                    <dd>
                      {s.deepest.map((id) => {
                        const p = person(id)
                        return (
                          <span key={id} className="reach-oldest">
                            {p.slug ? <a href={`/${p.slug}`}>{p.name}</a> : p.name}
                            {lifeDates(p.life) ? <span> {lifeDates(p.life)}</span> : null}
                          </span>
                        )
                      })}
                      <span className="reach-who">{<>{generationName(s.deepestGen)}, generation {s.deepestGen}</>}</span>
                    </dd>
                  </div>
                  <div>
                    <dt>{'Ancestors known'}</dt>
                    <dd>
                      <span className="reach-big">{s.known}</span>
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="home-section side-paternal" aria-labelledby="paternal-h">
        <div className="section-head">
          <h2 id="paternal-h">{`The ${names.paternal}`}</h2>
          {father ? <p className="section-note">{`From ${first(father)} back four generations.`}</p> : null}
        </div>
        <TreeChart from="father" depth={4} />
      </section>
      <section className="home-section side-maternal" aria-labelledby="maternal-h">
        <div className="section-head">
          <h2 id="maternal-h">{`The ${names.maternal}`}</h2>
          {mother ? <p className="section-note">{`From ${first(mother)} back four generations.`}</p> : null}
        </div>
        <TreeChart from="mother" depth={4} />
      </section>

      {groups.length ? (
        <section className="home-section tree-relatives" aria-labelledby="relatives-h">
          <div className="section-head">
            <h2 id="relatives-h">{'Relatives outside the direct line'}</h2>
            <p className="section-note">{'Brothers, sisters, aunts, uncles and cousins who appear in the stories'}</p>
          </div>
          {groups.map((g) => (
            <div key={g.key} className="rel-group">
              <div className="rel-group-head">
                <h3>{g.title}</h3>
                {g.note ? <span>{g.note}</span> : null}
              </div>
              <div className="rel-cards">
                {g.items.map((it) => {
                  const inner = (
                    <>
                      <span className="rel-name">{it.name}</span>
                      {it.life ? <span className="rel-life">{it.life}</span> : null}
                      <span className="rel-relation">{it.relation}</span>
                      {it.slug ? <span className="rel-open">{'Open article'}</span> : null}
                    </>
                  )
                  const cls = `rel-card${it.side ? ` side-${it.side}` : ''}`
                  return it.slug ? (
                    <a key={it.name} href={`/${it.slug}`} className={cls}>
                      {inner}
                    </a>
                  ) : (
                    <div key={it.name} className={cls}>
                      {inner}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </section>
      ) : null}
    </div>
  )
}
