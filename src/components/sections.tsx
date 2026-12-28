import Image from "next/image";
import { GoogleIcon, Stars } from "@/components/icons";
import { ReviewCarousel } from "@/components/review-carousel";
import { hand, rich, SmartLink } from "@/components/text";
import type { Action } from "@/content/blocks";
import { images } from "@/content/images";
import { MAPS_URL, BOOK_URL, CONTACT, CTA_BAND, EMAIL, GOOGLE_RATING, PHONE, REVIEWS } from "@/content/site";
import { OpenStatus } from "@/components/open-status";

/**
 * Sections shared by the homepage and the inner pages, so every page ends the
 * same way: the booking question over the team photo, the Google reviews and
 * the contact panel.
 */

/** The booking band's buttons: one, or one per session on service pages. */
export function CtaButtons({ actions }: { actions: Action[] }) {
  return (
    <div className="cta__actions">
      {actions.map((action) => (
        <SmartLink key={action.label + action.href} className="btn btn--caps btn--light" href={action.href}>
          {action.label}
        </SmartLink>
      ))}
    </div>
  );
}

export function CtaBand({
  title = CTA_BAND.title,
  handWord = CTA_BAND.hand,
  label = CTA_BAND.cta,
  href = BOOK_URL,
  body = [CTA_BAND.body],
  actions,
}: {
  title?: string;
  handWord?: string;
  label?: string;
  href?: string;
  body?: string[];
  /** Several buttons (session choices) instead of the one label/href. */
  actions?: Action[];
}) {
  return (
    <section className="cta panel on-dark">
      <Image className="cta__photo" src={images.team} alt="The StretchFLEX team at reception in Trinity Arcade, Perth CBD" fill sizes="100vw" />
      <div className="cta__inner">
        <p className="display cta__title">{hand(title, handWord)}</p>
        {body.map((text) => (
          <p className="cta__body" key={text.slice(0, 40)}>
            {rich(text)}
          </p>
        ))}
        <CtaButtons actions={actions?.length ? actions : [{ label, href }]} />
      </div>
    </section>
  );
}

export function ReviewsPanel() {
  return (
    <section className="reviews panel on-dark" id="reviews" aria-label={REVIEWS.title}>
      <div className="reviews__grid wrap">
        <div className="reviews__intro">
          <h2 className="kicker reviews__kicker">{REVIEWS.title}</h2>
          <p className="reviews__business caps">
            <GoogleIcon className="reviews__g" />
            {REVIEWS.business}
          </p>
          <p className="display reviews__count">{hand(REVIEWS.countLabel, "reviews")}</p>
          <Stars className="stars stars--lg" />
          <p className="reviews__rating">
            <a href={REVIEWS.writeReview.href} target="_blank" rel="noopener">
              {GOOGLE_RATING}
            </a>
          </p>
          <a
            className="btn btn--caps btn--light"
            href={REVIEWS.writeReview.href}
            target="_blank"
            rel="noopener"
            aria-label={`${REVIEWS.writeReview.label} (opens Google)`}
          >
            {REVIEWS.writeReview.label}
          </a>
        </div>
        <ReviewCarousel reviews={REVIEWS.items} />
      </div>
    </section>
  );
}

export function ContactPanel({ heading = "h2", actions }: { heading?: "h1" | "h2"; actions?: Action[] }) {
  const Heading = heading;
  return (
    <section className="contact panel" id="contact">
      <div className="contact__grid wrap">
        <div className="contact__copy">
          <Heading className="display">{hand(CONTACT.title, "Us")}</Heading>
          <p className="contact__lead">{CONTACT.body}</p>
          <OpenStatus />
          <dl className="contact__facts">
            <div>
              <dt className="caps">Address:</dt>
              <dd>
                <a
                  href={MAPS_URL}
                  target="_blank"
                  rel="noopener"
                >
                  {CONTACT.address}
                </a>
              </dd>
            </div>
            <div>
              <dt className="caps">Phone:</dt>
              <dd>
                <a href={PHONE.href}>{PHONE.label}</a>
              </dd>
            </div>
            <div>
              <dt className="caps">Email:</dt>
              <dd>
                <a href={EMAIL.href}>{EMAIL.label}</a>
              </dd>
            </div>
            <div>
              <dt className="caps">Opening Hours:</dt>
              <dd>
                {CONTACT.hours.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </dd>
            </div>
          </dl>
          {actions?.length ? (
            <div className="contact__actions">
              {actions.map((action) => (
                <SmartLink key={action.label + action.href} className="btn btn--caps" href={action.href}>
                  {action.label}
                </SmartLink>
              ))}
            </div>
          ) : (
            <a className="btn btn--caps" href={BOOK_URL}>
              {CONTACT.cta}
            </a>
          )}
        </div>
        <a
          className="btn btn--caps btn--outline contact__directions"
          href="https://www.google.com/maps/dir/?api=1&destination=StretchFLEX%2C%20111%20Trinity%20Arcade%2C%2072%20St%20Georges%20Terrace%2C%20Perth%20WA%206000"
          target="_blank"
          rel="noopener"
        >
          Get directions ↗
        </a>
        <div className="contact__map">
          <iframe
            src={CONTACT.mapSrc}
            title="StretchFLEX on Google Maps"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            allowFullScreen
          />
        </div>
      </div>
    </section>
  );
}
