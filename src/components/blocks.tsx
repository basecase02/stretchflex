import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { Marquee } from "@/components/marquee";
import { ContactPanel, CtaBand, ReviewsPanel } from "@/components/sections";
import { SessionTabs } from "@/components/session-tabs";
import { hand, JsonLd, rich, SmartLink } from "@/components/text";
import type {
  AccordionBlock,
  Action,
  Block,
  CardsBlock,
  ChecklistBlock,
  EmbedBlock,
  Head,
  HeroBlock,
  Img,
  OffersBlock,
  PeopleBlock,
  ProseBlock,
  SplitBlock,
  TableBlock,
  TextBlock,
  Tone,
} from "@/content/blocks";
import { SESSION_GROUPS, SESSIONS, SESSIONS_TITLE } from "@/content/site";
export { photoFrame } from "@/lib/photo";
import { photoFrame } from "@/lib/photo";
import { SwipeDots } from "@/components/swipe-dots";
import { ShowAll } from "@/components/show-all";
import { HeroMore } from "@/components/hero-more";
import { lookBlock } from "@/components/look-blocks";


const list = (value?: string | string[]) => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

/** Plain text for structured data: "[label](/link)" → "label", without "**". */
const plain = (text: string) => text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/\*\*/g, "");

/** FAQPage structured data from the questions and answers shown on the page (Google requires them visible). */
export function faqData(items: { title: string; body: string | string[] }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.title,
      acceptedAnswer: { "@type": "Answer", text: plain(list(item.body).join(" ")) },
    })),
  };
}

function Actions({ actions, className = "" }: { actions?: Action[]; className?: string }) {
  if (!actions?.length) return null;
  return (
    <div className={`blk__actions ${className}`.trim()}>
      {actions.map((action) => (
        <SmartLink key={action.label + action.href} className={`btn btn--caps btn--${action.tone === "line" ? "outline" : (action.tone ?? "red")}`} href={action.href}>
          {action.label}
        </SmartLink>
      ))}
    </div>
  );
}

function SectionHead({ head, align = "center", level = 2 }: { head: Head; align?: "center" | "left"; level?: 2 | 3 }) {
  if (!head.kicker && !head.title && !head.lead) return null;
  const H = level === 2 ? "h2" : "h3";
  return (
    <header className={`blk__head blk__head--${align}`}>
      {head.kicker ? <p className="kicker">{head.kicker}</p> : null}
      {head.title ? <H className="display blk__title">{hand(head.title, head.hand)}</H> : null}
      {list(head.lead).map((text) => (
        <p className="blk__lead" key={text.slice(0, 40)}>
          {rich(text)}
        </p>
      ))}
    </header>
  );
}

function Panel({ tone = "blush", id, className = "", children }: { tone?: Tone; id?: string; className?: string; children: ReactNode }) {
  const dark = tone === "navy" || tone === "blue";
  return (
    <section id={id} className={`blk blk--${tone} panel ${dark ? "on-dark" : ""} ${className}`.replace(/\s+/g, " ").trim()}>
      <div className="wrap">{children}</div>
    </section>
  );
}

function Ticks({ items }: { items: string[] }) {
  return (
    <ul className="ticks">
      {items.map((item) => (
        <li key={item}>{rich(item)}</li>
      ))}
    </ul>
  );
}

/* ───────── Hero: the first panel, the header sits along its top ───────── */

