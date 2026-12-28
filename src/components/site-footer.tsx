import "@/styles/footer-contact.css";
import Image from "next/image";
import Link from "next/link";
import { ADDRESS, EMAIL, FOOTER, HOURS, MAPS_URL, PHONE, SOCIAL, TAGLINE } from "@/content/site";
import { images } from "@/content/images";
import { FooterReveal } from "./footer-reveal";
import { FacebookIcon, InstagramIcon, LinkedInIcon, YouTubeIcon } from "./icons";

export function SiteFooter() {
  return (
    <>
      {/* The footer opens smoothly when it is reached. */}
      <FooterReveal />
      <footer className="footer panel on-dark">
        <div className="footer__grid">
          <div className="footer__brand">
            <Link href="/" className="footer__logo" aria-label="StretchFLEX home">
              <Image src={images.logoWhite} alt="StretchFLEX" sizes="220px" />
            </Link>
            <p className="footer__blurb">{FOOTER.blurb}</p>
            <p className="footer__tagline display">{TAGLINE}</p>
            <address className="footer__contact fcon">
              <a className="fcon__row fcon__row--wide" href={MAPS_URL} target="_blank" rel="noopener">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
                  <circle cx="12" cy="9.5" r="2.5" />
                </svg>
                <span>{ADDRESS}</span>
              </a>
              <a className="fcon__row" href={PHONE.href}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M6.5 3.5h3l1.5 4-2 1.5a12 12 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z" />
                </svg>
                <span>{PHONE.label}</span>
              </a>
              <a className="fcon__row" href={EMAIL.href}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M3.5 6h17v12.5h-17zM4 6.5l8 6.5 8-6.5" />
                </svg>
                <span>{EMAIL.label}</span>
              </a>
              <div className="fcon__row fcon__row--wide">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="12" r="8.5" />
                  <path d="M12 7.2V12l3.2 2" />
                </svg>
                <span className="fcon__hours">
                  {HOURS.map(([days, time]) => (
                    <span key={days}>
                      <strong>{days}</strong>
                      {time}
                    </span>
                  ))}
                </span>
              </div>
            </address>
            <ul className="footer__social">
              <li>
                <a href={SOCIAL.facebook} target="_blank" rel="noopener" aria-label="Facebook">
                  <FacebookIcon />
                </a>
              </li>
              <li>
                <a href={SOCIAL.instagram} target="_blank" rel="noopener" aria-label="Instagram">
                  <InstagramIcon />
                </a>
              </li>
              <li>
                <a href={SOCIAL.linkedin} target="_blank" rel="noopener" aria-label="LinkedIn">
                  <LinkedInIcon />
                </a>
              </li>
              <li>
                <a href={SOCIAL.youtube} target="_blank" rel="noopener" aria-label="YouTube">
                  <YouTubeIcon />
                </a>
              </li>
            </ul>
          </div>

          {FOOTER.columns.map((column) => (
            <nav className="footer__col" key={column.title} aria-label={column.title}>
              <h6>{column.title}</h6>
              <ul>
                {column.links.map((link) => (
                  <li key={link.href + link.label}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="footer__base">
          <div className="footer__legal">
            <p>{FOOTER.copyright}</p>
            <p className="footer__disclaimer">{FOOTER.disclaimer}</p>
          </div>
          {/* A followed link with the brand as its text (Google treats keyword-stuffed footer links as link schemes). */}
          <a className="footer__credit" href="https://www.basecasetech.com.au" target="_blank" rel="noopener">
            Technology by <strong>Basecase Tech</strong>
          </a>
        </div>
      </footer>
    </>
  );
}
