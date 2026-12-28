import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { LookFaq } from "@/components/look-faq";
import { hand, rich, SmartLink } from "@/components/text";
import type { AccordionBlock, Action, Block, CardsBlock, ChecklistBlock, Head, Img, OffersBlock, SplitBlock, TableBlock, TextBlock, Tone } from "@/content/blocks";

/*
 * The content blocks in the home page's look, for pages with look: "new"
 * (src/content/pages/types.ts). Same words, headings and links as the
 * blocks in blocks.tsx; the layout and classes (lk-…, src/styles/look-blocks.css)
 * are their own. A block this file doesn't draw falls back to blocks.tsx.
 */

const list = (value?: string | string[]) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

function Top({ head, side }: { head: Head; side?: boolean }) {
  if (!head.kicker && !head.title && !head.lead) return null;
  return (
    <header className={`lk-head${side ? " lk-head--side" : ""}`}>
      {head.kicker ? <p className="hm-eyebrow">{head.kicker}</p> : null}
      {head.title ? <h2 className="hm-title">{hand(head.title, head.hand)}</h2> : null}
      {list(head.lead).map((text) => (
        <p className="hm-lead" key={text.slice(0, 40)}>
          {rich(text)}
        </p>
      ))}
    </header>
  );
}

function Buttons({ actions }: { actions?: Action[] }) {
  if (!actions?.length) return null;
  return (
    <div className={`lk-actions${actions.length > 2 ? " lk-actions--many" : ""}`}>
      {actions.map((action) => (
        <SmartLink key={action.label + action.href} className={`btn hm-btn${action.tone === "line" || action.tone === "navy" ? " hm-btn--quiet" : ""}`} href={action.href}>
          {action.label}
        </SmartLink>
      ))}
    </div>
  );
}

function Section({ kind, tone = "blush", id, children }: { kind: string; tone?: Tone; id?: string; children: ReactNode }) {
  const dark = tone === "navy" || tone === "blue";
  return (
    <section id={id} className={`lk lk-${kind} lk--${tone}${dark ? " lk--dark" : ""}`}>
      <div className="hm-wrap lk__in">{children}</div>
    </section>
  );
}

function Photo({ image, className, sizes, children }: { image: Img; className: string; sizes: string; children?: ReactNode }) {
  return (
    <figure className={`lk-photo ${className}`}>
      <Image src={image.src} alt={image.alt} fill sizes={sizes} style={image.position ? { objectPosition: image.position } : undefined} />
      {children}
    </figure>
  );
}

function Ticks({ items }: { items: string[] }) {
  return (
    <ul className="lk-ticks">
      {items.map((item) => (
        <li key={item}>{rich(item)}</li>
      ))}
    </ul>
  );
}

const Para = ({ lines }: { lines?: string[] }) =>
  lines?.map((text) => (
    <p className="lk-p" key={text.slice(0, 40)}>
      {rich(text)}
    </p>
  )) ?? null;

/* ───────── Split: a big rounded photo beside the words ───────── */

function Split({ block }: { block: SplitBlock }) {
  return (
    <Section kind="split" tone={block.tone === "navy" || block.tone === "blue" ? block.tone : "blush"} id={block.id}>
      <div className={`lk-split__grid${block.reverse ? " lk-split__grid--flip" : ""}`}>
        <Photo image={block.image} className="lk-split__pic" sizes="(min-width: 900px) 46vw, 100vw" />
        <div className="lk-split__copy">
          <Top head={block} side />
          <Para lines={block.body} />
          {block.list ? <Ticks items={block.list} /> : null}
          <Para lines={block.after} />
          <Buttons actions={block.actions} />
        </div>
      </div>
    </Section>
  );
}

/* ───────── Cards: what you get (one light card in a dark panel), or links to other pages ───────── */

