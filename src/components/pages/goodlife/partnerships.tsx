import "@/styles/partnerships.css";
import "@/styles/fit-lines.css";
import type { CSSProperties } from "react";
import { fitStyle } from "@/content/goodlife";
import Image from "next/image";
import { CircleArrow } from "@/components/circle-link";
import { images } from "@/content/images";
import { PARTNERSHIPS } from "@/content/partnerships";
import { RossoModal } from "@/components/pages/rosso/rosso-modal";

/**
 * /partnerships: a one-line heading, then every partnership as one wide card:
 * a studio photo, both logos in their own colours, one line, what members
 * get. The whole card opens that partnership: its own page, or Rosso's pop-up
 * on this one.
 */
export function PartnershipList() {
  return (
    <section className="blk blk--rose panel partners" id="partnerships">
      <div className="wrap">
        <header className="partners__head">
          <h1 className="display partners__title">Partnerships</h1>
          <p className="partners__line">
            <span>The businesses we work alongside, in Perth and beyond,</span> <span>and what their members and ours get from it.</span>
          </p>
        </header>

        <ul className="partners__list">
          {PARTNERSHIPS.map((partner) => (
            <li key={partner.slug}>
              <article className="pcard">
                <figure className="pcard__pic">
                  <Image src={partner.photo.src} alt={partner.photo.alt} fill sizes="(min-width: 900px) 40vw, 100vw" priority style={{ objectPosition: partner.photo.position }} />
                </figure>
                <div className="pcard__body">
                  {/* Both logos as their owners draw them: Goodlife's black and blue, Sense's cream (on navy), Rosso's white (on red), ours blue and red. */}
                  <p className="pcard__logos">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className={partner.logo.label ? `pcard__logo pcard__logo--label pcard__logo--${partner.logo.label}` : "pcard__logo"} src={partner.logo.src} alt={partner.name} width={partner.logo.width} height={partner.logo.height} />
                    {/* The cross stays with our logo, so on a phone the second row reads "× StretchFLEX". */}
                    <span className="pcard__pair">
                      <span className="pcard__x" aria-hidden="true">
                        ×
                      </span>
                      <Image className="pcard__logo pcard__logo--ours" src={images.logo} alt="StretchFLEX" sizes="200px" />
                    </span>
                  </p>
                  <h2 className="display pcard__title">
                    <a href={partner.href.replace(/^\/partnerships(?=#)/, "")} aria-haspopup={partner.href.includes("#") ? "dialog" : undefined}>
                      {partner.title}
                    </a>
                  </h2>
                  <p className="pcard__summary">{partner.fit ? <span className="fit-lines" style={fitStyle(partner.fit)}>{partner.summary}</span> : partner.summary}</p>
                  <ul className="pcard__perks" style={{ "--perks": partner.perks.length } as CSSProperties}>
                    {partner.perks.map((perk) => (
                      <li key={perk.on}>
                        <strong>{perk.amount}</strong>
                        {perk.href ? (
                          <a className="pcard__perk" href={perk.href}>
                            {perk.on}
                            <CircleArrow />
                          </a>
                        ) : (
                          <span>{perk.on}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                  <span className="btn btn--lg btn--red pcard__go" aria-hidden="true">
                    View partnership
                  </span>
                </div>
              </article>
            </li>
          ))}
        </ul>
      </div>

      <RossoModal />
    </section>
  );
}
