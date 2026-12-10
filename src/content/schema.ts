import { RAY_SOCIAL } from "@/content/pages/ray-mancini";
import { ADDRESS, COMPANY, EMAIL, SESSIONS, SITE_URL, SOCIAL } from "@/content/site";

/**
 * The sitewide structured data (JSON-LD), printed on every page by the root
 * layout: the business, its sessions, its people and the website. From the
 * SEO and AI Visibility Audit (6 December 2026, section 3.5), with its
 * placeholders filled in:
 * - logo: the square logo the live site's schema already uses
 * - image: the team photo at reception
 * - geo and hasMap: the Google Business Profile pin (place CID 0x62fd38e6af06811a)
 * - sameAs: Instagram, Facebook, LinkedIn and YouTube (Developer Brief C5: no
 *   aggregateRating for the Google reviews)
 * Dr Joe Kosterich's Person is left out: his profile was removed (8 December 2026).
 * Prices come from SESSIONS, so they always match the site.
 */

const id = (name: string) => `${SITE_URL}/#${name}`;
const BUSINESS = { "@id": id("business") };

/** Each session's schema id and name. */
const SERVICES: Record<string, { id: string; name: string; serviceType: string; description?: string }> = {
  "revive-stretch": { id: "svc-revive", name: "The Revive Stretch (30-minute assisted stretching)", serviceType: "Assisted stretching" },
  "prime-mobility-stretch": { id: "svc-prime", name: "Prime Mobility Stretch (45-minute assisted stretching)", serviceType: "Assisted stretching" },
  "ultimate-stretch": { id: "svc-ultimate", name: "The Ultimate Stretch (60-minute assisted stretching)", serviceType: "Assisted stretching" },
  "photobiotic-44": {
    id: "svc-pbs-44",
    name: "Photobiotic Assisted Stretching: The Rapid Reset (44 minutes)",
    serviceType: "Assisted stretching with photobiomodulation",
    description: "7 minutes of twin-panel, 9-wavelength light, 30 minutes of therapist-led assisted stretching, then 7 minutes of light.",
  },
  "photobiotic-59": {
    id: "svc-pbs-59",
    name: "Photobiotic Assisted Stretching: The Performance Protocol (59 minutes)",
    serviceType: "Assisted stretching with photobiomodulation",
  },
  "photobiotic-74": {
    id: "svc-pbs-74",
    name: "Photobiotic Assisted Stretching: The Architectural Overhaul (74 minutes)",
    serviceType: "Assisted stretching with photobiomodulation",
  },
  "de-compression-recovery-stack": {
    id: "svc-decompression",
    name: "De-Compression Recovery Stack (20 minutes)",
    serviceType: "Recovery session",
    description: "Pneumatic compression, non-invasive vagus nerve stimulation and guided mindfulness in one 20-minute session.",
  },
  "led-red-light-therapy": { id: "svc-led", name: "LED Red Light Therapy (14 minutes)", serviceType: "Photobiomodulation" },
};

/** A session's schema id ("https://stretchflex.au/#svc-revive"), so page-level Service data joins the sitewide node. */
export const serviceId = (sessionId: string) => (SERVICES[sessionId] ? id(SERVICES[sessionId].id) : undefined);

const price = (sessionId: string) => String(SESSIONS.find((s) => s.id === sessionId)!.price);

