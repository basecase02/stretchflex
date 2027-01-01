import "@/styles/intro.css";
import Image from "next/image";
import Link from "next/link";
import { GOOGLE_RATING, INTRO_SESSION, REVIEWS } from "@/content/site";
import { AreaPicker } from "./area-picker";

/**
 * /first-time-visitors/intro-offer: the $45 first Revive Stretch. Built from
 * the client's page (StretchFLEX_Revive_Intro_Page_HTML.zip, December 2026),
 * word for word, in the site's own header, footer, fonts and buttons. Every
 * "Claim" button books the offer (INTRO_SESSION in src/content/site.ts).
 */

const BOOK = INTRO_SESSION.bookHref!;
const CLAIM = "Claim my $45 first stretch";

function Arrow() {
  return <span aria-hidden="true">→</span>;
}

function Photo({ src, alt, sizes, priority }: { src: string; alt: string; sizes: string; priority?: boolean }) {
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} />;
}

export function IntroOffer() {
  return (
    <div className="io">
      {/* ───────── First screen ───────── */}
      <section className="panel io-frame io-frame--first">
        <div className="io-hero">
          <div className="io-pn io-pn--lt io-hero__copy">
            <p className="io-pre">The Revive Stretch</p>
            <h1 className="display io-hero__title">
              Your first stretch, just <span>$45</span>
            </h1>
            <p className="io-hero__lead">
              Thirty minutes, one-on-one. Lie back while your therapist takes you through the stretches you can’t
              reach on your own, right in the heart of Perth CBD.
            </p>
            <div className="io-price">
              <s>Usually $65</s>
              <em>Save $20 on your first visit</em>
            </div>
            <div className="io-ctas">
              <Link className="btn btn--red btn--lg" href={BOOK}>
                {CLAIM} <Arrow />
              </Link>
              <a className="btn btn--caps btn--outline" href="#session">
                What’s included
              </a>
            </div>
            <p className="io-note io-note--free">Free reschedule with 48 hours’ notice.</p>
            <p className="io-note">First visit only. No membership, no lock-in, nothing else to sign up for.</p>
            <ul className="io-dots">
              <li>
                <a href={REVIEWS.writeReview.href} target="_blank" rel="noopener">
                  {GOOGLE_RATING}
                </a>
              </li>
              <li>We match you with your therapist</li>
              <li>Fully clothed, private room</li>
              <li>No experience needed</li>
            </ul>
          </div>
          <div className="io-ph io-hero__photo">
            <Photo src="/images/stretch/studio-hip-stretch.jpg" alt="StretchFLEX therapist guiding a client through an assisted leg stretch" sizes="(min-width: 900px) 66vw, 100vw" priority />
            <div className="io-badge" aria-hidden="true">
              <small>First visit</small>
              <b>$45</b>
              <small>Save $20</small>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── Sound familiar? ───────── */}
      <section className="panel io-frame io-fam">
        <div className="io-pn io-pn--nv">
          <h2 className="display io-h2">
            Sound <span className="hand">familiar?</span>
          </h2>
          <ul className="io-fam__list">
            <li>You stand up after a long meeting and your lower back takes a few steps to catch up.</li>
            <li>You turn to check a blind spot and your whole upper body turns with your neck.</li>
            <li>You train hard, but your hips feel a little tighter every month.</li>
            <li>Your shoulders spend the working day somewhere near your ears.</li>
            <li>You keep promising yourself you’ll stretch tonight. Tonight never comes.</li>
          </ul>
          <p>
            None of it arrives overnight. It builds quietly: every hour at the desk, every session without a cool-down, every evening on the
            couch. And every week you leave it, it takes a little more out of how you move, train and feel by 5pm.
          </p>
        </div>
        <div className="io-ph io-fam__photo">
          <Photo src="/images/intro/tension.jpg" alt="Therapist easing a client into an assisted neck and shoulder stretch" sizes="(min-width: 860px) 42vw, 100vw" />
        </div>
      </section>

      {/* ───────── On your own, or with your therapist ───────── */}
      <section className="panel io-frame io-why">
        <div className="io-pn io-pn--lt">
          <div className="io-why__head">
            <h2 className="display io-h2">Why the lounge-room floor only gets you so far</h2>
            <p className="io-muted">
              Many sessions use PNF: you gently push against your therapist’s resistance for a few seconds, then relax and ease a little further
              into the stretch.
            </p>
            <p className="display io-tag">You breathe. We do the work.</p>
          </div>
          <div className="io-vs">
            <div className="io-vs__no">
              <h3 className="display">On your own</h3>
              <ul>
                <li>You stop the moment it gets uncomfortable.</li>
                <li>You can’t reach the right angles.</li>
                <li>Your body never fully lets go.</li>
              </ul>
            </div>
            <div className="io-vs__yes">
              <h3 className="display">With your therapist</h3>
              <ul>
                <li>You lie back and breathe.</li>
                <li>They move you into positions you can’t reach alone.</li>
                <li>Pressure is adjusted in real time, to your limits.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ───────── Your 30 minutes ───────── */}
      <section className="panel io-frame" id="session">
        <div className="io-pn io-pn--bl on-dark">
          <AreaPicker />
        </div>
      </section>

      {/* ───────── The offer and our promise ───────── */}
      <section className="panel io-frame io-deal" id="offer">
        <div className="io-pn io-pn--lt io-card">
          <p className="io-pre">First-visit offer</p>
          <h2 className="display io-h2">
            One session. <span className="hand">No</span> catch.
          </h2>
          <div className="io-cost">
            <p className="display io-big">$45</p>
            <div>
              <p className="io-was">
                Regular price <s>$65</s>
              </p>
              <span className="io-save">You save $20</span>
            </div>
          </div>
          <ul className="io-ticks">
            <li>30 minutes, one-on-one</li>
            <li>Check-in and a look at how you move</li>
            <li>Assisted stretching built around you</li>
            <li>Take-home stretches</li>
            <li>We match you with your therapist</li>
          </ul>
          <Link className="btn btn--red btn--lg" href={BOOK}>
            {CLAIM} <Arrow />
          </Link>
          <p className="io-note io-note--free">Free reschedule with 48 hours’ notice.</p>
          <p className="io-note">First visit only. One per person. Paid when you book, nothing extra on the day.</p>
        </div>
        <div className="io-pn io-pn--nv">
          <p className="io-pre io-pre--light">Our promise</p>
          <h2 className="display io-h2 io-h2--gap">
            Your first visit, <span className="hand">your</span> way
          </h2>
          {[
            ["You set the pace", "Tell us your limits and we work within them. Pause or stop at any time."],
            [
              "No surprise sales pitch",
              "Want to hear about memberships? Ask and we’ll walk you through them. If not, you leave with your take-home plan and that’s it.",
            ],
            ["One clear price", "$45, paid online when you book. No add-ons, no upsell at the door."],
          ].map(([title, body], i) => (
            <div className="io-promise" key={title}>
              <i>{i + 1}</i>
              <div>
                <b className="display">{title}</b>
                <p>{body}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ───────── Three easy steps ───────── */}
      <section className="panel io-frame">
        <div className="io-pn io-pn--bl on-dark io-flow">
          <p className="io-pre io-pre--light">Your first session</p>
          <h2 className="display io-h2">
            Three <span className="hand">easy</span> steps
          </h2>
          <ol className="io-steps">
            <li>
              <div className="io-c">1</div>
              <h3 className="display">Book in 60 seconds</h3>
              <p>Pick a time and pay $45. We match you with your therapist. Let us know about any injuries when you book.</p>
            </li>
            <li>
              <div className="io-c">2</div>
              <h3 className="display">Get comfortable</h3>
              <p>Wear activewear and bring clean socks (compulsory for hygiene and grip; grip socks are $15 at reception). Arrive 5 minutes early.</p>
            </li>
            <li>
              <div className="io-c">3</div>
              <h3 className="display">Lie back and exhale</h3>
              <p>Thirty minutes later, stand up, roll your shoulders and head back to your day with your take-home stretches.</p>
            </li>
          </ol>
          <Link className="btn btn--caps btn--light" href={BOOK}>
            Book my $45 first stretch
          </Link>
        </div>
      </section>

      {/* ───────── Who it's for ───────── */}
      <section className="panel io-frame">
        <div className="io-who__head">
          <div>
            <p className="io-pre">Who it’s for</p>
            <h2 className="display io-h2">
              Made for people <span className="hand">like</span> you
            </h2>
          </div>
          <div className="io-rating">
            <b className="display">{REVIEWS.rating.toFixed(1)}</b>
            <span>
              <em aria-hidden="true">★★★★★</em>
              <a href={REVIEWS.writeReview.href} target="_blank" rel="noopener">
                {GOOGLE_RATING}
              </a>
            </span>
          </div>
        </div>
        <div className="io-who">
          {[
            [
              "/images/intro/neck.jpg",
              "Therapist guiding a neck stretch",
              "The desk professional",
              "Eight to ten hours a day at a screen. Walk over from the office at lunch, lie down for 30 minutes and you’re back at your desk within the hour.",
            ],
            [
              "/images/intro/perform.jpg",
              "Assisted side-lying hip stretch in the StretchFLEX studio",
              "The lifter or runner",
              "You train four or five days a week and skip the cool-down more often than you’d admit. You want your hips and hamstrings to keep up with your training.",
            ],
            [
              "/images/intro/restore.jpg",
              "Therapist guiding a gentle hip stretch for a relaxed client",
              "The active parent or retiree",
              "Keep up with the kids, keep your golf swing, get up off the floor without thinking about it. Stretching done properly, at a pace that suits you.",
            ],
          ].map(([src, alt, title, body]) => (
            <article key={title}>
              <div className="io-who__photo">
                <Photo src={src} alt={alt} sizes="(min-width: 860px) 30vw, 100vw" />
              </div>
              <div>
                <h3 className="display">{title}</h3>
                <p>{body}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ───────── After your first visit ───────── */}
      <section className="panel io-frame io-seed">
        <div className="io-pn io-pn--lt">
          <p className="io-pre">After your first visit</p>
          <h2 className="display io-h2">
            Results come from <span className="hand">consistency</span>
          </h2>
          <p className="io-seed__p">
            Your first Revive Stretch shows you what it feels like when someone else takes the tension out for you. But the desk hours, the
            training sessions and the long drives don’t stop after one visit.
          </p>
          <p className="io-seed__p">
            Flexibility works like fitness: what you do every week counts for more than what you do once. Regular sessions mean your therapist
            gets to know your body, notices what’s changing and builds on last week instead of starting again.
          </p>
          <p className="display io-seed__tag">No need to decide now. Start with one.</p>
        </div>
        <div className="io-pn io-pn--nv io-lad">
          <Image className="io-lad__card" src="/images/membership/revive-card-front.webp" alt="The Revive Membership card" width={1040} height={656} sizes="240px" />
          <div className="io-row">
            <span>Single Revive Stretch</span>
            <b className="display">$65</b>
          </div>
          <div className="io-row">
            <span>
              5-session pack<small>$295, valid 12 months</small>
            </span>
            <b className="display">$59</b>
          </div>
          <div className="io-row io-row--hi">
            <span>Your first visit</span>
            <b className="display">$45</b>
          </div>
          <div className="io-row io-row--hi io-row--best">
            <span>
              <Link href="/membership#revive">Revive Membership</Link>
              <small>2 sessions a week, $89 a week</small>
            </span>
            <b className="display">$44.50</b>
          </div>
          <p className="io-fine">Price per 30-minute session. AUD incl. GST.</p>
        </div>
      </section>

      {/* ───────── Questions ───────── */}
      <section className="panel io-frame">
        <div className="io-pn io-pn--lt io-faq">
          <div>
            <p className="io-pre">Questions?</p>
            <h2 className="display io-h2">
              Quick <span className="hand">answers</span>
            </h2>
            <p className="io-faq__intro">
              Still unsure? Call <a href="tel:0432569077">0432 569 077</a> or email <a href="mailto:info@stretchflex.au">info@stretchflex.au</a>.
            </p>
          </div>
          <div>
            {[
              [
                "Will it hurt?",
                "No. You should feel a strong, satisfying stretch, never pain. You control the intensity, your therapist checks in throughout, and you can ask them to ease off or stop at any time.",
              ],
              [
                "Am I too inflexible for this?",
                "Feeling tight is the reason most people book. There’s no starting level and no experience needed. Your therapist works with the body you walk in with.",
              ],
              [
                "Will I be pressured into a membership?",
                "No. Your session is about you, not a sales pitch. If you’d like to know about memberships or packs, ask your therapist and they’ll explain the options. If not, enjoy your stretch and head off.",
              ],
              [
                "What should I wear?",
                "Comfortable activewear or anything you can move freely in. Clean socks are compulsory for hygiene and grip. If you forget, StretchFLEX grip socks are $15 at reception.",
              ],
              [
                "Why is it $45 instead of $65?",
                "Because we’d rather you feel assisted stretching than read about it. $45 is our first-visit price, so you can try the Revive Stretch with your own body before deciding anything. After that, single sessions are $65, or less per session with a pack or membership.",
              ],
              [
                "I have an injury or a medical condition. Can I still come?",
                "Let us know when you book. If you’ve had a recent injury, surgery or diagnosis, check with your health professional first. Assisted stretching is not a substitute for medical advice.",
              ],
              [
                "What if I need to reschedule?",
                "Give us at least 48 hours’ notice for a full refund. With 24 to 48 hours’ notice you’ll receive a 50% refund. Cancellations with less than 24 hours’ notice, and missed appointments, are not refunded.",
              ],
            ].map(([q, a], i) => (
              // One answer open at a time, so the questions stay one screen tall.
              <details className="io-q" key={q} name="io-faq" open={i === 0}>
                <summary>{q}</summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ───────── Ready when you are ───────── */}
      <section className="panel io-frame io-fin">
        <div className="io-pn io-pn--nv">
          <p className="io-pre io-pre--coral">Ready when you are</p>
          <h2 className="display io-fin__title">
            Tomorrow you’ll sit for another eight hours. Today, <span className="hand">lie down</span> for thirty minutes.
          </h2>
          <p className="io-fin__p">First-visit sessions are limited each day so our members keep their priority booking times. Lunchtime spots go first.</p>
          <div className="io-ctas">
            <Link className="btn btn--red btn--lg" href={BOOK}>
              {CLAIM} <Arrow />
            </Link>
            <Link className="btn btn--caps btn--light" href="/first-time-visitors">
              First time visitors guide
            </Link>
          </div>
          <p className="io-note io-note--free">Free reschedule with 48 hours’ notice.</p>
          <div className="io-info">
            <span>111 Trinity Arcade, 72 St Georges Terrace, Perth WA 6000</span>
            <span>Mon to Fri 8:30am to 5:30pm · Sat by appointment</span>
          </div>
        </div>
        <div className="io-ph io-fin__photo">
          <Photo src="/images/intro/welcome.jpg" alt="StretchFLEX reception at Trinity Arcade, Perth CBD" sizes="(min-width: 860px) 40vw, 100vw" />
        </div>
      </section>
    </div>
  );
}
