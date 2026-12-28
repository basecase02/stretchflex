import Image from "next/image";
import { BenefitGlyph } from "@/components/icons";
import { Marquee } from "@/components/marquee";
import { ContactPanel, CtaBand, ReviewsPanel } from "@/components/sections";
import { SessionTabs } from "@/components/session-tabs";
import { SessionFinder } from "@/components/session-finder";
import { SESSION_PHOTOS } from "@/content/session-photos";
import { ClientStories } from "@/components/pages/video/client-stories";
import { CircleHome } from "@/components/pages/inner-circle/summary";
import { hand, JsonLd } from "@/components/text";
import { SeoTags } from "@/components/seo-tags";
import { images } from "@/content/images";
import { pageMetadata, seoFor } from "@/lib/seo";
import {
  BENEFITS,
  COMFORT,
  FIRST_SESSION,
  HERO,
  INTRO,
    QUICK_FAQS,
  SESSION_GROUPS,
  SESSIONS,
  SESSIONS_TITLE,
} from "@/content/site";
import { headingFont, textFont } from "@/lib/look-fonts";
import { HomeMembers } from "@/components/home-members";
import { QuickAnswers } from "@/components/quick-answers";
import { SwipeDots } from "@/components/swipe-dots";
import hipStretch from "../../public/images/stretch/assisted-hip-stretch-perth-cbd.jpg";
import sideReach from "../../public/images/stretch/stretch-side-reach.jpg";
import "@/styles/home.css";

/** The live homepage's SEO (title, description, Open Graph, schema), as Yoast prints it. */
const seo = seoFor("/");
export const metadata = pageMetadata(seo, "/");

/** The session groups with their sessions looked up from the content file. */
const SESSION_TABS = SESSION_GROUPS.map((group) => ({
  id: group.id,
  tab: group.tab,
  title: group.title,
  sessions: group.sessionIds.map((id) => SESSIONS.find((session) => session.id === id)!),
}));

/** The home page's type: tall condensed capitals for headings, a clean geometric face for reading. */
/** The photo behind each reason, in order (phones show all five, wider screens the second and fourth). */
const WHY_PHOTOS = [
  { src: "/images/stretch/stretch-neck-lying.jpg", position: "50% 40%" },
  { src: "/images/stretch/stretch-neck-seated.jpg", position: "50% 35%" },
  { src: "/images/team/biljana-mancini-hero.jpg", position: "50% 12%" },
  { src: "/wp-content/uploads/2026/06/StretchFLEX-123.webp", position: "50% 20%" },
  { src: "/images/team/stretchflex-team-reception.jpg", position: "52% 50%" },
];

/** A small line drawing for each first-session step, in order: a chat, the
    padded table, a stretch, a plan to take home. */
const STEP_ICONS = [
  <>
    <path d="M4 5.5h16v10.5h-9.5L6 19.5V16H4z" />
    <path d="M8.5 10.8h.01M12 10.8h.01M15.5 10.8h.01" strokeWidth="2.2" />
  </>,
  <>
    <path d="M3 11.5h18v3H3zM6 14.5V19M18 14.5V19" />
    <path d="M5 11.5V9.7a1.2 1.2 0 0 1 1.2-1.2h3.6A1.2 1.2 0 0 1 11 9.7v1.8" />
  </>,
  <>
    <circle cx="12" cy="4.8" r="2" />
    <path d="M5.5 6.5 12 10l6.5-3.5M12 10v5.5M12 15.5 8.5 21M12 15.5l3.5 5.5" />
  </>,
  <>
    <path d="M8.5 5H6.5A1.5 1.5 0 0 0 5 6.5v13A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 17.5 5h-2" />
    <path d="M9 3.5h6v3H9zM9 13.6l2.2 2.2 4.3-4.4" />
  </>,
];

