import Script from "next/script";

/**
 * Tracking carried over from the live site with the same IDs: Google Tag
 * Manager and Meta Pixel. (The LeadConnector chat / AI call button was
 * removed at the client's request.)
 * They only load in production builds so local development never
 * sends page views to the real accounts.
 */

export const GTM_ID = "GTM-NT7HBXFJ";
/** The client's launch pixel (email of 8 December 2026). */
export const META_PIXEL_ID = "1297579229233758";

/**
 * Microsoft Clarity (free heatmaps and session replays). Off until the
 * client creates a project at clarity.microsoft.com and its ID is set as
 * NEXT_PUBLIC_CLARITY_ID in the hosting environment.
 */
const CLARITY_ID = process.env.NEXT_PUBLIC_CLARITY_ID;

// Never on a test copy of the site (NEXT_PUBLIC_SITE_ENV=test).
const enabled = process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_SITE_ENV !== "test";

/** Goes first inside <body>. */
export function AnalyticsNoScript() {
  if (!enabled) return null;
  return (
    <noscript>
      <iframe
        src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
        height="0"
        width="0"
        style={{ display: "none", visibility: "hidden" }}
      />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        height="1"
        width="1"
        style={{ display: "none" }}
        alt=""
        src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
      />
    </noscript>
  );
}

export function Analytics() {
  if (!enabled) return null;
  return (
    <>
      <Script id="gtm" strategy="afterInteractive">
        {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');`}
      </Script>
      <Script id="meta-pixel" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${META_PIXEL_ID}');
fbq('track', 'PageView');`}
      </Script>
      {CLARITY_ID ? (
        <Script id="clarity" strategy="lazyOnload">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window, document, "clarity", "script", ${JSON.stringify(CLARITY_ID)});`}
        </Script>
      ) : null}
    </>
  );
}
