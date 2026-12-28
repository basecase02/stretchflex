/**
 * Site-wide content: contact details, navigation, sessions and the homepage.
 * Copy follows the client's content document (StretchFLEX Website Content,
 * 14 November 2026). Edit copy, prices and links here; components only
 * handle presentation.
 */

export const SITE_URL = "https://stretchflex.au";

/**
 * Booking happens on the site: /book-your-session embeds the Acuity scheduler.
 * Every general "Book" button goes there; each session's button adds
 * ?session=<id> so the scheduler opens straight on that session.
 */
export const BOOK_URL = "/book-your-session";

/** Where clients see, change or cancel their bookings (src/components/my-bookings.tsx), and what links to it say. */
export const TRACK_URL = "/my-bookings";
export const TRACK_LABEL = "Track your appointment";

/**
 * The Acuity scheduling page that /book-your-session embeds.
 *
 * Who stretches whom (client's request, December 2026): Biljana takes women,
 * Ray takes everyone else. Since 14 December 2026 the booking page shows both
 * therapists' times together and Acuity books whichever is free. The gender
 * question is the last one after payment, for stretch sessions only, and the
 * answer moves the booking to the right therapist (assignTherapist in
 * api/gift/answers.ts). It is worded as the Australian Bureau of Statistics
 * does (2020 Standard): "How do you describe your gender?" Man or male /
 * Woman or female / Non-binary / I use a different term / Prefer not to
 * answer. Red light and De-Compression (no stretching) stay on the
 * "StretchFLEX Perth" calendar.
 */
export const ACUITY_URL = "https://app.acuityscheduling.com/schedule.php?owner=40885174";

/** A session's booking link: the booking page, opened on that session. */
const book = (id: string) => `${BOOK_URL}?session=${id}`;

export const PHONE = { label: "0432 569 077", href: "tel:0432569077" };
export const EMAIL = { label: "info@stretchflex.au", href: "mailto:info@stretchflex.au" };

export const ADDRESS = "111 Trinity Arcade, 72 St Georges Terrace, Perth WA 6000";

