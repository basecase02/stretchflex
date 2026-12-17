import "@/styles/inner-circle-summary.css";
import { hand } from "@/components/text";
import { CIRCLE_BENEFITS, CIRCLE_HERO, CIRCLE_INTRO, CIRCLE_PATH, CIRCLE_SHORT } from "@/content/inner-circle";
import { VipCard } from "./vip-card";

/** The homepage's Inner Circle section: the card, the name, three points and the way in. Kept plain and short. */
export function CircleHome() {
  return (
    <section className="blk blk--navy on-dark panel ic-home" aria-labelledby="ic-home-title">
      <div className="wrap ic-home__grid">
        <div className="ic-home__card">
          <VipCard />
        </div>
        <div className="ic-home__copy">
          <p className="kicker">{CIRCLE_HERO.kicker}</p>
          <h2 className="display ic-home__title" id="ic-home-title">
            {CIRCLE_HERO.title[0]} <span>{CIRCLE_HERO.title[1]}</span>
          </h2>
          <p className="ic-home__sub">
            {CIRCLE_HERO.sub}. {CIRCLE_SHORT.line}
          </p>
          <ul className="ic-home__points">
            {CIRCLE_SHORT.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          <a className="btn btn--lg btn--red ic-home__btn" href={CIRCLE_PATH}>
            {CIRCLE_HERO.explore.label}
          </a>
        </div>
      </div>
    </section>
  );
}

/** On /membership, after the two collections: the Inner Circle as one more box like the memberships' own. */
export function CircleTier() {
  return (
    <section className="blk blk--rose panel ic-tier" id="inner-circle">
      <div className="wrap">
        <header className="blk__head blk__head--center">
          <p className="kicker">{CIRCLE_INTRO.kicker}</p>
          <h2 className="display blk__title">{hand(CIRCLE_HERO.sub, "VIP")}</h2>
        </header>
        <div className="tier ic-tier__box">
          <div className="tier__card">
            <VipCard />
          </div>
          <div className="tier__info">
            <h3 className="display tier__name">{CIRCLE_HERO.title.join(" ")}</h3>
            <p className="tier__tagline">{CIRCLE_SHORT.line}</p>
            <ul className="tier__list ic-tier__list">
              {CIRCLE_BENEFITS.items.map((item) => (
                <li key={item.title}>{item.title}</li>
              ))}
            </ul>
            <a className="btn btn--caps btn--red" href={CIRCLE_PATH}>
              {CIRCLE_HERO.explore.label}
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
