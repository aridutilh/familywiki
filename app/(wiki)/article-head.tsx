import Link from "next/link";
import type { Article } from "@/lib/content";
import type { Place } from "@/lib/data";
import { glyphPath, loadOutlines } from "@/lib/outlines";
import type { TreeData, TreePerson } from "@/lib/tree";
import { rootFirstName } from "@/lib/family";
import {
  generationWord,
  parseSpan,
  type Life,
  type Span,
} from "./article-facts";

/*
 * The head of an article: a composed record instead of a floated fact box. One variant per kind of page,
 * all built from the same parts (medallion, title, relation, a ruler of years, rows of facts).
 */

type Known = Map<string, Article>;
const pct = (v: number) => `${Math.round(v * 1000) / 1000}%`;
const sideClass = (s: string) =>
  s === "paternal" || s === "maternal" || s === "self" ? s : "both";

/* ---------- Medallion ---------- */

export function Medallion({
  text,
  side,
  shape = "round",
  label,
}: {
  text: string;
  side: string;
  shape?: "round" | "stamp" | "seal";
  label?: string;
}) {
  const small = text.length > 1;
  return (
    <svg
      className={`medallion medallion-${shape} tone-${sideClass(side)}`}
      viewBox="0 0 120 120"
      width="120"
      height="120"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {shape === "stamp" ? (
        <>
          <rect
            x="4"
            y="4"
            width="112"
            height="112"
            rx="6"
            className="md-fill"
          />
          <rect
            x="4"
            y="4"
            width="112"
            height="112"
            rx="6"
            className="md-ring"
          />
          <rect
            x="11"
            y="11"
            width="98"
            height="98"
            rx="3"
            className="md-ring-thin"
          />
        </>
      ) : shape === "seal" ? (
        <>
          <path d="M60 4 L116 60 L60 116 L4 60 Z" className="md-fill" />
          <path d="M60 4 L116 60 L60 116 L4 60 Z" className="md-ring" />
          <path d="M60 14 L106 60 L60 106 L14 60 Z" className="md-ring-thin" />
        </>
      ) : (
        <>
          <circle cx="60" cy="60" r="56" className="md-fill" />
          <circle cx="60" cy="60" r="56" className="md-ring" />
          <circle cx="60" cy="60" r="49" className="md-ring-thin" />
        </>
      )}
      <text
        x="60"
        y={small ? 74 : 79}
        textAnchor="middle"
        className={`md-text${small ? "" : " md-text-one"}`}
      >
        {text}
      </text>
    </svg>
  );
}

/* ---------- The ruler of a life ---------- */

const frac = (d: { year: number; date: Date | null }) =>
  d.date
    ? d.year + (d.date.getUTCMonth() * 30.4 + d.date.getUTCDate()) / 365
    : d.year + 0.5;