function Hero({ block }: { block: HeroBlock }) {
  const crumbs = [{ label: "Home", href: "/" }, ...(block.crumbs ?? [])];
  // With a search heading, that is the H1 and the big title is a paragraph.
  const Title = block.heading ? "p" : "h1";
  // A studio photo (navy backdrop) is shown whole, set into the navy panel like the home hero (look-blocks.css).
  const studio = block.image?.src.includes("/stretch/studio-");
  // A long introduction beside a portrait: phones show its first lines, with "Read more" (look-about.css).
  const longBio = !!block.image?.portrait && list(block.intro).join(" ").length > 260;
  return (
    <section
      className={`hero hero--page panel${block.image ? "" : " hero--solo"}${block.image?.portrait ? " hero--portrait" : ""}${studio ? " hero--studio" : ""}${longBio ? " hero--bio" : ""}`}
      // A long title is set smaller where the title is written on the photo (look-blocks.css).
      data-title={`${block.title} ${block.accent ?? ""}`.length > 30 ? "long" : undefined}
    >
      <div className="hero__card">
        <nav className="crumbs caps" aria-label="Breadcrumb">
          <ol>
            {crumbs.map((crumb) => (
              <li key={crumb.href}>
                <Link href={crumb.href}>{crumb.label}</Link>
              </li>
            ))}
          </ol>
        </nav>
        {block.heading ? (
          <h1 className="kicker hero__kicker">{block.heading}</h1>
        ) : block.kicker ? (
          <p className="kicker hero__kicker">{block.kicker}</p>
        ) : null}
        <Title className="hero__title">
          {block.title}
          {block.accent ? (
            <>
              {" "}
              <span className="hero__accent">{block.accent}</span>
            </>
          ) : null}
        </Title>
        {block.facts?.length ? (
          <ul className="facts">
            {block.facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        ) : null}
        {list(block.intro).map((text) => (
          <p className="hero__intro" key={text.slice(0, 40)}>
            {rich(text)}
          </p>
        ))}
        {longBio ? <HeroMore /> : null}
        <Actions actions={block.actions} className="hero__actions" />
        {block.note ? <p className="hero__note">{rich(block.note)}</p> : null}
        {block.trust?.length ? (
          <ul className="hero__trust">
            {block.trust.map((item) => (
              <li key={item}>{rich(item)}</li>
            ))}
          </ul>
        ) : null}
      </div>
      {block.image ? (
        <figure className={`hero__media${block.image.closeUp ? " hero__media--close" : ""}`} {...photoFrame(block.image)}>
          <HeroPhoto image={block.image} />
        </figure>
      ) : null}
    </section>
  );
}

/** The phone layout, where the hero photo is full width above the words (src/styles/blocks.css). */
const PHONE = "(max-width: 719.98px)";

function HeroPhoto({ image }: { image: Img }) {
  const common = { alt: image.alt, fill: true, sizes: "(min-width: 900px) 54vw, 100vw" };
  const style = image.position ? { objectPosition: image.position } : undefined;
  if (!image.closeUp) return <Image className="hero__photo" src={image.src} priority style={style} {...common} />;

  // Phones get the square close-up, larger screens the whole photo.
  const phone = getImageProps({ ...common, src: image.closeUp, sizes: "100vw" }).props;
  const { props } = getImageProps({ ...common, src: image.src, loading: "eager", fetchPriority: "high" });
  return (
    <picture>
      <source media={PHONE} srcSet={phone.srcSet} sizes={phone.sizes} />
      <img {...props} className="hero__photo" style={{ ...props.style, ...style }} />
    </picture>
  );
}

/* ───────── Split: a photo tile beside a text tile ───────── */

function Split({ block }: { block: SplitBlock }) {
  const dark = block.tone === "navy" || block.tone === "blue";
  return (
    <section id={block.id} className={`split panel${block.reverse ? " split--reverse" : ""}${block.image.portrait ? " split--portrait" : ""}`}>
      <div className="split__grid">
        <figure className="split__pic" {...photoFrame(block.image)}>
          <Image
            src={block.image.src}
            alt={block.image.alt}
            fill
            sizes="(min-width: 900px) 45vw, 100vw"
            style={block.image.position ? { objectPosition: block.image.position } : undefined}
          />
        </figure>
        <div className={`split__copy split__copy--${block.tone ?? "rose"}${dark ? " on-dark" : ""}`}>
          <SectionHead head={block} align="left" />
          {block.body?.map((text) => (
            <p className="split__p" key={text.slice(0, 40)}>
              {rich(text)}
            </p>
          ))}
          {block.list ? <Ticks items={block.list} /> : null}
          {block.after?.map((text) => (
            <p className="split__p" key={text.slice(0, 40)}>
              {rich(text)}
            </p>
          ))}
          <Actions actions={block.actions} />
        </div>
      </div>
    </section>
  );
}

/* ───────── Checklist: ticked points, with an optional bold lead-in ───────── */

function Checklist({ block }: { block: ChecklistBlock }) {
  return (
    <Panel tone={block.tone} id={block.id}>
      <SectionHead head={block} />
      <ul className={`checks${block.items.length < 4 ? " checks--few" : ""}`}>
        {block.items.map((item, i) => (
          <li className="check" key={(item.title ?? "") + i}>
            <span className="check__mark" aria-hidden="true" />
            <p>
              {item.title ? <strong>{item.title}</strong> : null}
              {item.title && item.body ? " " : null}
              {item.body ? rich(item.body) : null}
            </p>
          </li>
        ))}
      </ul>
      <Actions actions={block.actions} className="blk__actions--center" />
    </Panel>
  );
}

/* ───────── Cards: photo tiles, or the homepage's pinned notes ───────── */

const NOTE_TONES = ["rose", "navy", "sky", "sky", "rose", "navy"] as const;

/** Columns that fill the rows evenly: 2, 3 or 4 (6 cards → 3 + 3, not 4 + 2). */
const tileColumns = (n: number) => (n <= 2 ? 2 : n === 4 || n === 7 || n === 8 ? 4 : 3);

function Cards({ block }: { block: CardsBlock }) {
  const notes = block.style === "notes";
  return (
    <Panel tone={block.tone} id={block.id} className={notes ? "blk--notes" : ""}>
      <SectionHead head={block} />
      <ul className={notes ? "notes" : `tiles tiles--${tileColumns(block.items.length)}`}>
        {block.items.map((item, i) => {
          const body = (
            <>
              {item.image ? (
                <figure className="tile__pic" {...photoFrame(item.image)}>
                  <Image
                    src={item.image.src}
                    alt={item.image.alt}
                    fill
                    sizes="(min-width: 900px) 30vw, 100vw"
                    style={item.image.position ? { objectPosition: item.image.position } : undefined}
                  />
                </figure>
              ) : null}
              <div className="tile__copy">
                {item.meta ? <p className="tile__meta caps">{item.meta}</p> : null}
                <h3 className="display">{item.title}</h3>
                {item.body ? <p>{rich(item.body)}</p> : null}
                {item.href ? (
                  <span className="tile__more caps" aria-hidden="true">
                    Read more →
                  </span>
                ) : null}
              </div>
            </>
          );
          if (notes) {
            return (
              <li className={`note note--${NOTE_TONES[i % NOTE_TONES.length]}`} key={item.title}>
                <h3 className="display">{item.title}</h3>
                {item.body ? <p>{rich(item.body)}</p> : null}
              </li>
            );
          }
          return (
            <li className={`tile${item.href ? " tile--link" : ""}`} key={item.title}>
              {item.href ? (
                <Link className="tile__link" href={item.href}>
                  {body}
                </Link>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
      <SwipeDots count={block.items.length} />
      <Actions actions={block.actions} className="blk__actions--center" />
    </Panel>
  );
}

/* ───────── Accordion: FAQs and numbered steps, one open at a time ───────── */

function Accordion({ block, index }: { block: AccordionBlock; index: number }) {
  return (
    <Panel tone={block.tone} id={block.id} className="blk--accordion">
      {block.faq ? <JsonLd data={faqData(block.items)} /> : null}
      <div className={`acc${block.image ? " acc--pic" : ""}`}>
        <div className="acc__side">
          <SectionHead head={block} align="left" />
          {block.image ? (
            <figure className="acc__pic" {...photoFrame(block.image)}>
              <Image src={block.image.src} alt={block.image.alt} fill sizes="(min-width: 900px) 34vw, 100vw" />
            </figure>
          ) : null}
          <Actions actions={block.actions} />
        </div>
        <div className={`steps acc__list${block.numbered ? "" : " steps--plain"}`}>
          {block.items.map((item, i) => (
            <div className="step step--open" key={item.title}>
              <h3 className="step__head">
                {block.numbered ? <span className="step__num display">{i + 1}.</span> : null}{" "}
                <span className="step__title">{item.title}</span>
              </h3>
              <div className="step__body">
                {list(item.body).map((text) => (
                  <p key={text.slice(0, 40)}>{rich(text)}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
        {/* Phones: numbered steps swipe sideways, so they get the dots; questions get "Show all". */}
        {block.numbered ? <SwipeDots count={block.items.length} label="step" /> : block.showAll === false ? null : <ShowAll count={block.items.length} />}
      </div>
    </Panel>
  );
}

/* ───────── Offers: package and bundle price cards ───────── */

const OFFER_TONES = ["sky", "blue", "rose"];

function Offers({ block }: { block: OffersBlock }) {
  // Card names sit under the block's title (H2); without one they are the section headings.
  const Name = block.title ? "h3" : "h2";
  return (
    <Panel tone={block.tone ?? "navy"} id={block.id} className="blk--offers">
      <SectionHead head={block} />
      <ul className={`offers offers--${Math.min(block.items.length, 3)}`}>
        {block.items.map((item, i) => (
          <li className={`plan offer plan--${OFFER_TONES[(block.items.length === 2 ? i + 1 : i) % 3]}`} key={item.name}>
            {item.badge ? <p className="plan__badge caps">{item.badge}</p> : null}
            {item.tag ? <p className="offer__tag caps">{item.tag}</p> : null}
            <Name className="display plan__name">{item.name}</Name>
            <p className="display plan__price">
              {item.price}
              {item.was ? (
                <>
                  {" "}
                  <s className="offer__was">
                    <span className="sr-only">was </span>
                    {item.was}
                  </s>
                </>
              ) : null}
            </p>
            {item.detail ? <p className="plan__lead">{item.detail}</p> : null}
            <div className="offer__body">
              {item.body ? <p className="plan__body">{rich(item.body)}</p> : null}
              {item.pointsTitle ? <p className="offer__label caps">{item.pointsTitle}</p> : null}
              {item.points ? (
                <ul className="plan__points">
                  {item.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              ) : null}
              {item.note ? <p className="offer__note">{rich(item.note)}</p> : null}
              {item.quote ? <blockquote className="offer__quote">{item.quote}</blockquote> : null}
            </div>
            <div className="plan__actions">
              <SmartLink className="btn btn--caps btn--ink" href={item.action.href}>
                {item.action.label}
              </SmartLink>
            </div>
          </li>
        ))}
      </ul>
      <SwipeDots count={block.items.length} label="options" />
      {list(block.footnote).map((text) => (
        <p className="blk__footnote" key={text.slice(0, 40)}>
          {rich(text)}
        </p>
      ))}
      <Actions actions={block.actions} className="blk__actions--center" />
    </Panel>
  );
}

/* ───────── Table: prices and comparisons ───────── */

function Table({ block }: { block: TableBlock }) {
  return (
    <Panel tone={block.tone} id={block.id} className="blk--table">
      <SectionHead head={block} />
      <div className="tbl" role="region" aria-label={block.title ?? "Table"} tabIndex={0}>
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
                    <td key={c} data-label={block.head[c]}>
                      {rich(cell)}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {list(block.footnote).map((text) => (
        <p className="blk__footnote" key={text.slice(0, 40)}>
          {rich(text)}
        </p>
      ))}
      <Actions actions={block.actions} className="blk__actions--center" />
    </Panel>
  );
}

/* ───────── Text: a statement with paragraphs ───────── */

function Text({ block }: { block: TextBlock }) {
  return (
    <Panel tone={block.tone} id={block.id} className="blk--text">
      <div className="text">
        <SectionHead head={block} />
        {block.body?.map((text) => (
          <p className="text__p" key={text.slice(0, 40)}>
            {rich(text)}
          </p>
        ))}
        {block.list ? <Ticks items={block.list} /> : null}
        {block.after?.map((text) => (
          <p className="text__p text__p--after" key={text.slice(0, 40)}>
            {rich(text)}
          </p>
        ))}
        {block.partner ? (
          <div className="partner">
            {/* Decorative: the button in the card names the same link. */}
            <a className="partner__logo" href={block.partner.href} target="_blank" rel="noopener" aria-hidden="true" tabIndex={-1}>
              <Image src={block.partner.logo} alt="" width={128} height={128} />
            </a>
            <div className="partner__copy">
              <p className="partner__label caps">{block.partner.label}</p>
              <h3 className="display partner__name">{block.partner.name}</h3>
              <p className="partner__body">{rich(block.partner.body)}</p>
              <Actions actions={block.actions} />
            </div>
          </div>
        ) : (
          <Actions actions={block.actions} className="blk__actions--center" />
        )}
      </div>
    </Panel>
  );
}

/* ───────── Prose: long-form HTML (blog posts, policies) ───────── */

function Prose({ block }: { block: ProseBlock }) {
  return (
    <Panel tone={block.tone} className="blk--prose">
      <div className="prose" dangerouslySetInnerHTML={{ __html: block.html }} />
      <Actions actions={block.aside} className="blk__actions--center" />
    </Panel>
  );
}

/* ───────── People: the team ───────── */

/** "Biljana Mancini" → "Biljana", "Dr Jane Smith" → "Dr Jane". */
const shortName = (name: string) => {
  const words = name.split(" ");
  return /^(dr|prof)\.?$/i.test(words[0]) ? words.slice(0, 2).join(" ") : words[0];
};

/** "Ray Mancini" → "RM". */
const initials = (name: string) =>
  name
    .split(" ")
    .filter((word) => !/^(dr|prof)\.?$/i.test(word))
    .map((word) => word[0])
    .join("")
    .slice(0, 2);

function People({ block }: { block: PeopleBlock }) {
  return (
    <Panel tone={block.tone} id={block.id}>
      <SectionHead head={block} />
      <ul className="people">
        {block.items.map((person) => {
          const inner = (
            <>
              {person.image ? (
                <figure className={`person__pic${person.image.closeUp ? " person__pic--close" : ""}`} {...photoFrame(person.image)}>
                  <Image src={person.image.closeUp ?? person.image.src} alt={person.image.alt} fill sizes="(min-width: 900px) 30vw, 90vw" />
                </figure>
              ) : (
                // No photo yet: their initials in the same frame, so the row stays even.
                <figure className="person__pic person__pic--initials" aria-hidden="true">
                  <span className="display">{initials(person.name)}</span>
                </figure>
              )}
              <p className="person__role caps">{person.role}</p>
              <h3 className="display person__name">{person.name}</h3>
              {person.body ? <p className="person__body">{person.body}</p> : null}
              {person.href ? <span className="tile__more caps">Meet {shortName(person.name)} →</span> : null}
            </>
          );
          return (
            <li className="person" key={person.name}>
              {person.href ? (
                <Link className="person__link" href={person.href}>
                  {inner}
                </Link>
              ) : (
                inner
              )}
            </li>
          );
        })}
      </ul>
      <SwipeDots count={block.items.length} label="people" />
    </Panel>
  );
}

/* ───────── Embed: the booking calendar ───────── */

function Embed({ block }: { block: EmbedBlock }) {
  return (
    <Panel tone={block.tone} id={block.id} className="blk--embed">
      <SectionHead head={block} />
      <div className="embed" style={{ height: block.height ?? 900 }}>
        <iframe src={block.src} title={block.label} loading="lazy" />
      </div>
    </Panel>
  );
}

/* ───────── The sessions from the homepage ───────── */

const SESSION_TABS = SESSION_GROUPS.map((group) => ({
  id: group.id,
  tab: group.tab,
  title: group.title,
  sessions: group.sessionIds.map((id) => SESSIONS.find((session) => session.id === id)!),
}));

function Sessions() {
  return (
    <section className="sessions panel on-dark" id="packages">
      <Marquee as="h2" className="sessions__title display">
        {SESSIONS_TITLE}
      </Marquee>
      <div className="wrap">
        <SessionTabs groups={SESSION_TABS} />
      </div>
    </section>
  );
}

/** Renders a page's blocks in order. */
export function Blocks({ blocks, look }: { blocks: Block[]; /** "new": the home page's look (look-blocks.tsx). */ look?: "new" }) {
  return (
    <>
      {blocks.map((block, i) => {
        const key = `${block.type}-${i}`;
        const fresh = look === "new" ? lookBlock(block) : undefined;
        if (fresh !== undefined) {
          return (
            <Fragment key={key}>
              {block.type === "accordion" && block.faq ? <JsonLd data={faqData(block.items)} /> : null}
              {fresh}
            </Fragment>
          );
        }
        switch (block.type) {
          case "hero":
            return <Hero block={block} key={key} />;
          case "split":
            return <Split block={block} key={key} />;
          case "checklist":
            return <Checklist block={block} key={key} />;
          case "cards":
            return <Cards block={block} key={key} />;
          case "accordion":
            return <Accordion block={block} index={i} key={key} />;
          case "offers":
            return <Offers block={block} key={key} />;
          case "table":
            return <Table block={block} key={key} />;
          case "text":
            return <Text block={block} key={key} />;
          case "prose":
            return <Prose block={block} key={key} />;
          case "people":
            return <People block={block} key={key} />;
          case "embed":
            return <Embed block={block} key={key} />;
          case "cta":
            return (
              <CtaBand
                key={key}
                title={block.title}
                handWord={block.hand}
                label={block.action?.label}
                href={block.action?.href}
                actions={block.actions}
                body={list(block.body)}
              />
            );
          case "node":
            return <Fragment key={key}>{block.node}</Fragment>;
          case "sessions":
            return <Sessions key={key} />;
          case "reviews":
            return <ReviewsPanel key={key} />;
          case "contact":
            return <ContactPanel key={key} actions={block.actions} />;
          default:
            return <Fragment key={key} />;
        }
      })}
    </>
  );
}
