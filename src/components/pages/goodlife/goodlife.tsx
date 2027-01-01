import "@/styles/goodlife.css";
import "@/styles/fit-lines.css";
import Image from "next/image";
import Link from "next/link";
import { images } from "@/content/images";
import { GOODLIFE_INTRO, GOODLIFE_TERMS, JOURNEY, PRIVILEGES, RATE_GROUPS, claimHref, fitStyle, type Privilege } from "@/content/goodlife";
import { CirclePill, CircleText } from "@/components/circle-link";
import { SwipeDots } from "@/components/swipe-dots";
import { RateCards } from "./rate-cards";

/*
 * The Goodlife Health Clubs partnership page (/partnerships/goodlife). Four panels and
 * few words: who the two partners are, what each member gets, what a session
 * then costs, and how to claim it.
 *
 * Goodlife's logo files are theirs, unchanged (public/images/partners):
 * white and blue on dark, black and blue on light. Plain <img>: they are SVG.
 */

const GOODLIFE_STACKED_WHITE = "/images/partners/goodlife-health-clubs-stacked-white.svg";
const GOODLIFE_LINE_WHITE = "/images/partners/goodlife-health-clubs-line-white.svg";
const GOODLIFE_HEX = "/images/partners/goodlife-g-hex-white.svg";
const GOODLIFE_LINE = "/images/partners/goodlife-health-clubs-line.svg";

/** The first screen: both names, side by side, and a studio photo. */
export function GoodlifeHero() {
  return (
    <section className="hero hero--page hero--studio panel glx-hero">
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

        <p className="kicker glx-hero__kicker">Official partners</p>

        {/* One block: the line and the buttons are exactly as wide as the two names above them. */}
        <div className="glx-hero__block">
        {/* The H1 is real text for search and screen readers: "Train at Goodlife Health Clubs. Recover at
            StretchFLEX." Each name is shown as that partner's logo, with the same words kept behind it. */}
        <h1 className="glx-lock">
          <span className="glx-lock__side">
            <span className="glx-lock__verb">Train</span>
            <span className="sr-only"> at Goodlife Health Clubs. </span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="glx-lock__logo glx-lock__logo--goodlife" src={GOODLIFE_STACKED_WHITE} alt="" width={330} height={133} />
          </span>
          <span className="glx-lock__rule" aria-hidden="true" />
          <span className="glx-lock__side">
            <span className="glx-lock__verb">Recover</span>
            <span className="sr-only"> at StretchFLEX.</span>
            <Image className="glx-lock__logo glx-lock__logo--stretchflex" src={images.logoWhite} alt="" sizes="260px" priority />
          </span>
        </h1>

        <p className="hero__intro glx-hero__intro">
          <span className="fit-lines" style={fitStyle(GOODLIFE_INTRO.fit)}>
            {GOODLIFE_INTRO.text}
          </span>
        </p>

        <div className="blk__actions hero__actions glx-hero__actions">
          <a className="btn btn--lg btn--red" href={claimHref("partner")}>
            Claim your rate
          </a>
          <a className="btn btn--lg btn--outline" href="#rates">
            See what you’ll pay
          </a>
        </div>
        </div>
      </div>

      <figure className="hero__media glx-hero__media">
        <Image
          className="hero__photo"
          src="/images/stretch/studio-hip-stretch.jpg"
          alt="A StretchFLEX therapist guiding a client through an assisted hip stretch in the Perth CBD studio"
          fill
          priority
          sizes="(min-width: 900px) 66vw, 100vw"
        />
        <a className="glx-stamp" href="#privileges">
          <span className="glx-stamp__in">
            <strong>50%</strong>
            <span>off your first session</span>
          </span>
        </a>
      </figure>
    </section>
  );
}

/** Where a pass is used: that partner's own logo. */
function PassLogo({ at, dark }: { at: Privilege["at"]; dark: boolean }) {
  if (at === "goodlife") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="glx-pass__logo glx-pass__logo--goodlife" src={dark ? GOODLIFE_LINE_WHITE : GOODLIFE_LINE} alt="At Goodlife Health Clubs" width={593} height={76} loading="lazy" />;
  }
  return <Image className="glx-pass__logo" src={dark ? images.logoWhite : images.logo} alt="At StretchFLEX" sizes="120px" />;
}

