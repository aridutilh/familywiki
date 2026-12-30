import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { allArticles } from "@/lib/content";
import { loadMedia } from "@/lib/data";
import {
  arClass,
  docBase,
  docPath,
  readSource,
  related,
  sideLabel,
  smart,
  Typeset,
} from "../../doc-lib";
import { DocRibbon } from "../../doc-ribbon";
import { kindLabel } from "../../doc-thumb";
import { DocumentViewer } from "../../document-viewer";
import { sideNames } from '@/lib/family'


export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ file: string }>;
}) {
  await requireUser();
  const { file } = await params;
  const title = loadMedia().find((m) => docBase(m.file) === file)?.title;
  return { title: title ? smart(title) : "Not found" };
}

export default async function Document({
  params,
}: {
  params: Promise<{ file: string }>;
}) {
  await requireUser();
  const { file } = await params;
  const items = loadMedia();
  const at = items.findIndex((m) => docBase(m.file) === file);
  if (at < 0) notFound();
  const item = items[at];
  const known = new Map(allArticles().map((a) => [a.slug, a.title]));
  const people = item.slugs.filter((s) => known.has(s));
  const src = readSource(item.source);
  const near = related(item, items);
  const prev = at > 0 ? items[at - 1] : null;
  const next = at < items.length - 1 ? items[at + 1] : null;

  return (
    <article className={`dv-page side-${item.side}`}>
      <header className="article-head dv-head">
        <p className="eyebrow">
          <Link href="/documents">Documents</Link>
          <span aria-hidden="true"> / </span>
          <Link href={`/documents?kind=${item.kind}#records`}>
            {kindLabel(item.kind)}
          </Link>
          {item.year ? (
            <>
              <span aria-hidden="true"> / </span>
              {item.year}
            </>
          ) : null}
        </p>
        <h1 className="page-title">{smart(item.title)}</h1>
        <p className="dv-position">
          {<>Record {at + 1} of {items.length}</>}
        </p>
      </header>

      <div
        className={`dv-layout ${item.w / item.h >= 1.15 ? "is-wide" : "is-tall"}`}
      >
        <DocumentViewer
          key={item.file}
          file={item.file}
          w={item.w}
          h={item.h}
          alt={smart(item.title)}
          shape={arClass(item)}
          prevHref={prev ? docPath(prev.file) : undefined}
          nextHref={next ? docPath(next.file) : undefined}
        />

        <aside className="dv-panel" aria-label={"About this record"}>
          <div className="dv-col-side">
            <dl className="dv-facts">
              <div className="dv-fact-year">
                <dt>{"Year"}</dt>
                <dd>{item.year || "Undated"}</dd>
              </div>
              <div>
                <dt>{"Record"}</dt>
                <dd>{kindLabel(item.kind)}</dd>
              </div>
              <div>
                <dt>{"Side"}</dt>
                <dd>
                  <span className={`key ${item.side}`} />
                  {sideLabel(item.side, sideNames())}
                </dd>
              </div>
            </dl>
          </div>

          <div className="dv-col-main">
            <section className="dv-block dv-what">
              <h2 className="dv-label">{"What it records"}</h2>
              <p className="dv-caption">
                <Typeset text={item.caption} />
              </p>
            </section>

            {item.source ? (
              <section className="dv-block dv-source">
                <h2 className="dv-label">Source</h2>
                <p className="dv-archive">{src.archive}</p>
                {src.details.length ? (
                  <ul className="dv-cite">
                    {src.details.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                ) : null}
                {src.url ? (
                  <p className="dv-online">
                    <a
                      className="dv-out"
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      {"View online"}
                      <span aria-hidden="true"> ↗</span>
                    </a>
                    <span className="dv-host">{src.host}</span>
                  </p>
                ) : null}
              </section>
            ) : null}

            {people.length ? (
              <section className="dv-block dv-people">
                <h2 className="dv-label">{"People and families"}</h2>
                <ul>
                  {people.map((s) => (
                    <li key={s}>
                      <Link href={`/${s}`} className="dv-chip">
                        {known.get(s)}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>

          <div className="dv-col-side dv-col-side-2">
            <section className="dv-block dv-time">
              <h2 className="dv-label">{"In time"}</h2>
              <DocRibbon
                items={items}
                current={item.file}
                on={new Set(near.map((m) => m.file))}
                compact
              />
              {near.length ? (
                <>
                  <p className="dv-time-note">
                    {"Also on record for the same people, highlighted above:"}
                  </p>
                  <ol className="dv-related">
                    {near.map((m) => (
                      <li key={m.file}>
                        <Link
                          href={docPath(m.file)}
                          className={`side-${m.side}`}
                        >
                          <span className="dv-related-img scan">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={`/media/t-${m.file}`}
                              alt=""
                              loading="lazy"
                              width={m.w}
                              height={m.h}
                            />
                          </span>
                          <span className="dv-related-year">{m.year}</span>
                          <span className="dv-related-title">
                            {smart(m.title)}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </>
              ) : null}
            </section>

            <p className="dv-open">
              <a href={`/media/${item.file}`}>{"Open the full image"}</a>
              <span>
                {item.w} × {item.h} pixels
              </span>
            </p>
          </div>
        </aside>
      </div>

      <nav className="dv-pager" aria-label={"Previous and next record"}>
        {prev ? <PagerCard item={prev} dir="prev" /> : <span />}
        {next ? <PagerCard item={next} dir="next" /> : <span />}
      </nav>
    </article>
  );
}

function PagerCard({
  item,
  dir,
}: {
  item: ReturnType<typeof loadMedia>[number];
  dir: "prev" | "next";
}) {
  return (
    <Link
      href={docPath(item.file)}
      className={`dv-pc dv-pc-${dir} side-${item.side}`}
      rel={dir}
    >
      <span className="dv-pc-img scan">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={`/media/t-${item.file}`}
          alt=""
          loading="lazy"
          width={item.w}
          height={item.h}
        />
      </span>
      <span className="dv-pc-text">
        <span className="dv-pc-dir">
          {dir === "prev" ? "← Previous record" : "Next record →"}
          <kbd>{dir === "prev" ? "←" : "→"}</kbd>
        </span>
        <span className="dv-pc-meta">
          {kindLabel(item.kind)} · {item.year}
        </span>
        <span className="dv-pc-title">{smart(item.title)}</span>
      </span>
    </Link>
  );
}
