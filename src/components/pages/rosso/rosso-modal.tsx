import "@/styles/rosso-modal.css";
import Image from "next/image";
import { images } from "@/content/images";
import { PHONE } from "@/content/site";
import { ROSSO_BOOK, ROSSO_HERO, ROSSO_INTRO, ROSSO_LOGO, ROSSO_MODAL, ROSSO_OFFERS_NOTE, ROSSO_SLUG, ROSSO_TERMS } from "@/content/rosso";
import { HashDialog } from "@/components/hash-dialog";
import { CoffeeFromAbove, Cup, Glass } from "./drawings";

/**
 * The Rosso Espresso partnership, in short, as a pop-up on /partnerships:
 * who the two are on the left (and the Book button, always in view), what
 * each side's customers get, how it works and the terms on the right.
 */
export function RossoModal() {
  return (
    <HashDialog slug={ROSSO_SLUG} label="Rosso Espresso and StretchFLEX partnership" className="rm">
      <div className="rm__scroll">
        <header className="rm__side on-dark">
          <p className="rm__lock">
            <Image src={ROSSO_LOGO.src} alt="Rosso Espresso" width={ROSSO_LOGO.width} height={ROSSO_LOGO.height} sizes="200px" />
            <span aria-hidden="true">×</span>
            <Image src={images.logoWhite} alt="and StretchFLEX" sizes="200px" />
          </p>
          <div className="rm__hello">
            <p className="kicker">{ROSSO_HERO.kicker}</p>
            <h2 className="display rm__title">Coffee meets recovery</h2>
            <p className="rm__intro">{ROSSO_INTRO.text}</p>
          </div>
          <Book />
        </header>

        <div className="rm__main">
          <section className="rm__part">
            <h3 className="display rm__head">
              What <span className="hand">Rosso customers</span> get
            </h3>
            <ul className="rm__cups">
              {ROSSO_MODAL.offers.map((offer) => (
                <li key={offer.title}>
                  <div className="rm__cup">
                    <Cup tone={offer.tone}>
                      <strong>{offer.amount}</strong>
                      <span>{offer.sleeve}</span>
                    </Cup>
                  </div>
                  <div>
                    <h4>{offer.title}</h4>
                    <p>{offer.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rm__part">
            <h3 className="display rm__head">
              What <span className="hand">StretchFLEX clients</span> get
            </h3>
            <div className="rm__reward">
              <div className="rm__coffee">
                <CoffeeFromAbove />
              </div>
              <div>
                <p className="rm__when">{ROSSO_MODAL.reward.text}</p>
                <ul>
                  {ROSSO_MODAL.reward.gets.map((get) => (
                    <li key={get.title}>
                      <strong>{get.title}</strong>
                      <span>{get.text}</span>
                    </li>
                  ))}
                </ul>
                <p className="rm__how">{ROSSO_MODAL.reward.how}</p>
              </div>
            </div>
          </section>

          <section className="rm__part">
            <h3 className="display rm__head">
              How it <span className="hand">works</span>
            </h3>
            <ol className="rm__steps">
              {ROSSO_MODAL.steps.map((step, i) => (
                <li key={step.title}>
                  <Glass level={(i + 1) / ROSSO_MODAL.steps.length} />
                  <div>
                    <h4>{step.title}</h4>
                    <p>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <details className="rm__terms">
            <summary>Offer terms and conditions</summary>
            <div>
              {ROSSO_TERMS.map(({ title, terms }) => (
                <section key={title}>
                  <h4>{title}</h4>
                  <ul>
                    {terms.map((term) => (
                      <li key={term}>{term}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </details>

          <p className="rm__note">{ROSSO_OFFERS_NOTE}</p>
        </div>
      </div>

      {/* Phones: the buttons stay at the foot of the screen while the rest scrolls. */}
      <div className="rm__bar">
        <Book />
      </div>
    </HashDialog>
  );
}

function Book() {
  return (
    <div className="rm__book">
      <a className="btn btn--lg rm__btn" href={ROSSO_BOOK.href}>
        {ROSSO_BOOK.label}
      </a>
      <a className="btn btn--lg btn--outline rm__call" href={PHONE.href}>
        Call <span className="rm__num">{PHONE.label}</span>
      </a>
    </div>
  );
}