/** The studio on Google Maps (the address links in the footer and the contact block). */
export const MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`StretchFLEX, ${ADDRESS}`)}`;

/** Opening hours, as [days, hours]. */
export const HOURS: [string, string][] = [
  ["Monday to Friday", "8:30 am to 5:30 pm"],
  ["Saturday", "By appointment"],
  ["Sunday", "Closed"],
];

export const TAGLINE = "Move better. Recover better. Live better.";

export const COMPANY = {
  name: "Wellbeing Beyond Wellness Pty Ltd",
  abn: "42 687 612 611",
};

export const SOCIAL = {
  facebook: "https://www.facebook.com/profile.php?id=61583797823853",
  instagram: "https://www.instagram.com/stretchflexperth/",
  linkedin: "https://www.linkedin.com/company/stretchflexperth/",
  /** The channel with our client stories. (@StretchFLEXPerth holds the red light expert videos.) */
  youtube: "https://www.youtube.com/@StretchFLEXAU",
};

/**
 * The LED panels' registration, in the wording the TGA accepts (Developer
 * Brief, 9 December 2026). Word for word: no rewording without Ray's approval.
 */
export const ARTG_STATEMENT =
  "Our LED panels are entered in the Australian Register of Therapeutic Goods as a Class IIa medical device (ARTG 452667), a red and infrared light phototherapy unit intended to relieve skin surface pain and muscle pain in adults. Always follow the directions for use.";

/* ───────────────────────── Navigation ───────────────────────── */

export type NavLink = { label: string; href: string };
export type NavGroup = { label: string; links: NavLink[] };
export type NavItem = NavLink & { children?: NavLink[]; groups?: NavGroup[] };

export const NAV: NavItem[] = [
  {
    label: "Sessions",
    href: "/our-packages",
    children: [
      { label: "The Revive Stretch", href: "/our-packages/the-revive-stretch-session" },
      { label: "Prime Mobility Stretch", href: "/our-packages/the-prime-mobility-stretch-session" },
      { label: "The Ultimate Stretch", href: "/our-packages/the-ultimate-stretch" },
      { label: "Photobiotic Assisted Stretching™", href: "/our-packages/photobiotic-assisted-stretching" },
      { label: "De-Compression Recovery Stack", href: "/our-packages/de-compression-recovery-stack" },
      { label: "LED Red Light Therapy", href: "/our-packages/red-light-therapy-perth" },
      { label: "View all sessions", href: "/our-packages" },
    ],
  },
  {
    label: "First Time Visitors",
    href: "/first-time-visitors",
    children: [
      { label: "Your first session", href: "/first-time-visitors" },
      { label: "$45 Intro Offer", href: "/first-time-visitors/intro-offer" },
    ],
  },
  {
    label: "Memberships",
    href: "/membership",
    children: [
      { label: "StretchFLEX Memberships", href: "/membership" },
      { label: "Inner Circle", href: "/inner-circle" },
      { label: "Gift Certificates", href: "/gift-certificates" },
    ],
  },
  {
    label: "Partnerships",
    href: "/partnerships",
    children: [
      { label: "Goodlife", href: "/partnerships/goodlife" },
      { label: "Sense Dhara Dhevi", href: "/partnerships/sense-dhara-dhevi" },
    ],
  },
  {
    label: "About",
    href: "/about",
    children: [
      { label: "About StretchFLEX", href: "/about" },
      { label: "Biljana Mancini", href: "/biljana-mancini" },
      { label: "Ray Mancini", href: "/ray-mancini" },
    ],
  },
  { label: "FAQs", href: "/faqs" },
  { label: "Blog", href: "/blog" },
  { label: "Contact", href: "/contact-us" },
];

/** The header's booking button. */
export const BOOK_LABEL = "Book now";

/* ───────────────────────── Hero ───────────────────────── */

export const HERO = {
  /** The page's H1 (Developer Brief, 9 December 2026). */
  kicker: "One-on-One Assisted Stretching & Recovery in Perth CBD",
  lines: ["Move better.", "Recover better.", "Live better."],
  body: "One-on-one assisted stretching and recovery, right in the heart of Perth CBD. Walk in tight. Walk out moving freely.",
  cta: { label: "Book your session", href: BOOK_URL },
  secondary: { label: "Explore sessions", href: "/our-packages" },
  trust: ["One-on-one, private sessions", "We match you with your therapist", "Trinity Arcade, Perth CBD", "No experience needed"],
};

/* ───────────────────────── Your comfort ───────────────────────── */

/** Private, one-on-one sessions with the therapist each client is matched with. */
export const COMFORT = {
  kicker: "Your comfort comes first",
  lines: [
    { lead: "Private,", hand: "one-on-one" },
    { lead: "We match you with", hand: "your therapist" },
  ],
  body: "Every session is private and one-on-one, and we match you with your therapist.",
};

/* ───────────────────────── Stretch & Recovery ───────────────────────── */

export type Session = {
  id: string;
  name: string;
  /** The word on its booking button, e.g. "Revive" → "Book Revive · 30 min · $65". */
  short?: string;
  price: number;
  duration: string;
  /** Who it's ideal for: the line under the price. */
  lead: string;
  /** Checklist on the session cards. */
  points?: string[];
  /** Paragraph instead of a checklist (Photobiotic sessions). */
  body?: string;
  learnHref: string;
  /** Shown with the session while it is being booked, e.g. "For adults (18+)". */
  bookNote?: string;
  /** Without one, the card shows only "Learn More". */
  bookHref?: string;
  /** The session's appointment type in Acuity (Appointment Types → Edit, the number in the URL). */
  acuityId?: number;
  /** Price as written on a page; defaults to "$" + price. */
  priceLabel?: string;
  /** Sticker text; defaults to duration. */
  durationLabel?: string;
};

export const SESSIONS_TITLE = "Choose your session";

export const SESSIONS: Session[] = [
  {
    id: "revive-stretch",
    name: "The Revive Stretch",
    short: "Revive",
    price: 65,
    duration: "30 minutes",
    lead: "A quick reset of your tightest areas",
    points: ["Release tension", "Move more freely", "Stand taller", "Switch off"],
    learnHref: "/our-packages/the-revive-stretch-session",
    bookHref: book("revive-stretch"),
    acuityId: 100593536,
  },
  {
    id: "prime-mobility-stretch",
    name: "Prime Mobility Stretch",
    short: "Prime",
    price: 95,
    duration: "45 minutes",
    lead: "Working through several areas in one visit",
    points: ["Greater range of motion", "Release deep tension", "Move with more control", "Recover between sessions"],
    learnHref: "/our-packages/the-prime-mobility-stretch-session",
    bookHref: book("prime-mobility-stretch"),
    acuityId: 100598223,
  },
  {
    id: "ultimate-stretch",
    name: "The Ultimate Stretch",
    short: "Ultimate",
    price: 120,
    duration: "60 minutes",
    lead: "A complete, full-body session",
    points: ["Full-body flexibility", "Release long-held tension", "Feel taller and more balanced", "A full hour to switch off"],
    learnHref: "/our-packages/the-ultimate-stretch",
    bookHref: book("ultimate-stretch"),
    acuityId: 100598234,
  },
  {
    id: "photobiotic-44",
    name: "The Rapid Reset",
    price: 120,
    duration: "44 minutes",
    lead: "A 30-minute stretch with 14 minutes of light",
    body: "A focused session for busy professionals who want maximum effect in under an hour.",
    learnHref: "/our-packages/photobiotic-assisted-stretching",
    bookHref: book("photobiotic-44"),
    acuityId: 100598276,
  },
  {
    id: "photobiotic-59",
    name: "The Performance Protocol",
    price: 145,
    duration: "59 minutes",
    lead: "A 45-minute stretch with 14 minutes of light",
    body: "Our most popular choice: time to work through several areas, with light before and after.",
    learnHref: "/our-packages/photobiotic-assisted-stretching",
    bookHref: book("photobiotic-59"),
    acuityId: 100598282,
  },
  {
    id: "photobiotic-74",
    name: "The Architectural Overhaul",
    price: 165,
    duration: "74 minutes",
    lead: "A 60-minute stretch with 14 minutes of light",
    body: "The complete experience: a full-body stretch with light on both sides.",
    learnHref: "/our-packages/photobiotic-assisted-stretching",
    bookHref: book("photobiotic-74"),
    acuityId: 100598286,
  },
  {
    id: "de-compression-recovery-stack",
    name: "De-Compression Recovery Stack",
    price: 120,
    duration: "20 minutes",
    lead: "Compression, vagus nerve stimulation and guided mindfulness",
    points: ["Pneumatic compression", "Vagus nerve stimulation", "Guided mindfulness"],
    learnHref: "/our-packages/de-compression-recovery-stack",
    bookHref: book("de-compression-recovery-stack"),
    acuityId: 100598302,
  },
  {
    id: "led-red-light-therapy",
    name: "LED Red Light Therapy",
    price: 49,
    duration: "14 minutes",
    lead: "A standalone light session",
    points: ["Nine wavelength bands", "432 dual-chip LEDs", "Twin panels, front and back"],
    learnHref: "/our-packages/red-light-therapy-perth",
    bookHref: book("led-red-light-therapy"),
    acuityId: 100598308,
    bookNote: "For adults (18+)",
  },
];

/** The intro offer's page (listed under First Time Visitors). */
export const INTRO_OFFER_URL = "/first-time-visitors/intro-offer";

/** The Inner Circle, the loyalty program every membership includes (src/content/inner-circle.ts). */
export const CIRCLE_PATH = "/inner-circle";

/**
 * The first-visit offer: The Revive Stretch for $45 instead of $65. Kept out
 * of SESSIONS so it never shows among the regular sessions (homepage,
 * session finder, gift certificates); only its own page books it.
 *
 * acuityId: the private Acuity type "First Visit: The Revive Stretch ($45)",
 * 30 minutes at A$45, same calendar and intake form as The Revive Stretch.
 * Private means it is not listed in Acuity's own scheduler; only this link
 * books it.
 */
export const INTRO_SESSION: Session = {
  id: "revive-intro",
  name: "The Revive Stretch: first visit",
  short: "first stretch",
  price: 45,
  duration: "30 minutes",
  lead: "Your first 30-minute, one-on-one assisted stretch",
  learnHref: INTRO_OFFER_URL,
  bookHref: book("revive-intro"),
  acuityId: 101324648,
};

/** The text of a link to a session's own page: says where it goes, not "Learn more". */
export const learnLabel = ({ id, name }: Pick<Session, "id" | "name">) =>
  id === "led-red-light-therapy" ? "LED red light therapy in Perth CBD" : `Explore ${name}`;

/** Every session that can be booked on the site: the regular sessions and the first-visit offer. */
export const BOOKABLE: Session[] = [...SESSIONS, INTRO_SESSION];

/**
 * The sessions shown in the tabbed carousel. The tab shows the range of
 * session lengths; the title names the kind of session.
 */
export const SESSION_GROUPS = [
  {
    id: "stretch",
    tab: "30 – 60 minutes",
    title: "Assisted Stretching",
    sessionIds: ["revive-stretch", "prime-mobility-stretch", "ultimate-stretch"],
  },
  {
    id: "photobiotic",
    tab: "44 – 74 minutes",
    title: "Photobiotic Assisted Stretching™",
    sessionIds: ["photobiotic-44", "photobiotic-59", "photobiotic-74"],
  },
  {
    id: "recovery",
    tab: "14 – 20 minutes",
    title: "Recovery",
    sessionIds: ["de-compression-recovery-stack", "led-red-light-therapy"],
  },
] as const;

/* ───────────────────────── Intro ───────────────────────── */

export const INTRO = {
  title: "The stretch you can’t give yourself",
  hand: "can’t",
  paragraphs: [
    "Hours at a desk, hard training and everyday stress all build up in your body. Stretching on your own rarely goes deep enough, and it is usually the first thing to go when life gets busy.",
    "At StretchFLEX, a qualified therapist does the work for you. You relax while your therapist guides each muscle group through stretches you can’t reach on your own, adjusting in real time so it always feels safe. The result is a body that feels looser, lighter and easier to move.",
  ],
  cta: { label: "Explore sessions", href: "/our-packages" },
};

/* ───────────────────────── Booking band ───────────────────────── */

export const CTA_BAND = {
  title: "You don’t need to be flexible. Just ready.",
  hand: "ready",
  body: "Book your first session today, or call us on [0432 569 077](tel:0432569077).",
  cta: "Book your session",
};

/* ───────────────────────── Why clients choose StretchFLEX ───────────────────────── */

export type BenefitIcon = "range" | "release" | "posture" | "performance" | "shield" | "calm" | "pin";

export const BENEFITS = {
  kicker: "",
  title: "Why Perth clients choose StretchFLEX",
  hand: "choose",
  items: [
    {
      icon: "calm",
      title: "Your comfort comes first",
      body: "Every session is private and one-on-one, and we match you with your therapist.",
    },
    {
      icon: "range",
      title: "Personalised every time",
      body: "Each session starts with a check-in, so your therapist works on what your body needs that day.",
    },
    {
      icon: "shield",
      title: "Expert guidance",
      body: "Our team is led by co-founder Biljana Mancini.",
    },
    {
      icon: "performance",
      title: "Advanced recovery technology",
      body: "Professional-grade photobiomodulation, pneumatic compression and vagus nerve stimulation, all under one roof.",
    },
    {
      icon: "pin",
      title: "Right in the CBD",
      body: "Inside Trinity Arcade on St Georges Terrace, with sessions that fit around work, training or lunch.",
    },
  ] satisfies { icon: BenefitIcon; title: string; body: string }[],
};

/* ───────────────────────── Your first session ───────────────────────── */

export const FIRST_SESSION = {
  kicker: "Your first session",
  title: "Step by step",
  hand: "by",
  steps: [
    { title: "Check in", body: "A relaxed chat about your goals, tight spots and any past injuries." },
    { title: "Get comfortable", body: "You stay fully clothed on a padded table. You can pause or adjust at any time." },
    { title: "Relax and stretch", body: "Your therapist guides you through targeted stretches, adjusting the pressure as you go." },
    { title: "Leave with a plan", body: "Simple stretches to keep the benefits going between visits." },
  ],
  cta: { label: "Read the first time visitors guide", href: "/first-time-visitors" },
};

/* ───────────────────────── Membership band ───────────────────────── */

export const MEMBERSHIP_BAND = {
  kicker: "Make it part of your week",
  title: "Results come from consistency",
  hand: "consistency",
  body: "Our memberships include two sessions every week from $89, with savings of up to $120 a week.",
  cta: { label: "Explore memberships", href: "/membership" },
  /** Over the two columns of the list. */
  columns: { get: "Every week you get", pay: "You pay" },
  /** The six member cards, each linking to its tier on the Membership page, where the times and savings are from. */
  collections: [
    {
      title: "Assisted Stretching",
      note: "Stretching only",
      tiers: [
        { slug: "revive", name: "Revive", price: "$89", what: ["2 stretches", "30 min each"], save: "$41" },
        { slug: "prime", name: "Prime", price: "$139", what: ["2 stretches", "45 min each"], save: "$51" },
        { slug: "ultimate", name: "Ultimate", price: "$180", what: ["2 stretches", "60 min each"], save: "$60" },
      ],
    },
    {
      title: "Performance & Recovery",
      note: "Stretching, light and recovery",
      tiers: [
        { slug: "bronze", name: "Bronze", price: "$250", what: ["2 stretches", "44 min each", "+ 1 recovery"], save: "$110" },
        { slug: "silver", name: "Silver", price: "$295", what: ["2 stretches", "59 min each", "+ 1 recovery"], save: "$115" },
        { slug: "gold", name: "Gold", price: "$330", what: ["2 stretches", "74 min each", "+ 1 recovery"], save: "$120" },
      ],
    },
  ],
};

/* ───────────────────────── Quick answers ───────────────────────── */

export const QUICK_FAQS = {
  kicker: "Questions?",
  title: "Quick answers",
  hand: "Quick",
  items: [
    { q: "Do I need to be flexible?", a: "No. Sessions suit every body and every fitness level." },
    { q: "What should I wear?", a: "Comfortable activewear and a clean, unworn pair of socks (compulsory for hygiene and grip)." },
    { q: "Will it hurt?", a: "You will feel a stretch, but it should never be painful. Your therapist works within your comfort level." },
    { q: "How often should I come?", a: "Many clients come once or twice a week to maintain their results." },
  ],
  cta: { label: "See all FAQs", href: "/faqs" },
};

/* ───────────────────────── Google reviews ───────────────────────── */

/**
 * Google reviews, word for word, only ones live on the Google profile. Ray's
 * changes, December 2026: Angie L, Gina Rakovich and Linda Tischhauser in;
 * Michelle Evans, Ben Kosterich and Rastko Stojanvic out.
 */
export const REVIEWS = {
  title: "What our clients say",
  business: "StretchFLEX",
  rating: 5,
  /** The number of reviews on the Google profile; null leaves it off the site. */
  count: null as number | null,
  countLabel: "Google reviews",
  writeReview: {
    label: "Read our Google reviews",
    href: "https://search.google.com/local/reviews?placeid=ChIJeVqjE9GlMioRGoEGr-Y4_WI",
  },
  items: [
    {
      id: "renu",
      name: "Renu Mathews",
      avatar: "/images/reviews/renu-mathews.png",
      text: "I have had assisted stretch sessions with Biljana for the past couple of months. I feel taller and more flexible after each session. My posture has improved and I feel stretching weekly like this has improved my overall health. Biljana is a knowledgeable professional and always checks in to make sure I’m comfortable with each stretch. I highly recommend.",
    },
    {
      id: "angie",
      name: "Angie L",
      avatar: "/images/reviews/angie-l.png",
      text: "I'm not sure where to start. What has become a wellness journey for me - from regular chiro to regular massage, a stint with Pilates - assisted stretch has redefined my routine and is what works for me. My work lifestyle doesn't allow for a lot of physical activity, particularly when I'm travelling regularly by plane or spending hours driving to regional areas. As a result, tight muscles and restricted movement had become something I almost accepted as trying to treat myself by stretching at home. But, gosh, how good it feels to have someone to assist to stretch my glutes, hamstrings, hip rotation, hip flexors (new to me!) makes even walking feel different. I usually take a stretch band with my on my work-related travels and although every little bit helps, there is nothing like the relief and results of having assisted stretch. I believe in this so much that i tell anyone who cares to listen. What makes me want to continue is not only the difference i feel in my body, but that i am supported by someone so professional, generous and caring. Her name is Biljana. Thank you, StretchFlex and my sincerest thank you to Biljana.",
    },
    {
      id: "gina",
      name: "Gina Rakovich",
      avatar: "/images/reviews/gina-rakovich.png",
      text: "Biljana was exceptional and very thorough during my session. I cannot recommend StretchFlex highly enough!",
    },
    {
      // From a longer review: only the parts without health or device claims
      // (conditions, pain, sleep, red light), which the TGA rules keep out of
      // advertising. Each "[...]" is a cut; the rest is word for word.
      id: "linda",
      name: "Linda Tischhauser",
      avatar: "/images/reviews/linda-tischhauser.png",
      text: "I have been attending StretchFlex for approximately four months, and the difference Biljana and her team have made to my mobility, flexibility and overall wellbeing has been remarkable. [...] What particularly impresses me about Biljana is how attuned she is to my body’s movements. She instinctively identifies areas of tension and restriction, often before I am even aware of them, and adapts each session accordingly. Her knowledge, attentiveness and genuine commitment to improving her clients’ wellbeing are evident in everything she does. [...] I cannot recommend Biljana and StretchFlex highly enough.",
    },
  ],
};



/**
 * The Google rating, linked to the profile wherever it shows: "5.0 from 23
 * Google reviews". `count` is the live number on the StretchFLEX Google
 * profile; until it is filled in, the line leaves the number out.
 */
export const GOOGLE_RATING = [
  REVIEWS.rating.toFixed(1),
  REVIEWS.count ? `from ${REVIEWS.count} Google reviews` : "on Google",
].join(" ");
export const GOOGLE_RATING_LINK = `[${GOOGLE_RATING}](${REVIEWS.writeReview.href})`;

/* ───────────────────────── Contact ───────────────────────── */

export const CONTACT = {
  title: "Contact Us",
  body: "Have a question, or not sure which session to book? We would love to hear from you.",
  address: ADDRESS,
  directions:
    "Trinity Arcade runs between St Georges Terrace and Hay Street Mall, a short walk from Perth Underground and Elizabeth Quay stations.",
  hours: HOURS.map(([days, time]) => `${days}: ${time}`),
  cta: "Book your session",
  mapSrc:
    "https://maps.google.com/maps?q=StretchFlex%2C%20111%20Trinity%20Arcade%2C%2072%20St%20Georges%20Terrace%2C%20Perth%20WA%206000&t=m&z=16&output=embed&iwloc=near",
};

/* ───────────────────────── Footer ───────────────────────── */

export const FOOTER = {
  blurb: "One-on-one assisted stretching and recovery in the heart of Perth CBD.",
  hours: "Monday to Friday 8:30 am to 5:30 pm · Saturday by appointment · Sunday closed",
  columns: [
    {
      title: "Sessions",
      links: [
        { label: "The Revive Stretch", href: "/our-packages/the-revive-stretch-session" },
        { label: "Prime Mobility Stretch", href: "/our-packages/the-prime-mobility-stretch-session" },
        { label: "The Ultimate Stretch", href: "/our-packages/the-ultimate-stretch" },
        { label: "Photobiotic Assisted Stretching™", href: "/our-packages/photobiotic-assisted-stretching" },
        { label: "De-Compression Recovery Stack", href: "/our-packages/de-compression-recovery-stack" },
        { label: "LED Red Light Therapy", href: "/our-packages/red-light-therapy-perth" },
      ],
    },
    {
      title: "Explore",
      links: [
        { label: "First Time Visitors", href: "/first-time-visitors" },
        { label: "Membership", href: "/membership" },
        { label: "Member Sign-in", href: "/membership/account" },
        { label: "Gift Certificates", href: "/gift-certificates" },
        { label: "Assisted Stretching Perth", href: "/assisted-stretching-perth" },
        { label: "About", href: "/about" },
        { label: "FAQs", href: "/faqs" },
        { label: "Blog", href: "/blog" },
        { label: "Contact Us", href: "/contact-us" },
        { label: "Book Your Session", href: "/book-your-session" },
        { label: "Track Your Appointment", href: TRACK_URL },
      ],
    },
    {
      title: "Legal",
      links: [
        { label: "Refund and Cancellation Policy", href: "/refund-and-cancellation-policy" },
        { label: "Membership Terms and Conditions", href: "/membership-terms" },
        { label: "Privacy Policy", href: "/privacy-policy" },
        { label: "Website Terms of Use", href: "/terms-of-use" },
      ],
    },
  ],
  copyright: `© 2026 StretchFLEX. StretchFLEX is operated by ${COMPANY.name}, ABN ${COMPANY.abn}.`,
  disclaimer: "Our services support general mobility, recovery and wellbeing and are not a substitute for medical advice.",
};

/* ───────────────────────── Client stories ───────────────────────── */

/**
 * Client testimonial Shorts on the StretchFLEX YouTube channel, shown on the
 * homepage and the Revive, Prime and Ultimate pages. Add a new one here and
 * it appears everywhere (the row becomes a carousel when they don't all fit).
 */
export const CLIENT_VIDEOS = [
  { id: "wCuBT7hnRRA", title: "Real people, real experiences, real results" },
  { id: "3coj8g2Tuo0", title: "Discover the StretchFLEX difference" },
  { id: "o71_dzKmwqM", title: "How Ljubica finally relieved her shoulder and neck pain" },
];
