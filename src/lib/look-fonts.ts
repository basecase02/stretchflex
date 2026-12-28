import { Anton, Jost } from "next/font/google";

/*
 * The new look's two faces: tall condensed capitals for headings, a clean
 * geometric face for reading. They are set on <html> as --font-hm-display and
 * --font-hm-sans (src/app/layout.tsx), so the footer has them on every page
 * and the pages in the new look point --font-display and --font-sans at them.
 *
 * adjustFontFallback is off for the reason given in the layout; the
 * size-matched fallbacks are in src/styles/look.css.
 */

export const headingFont = Anton({
  subsets: ["latin"],
  weight: "400",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Anton Fallback"],
  variable: "--font-hm-display",
});

export const textFont = Jost({
  subsets: ["latin"],
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Jost Fallback"],
  variable: "--font-hm-sans",
});
