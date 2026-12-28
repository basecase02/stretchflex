"use client";

import Image from "next/image";
import { Fragment, useEffect, useRef, useState } from "react";
import { hand } from "@/components/text";
import { MEMBERSHIP_BAND } from "@/content/site";

const cardOf = (slug: string) => `/images/membership/${slug}-card-front.webp`;

/**
 * The homepage's memberships: a switch between the two collections and the
 * three member cards of the chosen one stacked like cards in a wallet.
 * Phones: a row to choose from (a small picture of each card, its name and
 * weekly price); the chosen card comes to the front and one line says what it
 * gives and saves. Laptops: a plain list of the three, each line linking to
 * its tier on /membership, and resting on a line lifts its card.
 * Both collections are always in the HTML.
 */
export function HomeMembers() {
  const { kicker, title, hand: word, body, cta, columns, collections } = MEMBERSHIP_BAND;
  const [active, setActive] = useState(0);
  const [lifted, setLifted] = useState<string | null>(null);
  /** The chosen tier of each collection; the first until one is picked. */
  const [picked, setPicked] = useState<Record<string, string>>({});
  const section = useRef<HTMLElement>(null);
  /** "wait" until the section is reached, then "play"; empty (just shown) without the page's script. */
  const [motion, setMotion] = useState<"" | "wait" | "play">("");

  useEffect(() => {
    const el = section.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top > window.innerHeight) setMotion("wait");
    const watch = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setMotion("play");
        watch.disconnect();
      },
      { threshold: 0.35 },
    );
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  return (
    <section className="hm-mem" ref={section} data-motion={motion || undefined} aria-labelledby="home-members-title">
      <div className="hm-wrap hm-mem__grid">
        <header className="hm-mem__head">
          <p className="hm-eyebrow">{kicker}</p>
          <h2 className="hm-title" id="home-members-title">
            {hand(title, word)}
          </h2>
          <p className="hm-mem__lead">{body}</p>
        </header>

        <div className="hm-mem__switch" role="group" aria-label="Memberships">
          {collections.map((set, i) => (
            <button type="button" key={set.title} aria-pressed={i === active} onClick={() => setActive(i)}>
              <span>{set.title}</span>
              <small>{set.note}</small>
            </button>
          ))}
        </div>

        {collections.map((set, i) => {
          const chosen = set.tiers.find((tier) => tier.slug === picked[set.title]) ?? set.tiers[0];
          const behind = set.tiers.filter((tier) => tier !== chosen);
          const pick = (slug: string) => setPicked((was) => ({ ...was, [set.title]: slug }));
          return (
            <div className="hm-mem__set" key={set.title} hidden={i !== active}>
              <h3 className="sr-only">{set.title}</h3>
              {/* The chosen card is in front (place 0), the others stand up behind it. A tap on a card chooses it. */}
              <div className="hm-mem__stack" aria-hidden="true">
                {set.tiers.map((tier) => (
                  <div
                    className={`hm-mem__card${lifted === tier.slug ? " is-lifted" : ""}`}
                    data-place={tier === chosen ? 0 : behind.indexOf(tier) + 1}
                    key={tier.slug}
                    onClick={() => pick(tier.slug)}
                    onPointerEnter={() => setLifted(tier.slug)}
                    onPointerLeave={() => setLifted(null)}
                  >
                    <Image src={cardOf(tier.slug)} alt="" width={1040} height={656} sizes="(min-width: 900px) 460px, 90vw" />
                  </div>
                ))}
              </div>

              <div className="hm-mem__choose">
                <div className="hm-mem__pick" role="group" aria-label={set.title}>
                  {set.tiers.map((tier) => (
                    <button type="button" key={tier.slug} aria-pressed={tier === chosen} onClick={() => pick(tier.slug)}>
                      <Image className="hm-mem__mini" src={cardOf(tier.slug)} alt="" width={1040} height={656} sizes="80px" />
                      <span className="hm-mem__name">{tier.name}</span>
                      <span className="hm-mem__price">
                        {tier.price}
                        <small>/week</small>
                      </span>
                    </button>
                  ))}
                </div>
                <p className="hm-mem__detail" key={chosen.slug} aria-live="polite">
                  <small>{columns.get}</small>
                  <strong>
                    {chosen.what[0]}, {chosen.what.slice(1).join(" ")}
                  </strong>
                  <em>Save {chosen.save} a week</em>
                </p>
              </div>

              <div className="hm-mem__list">
                <p className="hm-mem__cols" aria-hidden="true">
                  <span>{columns.get}</span>
                  <span>{columns.pay}</span>
                </p>
                <ul className="hm-mem__tiers">
                  {set.tiers.map((tier) => (
                    <li key={tier.slug}>
                      <a
                        href={`/membership#${tier.slug}`}
                        onPointerEnter={() => setLifted(tier.slug)}
                        onPointerLeave={() => setLifted(null)}
                        onFocus={() => setLifted(tier.slug)}
                        onBlur={() => setLifted(null)}
                      >
                        <Image className="hm-mem__mini" src={cardOf(tier.slug)} alt="" width={1040} height={656} sizes="80px" />
                        <span className="hm-mem__what">
                          <span className="hm-mem__name">{tier.name}</span>
                          <span className="hm-mem__gets">
                            {tier.what.map((line, n) => (
                              <Fragment key={line}>
                                {n > 0 && " "}
                                <span>{line}</span>
                              </Fragment>
                            ))}
                          </span>
                        </span>
                        <span className="hm-mem__price">
                          {tier.price}
                          <small>/week</small>
                          <em>Save {tier.save}</em>
                        </span>
                        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          <path d="M4 10h12M11 5l5 5-5 5" />
                        </svg>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          );
        })}

        <a className="btn hm-btn hm-mem__cta" href={cta.href}>
          {cta.label}
        </a>
      </div>
    </section>
  );
}