export function LifeBar({ life, side, female = false }: { life: Life; side: string; female?: boolean }) {
  const now = new Date();
  const nowYear = now.getUTCFullYear() + now.getUTCMonth() / 12;
  const from = life.birth ? frac(life.birth) : null;
  const to = life.death ? frac(life.death) : life.living ? nowYear : null;
  if (from === null && to === null) return null;
  const lo = from ?? (to as number) - 10;
  const hi = to ?? (from as number) + 10;
  let start = Math.floor(lo / 10) * 10;
  let end = Math.ceil((hi + 0.01) / 10) * 10;
  // At least three decades, so a short life still reads as a span on a ruler.
  while (end - start < 30) {
    if (end < nowYear) end += 10;
    else start -= 10;
  }
  const x = (y: number) => ((y - start) / (end - start)) * 100;
  const decades: number[] = [];
  for (let d = start; d <= end; d += 10) decades.push(d);
  const every = decades.length > 11 ? 2 : 1;
  const anchor = (p: number) => (p < 7 ? "start" : p > 93 ? "end" : "middle");
  const a = from === null ? null : x(from);
  const b = to === null ? null : x(to);
  const mid = a !== null && b !== null ? (a + b) / 2 : null;
  const ageText =
    life.age !== null
      ? life.living
        ? `${life.ageApprox ? "about " : ""}${life.age} years so far`
        : `${life.ageApprox ? "about " : ""}${life.age} years`
      : "";
  const label = [
    life.birth ? `Born ${life.birth.when}` : "",
    life.death ? `died ${life.death.when}` : life.living ? "living" : "",
    ageText,
  ]
    .filter(Boolean)
    .join(", ");
  const shownAge = ageText;
  const shownLabel = label;
  const circa = "c. ";

  return (
    <figure className={`lifebar tone-${sideClass(side)}`}>
      <svg width="100%" height="74" role="img" aria-label={shownLabel}>
        <defs>
          <linearGradient id="lb-fade" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" className="lb-stop" stopOpacity="1" />
            <stop offset="1" className="lb-stop" stopOpacity="0" />
          </linearGradient>
        </defs>
        <line x1="0" x2="100%" y1="40" y2="40" className="lb-track" />
        {decades.map((d, i) => (
          <g key={d}>
            <line
              x1={pct(x(d))}
              x2={pct(x(d))}
              y1={d % 50 === 0 ? 33 : 36}
              y2="44"
              className={`lb-tick${d % 50 === 0 ? " major" : ""}`}
            />
            {i % every === 0 || i === decades.length - 1 ? (
              <text
                x={pct(x(d))}
                y="66"
                textAnchor={
                  i === 0
                    ? "start"
                    : i === decades.length - 1
                      ? "end"
                      : "middle"
                }
                className={`lb-decade${(i % (every * 2) && i !== decades.length - 1) || (i === decades.length - 2 && (decades.length - 1) % (every * 2)) ? " lb-odd" : ""}`}
              >
                {d}
              </text>
            ) : null}
          </g>
        ))}
        {a !== null && b !== null ? (
          <rect
            x={pct(a)}
            width={pct(Math.max(b - a, 0.4))}
            y="35"
            height="10"
            rx="0"
            className="lb-bar"
          />
        ) : null}
        {a !== null && b === null ? (
          <rect
            x={pct(a)}
            width={pct(Math.min(12, 100 - a))}
            y="35"
            height="10"
            fill="url(#lb-fade)"
          />
        ) : null}
        {a !== null ? (
          <>
            <circle
              cx={pct(a)}
              cy="40"
              r="6.5"
              className="lb-cap lb-cap-birth"
            />
            <text x={pct(a)} y="20" textAnchor={anchor(a)} className="lb-year">
              {life.birth?.approx ? circa : ""}
              {life.birth?.year}
            </text>
          </>
        ) : null}
        {b !== null && life.death ? (
          <>
            <circle
              cx={pct(b)}
              cy="40"
              r="6.5"
              className="lb-cap lb-cap-death"
            />
            <text x={pct(b)} y="20" textAnchor={anchor(b)} className="lb-year">
              {life.death.approx ? circa : ""}
              {life.death.year}
            </text>
          </>
        ) : null}
        {b !== null && life.living ? (
          <>
            <line x1={pct(b)} x2={pct(b)} y1="29" y2="51" className="lb-now" />
            <text
              x={pct(b)}
              y="20"
              textAnchor={anchor(b)}
              className="lb-year lb-year-now"
            >
              {"Today"}
            </text>
          </>
        ) : null}
        {mid !== null && ageText && b !== null && a !== null && b - a > 26 ? (
          <text x={pct(mid)} y="20" textAnchor="middle" className="lb-age">
            {shownAge}
          </text>
        ) : null}
      </svg>
      {ageText && (a === null || b === null || b - a <= 26) ? (
        <figcaption className="lb-caption">{shownAge}</figcaption>
      ) : null}
    </figure>
  );
}

/* ---------- Lives on record, for a page about a couple or a family line ---------- */

type Row = {
  id: string;
  person: TreePerson;
  span: Span | null;
  depth?: number;
};

