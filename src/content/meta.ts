/**
 * Meta descriptions for pages whose live SEO has none (or an unusable one,
 * like the blog's "Latest Articles Search Search Search"). Keyed by the URL
 * whose SEO the page uses; each becomes the description and og:description.
 * From the SEO audit's list (6 December 2026): /about, /blog and the session
 * pages. Facts only from the pages themselves.
 */
export const DESCRIPTIONS: Record<string, string> = {
  "/about":
    "StretchFLEX is a private assisted stretching and recovery studio in Trinity Arcade, Perth CBD, founded by Biljana and Ray Mancini. Meet the team behind it.",
  "/blog":
    "Practical, plain-English advice on flexibility, mobility, posture and recovery from StretchFLEX, a one-on-one assisted stretching studio in Perth CBD.",
  "/our-packages":
    "Every StretchFLEX session and price: assisted stretching from $65, Photobiotic Assisted Stretching™, the De-Compression Recovery Stack and LED red light therapy.",
  "/our-packages/photobiotic-assisted-stretching":
    "Assisted stretching paired with red and near-infrared light: a 7-minute light prime, your stretch, then a 7-minute flush. 44, 59 or 74 minutes in Perth CBD.",
  "/our-packages/red-light-therapy-benefits":
    "LED red light therapy in Perth CBD: 14 minutes between twin panels with nine wavelengths of red and near-infrared light, in a calm, private room. $49.",
};