/** The three privileges, each a pass: who holds it, the saving, and a Claim button. */
export function GoodlifePrivileges() {
  return (
    <section className="blk blk--rose panel glx-privileges" id="privileges">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            What your membership <span className="hand">unlocks</span>
          </h2>
        </div>

        <ul className="glx-passes">
          {PRIVILEGES.map((pass, i) => (
            <li className="glx-passes__item" key={pass.claim}>
              <article className={`glx-pass glx-pass--${pass.claim}`}>
                <div className="glx-pass__face">
                  <p className="glx-pass__holder">
                    <CirclePill>{pass.holder}</CirclePill>
                  </p>
                  <p className="glx-pass__amount">
                    <strong>{pass.amount}</strong>
                    <span>off</span>
                  </p>
                  <p className="glx-pass__on">{pass.on}</p>
                </div>
                <div className="glx-pass__stub">
                  <div className="glx-pass__where">
                    <PassLogo at={pass.at} dark={i < 2} />
                    <p className="glx-pass__term">{pass.term}</p>
                  </div>
                  <a className="btn btn--caps glx-pass__claim" href={claimHref(pass.claim)}>
                    Claim<span className="sr-only">: {pass.amount} off {pass.on}</span>
                  </a>
                </div>
              </article>
            </li>
          ))}
        </ul>
        <SwipeDots count={PRIVILEGES.length} label="pass" />
      </div>
    </section>
  );
}

/**
 * A new member's three steps, as a short walk: from Goodlife's mark, along a
 * dotted route, to the pass they use first and the one they keep.
 */
export function GoodlifeJourney() {
  return (
    <section className="blk blk--navy on-dark panel glx-trip" id="journey">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            Your member <span className="hand">journey</span>
          </h2>
        </div>

        <ol className="glx-trip__steps">
          {JOURNEY.map((step, i) => (
            <li className="glx-trip__step" key={step.title}>
              <div className="glx-trip__stop" aria-hidden="true">
                {step.amount ? (
                  <span className="glx-trip__pass">
                    <strong>{step.amount}</strong>
                    <span>off</span>
                  </span>
                ) : (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="glx-trip__mark" src={GOODLIFE_HEX} alt="" width={79} height={88} loading="lazy" />
                )}
                {i < JOURNEY.length - 1 ? (
                  <svg className="glx-trip__route" viewBox="0 0 100 40" preserveAspectRatio="none" fill="none">
                    <path d="M0 20C28 -8 66 48 100 20" vectorEffect="non-scaling-stroke" />
                  </svg>
                ) : null}
              </div>
              <div className="glx-trip__words">
                <span className="glx-trip__num" aria-hidden="true">
                  0{i + 1}
                </span>
                <h3 className="display glx-trip__title">{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="glx-strip">
          <p>Goodlife Brookfield Place and StretchFLEX are a short walk apart in the Perth CBD.</p>
          <a className="btn btn--lg btn--red" href={claimHref("first")}>
            Book at stretchflex.au
          </a>
        </div>
      </div>
    </section>
  );
}

/** What each session costs: the standard price, the first session, and every visit after (rate-cards.tsx). */
export function GoodlifeRates() {
  return (
    <section className="blk panel glx-rates" id="rates">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            See what you’ll <span className="hand">pay</span>
          </h2>
        </div>

        <RateCards groups={RATE_GROUPS} />

        <p className="glx-rates__note">Partnership pricing applies to every StretchFLEX single session. Prices in AUD, including GST.</p>

        <div className="glx-strip glx-strip--red on-dark">
          <p>
            <strong>Show your Goodlife app or key tag at StretchFLEX.</strong> Your rate is applied at your appointment.
          </p>
          <a className="btn btn--lg glx-strip__btn" href={claimHref("member")}>
            Book at stretchflex.au
          </a>
        </div>
      </div>
    </section>
  );
}

/** How to claim, and the partnership's terms. */
export function GoodlifeClaim() {
  return (
    <section className="blk blk--navy on-dark panel glx-claim" id="claim">
      <div className="wrap glx-claim__wrap">
        <div className="glx-claim__lead">
          <h2 className="display glx-claim__title">
            Show. Book. <span className="hand">Done.</span>
          </h2>
          <p className="blk__lead">No codes, no vouchers. Tell us which member you are and we’ll have your rate ready.</p>
          <div className="blk__actions">
            <a className="btn btn--lg btn--red" href={claimHref("partner")}>
              Claim your rate
            </a>
          </div>
        </div>

        <ul className="glx-claim__how">
          <li>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={GOODLIFE_LINE_WHITE} alt="Goodlife Health Clubs" width={593} height={76} loading="lazy" />
            <p>
              <strong>Goodlife members.</strong> Show your Goodlife app or key tag when you arrive at StretchFLEX. Your partnership rate is applied at your appointment.
            </p>
          </li>
          <li>
            <Image src={images.logoWhite} alt="StretchFLEX" sizes="150px" />
            <p>
              <strong>
                <CircleText>StretchFLEX Inner Circle members.</CircleText>
              </strong>{" "}
              Present your Inner Circle membership at Goodlife Brookfield Place when you join.
            </p>
          </li>
        </ul>

        <p className="glx-claim__terms">{GOODLIFE_TERMS}</p>
      </div>
    </section>
  );
}