export default function HomePage() {
  return (
    <div className={`hm ${headingFont.variable} ${textFont.variable}`}>
      {/* The page's two fonts for the header, the footer and the corner buttons too (home.css). */}
      <style>{`body{--font-hm-display:${headingFont.style.fontFamily};--font-hm-sans:${textFont.style.fontFamily}}`}</style>
      <SeoTags entry={seo} path="/" />
      {seo.schema ? <JsonLd data={seo.schema} /> : null}

      {/* ───────── Hero: one photo panel across the screen, the promise written on it, then the running line ───────── */}
      <section className="hm-hero">
        <div className="hm-hero__panel">
          <div className="hm-hero__media">
            <Image
              className="hm-hero__photo"
              src={images.kneeStretch}
              alt="A StretchFLEX therapist guiding a client through an assisted stretch in the Perth CBD studio"
              priority
              placeholder="blur"
              sizes="100vw"
            />
          </div>
          <div className="hm-hero__copy">
            {/* The page's main heading, worded for search; the promise is the big line under it. */}
            <h1 className="hm-eyebrow hm-hero__eyebrow">{HERO.kicker}</h1>
            <p className="hm-hero__title">
              {HERO.lines.map((line) => (
                <span key={line}>{line} </span>
              ))}
            </p>
            <div className="hm-hero__foot">
              <p className="hm-hero__body">{HERO.body}</p>
              <div className="hm-hero__ctas">
                <a className="btn hm-btn" href={HERO.cta.href}>
                  {HERO.cta.label}
                  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 10h12M11 5l5 5-5 5" />
                  </svg>
                </a>
                <a className="btn hm-btn hm-btn--quiet" href={HERO.secondary.href}>
                  {HERO.secondary.label}
                </a>
              </div>
            </div>
          </div>
        </div>
        <Marquee as="p" className="hm-strip" repeat={2}>
          {HERO.trust.map((item) => (
            <span className="hm-strip__item" key={item}>
              {item}
            </span>
          ))}
        </Marquee>
      </section>

      {/* ───────── Intro: the headline, then a wide photo and the second paragraph ───────── */}
      <section className="hm-intro">
        <div className="hm-wrap">
          <h2 className="hm-title">{hand(INTRO.title, INTRO.hand)}</h2>
          <div className="hm-intro__row">
            <div className="hm-intro__photos">
              <figure className="hm-intro__photo">
                <Image
                  src={sideReach}
                  alt="A StretchFLEX therapist guiding a client through a side stretch in the Perth CBD studio"
                  fill
                  placeholder="blur"
                  sizes="(min-width: 900px) 45vw, 100vw"
                />
              </figure>
              <figure className="hm-intro__small">
                <Image
                  src={images.legStretch}
                  alt="A StretchFLEX therapist gently stretching a relaxed client’s neck"
                  fill
                  placeholder="blur"
                  sizes="(min-width: 900px) 20vw, 40vw"
                />
              </figure>
              <a className="hm-intro__sticker" href="#contact">
                <span>Perth CBD</span>
              </a>
            </div>
            <div className="hm-intro__note">
              <p className="hm-lead">{INTRO.paragraphs[0]}</p>
              <p>{INTRO.paragraphs[1]}</p>
              <a className="btn hm-btn" href={INTRO.cta.href}>
                {INTRO.cta.label}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── Your comfort: private, one-on-one, matched with a therapist ───────── */}
      <section className="hm-promise" aria-labelledby="promise-title">
        <div className="hm-wrap">
          <p className="hm-eyebrow">{COMFORT.kicker}</p>
          <div className="hm-promise__lines">
            {COMFORT.lines.map((line, i) => {
              const Line = i === 0 ? "h2" : "p";
              return (
                <Line className="hm-promise__line" id={i === 0 ? "promise-title" : undefined} key={line.hand}>
                  {line.lead} <span className="hand">{line.hand}</span>
                </Line>
              );
            })}
          </div>
        </div>
      </section>

      {/* ───────── Choose your session: the title, tabs and price cards ───────── */}
      <section className="sessions hm-sessions" id="packages">
        <div className="wrap">
          <h2 className="hm-title">{SESSIONS_TITLE}</h2>
          <SessionTabs groups={SESSION_TABS} maxPoints={3} photos={SESSION_PHOTOS} />
        </div>
      </section>

      {/* ───────── Not sure which to book: two taps to the right session ───────── */}
      <section className="hm-help">
        <div className="wrap">
          <SessionFinder
            sessions={SESSIONS.map(({ id, name, duration, price, lead, learnHref, bookHref }) => ({ id, name, duration, price, lead, learnHref, bookHref }))}
          />
        </div>
      </section>

      {/* ───────── Why clients choose StretchFLEX: a pink tile of cards ───────── */}
      <section className="hm-why">
        <div className="hm-why__tile">
          <header className="hm-why__head">
            {BENEFITS.kicker ? <p className="hm-eyebrow">{BENEFITS.kicker}</p> : null}
            <h2 className="hm-title">{hand(BENEFITS.title, BENEFITS.hand)}</h2>
          </header>
          <ul className="hm-why__grid">
            {BENEFITS.items.map((item, i) => (
              <li className={`hm-why__card${i % 2 === 1 ? " hm-why__card--photo" : ""}`} key={item.title}>
                <Image
                  className="hm-why__bg"
                  src={WHY_PHOTOS[i].src}
                  alt=""
                  fill
                  sizes="(min-width: 900px) 30vw, (min-width: 600px) 45vw, 84vw"
                  style={{ objectPosition: WHY_PHOTOS[i].position }}
                />
                <span className="hm-why__badge" aria-hidden="true">
                  <BenefitGlyph name={item.icon} className="hm-why__icon" />
                </span>
                <div className="hm-why__copy">
                  <h3>{item.title}</h3>
                  <p>{item.body}</p>
                </div>
              </li>
            ))}
            <li className="hm-why__card hm-why__card--only-photo">
              <Image
                className="hm-why__bg"
                src={images.team}
                alt="The StretchFLEX team in the Perth CBD studio"
                fill
                placeholder="blur"
                sizes="(min-width: 900px) 30vw, 1px"
              />
            </li>
          </ul>
          <SwipeDots count={BENEFITS.items.length} label="reasons" />
        </div>
      </section>

      {/* ───────── Your first session: four steps along one line ───────── */}
      <section className="hm-first">
        <div className="hm-wrap hm-first__grid">
          <header className="hm-first__head">
            <p className="hm-eyebrow">{FIRST_SESSION.kicker}</p>
            <h2 className="hm-title">{hand(FIRST_SESSION.title, FIRST_SESSION.hand)}</h2>
          </header>
          <figure className="hm-first__photo">
            <Image
              src={hipStretch}
              alt="A StretchFLEX therapist guiding a client through an assisted hip stretch in the Perth CBD studio"
              fill
              placeholder="blur"
              sizes="(min-width: 900px) 42vw, 1px"
            />
          </figure>
          <ol className="hm-steps">
            {FIRST_SESSION.steps.map((step, i) => (
              <li className="hm-step" key={step.title}>
                <span className="hm-step__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24">{STEP_ICONS[i % STEP_ICONS.length]}</svg>
                </span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <a className="btn hm-btn hm-btn--quiet hm-first__cta" href={FIRST_SESSION.cta.href}>
            {FIRST_SESSION.cta.label}
          </a>
        </div>
      </section>

      {/* ───────── Google reviews: rating on the left, the reviews on the right ───────── */}
      <ReviewsPanel />

      {/* ───────── Client stories: video testimonials (tap to watch, full screen) ───────── */}
      <ClientStories />

      {/* ───────── Memberships: the member cards, stacked, each linking to its tier ───────── */}
      <HomeMembers />

      {/* ───────── The Inner Circle: the loyalty program every membership includes ───────── */}
      <CircleHome />

      {/* ───────── Quick answers ───────── */}
      <section className="blk blk--blush panel quick-faq">
        <div className="wrap">
          <header className="blk__head blk__head--center">
            <p className="kicker">{QUICK_FAQS.kicker}</p>
            <h2 className="display blk__title">{hand(QUICK_FAQS.title, QUICK_FAQS.hand)}</h2>
          </header>
          <QuickAnswers items={QUICK_FAQS.items} />
          <div className="blk__actions blk__actions--center">
            <a className="btn btn--caps btn--outline" href={QUICK_FAQS.cta.href}>
              {QUICK_FAQS.cta.label}
            </a>
          </div>
        </div>
      </section>

      {/* ───────── Booking band: you don't need to be flexible, just ready ───────── */}
      <CtaBand />

      {/* ───────── Contact ───────── */}
      <ContactPanel />
    </div>
  );
}
