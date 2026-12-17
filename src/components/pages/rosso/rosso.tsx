import "@/styles/goodlife.css";
import "@/styles/rosso.css";
import Image from "next/image";
import Link from "next/link";
import { images } from "@/content/images";
import { EMAIL, PHONE, SOCIAL } from "@/content/site";
import {
  ROSSO_BOOK,
  ROSSO_CLOSE,
  ROSSO_HERO,
  ROSSO_INSIDE,
  ROSSO_LOGO,
  ROSSO_OFFERS,
  ROSSO_OFFERS_LEAD,
  ROSSO_OFFERS_NOTE,
  ROSSO_REWARD,
  ROSSO_STEPS,
  ROSSO_TERMS,
  ROSSO_WHY,
} from "@/content/rosso";
import { SwipeDots } from "@/components/swipe-dots";
import { CoffeeFromAbove, Cup, Glass } from "./drawings";

/*
 * The Rosso Espresso partnership page (/partnerships/rosso-espresso). Its
 * words are in src/content/rosso.ts; what each offer is worth is written on
 * a takeaway cup. Rosso is Italian for red, so this partnership's panels are our red.
 *
 * Rosso's logo is theirs, white only (public/images/partners).
 */

function RossoLogo({ className, alt = "Rosso Espresso" }: { className?: string; alt?: string }) {
  return <Image className={className} src={ROSSO_LOGO.src} alt={alt} width={ROSSO_LOGO.width} height={ROSSO_LOGO.height} sizes="260px" />;
}

/** The first screen: both names, the line, and a studio photo with a cup on the counter. */
export function RossoHero() {
  return (
    <section className="hero hero--page panel rx-hero">
      <div className="hero__card rx-hero__card on-dark">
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

        <div className="rx-hero__block">
          <p className="kicker rx-hero__kicker">{ROSSO_HERO.kicker}</p>

          <p className="rx-lock">
            <RossoLogo className="rx-lock__rosso" />
            <span className="rx-lock__x" aria-hidden="true">
              ×
            </span>
            <Image className="rx-lock__ours" src={images.logoWhite} alt="and StretchFLEX" sizes="260px" priority />
          </p>

          <div className="rx-hero__line">
            <h1 className="rx-hero__title">
              {ROSSO_HERO.title.map((line) => (
                <span key={line}>{line} </span>
              ))}
            </h1>
            <p className="rx-hero__tag">{ROSSO_HERO.tagline}</p>
          </div>

          <p className="hero__intro rx-hero__lead">
            <span>{ROSSO_HERO.lead}</span>
          </p>

          <div className="blk__actions hero__actions rx-hero__actions">
            <a className="btn btn--lg rx-btn" href={ROSSO_BOOK.href}>
              {ROSSO_BOOK.label}
            </a>
            <a className="btn btn--lg btn--outline" href="#how-it-works">
              How it works
            </a>
          </div>

          <p className="rx-hero__note">{ROSSO_HERO.note}</p>
        </div>
      </div>

      <figure className="hero__media rx-hero__media">
        <Image
          className="hero__photo"
          src="/images/stretch/stretch-side-reach.jpg"
          alt="A StretchFLEX therapist guiding a client through an assisted stretch in the Perth CBD studio"
          fill
          priority
          sizes="(min-width: 900px) 46vw, 100vw"
        />
        <a className="rx-hero__cup" href="#offers">
          <Cup tone="red">
            <strong>{ROSSO_OFFERS[0].amount}</strong>
            <span>first stretch</span>
          </Cup>
        </a>
      </figure>
    </section>
  );
}

