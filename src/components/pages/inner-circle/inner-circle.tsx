import "@/styles/goodlife.css";
import "@/styles/inner-circle.css";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import {
  CIRCLE_BENEFITS,
  CIRCLE_FAQS,
  CIRCLE_FINAL,
  CIRCLE_HERO,
  CIRCLE_INTRO,
  CIRCLE_MEMBERSHIPS,
  CIRCLE_PARTNERS,
  CIRCLE_PATH,
  CIRCLE_QUOTE,
  CIRCLE_STARTER,
  CIRCLE_STEPS,
} from "@/content/inner-circle";
import { localBusiness } from "@/content/schema";
import { SITE_URL } from "@/content/site";
import { faqData } from "@/components/blocks";
import { Marquee } from "@/components/marquee";
import { SwipeDots } from "@/components/swipe-dots";
import { hand, JsonLd, rich } from "@/components/text";
import { Coin } from "./icons";
import { VipCard } from "./vip-card";

/*
 * The Inner Circle page (/inner-circle). It shares the partnership pages'
 * language (their navy tile, dotted route, passes and strips: glx-*,
 * styles/goodlife.css) and adds one idea of its own: a circle. The six
 * benefits travel around the member card on the first screen, and sit on a
 * ring around their own title below. Words: src/content/inner-circle.ts,
 * kept to short lines; each section fits one phone screen.
 */

/** The first screen: the name, and the card with the six benefits going round it. */
export function CircleHero() {
  return (
    <section className="hero hero--page panel ic-hero">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProgramMembership",
          name: "StretchFLEX Inner Circle",
          programName: "StretchFLEX Inner Circle VIP Loyalty Program",
          hostingOrganization: localBusiness,
          url: `${SITE_URL}${CIRCLE_PATH}`,
        }}
      />
      <div className="hero__card glx-hero__card ic-hero__card on-dark">
        <nav className="crumbs caps" aria-label="Breadcrumb">
          <ol>
            <li>
              <Link href="/">Home</Link>
            </li>
            <li>
              <Link href="/membership">Memberships</Link>
            </li>
          </ol>
        </nav>

        <div className="ic-hero__name">
          <p className="kicker ic-hero__kicker">{CIRCLE_HERO.kicker}</p>
          <h1 className="display ic-hero__title">
            {CIRCLE_HERO.title[0]} <span>{CIRCLE_HERO.title[1]}</span>
            <span className="sr-only">{CIRCLE_HERO.heading}</span>
          </h1>
          <p className="ic-hero__sub">{CIRCLE_HERO.sub}</p>
        </div>
        <div className="blk__actions hero__actions ic-hero__actions">
          <a className="btn btn--lg btn--red" href={CIRCLE_HERO.join.href}>
            {CIRCLE_HERO.join.label}
          </a>
          <a className="btn btn--lg btn--outline" href={CIRCLE_HERO.explore.href}>
            {CIRCLE_HERO.explore.label}
          </a>
        </div>
        <ul className="ic-hero__points">
          {CIRCLE_HERO.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </div>

      <div className="hero__media ic-orbit">
        <div className="ic-orbit__rings" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="ic-orbit__path" aria-hidden="true">
          {CIRCLE_BENEFITS.items.map((item, i) => (
            <span className="ic-orbit__stop" style={{ "--at": `${i * 60}deg` } as CSSProperties} key={item.title}>
              <Coin icon={item.icon} />
            </span>
          ))}
        </div>
        <div className="ic-orbit__card">
          <VipCard />
        </div>
      </div>
    </section>
  );
}

