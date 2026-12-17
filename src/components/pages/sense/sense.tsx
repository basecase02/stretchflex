import "@/styles/goodlife.css";
import "@/styles/fit-lines.css";
import "@/styles/sense.css";
import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { images } from "@/content/images";
import { fitStyle, priceAfter } from "@/content/goodlife";
import {
  SENSE_BOOKING_NOTE,
  SENSE_CLAIM,
  SENSE_FACTS,
  SENSE_HERO,
  SENSE_JOURNEY,
  SENSE_JOURNEY_LINE,
  SENSE_LOGO,
  SENSE_NAME,
  SENSE_OFF,
  SENSE_PASSES,
  SENSE_PHONE,
  SENSE_RATES_LEAD,
  SENSE_RATES_NOTE,
  SENSE_SITE,
  SENSE_TERMS,
  SENSE_THERAPIES,
  SENSE_THERMAL,
  SENSE_TREATMENTS,
  baht,
} from "@/content/sense";
import { CIRCLE_PATH } from "@/content/site";
import { CirclePill, CircleText } from "@/components/circle-link";
import { SwipeDots } from "@/components/swipe-dots";
import { LannaTemple, PaperPlane, PerthSkyline, Pool } from "./drawings";

/*
 * The Sense Dhara Dhevi Wellness Club page (/partnerships/sense-dhara-dhevi).
 * The same page as Goodlife's, in the same order and the same styles (glx-*,
 * styles/goodlife.css), so the two match; only what Goodlife has no match for
 * is drawn in styles/sense.css. Words and prices, as the brochure has them:
 * src/content/sense.ts.
 */

/** Sparks off the flame: where each starts (% of the photo), how far it drifts, its size, speed and wait. */
const SPARKS: [left: number, drift: number, size: number, seconds: number, delay: number][] = [
  [59.6, 14, 5, 3.8, 0],
  [60.8, -22, 3, 4.6, 0.7],
  [61.6, 30, 4, 4.1, 1.5],
  [60.2, -10, 6, 5.2, 2.1],
  [62.2, 18, 3, 3.5, 2.9],
  [59.2, -30, 4, 4.9, 3.4],
  [61.2, 8, 3, 3.9, 0.4],
  [60.5, 38, 3, 5.6, 1.1],
  [62.6, -16, 5, 4.4, 2.5],
  [59.9, 24, 3, 4.2, 3.9],
  [61.9, -34, 4, 5.4, 1.9],
  [60.9, 4, 4, 3.6, 3.1],
];

/** The first screen, as on the Goodlife page: both names on our navy, and the photo, here with its flame alive. */
export function SenseHero() {
  const { photo } = SENSE_HERO;
  return (
    <section className="hero hero--page panel glx-hero sn-hero">
      <div className="hero__card glx-hero__card on-dark">
        <nav className="crumbs caps" aria-label="Breadcrumb">
          <ol>
            <li>
              <Link href="/">Home</Link>
            </li>
            <li>
              <Link href="/partnerships">Partnerships</Link>
            </li>
          </ol>
        </nav>

        <p className="kicker glx-hero__kicker">{SENSE_HERO.kicker}</p>

        <div className="glx-hero__block">
          {/* Real text for search and screen readers; each name is shown as that partner's logo. */}
          <h1 className="glx-lock">
            <span className="glx-lock__side">
              <span className="glx-lock__verb">Recover</span>
              <span className="sr-only"> at StretchFLEX Perth, </span>
              <span className="sn-lock__logo">
                <Image src={images.logoWhite} alt="" sizes="260px" priority />
              </span>
              <span className="sn-lock__place" aria-hidden="true">
                Perth CBD
              </span>
            </span>
            <span className="glx-lock__rule" aria-hidden="true" />
            <span className="glx-lock__side">
              <span className="glx-lock__verb">Restore</span>
              <span className="sr-only"> at Sense Dhara Dhevi Wellness Club, Chiang Mai</span>
              <span className="sn-lock__logo sn-lock__logo--sense">
                <Image src={SENSE_LOGO.src} alt="" width={SENSE_LOGO.width} height={SENSE_LOGO.height} sizes="140px" priority />
              </span>
              <span className="sn-lock__place" aria-hidden="true">
                Chiang Mai
              </span>
            </span>
          </h1>

          <p className="hero__intro glx-hero__intro">
            <span className="fit-lines" style={fitStyle(SENSE_HERO.fit)}>
              <CircleText>{SENSE_HERO.lead}</CircleText>
            </span>
          </p>

          <div className="blk__actions hero__actions glx-hero__actions">
            <a className="btn btn--lg btn--red" href="#claim">
              Claim your rate
            </a>
            <a className="btn btn--lg btn--outline" href="#experience">
              Discover Sense
            </a>
          </div>
        </div>
      </div>

      <figure className="hero__media glx-hero__media sn-hero__media">
        <div className="sn-hero__scene">
          <Image src={photo.src} alt={photo.alt} width={1600} height={914} priority sizes="(min-width: 900px) 100vw, 130vw" />
          <span className="sn-hero__glow" aria-hidden="true" />
          <span className="sn-hero__sparks" aria-hidden="true">
            {SPARKS.map(([left, drift, size, seconds, delay]) => (
              <i key={`${left}${delay}`} style={{ left: `${left}%`, "--drift": `${drift}px`, "--size": `${size}px`, "--time": `${seconds}s`, "--wait": `${delay}s` } as CSSProperties} />
            ))}
          </span>
        </div>
        <p className="sn-hero__place">{photo.place}</p>
        <a className="glx-stamp" href="#privileges">
          <span className="glx-stamp__in">
            <strong>{SENSE_OFF}%</strong>
            <span>off all treatments</span>
          </span>
        </a>
        <figcaption className="sn-hero__cap">
          <span className="hand">{photo.name}</span>
          {photo.what}
        </figcaption>
      </figure>
    </section>
  );
}