function Cards({ block }: { block: CardsBlock }) {
  if (block.items.some((item) => item.href)) {
    return (
      <Section kind="links" tone="sky" id={block.id}>
        <Top head={block} />
        <ul className={`lk-links lk-links--${Math.min(block.items.length, 3)}`}>
          {block.items.map((item) => (
            <li key={item.title}>
              <Link className="lk-link" href={item.href ?? "#"}>
                {item.meta ? <p className="lk-link__meta">{item.meta}</p> : null}
                <h3 className="lk-link__title">{item.title}</h3>
                {item.body ? <p className="lk-link__body">{rich(item.body)}</p> : null}
                <span className="lk-link__go" aria-hidden="true">
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M4 10h12M11 5l5 5-5 5" />
                  </svg>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Buttons actions={block.actions} />
      </Section>
    );
  }
  return (
    <Section kind="gains" tone="navy" id={block.id}>
      <Top head={block} />
      <div className={`lk-gains__card${block.image ? " lk-gains__card--pic" : ""}`}>
        {block.image ? <Photo image={block.image} className="lk-gains__pic" sizes="(min-width: 900px) 40vw, 100vw" /> : null}
        <ul className="lk-points">
          {block.items.map((item) => (
            <li key={item.title}>
              <span className="lk-points__mark" aria-hidden="true" />
              <h3>{item.title}</h3>
              {item.body ? <p>{rich(item.body)}</p> : null}
            </li>
          ))}
        </ul>
      </div>
      <Buttons actions={block.actions} />
    </Section>
  );
}

/* ───────── Accordion: the steps of a session (a line with a dot at each step), or questions that open on a tap ───────── */

function Accordion({ block }: { block: AccordionBlock }) {
  if (block.numbered) {
    return (
      <Section kind="steps" tone="sky" id={block.id}>
        <Top head={block} />
        <div className={`lk-steps__card${block.image ? " lk-steps__card--pic" : ""}`} data-steps={block.items.length}>
          {block.image ? <Photo image={block.image} className="lk-steps__pic" sizes="(min-width: 900px) 40vw, 100vw" /> : null}
          {/* An ordered list: the order is in the HTML, the look has no numbers. */}
          <ol className="lk-steps__list">
            {block.items.map((item) => (
              <li key={item.title}>
                <h3>{item.title}</h3>
                <Para lines={list(item.body)} />
              </li>
            ))}
          </ol>
        </div>
        <Buttons actions={block.actions} />
      </Section>
    );
  }
  return (
    <Section kind="faq" tone={block.tone === "navy" || block.tone === "blue" ? "blush" : block.tone} id={block.id}>
      <div className="lk-faq__grid">
        <div className="lk-faq__side">
          <Top head={block} side />
          <Buttons actions={block.actions} />
        </div>
        <LookFaq items={block.items.map((item) => ({ q: item.title, a: <Para lines={list(item.body)} /> }))} />
      </div>
    </Section>
  );
}

/* ───────── Checklist: ticked lines ───────── */

function Checklist({ block }: { block: ChecklistBlock }) {
  return (
    <Section kind="checks" tone={block.tone === "navy" || block.tone === "blue" ? block.tone : "rose"} id={block.id}>
      <Top head={block} />
      <ul className={`lk-checks${block.items.some((item) => item.title && item.body) ? " lk-checks--long" : ""}`}>
        {block.items.map((item, i) => (
          <li key={(item.title ?? "") + i}>
            <span className="lk-points__mark" aria-hidden="true" />
            <p>
              {item.title ? <strong>{item.title}</strong> : null}
              {item.title && item.body ? " " : null}
              {item.body ? rich(item.body) : null}
            </p>
          </li>
        ))}
      </ul>
      <Buttons actions={block.actions} />
    </Section>
  );
}

/* ───────── Text: a statement with paragraphs ───────── */

function Text({ block }: { block: TextBlock }) {
  return (
    <Section kind="text" tone={block.tone} id={block.id}>
      <Top head={block} />
      <Para lines={block.body} />
      {block.list ? <Ticks items={block.list} /> : null}
      <Para lines={block.after} />
      <Buttons actions={block.actions} />
    </Section>
  );
}

/* ───────── Offers: prices and packs ───────── */

function Offers({ block }: { block: OffersBlock }) {
  // Card names sit under the block's title (H2); without one they are the section headings.
  const Name = block.title ? "h3" : "h2";
  return (
    <Section kind="offers" tone={block.tone === "blue" ? "blue" : "navy"} id={block.id}>
      <Top head={block} />
      <ul className={`lk-offers lk-offers--${Math.min(block.items.length, 3)}`}>
        {block.items.map((item) => {
          const more = item.body || item.points || item.note || item.quote;
          return (
            <li className={`lk-offer${item.badge ? " lk-offer--save" : ""}${more ? " lk-offer--more" : ""}`} key={item.name}>
              <div className="lk-offer__what">
                {item.tag ? <p className="lk-offer__tag">{item.tag}</p> : null}
                <Name className="lk-offer__name">{item.name}</Name>
                {item.detail ? <p className="lk-offer__detail">{item.detail}</p> : null}
              </div>
              <div className="lk-offer__cost">
                <p className="lk-offer__price">
                  {item.price}
                  {item.was ? (
                    <>
                      {" "}
                      <s>
                        <span className="sr-only">was </span>
                        {item.was}
                      </s>
                    </>
                  ) : null}
                </p>
                {item.badge ? <p className="lk-offer__badge">{item.badge}</p> : null}
              </div>
              {more ? (
                <div className="lk-offer__body">
                  {item.body ? <p>{rich(item.body)}</p> : null}
                  {item.pointsTitle ? <p className="lk-offer__label">{item.pointsTitle}</p> : null}
                  {item.points ? <Ticks items={item.points} /> : null}
                  {item.note ? <p className="lk-offer__note">{rich(item.note)}</p> : null}
                  {item.quote ? <blockquote>{item.quote}</blockquote> : null}
                </div>
              ) : null}
              <SmartLink className="btn hm-btn lk-offer__btn" href={item.action.href}>
                {item.action.label}
              </SmartLink>
            </li>
          );
        })}
      </ul>
      {list(block.footnote).map((text) => (
        <p className="lk-note" key={text.slice(0, 40)}>
          {rich(text)}
        </p>
      ))}
      <Buttons actions={block.actions} />
    </Section>
  );
}

/* ───────── Table: one card per row on phones, a table on laptops ───────── */

function Table({ block }: { block: TableBlock }) {
  return (
    <Section kind="table" tone={block.tone === "navy" || block.tone === "blue" ? block.tone : "rose"} id={block.id}>
      <Top head={block} />
      <div className="lk-table" role="region" aria-label={block.title ?? "Table"} tabIndex={0}>
        <table>
          <thead>
            <tr>
              {block.head.map((cell) => (
                <th scope="col" key={cell}>
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, r) => (
              <tr key={row[0] + r}>
                {row.map((cell, c) =>
                  c === 0 ? (
                    <th scope="row" key={c}>
                      {rich(cell)}
                    </th>
                  ) : (
                    <td key={c} data-label={block.head[c]} data-price={/^\$\d/.test(cell) || undefined} data-why={(c === row.length - 1 && !/^\$\d/.test(cell)) || undefined}>
                      {rich(cell)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {block.footnote ? (
        <div className="lk-table__notes">
          {list(block.footnote).map((text) => (
            <p className="lk-note" key={text.slice(0, 40)}>
              {rich(text)}
            </p>
          ))}
        </div>
      ) : null}
      <Buttons actions={block.actions} />
    </Section>
  );
}

/** The block in the new look, or undefined when blocks.tsx draws it (its own look is restyled in look-blocks.css). */
export function lookBlock(block: Block): ReactNode | undefined {
  switch (block.type) {
    case "split":
      return block.image.portrait ? undefined : <Split block={block} />;
    case "cards":
      return block.style === "notes" || block.items.some((item) => item.image) ? undefined : <Cards block={block} />;
    case "accordion":
      return <Accordion block={block} />;
    case "checklist":
      return <Checklist block={block} />;
    case "text":
      return block.partner ? undefined : <Text block={block} />;
    case "offers":
      return <Offers block={block} />;
    case "table":
      return <Table block={block} />;
    default:
      return undefined;
  }
}