/** Good coffee + moving well = a better day, as a sum of three round pictures. */
export function RossoWhy() {
  return (
    <section className="blk panel rx-why" id="why">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            Why we <span className="hand">teamed up</span>
          </h2>
          <p className="blk__lead">{ROSSO_WHY.lead}</p>
        </div>

        <ul className="rx-sum">
          {ROSSO_WHY.parts.map(({ pic, title, text }) => (
            <li className="rx-sum__part" key={pic}>
              <div className="rx-sum__pic">
                {pic === "coffee" ? <CoffeeFromAbove /> : null}
                {pic === "stretch" ? (
                  <div className="rx-sum__round">
                    <Image src="/images/stretch/stretch-neck-seated.jpg" alt="A StretchFLEX therapist easing a client into a neck stretch" fill sizes="(min-width: 900px) 26vw, 60vw" style={{ objectPosition: "30% 40%" }} />
                  </div>
                ) : null}
                {pic === "day" ? (
                  <div className="rx-sum__round">
                    <Image src="/images/recovery-lounge.jpg" alt="A client resting with headphones on in the StretchFLEX recovery lounge" fill sizes="(min-width: 900px) 46vw, 60vw" style={{ objectPosition: "96% 50%" }} />
                  </div>
                ) : null}
              </div>
              <h3 className="display rx-sum__title">{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** What a Rosso customer gets: three cups on one counter. */
export function RossoOffers() {
  return (
    <section className="blk on-dark panel rx-offers" id="offers">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            Your neighbourhood <span className="hand">welcome</span>
          </h2>
          <p className="blk__lead">{ROSSO_OFFERS_LEAD}</p>
        </div>

        <ul className="rx-cups">
          {ROSSO_OFFERS.map((offer) => (
            <li className="rx-cups__item" key={offer.title}>
              <div className="rx-cups__stand">
                <Cup tone={offer.tone}>
                  <strong>{offer.amount}</strong>
                  <span>{offer.sleeve}</span>
                </Cup>
              </div>
              <div className="rx-cups__words">
                <h3 className="display rx-cups__title">{offer.title}</h3>
                <p>{offer.text}</p>
                <p className="rx-cups__term">{offer.term}</p>
              </div>
            </li>
          ))}
        </ul>
        <SwipeDots count={ROSSO_OFFERS.length} label="offer" />
        <p className="rx-offers__note">{ROSSO_OFFERS_NOTE}</p>
      </div>
    </section>
  );
}

/** From the coffee to the stretch in four steps; the glass fills as you go. */
export function RossoSteps() {
  return (
    <section className="blk panel rx-steps" id="how-it-works">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title">
            Simple from the <span className="hand">first sip</span>
          </h2>
          <p className="blk__lead">{ROSSO_STEPS.lead}</p>
        </div>

        <ol className="rx-steps__list">
          {ROSSO_STEPS.steps.map((step, i) => (
            <li className="rx-steps__step" key={step.title}>
              <Glass level={(i + 1) / ROSSO_STEPS.steps.length} />
              <div>
                <h3 className="display rx-steps__title">{step.title}</h3>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="blk__actions rx-steps__actions">
          <a className="btn btn--lg btn--red" href={ROSSO_BOOK.href}>
            {ROSSO_BOOK.label}
          </a>
          <a className="btn btn--lg btn--outline" href={PHONE.href}>
            Call {PHONE.label}
          </a>
        </div>
      </div>
    </section>
  );
}

/** The other way round: what a StretchFLEX client gets at Rosso. */
export function RossoReward() {
  return (
    <section className="blk blk--navy on-dark panel rx-reward" id="reward">
      <div className="wrap rx-reward__wrap">
        <div className="rx-reward__words">
          <h2 className="display blk__title">
            Stretch, then treat yourself <span className="hand">next door</span>
          </h2>
          {ROSSO_REWARD.text.map((text) => (
            <p className="blk__lead" key={text}>
              {text}
            </p>
          ))}
          <div className="blk__actions">
            <a className="btn btn--lg btn--outline" href="/our-packages">
              Explore StretchFLEX services
            </a>
          </div>
        </div>

        <div className="rx-card">
          <div className="rx-card__top">
            <RossoLogo className="rx-card__logo" />
            <Image className="rx-card__ours" src={images.logoWhite} alt="StretchFLEX" sizes="140px" />
          </div>
          <div>
            <h3 className="display rx-card__title">{ROSSO_REWARD.card.title}</h3>
            <p className="rx-card__when">{ROSSO_REWARD.card.when}</p>
          </div>
          <ul className="rx-card__gets">
            {ROSSO_REWARD.card.gets.map((get) => (
              <li key={get.title}>
                <strong>{get.title}</strong>
                <span>{get.text}</span>
              </li>
            ))}
          </ul>
          <p className="rx-card__foot">{ROSSO_REWARD.card.foot}</p>
        </div>
      </div>
    </section>
  );
}

/**
 * Inside the studio, in Goodlife's price cards (the same styles, goodlife.css):
 * a photo, the session, what every new client pays, and what a Rosso customer does.
 */
export function RossoInside() {
  return (
    <section className="blk panel rx-inside" id="inside">
      <div className="wrap">
        <div className="blk__head">
          <h2 className="display blk__title rx-inside__title">
            A premium recovery studio in the <span className="hand">heart of the city</span>
          </h2>
          <p className="blk__lead">{ROSSO_INSIDE.lead}</p>
        </div>

        <div className="glx-groups rx-rates">
          {ROSSO_INSIDE.groups.map((group) => (
            <article className="glx-group" key={group.id}>
              <div className="glx-group__pic">
                <Image src={group.photo.src} alt={group.photo.alt} fill sizes="(min-width: 900px) 30vw, 100vw" style={{ objectPosition: group.photo.position }} />
                <h3 className="display glx-group__title" id={`inside-${group.id}`}>
                  {group.title}
                </h3>
              </div>

              <table className="glx-table" aria-labelledby={`inside-${group.id}`}>
                <thead>
                  <tr>
                    <th scope="col">Session</th>
                    <th scope="col">
                      New clients <span>first visit</span>
                    </th>
                    <th scope="col" className="glx-table__member">
                      Rosso customers <span>with your card</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">
                      <span className="glx-table__name">{group.name}</span>
                      <span className="glx-table__meta">{group.meta}</span>
                      <span className="glx-table__lead">{group.text}</span>
                    </th>
                    <td className="rx-rates__all" data-label="New clients">
                      {group.usually ? <s>{group.usually}</s> : null}
                      {group.everyone ?? <span className="rx-rates__none">Not included</span>}
                    </td>
                    <td className="glx-table__member" data-label="Rosso customers">
                      {group.rosso}
                    </td>
                  </tr>
                </tbody>
              </table>
            </article>
          ))}
        </div>

        <p className="glx-rates__note">{ROSSO_INSIDE.note}</p>

        <div className="glx-strip glx-strip--red on-dark">
          <p>
            <strong>{ROSSO_INSIDE.membership.title}</strong> {ROSSO_INSIDE.membership.text}
          </p>
          <a className="btn btn--lg glx-strip__btn" href={ROSSO_INSIDE.membership.href}>
            {ROSSO_INSIDE.membership.label}
          </a>
        </div>
      </div>
    </section>
  );
}

/** The last word: finish the coffee, then book. Both addresses are the same arcade. */
export function RossoClose() {
  return (
    <section className="blk on-dark panel rx-close" id="book">
      <div className="wrap rx-close__wrap">
        <div className="rx-close__words">
          <p className="kicker">{ROSSO_CLOSE.kicker}</p>
          <h2 className="display rx-close__title">
            Finish your coffee. Then <span className="hand">feel the difference.</span>
          </h2>
          <p className="blk__lead">{ROSSO_CLOSE.text}</p>
          <div className="blk__actions">
            <a className="btn btn--lg rx-btn" href={ROSSO_BOOK.href}>
              {ROSSO_BOOK.label}
            </a>
            <a className="btn btn--lg btn--outline" href={PHONE.href}>
              Call {PHONE.label}
            </a>
          </div>
          <ul className="rx-close__where">
            <li>Trinity Arcade, Perth CBD</li>
            <li>
              <a href={EMAIL.href}>{EMAIL.label}</a>
            </li>
            <li>
              <a href={SOCIAL.instagram}>@stretchflexperth</a>
            </li>
          </ul>
        </div>

        <figure className="rx-close__quote">
          <blockquote>
            Your morning coffee is a ritual. <span>Recovery should be one too.</span>
          </blockquote>
          <figcaption>
            <RossoLogo className="rx-close__rosso" />
            <span aria-hidden="true">×</span>
            <Image className="rx-close__ours" src={images.logoWhite} alt="StretchFLEX" sizes="160px" />
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

/** The partnership's terms. */
export function RossoTerms() {
  return (
    <section className="blk panel rx-terms" id="terms">
      <div className="wrap">
        <h2 className="display rx-terms__title">Offer terms and conditions</h2>
        <div className="rx-terms__groups">
          {ROSSO_TERMS.map(({ title, terms }) => (
            <div className="rx-terms__group" key={title}>
              <h3>{title}</h3>
              <ul>
                {terms.map((term) => (
                  <li key={term}>{term}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