/** The three passes, cut like Goodlife's. */
export function SensePrivileges() {
  return (
    <section className="blk blk--rose panel glx-privileges" id="privileges">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            What your membership <span className="hand">unlocks</span>
          </h2>
        </div>

        <ul className="glx-passes">
          {SENSE_PASSES.map((pass) => (
            <li className="glx-passes__item" key={pass.id}>
              <article className={`glx-pass sn-pass glx-pass--${pass.id}`}>
                <div className="glx-pass__face">
                  <p className="glx-pass__holder">
                    <CirclePill>{pass.holder}</CirclePill>
                  </p>
                  <p className={/\d/.test(pass.amount) ? "glx-pass__amount" : "glx-pass__amount sn-pass__word"}>
                    <strong>{pass.amount}</strong>
                    <span>{pass.unit}</span>
                  </p>
                  <p className="glx-pass__on">
                    <CircleText>{pass.on}</CircleText>
                  </p>
                </div>
                <div className="glx-pass__stub">
                  <div className="glx-pass__where">
                    {pass.note ? <p className="glx-pass__term">{pass.note}</p> : <Image className="glx-pass__logo sn-pass__logo" src={pass.id === "join" ? images.logo : images.logoWhite} alt="StretchFLEX" sizes="160px" />}
                  </div>
                  <a className="btn btn--caps glx-pass__claim" href={pass.href}>
                    {pass.cta}
                    <span className="sr-only">: {pass.on}</span>
                  </a>
                </div>
              </article>
            </li>
          ))}
        </ul>
        <SwipeDots count={SENSE_PASSES.length} label="pass" />
      </div>
    </section>
  );
}