export const sitewideSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "HealthAndBeautyBusiness",
      ...BUSINESS,
      name: "StretchFLEX",
      alternateName: ["StretchFLEX Perth", "Stretch Flex Perth"],
      legalName: COMPANY.name,
      taxID: `ABN ${COMPANY.abn}`,
      description:
        "Private one-on-one assisted stretching, Photobiotic Assisted Stretching (assisted stretching paired with twin-panel photobiomodulation), the De-Compression Recovery Stack and LED red light therapy in Trinity Arcade, Perth CBD.",
      url: `${SITE_URL}/`,
      logo: `${SITE_URL}/wp-content/uploads/2026/02/logo-square.jpg`,
      image: [`${SITE_URL}/images/team/stretchflex-team-reception.jpg`],
      telephone: "+61 432 569 077",
      email: EMAIL.label,
      priceRange: "$49 to $165",
      currenciesAccepted: "AUD",
      address: {
        "@type": "PostalAddress",
        streetAddress: ADDRESS.split(", Perth")[0],
        addressLocality: "Perth",
        addressRegion: "WA",
        postalCode: "6000",
        addressCountry: "AU",
      },
      geo: { "@type": "GeoCoordinates", latitude: -31.95477, longitude: 115.85818 },
      hasMap: "https://maps.google.com/?cid=7132919948254806298",
      areaServed: [
        { "@type": "City", name: "Perth" },
        { "@type": "Place", name: "Perth CBD" },
        { "@type": "Place", name: "West Perth" },
        { "@type": "Place", name: "East Perth" },
        { "@type": "Place", name: "Northbridge" },
      ],
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
          opens: "08:30",
          closes: "17:30",
        },
      ],
      knowsAbout: [
        "Assisted stretching",
        "Mobility",
        "Flexibility",
        "Photobiomodulation",
        "Red light therapy",
        "Pneumatic compression",
        "Non-invasive vagus nerve stimulation",
        "Resonance breathing",
      ],
      founder: [{ "@id": id("biljana-mancini") }, { "@id": id("ray-mancini") }],
      employee: [{ "@id": id("biljana-mancini") }],
      sameAs: [SOCIAL.instagram, SOCIAL.facebook, SOCIAL.linkedin, SOCIAL.youtube, "https://gymny.io/au/listings/stretchflex/"],
      hasOfferCatalog: {
        "@type": "OfferCatalog",
        name: "StretchFLEX sessions",
        itemListElement: Object.entries(SERVICES).map(([sessionId, svc]) => ({
          "@type": "Offer",
          price: price(sessionId),
          priceCurrency: "AUD",
          itemOffered: { "@id": id(svc.id) },
        })),
      },
    },
    ...Object.entries(SERVICES).map(([sessionId, svc]) => {
      const session = SESSIONS.find((s) => s.id === sessionId)!;
      return {
        "@type": "Service",
        "@id": id(svc.id),
        name: svc.name,
        serviceType: svc.serviceType,
        ...(svc.description ? { description: svc.description } : {}),
        url: `${SITE_URL}${session.learnHref}`,
        provider: BUSINESS,
        areaServed: { "@type": "City", name: "Perth" },
        offers: { "@type": "Offer", price: price(sessionId), priceCurrency: "AUD", url: `${SITE_URL}${session.bookHref ?? session.learnHref}` },
      };
    }),
    {
      "@type": "Person",
      "@id": id("biljana-mancini"),
      name: "Biljana Mancini",
      alternateName: "Biljana Stojanovic",
      jobTitle: "Co-founder and Lead Therapist",
      description: "Certified personal trainer specialising in assisted stretching and practitioner mentorship.",
      url: `${SITE_URL}/biljana-mancini`,
      worksFor: BUSINESS,
      knowsAbout: ["Assisted stretching", "Mobility", "Flexibility", "Practitioner mentorship"],
    },
    {
      "@type": "Person",
      "@id": id("ray-mancini"),
      name: "Ray Mancini",
      jobTitle: "Co-founder and Lead Performance and Recovery Specialist",
      description:
        "AUSactive Level 3 Registered Professional since 2008 with 25+ years in strength, conditioning and performance training, including law enforcement and special forces programs across six continents.",
      url: `${SITE_URL}/ray-mancini`,
      worksFor: BUSINESS,
      hasCredential: {
        "@type": "EducationalOccupationalCredential",
        name: "AUSactive Level 3 Registered Professional",
        credentialCategory: "Professional registration",
        recognizedBy: { "@type": "Organization", name: "AUSactive", url: "https://ausactive.org.au/" },
      },
      knowsAbout: ["Strength and conditioning", "Performance training", "Recovery", "Mobility"],
      sameAs: [
        "https://directory.ausactive.org.au/directory/professional/021357/ray-mancini",
        RAY_SOCIAL.website,
        RAY_SOCIAL.instagram,
        RAY_SOCIAL.tiktok,
        RAY_SOCIAL.youtube,
        RAY_SOCIAL.linkedin,
      ],
    },
    {
      "@type": "WebSite",
      "@id": id("website"),
      url: `${SITE_URL}/`,
      name: "StretchFLEX",
      publisher: BUSINESS,
      inLanguage: "en-AU",
    },
  ],
};

/** The business, for page-level data that names its provider. */
export const localBusiness = { "@id": id("business") };