export function LivesChart({ rows, side }: { rows: Row[]; side: string }) {
  const years = rows
    .flatMap((r) => [r.span?.from, r.span?.to])
    .filter((y): y is number => typeof y === "number");
  if (years.length < 2) return null;
  const start = Math.floor((Math.min(...years) - 6) / 10) * 10;
  const end = Math.ceil((Math.max(...years) + 6) / 10) * 10;
  const x = (y: number) => ((y - start) / (end - start)) * 100;
  const step = end - start > 160 ? 50 : end - start > 70 ? 20 : 10;
  const ticks: number[] = [];
  for (let d = Math.ceil(start / step) * step; d <= end; d += step)
    ticks.push(d);
  // Oldest generation first; inside a generation, by year. A death-only date counts as a birth some forty years before.
  const year = (r: Row) =>
    r.span?.from ?? (r.span?.to != null ? r.span.to - 40 : 9999);
  // People with no dates on record have no bar to draw; they stay in the tree and the register.
  const sorted = [...rows]
    .filter((r) => r.span?.from != null || r.span?.to != null)
    .sort((p, q) => (q.depth || 0) - (p.depth || 0) || year(p) - year(q));
  // A long family line keeps its ten most recent lives in view and folds the older generations above them.
  const SHOWN = 10;
  const earlier =
    sorted.length > SHOWN + 2 ? sorted.slice(0, sorted.length - SHOWN) : [];
  const recent = earlier.length ? sorted.slice(earlier.length) : sorted;
  const FADE = Math.min(14, (end - start) / 6); // years over which an unrecorded end fades out

  return (
    <figure className={`lives tone-${sideClass(side)}`}>
      <figcaption className="lives-cap">
        <span className="label">{"Lives on record"}</span>
        {(
          <span className="lives-key">
            <span className="lives-key-fade" aria-hidden="true" /> faded end: date
            not on record
          </span>
        )}
      </figcaption>
      <div className="lives-row lives-ruler" aria-hidden="true">
        <span />
        <svg width="100%" height="22">
          {ticks.map((t, i) => (
            <text
              key={t}
              x={pct(x(t))}
              y="14"
              textAnchor={
                i === 0 && x(t) < 4 ? "start" : x(t) > 96 ? "end" : "middle"
              }
              className="lb-decade"
            >
              {t}
            </text>
          ))}
        </svg>
      </div>
      {earlier.length ? (
        <details className="lives-earlier">
          <summary>
            {"Earlier generations"}{" "}
            <span className="lives-earlier-n">{<>{earlier.length} more lives</>}</span>
          </summary>
          <ol className="lives-list">{earlier.map(renderRow)}</ol>
        </details>
      ) : null}
      <ol className="lives-list">{recent.map(renderRow)}</ol>
    </figure>
  );

  function renderRow({ id, person, span }: Row) {
    const f = span?.from ?? null;
    const t = span?.to ?? null;
    const dates = f !== null && t !== null && f !== t
        ? `${span?.fromApprox ? "c. " : ""}${f}–${span?.toApprox ? "c. " : ""}${t}`
        : f !== null && t === null
          ? `born ${f}`
          : t !== null && f === null
            ? `died ${t}`
            : f !== null
              ? `alive ${f}`
              : "dates not on record";
    return (
      <li key={id} className="lives-row">
        <span className="lives-name">
          <span className="lives-who">{person.name}</span>
          <span className="lives-dates">{dates}</span>
        </span>
        <svg
          width="100%"
          height="26"
          role="img"
          aria-label={`${person.name}, ${dates}`}
        >
          <defs>
            <linearGradient id={`lf-out-${id}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" className="lb-stop" stopOpacity="1" />
              <stop offset="1" className="lb-stop" stopOpacity="0" />
            </linearGradient>
            <linearGradient id={`lf-in-${id}`} x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" className="lb-stop" stopOpacity="0" />
              <stop offset="1" className="lb-stop" stopOpacity="1" />
            </linearGradient>
          </defs>
          {ticks.map((tk) => (
            <line
              key={tk}
              x1={pct(x(tk))}
              x2={pct(x(tk))}
              y1="0"
              y2="26"
              className="lives-grid"
            />
          ))}
          {f !== null && t !== null && f !== t ? (
            <rect
              x={pct(x(f))}
              width={pct(x(t) - x(f))}
              y="9"
              height="8"
              className="lb-bar"
            />
          ) : null}
          {f !== null && t === null ? (
            <rect
              x={pct(x(f))}
              width={pct(Math.min(x(f + FADE * 3), 100) - x(f))}
              y="9"
              height="8"
              fill={`url(#lf-out-${id})`}
            />
          ) : null}
          {t !== null && f === null ? (
            <rect
              x={pct(Math.max(x(t - FADE * 3), 0))}
              width={pct(x(t) - Math.max(x(t - FADE * 3), 0))}
              y="9"
              height="8"
              fill={`url(#lf-in-${id})`}
            />
          ) : null}
          {f !== null ? (
            <circle
              cx={pct(x(f))}
              cy="13"
              r="4.5"
              className={`lb-cap lb-cap-birth${span?.fromApprox ? " approx" : ""}`}
            />
          ) : null}
          {t !== null && t !== f ? (
            <circle
              cx={pct(x(t))}
              cy="13"
              r="4.5"
              className={`lb-cap lb-cap-death${span?.toApprox ? " approx" : ""}`}
            />
          ) : null}
        </svg>
      </li>
    );
  }
}

/* ---------- Line of descent ---------- */