/** Why it exists, and what it comes to in four figures. */
export function CircleIntro() {
  return (
    <section className="blk blk--rose panel ic-why">
      <div className="wrap ic-why__grid">
        <div className="ic-why__copy">
          <p className="kicker">{CIRCLE_INTRO.kicker}</p>
          <h2 className="display blk__title">{CIRCLE_INTRO.title}</h2>
          <p>{CIRCLE_INTRO.line}</p>
        </div>
        <ul className="ic-why__figures">
          {CIRCLE_INTRO.stats.map((stat) => (
            <li key={stat.figure}>
              <strong className="display">{stat.figure}</strong>
              <span>{stat.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** The six benefits, sitting on a ring around their title (a row of cards on phones). */
export function CircleBenefits() {
  return (
    <section className="blk panel ic-ben" id="benefits">
      <div className="wrap ic-ben__grid">
        <header className="ic-ben__disc">
          <p className="kicker">{CIRCLE_BENEFITS.kicker}</p>
          <h2 className="display ic-ben__title">{CIRCLE_BENEFITS.title}</h2>
        </header>
        <ul className="ic-ben__list">
          {CIRCLE_BENEFITS.items.map((item) => (
            <li className="ic-ben__item" key={item.title}>
              <Coin icon={item.icon} />
              <div>
                <h3 className="display">{item.title}</h3>
                <p>{item.text}</p>
              </div>
            </li>
          ))}
        </ul>
        <SwipeDots count={CIRCLE_BENEFITS.items.length} label="benefit" />
      </div>
    </section>
  );
}

/** The partners, each a pass that opens that partnership. */
export function CirclePartners() {
  return (
    <section className="blk blk--navy on-dark panel glx-trip ic-partners" id="partners">
      <div className="wrap">
        <div className="blk__head ic-partners__head">
          <p className="kicker">{CIRCLE_PARTNERS.kicker}</p>
          <p className="ic-partners__label">{CIRCLE_PARTNERS.label}</p>
          <h2 className="display blk__title">{hand(CIRCLE_PARTNERS.title, CIRCLE_PARTNERS.hand)}</h2>
        </div>

        <ul className="ic-passes">
          {CIRCLE_PARTNERS.items.map((partner) => (
            <li className="ic-passes__item" key={partner.slug}>
              <article className="ic-pass">
                <div className={`ic-pass__top ic-pass__top--${partner.slug}`}>
                  {partner.photo ? <Image src={partner.photo.src} alt="" fill sizes="(min-width: 900px) 30vw, 80vw" style={{ objectPosition: partner.photo.position }} /> : null}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="ic-pass__logo" src={partner.logo.src} alt="" width={partner.logo.width} height={partner.logo.height} loading="lazy" />
                </div>
                <div className="ic-pass__face">
                  <p className="ic-pass__place">{partner.place}</p>
                  <h3 className="display ic-pass__name">
                    <a href={partner.href}>{partner.name}</a>
                  </h3>
                </div>
                <p className="ic-pass__stub">
                  <strong className="display">{partner.amount}</strong>
                  <span>{partner.on}</span>
                </p>
              </article>
            </li>
          ))}
        </ul>
        <SwipeDots count={CIRCLE_PARTNERS.items.length} label="partner" />
      </div>
    </section>
  );
}

/** The three steps: a membership, the card it brings, and what the card opens. */
export function CircleSteps() {
  const art = [
    <span className="ic-fan" key="fan">
      {["gold", "ultimate", "revive"].map((slug) => (
        <Image src={`/images/membership/${slug}-card-front.webp`} alt="" width={1040} height={656} sizes="150px" key={slug} />
      ))}
    </span>,
    <span className="ic-steps__card" key="card">
      <VipCard />
    </span>,
    <span className="ic-steps__coins" key="coins">
      <Coin icon="calendar" />
      <Coin icon="people" />
      <Coin icon="crown" />
    </span>,
  ];
  return (
    <section className="blk blk--blue on-dark panel ic-steps" id="how-it-works">
      <div className="wrap">
        <div className="blk__head blk__head--center">
          <p className="kicker">{CIRCLE_STEPS.kicker}</p>
          <h2 className="display blk__title">{CIRCLE_STEPS.title}</h2>
          <p className="blk__lead">{CIRCLE_STEPS.lead}</p>
        </div>
        <ol className="glx-trip__steps">
          {CIRCLE_STEPS.items.map((step, i) => (
            <li className="glx-trip__step" key={step.title}>
              <div className="glx-trip__stop" aria-hidden="true">
                {art[i]}
                {i < CIRCLE_STEPS.items.length - 1 ? (
                  <svg className="glx-trip__route" viewBox="0 0 100 40" preserveAspectRatio="none" fill="none">
                    <path d="M0 20C28 -8 66 48 100 20" vectorEffect="non-scaling-stroke" />
                  </svg>
                ) : null}
              </div>
              <div className="glx-trip__words">
                <span className="ic-steps__num display" aria-hidden="true">
                  {i + 1}
                </span>
                <h3 className="display glx-trip__title">{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** The six memberships that bring it: two collections, side by side (a swipe row on phones). */
export function CircleMemberships() {
  return (
    <section className="blk blk--rose panel ic-ways" id="memberships">
      <div className="wrap">
        <div className="blk__head blk__head--center">
          <p className="kicker">{CIRCLE_MEMBERSHIPS.kicker}</p>
          <h2 className="display blk__title">{hand(CIRCLE_MEMBERSHIPS.title, CIRCLE_MEMBERSHIPS.hand)}</h2>
          <p className="blk__lead">{CIRCLE_MEMBERSHIPS.lead}</p>
        </div>

        <div className="ic-ways__sets">
          {CIRCLE_MEMBERSHIPS.sets.map((set, s) => (
            <div className="ic-ways__set" key={set.title}>
              <h3 className="display ic-ways__name">{set.title}</h3>
              <p className="ic-ways__sub">{set.sub}</p>
              <ul className="ic-ways__list">
                {set.tiers.map((tier) => (
                  <li key={tier.slug}>
                    <a href={`/membership#${tier.slug}`}>
                      <Image src={`/images/membership/${tier.slug}-card-front.webp`} alt="" width={1040} height={656} sizes="110px" />
                      <span>
                        <strong>{tier.name}</strong>
                        {tier.text}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              <a className={`btn btn--lg ${s === 0 ? "btn--navy" : "btn--red"}`} href={set.cta.href}>
                {set.cta.label}
              </a>
            </div>
          ))}
        </div>
        <SwipeDots count={CIRCLE_MEMBERSHIPS.sets.length} label="collection" />
      </div>
    </section>
  );
}

/** The $45 first visit, as a ticket with its price on the stub. */
export function CircleStarter() {
  return (
    <section className="blk blk--rose panel ic-start" aria-labelledby="ic-start-title">
      <div className="wrap">
        <div className="ic-ticket">
          <div className="ic-ticket__words on-dark">
            <p className="kicker">{CIRCLE_STARTER.kicker}</p>
            <h2 className="display ic-ticket__title" id="ic-start-title">
              {CIRCLE_STARTER.title}
            </h2>
            <p>{CIRCLE_STARTER.text}</p>
          </div>
          <div className="ic-ticket__stub">
            <p className="ic-ticket__label">{CIRCLE_STARTER.label}</p>
            <p className="ic-ticket__price">
              <strong className="display">{CIRCLE_STARTER.price}</strong> <s>{CIRCLE_STARTER.was}</s>
            </p>
            <a className="btn btn--lg btn--red" href={CIRCLE_STARTER.cta.href}>
              {CIRCLE_STARTER.cta.label}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/** "Move better. Recover better. Live better. Together." as running type. */
export function CircleQuote() {
  return (
    <section className="panel ic-quote" aria-label="Our philosophy">
      <Marquee className="display">
        {CIRCLE_QUOTE.map((line, i) => (
          <span className={i === 2 ? "ic-quote__live" : undefined} key={line}>
            {line}{" "}
          </span>
        ))}
      </Marquee>
    </section>
  );
}

/** The questions, each opening on a tap, so only the questions show at first. */
export function CircleFaq() {
  return (
    <section className="blk blk--rose panel ic-faq" id="faq">
      <JsonLd data={faqData(CIRCLE_FAQS.items)} />
      <div className="wrap ic-faq__grid">
        <header className="blk__head blk__head--left">
          <p className="kicker">{CIRCLE_FAQS.kicker}</p>
          <h2 className="display blk__title">{CIRCLE_FAQS.title}</h2>
        </header>
        <div className="ic-faq__list">
          {CIRCLE_FAQS.items.map((item) => (
            <details className="ic-q" name="ic-faq" key={item.title}>
              <summary>{item.title}</summary>
              <p>{rich(item.body)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/** The last word, with the program's conditions under it. */
export function CircleFinal() {
  return (
    <section className="blk blk--navy on-dark panel ic-final">
      <div className="wrap ic-final__in">
        <p className="kicker">{CIRCLE_FINAL.kicker}</p>
        <h2 className="display ic-final__title">
          {CIRCLE_FINAL.title[0]} <span>{CIRCLE_FINAL.title[1]}</span>
        </h2>
        <p className="blk__lead">{CIRCLE_FINAL.text}</p>
        <div className="blk__actions ic-final__actions">
          <a className="btn btn--lg btn--red" href={CIRCLE_HERO.join.href}>
            {CIRCLE_HERO.join.label}
          </a>
          <a className="btn btn--lg btn--outline" href={CIRCLE_FINAL.call.href}>
            {CIRCLE_FINAL.call.label}
          </a>
        </div>
        <div className="ic-final__terms">
          {CIRCLE_FINAL.terms.map((line) => (
            <p key={line.slice(0, 20)}>{line}</p>
          ))}
        </div>
      </div>
    </section>
  );
}
