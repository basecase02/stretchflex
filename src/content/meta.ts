/**
 * Titles and meta descriptions, word for word from Ray's approved Developer
 * Brief (9 December 2026, part B). Each becomes the <title>, og:title and
 * schema name, and the description, og:description and twitter:description.
 * Keyed like DESCRIPTIONS below. The De-Compression Recovery Stack has no live
 * SEO, so its own is in src/content/pages/de-compression-recovery-stack.ts.
 */
export const PAGE_META: Record<string, { title: string; description: string }> = {
  "/": {
    title: "Assisted Stretching & Recovery Perth CBD | StretchFLEX",
    description:
      "Private one-on-one assisted stretching, LED red light and recovery in Trinity Arcade, Perth CBD. Choose your therapist and book online.",
  },
  // /our-packages/red-light-therapy-perth, which keeps the SEO of its old address.
  "/our-packages/red-light-therapy-benefits": {
    title: "LED Red Light Therapy Perth CBD | StretchFLEX",
    description:
      "14 minutes between two full-length LED panels in a private room in Trinity Arcade, Perth CBD. ARTG 452667. For adults. $49 a session.",
  },
  "/our-packages/photobiotic-assisted-stretching": {
    title: "Red Light & Assisted Stretching Perth CBD | StretchFLEX",
    description:
      "Red light plus a one-on-one assisted stretch in a private room in Perth CBD. Sessions of 44 to 74 minutes from $120.",
  },
  "/membership": {
    title: "Stretching & Recovery Memberships Perth CBD | StretchFLEX",
    description:
      "Weekly assisted stretching and recovery memberships in Perth CBD from $89 a week. Priority booking, member perks and your choice of therapist.",
  },
  "/blog": {
    title: "Blog | StretchFLEX Assisted Stretching Perth CBD",
    description:
      "Practical advice on stiffness, mobility and recovery from the StretchFLEX assisted stretching team in Perth CBD.",
  },
  "/contact-us": {
    title: "Contact StretchFLEX | Trinity Arcade, Perth CBD",
    description:
      "Contact StretchFLEX at 111 Trinity Arcade, 72 St Georges Terrace, Perth. Call 0432 569 077 or email info@stretchflex.au.",
  },
  "/book-your-session": {
    title: "Book Your Session | StretchFLEX Perth CBD",
    description:
      "Book assisted stretching, red light or a recovery session at StretchFLEX, Perth CBD. Choose your therapist and get instant confirmation.",
  },
  "/about": {
    title: "About StretchFLEX | Assisted Stretching Perth CBD",
    description:
      "Meet StretchFLEX: private, one-on-one assisted stretching and recovery in Trinity Arcade, Perth CBD. Our story, team and approach.",
  },
  "/faqs": {
    title: "FAQs | Assisted Stretching Perth CBD | StretchFLEX",
    description:
      "Your questions on assisted stretching at StretchFLEX Perth answered: what to wear, how it feels, pricing, memberships and safety.",
  },
};

/**
 * Meta descriptions for other pages whose live SEO has none. Keyed by the URL
 * whose SEO the page uses; each becomes the description and og:description.
 * From the SEO audit's list (6 December 2026).
 */
export const DESCRIPTIONS: Record<string, string> = {
  "/our-packages":
    "Every StretchFLEX session and price: assisted stretching from $65, Photobiotic Assisted Stretching™, the De-Compression Recovery Stack and LED red light therapy.",
};