export function Lineage({
  tree,
  chain,
  current,
  known,
}: {
  tree: TreeData;
  chain: string[];
  current: string;
  known: Known;
}) {
  // chain runs from the ancestor down to the root person, as tree keys.
  const n = chain.length;
  const me = rootFirstName();
  const lineSide = tree.people[chain[n - 1]]?.father === chain[n - 2]
      ? "paternal"
      : "maternal";
  return (
    <nav
      className={`lineage-chain${n > 5 ? " long" : ""}`}
      aria-label={`Line of descent to ${me}`}
    >
      <div className="label lineage-label">{`Line of descent to ${me}`}</div>
      <ol>
        {chain.map((id, i) => {
          const p = tree.people[id];
          const child = chain[i + 1] ? tree.people[chain[i + 1]] : null;
          const male = child
            ? child.father === id
              ? true
              : child.mother === id
                ? false
                : null
            : null;
          const steps = n - 1 - i;
          const span = parseSpan(p.life);
          const years = span && (span.from || span.to)
              ? span.from && span.to && span.from !== span.to
                ? `${span.from}–${span.to}`
                : span.from && !span.to
                  ? `b. ${span.from}`
                  : span.to && !span.from
                    ? `d. ${span.to}`
                    : `alive ${span.from}`
              : "";
          const here = p.slug === current;
          const side = steps === 0 ? "self" : lineSide;
          return (
            <li
              key={id}
              className={`${here ? "here " : ""}tone-${side}${steps === 0 ? " is-root" : ""}`}
            >
              <span className="chain-dot" aria-hidden="true" />
              <span className="chain-gen">
                {steps === 0 ? me : generationWord(steps, male)}
              </span>
              {p.slug && !here && known.has(p.slug) ? (
                <Link href={`/${p.slug}`} className="chain-name">
                  {p.name}
                </Link>
              ) : (
                <span
                  className="chain-name"
                  aria-current={here ? "page" : undefined}
                >
                  {p.name}
                </span>
              )}
              {years ? <span className="chain-years">{years}</span> : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/* ---------- Ledger rows ---------- */

export function Chips({ slugs, known }: { slugs: string[]; known: Known }) {
  return (
    <span className="rc-chips">
      {slugs.map((s) => {
        const a = known.get(s);
        return a ? (
          <Link
            key={s}
            href={`/${s}`}
            className={`rc-chip tone-${sideClass(a.side)}`}
            title={a.summary || undefined}
          >
            <span className="rc-dot" aria-hidden="true" />
            {a.title}
          </Link>
        ) : (
          <span key={s} className="rc-chip rc-plain">
            {s.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ")}
          </span>
        );
      })}
    </span>
  );
}

export function PlaceChips({
  places,
  max = 7,
}: {
  places: Place[];
  max?: number;
}) {
  const more = places.length - max;
  const outlines = loadOutlines();
  return (
    <span className="rc-chips">
      {places.slice(0, max).map((p) => (
        <Link
          key={p.id}
          href={`/place/${p.id}`}
          className={`rc-chip rc-place tone-${sideClass(p.side)}`}
          title={p.note || undefined}
        >
          <PlaceGlyph d={glyphPath(outlines[p.id], 16, 1)} />
          {p.name}
        </Link>
      ))}
      {more > 0 ? (
        <Link href="/places" className="rc-chip rc-more">
          {<>and {more} more on the map</>}
        </Link>
      ) : null}
    </span>
  );
}

/** A place's own outline, small, in front of its name; a pin where no outline is known. */
export function PlaceGlyph({ d, size = 12 }: { d: string; size?: number }) {
  return d ? (
    <svg className="pl-shape" viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
      <path d={d} />
    </svg>
  ) : (
    <svg className="rc-pin" viewBox="0 0 10 14" width="9" height="12" aria-hidden="true">
      <path d="M5 13.5 C5 13.5 9.5 8.2 9.5 5 A4.5 4.5 0 0 0 0.5 5 C0.5 8.2 5 13.5 5 13.5 Z" />
    </svg>
  );
}

/** Degrees and minutes, the way a gazetteer prints them. */
export function coords(lat: number, lon: number): string {
  const f = (v: number, pos: string, neg: string) => {
    const a = Math.abs(v);
    const d = Math.floor(a);
    const m = Math.round((a - d) * 60);
    return `${d}°${String(m).padStart(2, "0")}′ ${v >= 0 ? pos : neg}`;
  };
  return `${f(lat, "N", "S")}  ${f(lon, "E", "W")}`;
}
