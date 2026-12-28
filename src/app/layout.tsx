import type { Metadata, Viewport } from "next";
import { Albert_Sans, Lilita_One, Qwitcher_Grypen } from "next/font/google";
import { AdEvents } from "@/components/ad-events";
import { Analytics, AnalyticsNoScript } from "@/components/analytics";
import { AnnounceBar } from "@/components/announce-bar";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { QuickActions } from "@/components/quick-actions";
import { Reveal } from "@/components/reveal";
import { ScrollReset } from "@/components/scroll-reset";
import { SourceNote } from "@/components/source-note";
import { JsonLd } from "@/components/text";
import { sitewideSchema } from "@/content/schema";
import { SITE_URL } from "@/content/site";
import { BAR_SCRIPT } from "@/lib/announce";
import { headingFont, textFont } from "@/lib/look-fonts";
import { FEEDS, ROBOTS_INDEX, SITE_NAME } from "@/lib/seo";
import "./globals.css";
import "@/styles/blocks.css";
import "@/styles/look.css";

/*
 * adjustFontFallback is off so Next.js doesn't print its empty
 * "next-size-adjust" meta tag (Developer Brief, C7). The size-matched
 * fallbacks it would have made are in globals.css, so text still doesn't
 * jump when the web fonts arrive.
 */

/** Chunky caps for every headline. */
const display = Lilita_One({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Lilita One Fallback"],
  variable: "--font-display",
});

/** Handwritten face for the single words set inside headlines. */
const hand = Qwitcher_Grypen({
  subsets: ["latin"],
  weight: "700",
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Qwitcher Grypen Fallback"],
  variable: "--font-hand",
});

/** All body text, labels and buttons. */
const sans = Albert_Sans({
  subsets: ["latin", "latin-ext"],
  display: "swap",
  adjustFontFallback: false,
  fallback: ["Albert Sans Fallback"],
  variable: "--font-sans",
});

/**
 * Site-wide tags, as the live site prints them on every page. Each page sets
 * its own title, description and canonical from the live SEO (src/lib/seo.ts)
 * and prints its Open Graph tags with <SeoTags>; these are the defaults.
 */
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  robots: ROBOTS_INDEX,
  alternates: { types: FEEDS },
  other: { "twitter:card": "summary_large_image" },
  verification: { google: "mBJIrwfq77wL7IHAYfGOxoqPCjV_o8_2-mjOQ0lBZO8" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0F75BC",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // suppressHydrationWarning: the script below may add data-bar-off to <html> before React starts.
    <html lang="en-AU" className={`${sans.variable} ${display.variable} ${hand.variable} ${headingFont.variable} ${textFont.variable}`} suppressHydrationWarning>
      <body>
        {/* A closed announcement bar stays closed: decided before the page paints (src/lib/announce.ts). */}
        <script dangerouslySetInnerHTML={{ __html: BAR_SCRIPT }} />
        <AnalyticsNoScript />
        {/* The business, its sessions and people, on every page (src/content/schema.ts). */}
        <JsonLd data={sitewideSchema} />
        <a className="skip-link" href="#content">
          Skip to content
        </a>
        <AnnounceBar />
        <SiteHeader />
        <ScrollReset />
        <main id="content">{children}</main>
        <SiteFooter />
        <QuickActions />
        <Reveal />
        <Analytics />
        <AdEvents />
        {/* ?source=instagram on a link: kept, and counted for the studio's page (src/lib/source.ts). */}
        <SourceNote />
      </body>
    </html>
  );
}