/** Three steps, from the Perth skyline to a Lanna temple, with a paper plane on its way between them. */
export function SenseJourney() {
  const stops = [<PerthSkyline key="perth" />, <PaperPlane key="plane" />, <LannaTemple key="temple" />];
  return (
    <section className="blk blk--navy on-dark panel glx-trip sn-trip" id="journey">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            Your member <span className="hand">journey</span>
          </h2>
        </div>

        <ol className="sn-trip__steps">
          {SENSE_JOURNEY.map((step, i) => (
            <li className="sn-trip__step" key={step.title}>
              <div className="sn-trip__stop" aria-hidden="true">
                {stops[i]}
                {i < SENSE_JOURNEY.length - 1 ? (
                  <svg className="sn-trip__route" viewBox="0 0 100 60" preserveAspectRatio="none" fill="none">
                    <path d={i === 0 ? "M0 58C26 30 60 10 100 6" : "M0 6C40 10 74 30 100 58"} vectorEffect="non-scaling-stroke" />
                  </svg>
                ) : null}
              </div>
              <span className="glx-trip__num" aria-hidden="true">
                0{i + 1}
              </span>
              <h3 className="display sn-trip__title">{step.title}</h3>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>

        <div className="glx-strip">
          <p>{SENSE_JOURNEY_LINE}</p>
          <a className="btn btn--lg btn--red" href={CIRCLE_PATH}>
            Join the Inner Circle
          </a>
        </div>
      </div>
    </section>
  );
}

/** The club itself: its Lanna therapies, its pools, and where to find it. */
export function SenseExperience() {
  return (
    <section className="blk blk--rose panel sn-club" id="experience">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            What awaits <span className="hand">you</span>
          </h2>
        </div>

        <div className="sn-lanna">
          <div className="sn-lanna__words">
            <h3 className="display sn-club__title">{SENSE_THERAPIES.title}</h3>
            <p className="sn-club__lead">{SENSE_THERAPIES.lead}</p>
            <ul>
              {SENSE_THERAPIES.list.map((therapy) => (
                <li key={therapy.name}>
                  <strong>{therapy.name}</strong>
                  <span>{therapy.what}</span>
                </li>
              ))}
            </ul>
          </div>
          <figure className="sn-lanna__pic">
            <Image src={SENSE_THERAPIES.photo.src} alt={SENSE_THERAPIES.photo.alt} fill sizes="(min-width: 900px) 40vw, 100vw" />
          </figure>
        </div>

        <div className="sn-thermal">
          <h3 className="display sn-club__title">{SENSE_THERMAL.title}</h3>
          <p className="sn-club__lead">{SENSE_THERMAL.lead}</p>
          <ul>
            {SENSE_THERMAL.pools.map((pool) => (
              <li key={pool.id}>
                <Pool id={pool.id} />
                <span>{pool.name}</span>
              </li>
            ))}
          </ul>
        </div>

        <dl className="sn-facts">
          {SENSE_FACTS.map((fact) => (
            <div key={fact.label}>
              <dt>{fact.label}</dt>
              <dd>{fact.href ? <a href={fact.href}>{fact.value}</a> : fact.value}</dd>
            </div>
          ))}
        </dl>
        <p className="sn-club__note">
          {SENSE_BOOKING_NOTE}{" "}
          <a href={SENSE_SITE} target="_blank" rel="noopener">
            Visit {SENSE_NAME}
          </a>
        </p>
      </div>
    </section>
  );
}

/** The headline font has no baht sign, so the sign is set in the text font. */
function Baht({ amount }: { amount: number }) {
  return (
    <>
      <span className="sn-baht">฿</span>
      {baht(amount)}
    </>
  );
}

/** Six one-hour treatments: the club's price, and the member's. */
export function SenseRates() {
  return (
    <section className="blk panel sn-rates" id="rates">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            See what you’ll <span className="hand">pay</span>
          </h2>
          <p className="blk__lead">{SENSE_RATES_LEAD}</p>
        </div>

        <ul className="sn-treats">
          {SENSE_TREATMENTS.map((treat) => (
            <li className="sn-treat" key={treat.name}>
              <figure>
                <Image src={treat.photo.src} alt={treat.photo.alt} fill sizes="220px" style={{ objectPosition: treat.photo.position }} />
                <figcaption>1 hour</figcaption>
              </figure>
              <div className="sn-treat__words">
                <h3 className="display">{treat.name}</h3>
                <p>{treat.text}</p>
                <dl>
                  <div>
                    <dt>Standard</dt>
                    <dd>
                      <s>
                        <Baht amount={treat.baht} />
                      </s>
                    </dd>
                  </div>
                  <div className="sn-treat__member">
                    <dt>Inner Circle</dt>
                    <dd>
                      <Baht amount={priceAfter(treat.baht, SENSE_OFF)} />
                    </dd>
                  </div>
                </dl>
              </div>
            </li>
          ))}
        </ul>

        <p className="glx-rates__note sn-rates__note">{SENSE_RATES_NOTE}</p>
      </div>
    </section>
  );
}

/** How to claim, and the partnership's terms. */
export function SenseClaim() {
  const { lead, member, join } = SENSE_CLAIM;
  return (
    <section className="blk blk--navy on-dark panel glx-claim" id="claim">
      <div className="wrap glx-claim__wrap">
        <div className="glx-claim__lead">
          <h2 className="display glx-claim__title">
            Show. Book. <span className="hand">Done.</span>
          </h2>
          <p className="blk__lead">{lead}</p>
          <div className="blk__actions">
            <a className="btn btn--lg btn--red" href={SENSE_PHONE.href}>
              Call Sense to book
            </a>
          </div>
        </div>

        <ul className="glx-claim__how sn-claim__how">
          <li>
            <p>
              <strong>
                <CircleText>{member.title}</CircleText>
              </strong>{" "}
              {member.text}
            </p>
          </li>
          <li>
            <p>
              <strong>
                <CircleText>{join.title}</CircleText>
              </strong>{" "}
              {join.text}
            </p>
            <a className="btn btn--outline" href="/membership">
              View memberships
            </a>
          </li>
        </ul>

        <p className="glx-claim__terms">{SENSE_TERMS}</p>
      </div>
    </section>
  );
}
