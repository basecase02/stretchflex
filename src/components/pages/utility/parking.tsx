import Image from "next/image";
import type { ReactNode } from "react";
import { ParkList } from "@/components/pages/utility/park-list";
import { photoFrame } from "@/lib/photo";
import { CAT_TIMETABLES, driveTo, park, PARKS, STATIONS, TO_STUDIO, TRANSIT, walkFrom } from "@/content/parking";

/*
 * /contact-us/parking-and-directions: the sections under the hero. The words
 * are the studio's, as written (src/content/parking.ts); the look is the
 * site's (src/styles/look-parking.css).
 */

const Out = ({ href, className, children }: { href: string; className?: string; children: ReactNode }) => (
  <a className={className} href={href} target="_blank" rel="noopener">
    {children}
  </a>
);

const Title = ({ children }: { children: ReactNode }) => <h2 className="hm-title">{children}</h2>;

/** The studio's pick, for someone in a hurry: three steps and the car park's prices. */
export function ParkingPick() {
  const atrium = park("atrium");
  return (
    <section className="lk lk--sky pk-pick">
      <div className="hm-wrap lk__in">
        <header className="lk-head">
          <Title>
            Short on time? <span className="hand">Park here</span>
          </Title>
        </header>
        <div className="lk-steps__card pk-pick__card">
          <ol className="lk-steps__list">
            <li>
              <h3>Drive to The Atrium</h3>
              <p className="lk-p">168 St Georges Terrace. Enter from King Street.</p>
            </li>
            <li>
              <h3>Walk along St Georges Terrace</h3>
              <p className="lk-p">It is mostly flat and about 450 m to Trinity Arcade at number 72.</p>
            </li>
            <li>
              <h3>Come inside</h3>
              <p className="lk-p">Find us at 111 Trinity Arcade. If you cannot see us, call and we will guide you to the door.</p>
            </li>
          </ol>
          <div className="pk-offer">
            <h3>The Atrium Car Park</h3>
            <dl className="pk-offer__nums">
              <div>
                <dt>1 hour</dt>
                <dd>$7</dd>
              </div>
              <div>
                <dt>2 hours</dt>
                <dd>$11</dd>
              </div>
              <div>
                <dt>Walk</dt>
                <dd>
                  7<small> min</small>
                </dd>
              </div>
            </dl>
            <p>Our pick for value on a weekday visit. Credit card only, height limit 1.95 m, closed on public holidays.</p>
            <div className="pk-offer__go">
              <Out className="btn hm-btn" href={driveTo(atrium.place)}>
                Drive there
              </Out>
              <Out className="btn hm-btn hm-btn--quiet" href={walkFrom(atrium.place)}>
                Walk to us
              </Out>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The simplified street map: each price is a link to its car park below. */
export function ParkingMap() {
  return (
    <section className="lk lk--rose pk-find" id="car-parks">
      <div className="hm-wrap lk__in pk-find__grid">
        <header className="lk-head lk-head--side">
          <Title>
            Find your <span className="hand">car park</span>
          </Title>
          <p className="hm-lead">Six car parks within a 5 to 9 minute walk. Each price on the map is for 2 hours on a weekday. Tap one to see the details.</p>
        </header>
        <div className="pk-map" tabIndex={0} role="group" aria-label="Map of car parks near StretchFLEX">
          <svg viewBox="430 60 900 700" aria-label="Simplified map of car parks and train stations around StretchFLEX">
            <rect className="pk-map__land" x="430" y="60" width="900" height="700" />
            <path className="pk-map__park" d="M430 560 L1330 872 V760 H430Z" />
            <path className="pk-map__water" d="M640 760 Q660 690 740 706 Q850 730 880 760Z" />
            <g fill="none">
              <path className="pk-st" d="M430 48 L1330 372" />
              <path className="pk-st" d="M430 241 L1330 565" />
              <path className="pk-st pk-st--main" d="M430 386 L1330 697" />
              <path className="pk-st" d="M430 532 L1000 732" />
              <path className="pk-st" d="M816 77 L590 780" />
              <path className="pk-st" d="M505 250 L462 397" />
              <path className="pk-st" d="M757 499 L716 632" />
              <path className="pk-st" d="M1030 262 L895 690" />
              <path className="pk-st" d="M1290 250 L1185 612" />
              <path className="pk-map__walk" d="M498 372 L487 406 L806 516 L820 474" />
            </g>
            <g className="pk-map__street">
              <text transform="translate(905 566) rotate(19)">St Georges Terrace</text>
              <text transform="translate(1010 456) rotate(20)">Hay Street</text>
              <text transform="translate(960 246) rotate(20)">Murray Street</text>
              <text transform="translate(688 448) rotate(-72)">William St</text>
              <text transform="translate(962 438) rotate(-72)">Barrack St</text>
            </g>
            <g>
              <circle className="pk-map__stop" cx="812" cy="128" r="15" />
              <text className="pk-map__t" x="812" y="135">
                T
              </text>
              <text className="pk-map__name" x="925" y="134">
                Perth Underground
              </text>
              <circle className="pk-map__stop" cx="550" cy="712" r="15" />
              <text className="pk-map__t" x="550" y="719">
                T
              </text>
              <text className="pk-map__name" x="550" y="748">
                Elizabeth Quay
              </text>
            </g>
            {PARKS.map((p) => (
              <a href={`#${p.id}`} className={`pk-pin${p.pin.best ? " pk-pin--best" : ""}`} aria-label={`${p.name}, ${p.two} for 2 hours`} key={p.id}>
                <rect x={p.pin.at[0]} y={p.pin.at[1]} width="74" height="40" rx="20" />
                <text className="pk-pin__price" x={p.pin.at[0] + 37} y={p.pin.at[1] + 28}>
                  {p.two}
                </text>
                <text className="pk-map__name" x={p.pin.label[0]} y={p.pin.label[1]}>
                  {p.name}
                </text>
              </a>
            ))}
            <g>
              <circle className="pk-map__us" cx="820" cy="466" r="13" />
              <rect className="pk-map__flag" x="748" y="398" width="146" height="42" rx="21" />
              <path className="pk-map__flag" d="M810 438 L820 452 L830 438Z" />
              <text className="pk-map__brand" x="821" y="427">
                STRETCHFLEX
              </text>
            </g>
          </svg>
        </div>
        <p className="pk-note pk-find__note">
          <span className="pk-swipe">Swipe the map to see more. </span>Simplified map, not to exact scale. T marks a train station. The dotted line is the walk from The Atrium.
        </p>
      </div>
    </section>
  );
}

/** Every car park, with "Show first". */
export function ParkingList() {
  return (
    <section className="lk lk--rose pk-list" aria-label="Car parks">
      <div className="hm-wrap lk__in">
        <ParkList />
      </div>
    </section>
  );
}

/** The Saturday rates, and when the prices were checked. */
export function ParkingSaturday() {
  return (
    <section className="lk lk--rose pk-weekend">
      <div className="hm-wrap lk__in">
        <div className="pk-sat">
          <div>
            <h3>Coming on a Saturday?</h3>
            <p>
              Your first 2 hours at Pier Street are free on weekends and public holidays. The Atrium is $5 for up to 1 hour or $8 for up to 2 hours on Saturdays. Saturday sessions are by
              appointment.
            </p>
          </div>
          <Out className="btn hm-btn" href={driveTo(park("pier").place)}>
            Drive to Pier Street
          </Out>
        </div>
        <p className="pk-note">Weekday drive-up rates, checked 1 January 2027. Car park operators can change prices and hours at any time, so please check the sign as you enter.</p>
      </div>
    </section>
  );
}

const ICON = { viewBox: "0 0 24 24", "aria-hidden": true } as const;

/** Train, bus, taxi. */
export function ParkingWays() {
  return (
    <section className="lk pk-ways">
      <div className="hm-wrap lk__in">
        <header className="lk-head">
          <Title>
            Prefer <span className="hand">not</span> to drive?
          </Title>
        </header>
        <div className="pk-ways__grid">
          <div className="pk-way">
            <svg {...ICON}>
              <rect x="5" y="3" width="14" height="14" rx="3" />
              <path d="M5 11h14M9 14h.01M15 14h.01M8 17l-2 4M16 17l2 4" />
            </svg>
            <h3>By train</h3>
            <p>Perth Underground is about a 5 minute walk, through the Hay Street Mall. Elizabeth Quay is about a 7 minute walk.</p>
            <div className="pk-way__links">
              <Out href={walkFrom(STATIONS.underground)}>Walk from Perth Underground</Out>
              <Out href={walkFrom(STATIONS.quay)}>Walk from Elizabeth Quay</Out>
            </div>
          </div>
          <div className="pk-way">
            <svg {...ICON}>
              <rect x="4" y="4" width="16" height="14" rx="3" />
              <path d="M4 12h16M8 18v2M16 18v2M8 15h.01M16 15h.01" />
            </svg>
            <h3>By bus</h3>
            <p>Perth’s CAT buses are free. The Red CAT stops at Perth Underground Station, and the Blue CAT stops at Elizabeth Quay Bus Station.</p>
            <div className="pk-way__links">
              <Out href={TRANSIT}>Plan your trip</Out>
              <Out href={CAT_TIMETABLES}>CAT bus timetables</Out>
            </div>
          </div>
          <div className="pk-way">
            <svg {...ICON}>
              <path d="M5 11l2-5h10l2 5M4 11h16v6H4zM7 17v2M17 17v2M7.5 14h.01M16.5 14h.01" />
            </svg>
            <h3>Taxi or drop-off</h3>
            <p>Set your destination to 72 St Georges Terrace, Perth. Trinity Arcade is at that address, so this is the shortest walk of all.</p>
            <div className="pk-way__links">
              <Out href={TO_STUDIO}>Open our address in Maps</Out>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Easier access: three ticked lines. */
export function ParkingAccess() {
  return (
    <section className="lk lk--rose pk-access">
      <div className="hm-wrap lk__in">
        <header className="lk-head">
          <Title>
            Need easier <span className="hand">access?</span>
          </Title>
        </header>
        <ul className="pk-ticks">
          <li>Being dropped off at 72 St Georges Terrace is usually the simplest choice.</li>
          <li>Please avoid Council House Car Park if stairs are difficult, as its street access is by stairs only.</li>
          <li>
            Call us on <a href="tel:+61432569077">0432 569 077</a> before your visit and we will help you choose the easiest way in.
          </li>
        </ul>
      </div>
    </section>
  );
}

const RECEPTION = { src: "/images/intro/welcome.jpg", alt: "StretchFLEX reception at Trinity Arcade, Perth CBD" };

/** How to find the door, beside a photo of the reception you walk into. */
export function ParkingDoor() {
  return (
    <section className="lk lk--sky pk-door">
      <div className="hm-wrap lk__in pk-door__grid">
        <header className="lk-head lk-head--side">
          <Title>
            Finding <span className="hand">our door</span>
          </Title>
        </header>
        <figure className="pk-door__pic" {...photoFrame(RECEPTION)}>
          <Image src={RECEPTION.src} alt={RECEPTION.alt} fill sizes="(min-width: 900px) 52vw, 100vw" />
        </figure>
        <ul className="pk-ticks">
          <li>Trinity Arcade runs between St Georges Terrace and the Hay Street Mall, so you can walk in from either side.</li>
          <li>Look for 111 Trinity Arcade.</li>
          <li>Allow an extra 15 minutes to park and walk, so you arrive with time to settle in.</li>
        </ul>
      </div>
    </section>
  );
}
