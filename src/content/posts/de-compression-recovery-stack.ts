import type { Post } from "@/components/blog/posts";
import type { SeoEntry } from "@/lib/seo";

/**
 * "20 Minutes to Switch Off: Inside the De-Compression Recovery Stack", the
 * client's article (De-Compression Recovery Stack Blog - StretchFLEX.docx,
 * 8 December 2026), word for word, with its SEO title, description, image and
 * alt text. The doc's slug is /blog/…; posts live at /blogs/…, so it is
 * published there and /blog/… redirects to it (redirects.mjs).
 */

const SLUG = "de-compression-recovery-stack-20-minutes-to-switch-off";
const PATH = `/blogs/${SLUG}`;
const URL = `https://stretchflex.au${PATH}`;
const TITLE = "20 Minutes to Switch Off: Inside the De‑Compression Recovery Stack";
const PUBLISHED = "2026-12-08T09:00:00";
const IMAGE = {
  src: "/images/recovery-lounge.jpg",
  alt: "Client relaxing in pneumatic compression boots with a vagus nerve stimulator and headphones in the StretchFLEX Recovery Lounge, Perth CBD",
};
const SESSION = "/our-packages/de-compression-recovery-stack";
const BOOK = "/book-your-session?session=de-compression-recovery-stack";

const FAQS: [string, string][] = [
  ["What should I wear?", "Comfortable clothes you can relax in. You stay fully clothed, and fresh socks are required."],
  ["Can I combine it with assisted stretching?", "Yes. Many clients book the stack straight after a stretching session, and our memberships combine both every week."],
  [
    "Will I feel the vagus nerve stimulation?",
    "Most people feel a gentle, light sensation. It is non-invasive and your therapist will set it at a comfortable level.",
  ],
  ["Is it suitable for everyone?", "No. Please read the list of conditions above and let us know about any health concerns when you book."],
  [
    "What is your cancellation policy?",
    "Full refund with 48 hours’ notice, a 50% refund with 24 to 48 hours’ notice, and no refund with less than 24 hours’ notice.",
  ],
];

const html = `<p>Heavy legs. A busy head. A week that will not slow down. If that sounds familiar, you do not need another hour in the gym or another coffee. You need a short, deliberate break that lets your body and nervous system come down a gear. That is exactly what the <a href="${SESSION}">De-Compression Recovery Stack</a> at StretchFLEX is built to do, in 20 minutes, right here in Perth CBD.</p>
<h2>Why switching off is so hard</h2>
<p>Most of us spend the day in “go” mode. Training, long hours on your feet, back-to-back meetings and constant notifications all keep the body in a state of alert. Your heart rate stays up, your breathing stays shallow and your legs carry the load of everything you have asked of them.</p>
<p>Your body has a built-in way to come down from that state: the parasympathetic nervous system, often called “rest and digest”. The vagus nerve is its main highway. The problem is that modern life rarely gives it the space to take over. The De-Compression Recovery Stack creates that space on purpose.</p>
<h2>Three tools. One session.</h2>
<p>Each part of the stack works on a different layer of recovery: your legs, your nervous system and your mind. Together they make 20 minutes feel like much longer.</p>
<h3>1. Pneumatic compression</h3>
<p>You recline while air-filled sleeves are fitted to your legs. The sleeves inflate in a rhythmic, sequential pattern, from your feet up towards your hips, then release. It feels like a slow, firm squeeze that moves up the leg. Most clients tell us their legs feel noticeably lighter afterwards.</p>
<h3>2. Non-invasive vagus nerve stimulation</h3>
<p>While the compression cycles, a gentle, non-invasive device sits around the neck and delivers a light stimulation. There are no needles and nothing to do except rest. Its role in the stack is to support the shift out of “go” mode and into a calmer state.</p>
<h3>3. Guided mindfulness and breathing</h3>
<p>Headphones on, eyes closed. A short guided practice slows your breathing to an easy, steady rhythm. Slow, unhurried breathing is one of the simplest and best-studied ways to settle the nervous system, and it ties the whole session together.</p>
<h2>What the research says (honestly)</h2>
<p>We would rather give you the real picture than overpromise. Here is where the evidence currently sits:</p>
<ul>
<li><strong>Compression boots:</strong> A 2024 systematic review and meta-analysis of lower-limb pneumatic compression found its clearest benefit was in reducing how sore people feel after exercise, with smaller effects on muscle function. Results vary between studies, so we present it as a comfort and recovery tool, not a miracle cure.</li>
<li><strong>Vagus nerve stimulation:</strong> Non-invasive stimulation is an active and growing research area. Some studies show calming effects on the nervous system, while others show little change, so the science is still developing.</li>
<li><strong>Slow breathing:</strong> Breathing at around six breaths per minute has been shown to increase heart rate variability, a common marker of how well your body shifts into recovery mode.</li>
</ul>
<p>That is why we stack them. Each tool is simple on its own. Combined in one quiet, guided session, they give your body and mind a genuine chance to reset.</p>
<h2>Your 20-minute session, step by step</h2>
<ul>
<li><strong>Settle in.</strong> Recline in the Recovery Lounge while your therapist fits the compression sleeves and the vagus nerve device.</li>
<li><strong>Compress and breathe.</strong> Relax through the compression cycle and gentle stimulation while the guided breathing slows everything down.</li>
<li><strong>Reset.</strong> Step back into your day feeling calmer, lighter and clearer.</li>
</ul>
<p>Wear comfortable clothing. There is no need to change, and fresh socks are required for every appointment (StretchFLEX grip socks are available at reception).</p>
<h2>Perfect for you if you…</h2>
<ul>
<li>Train hard and want your legs to feel fresh for the next session</li>
<li>Spend long hours on your feet at work</li>
<li>Are coming off a busy, high-pressure week and need to switch off</li>
<li>Already stretch with us and want to add a dedicated recovery layer to your <a href="/our-packages/photobiotic-assisted-stretching">Photobiotic Assisted Stretching</a> sessions</li>
</ul>
<h2>Before you book: who should not use the stack</h2>
<p>The De-Compression Recovery Stack is not suitable if you are pregnant, have a pacemaker or other implanted electronic device, have a history of blood clots or DVT, have a heart condition, have open wounds or a recent leg injury, or have epilepsy.</p>
<p>Please tell us about any health conditions when you book, and check with your doctor first if you are unsure. This session is a wellness service and is not medical advice or treatment.</p>
<h2>Book once, or save with a pack</h2>
<p>Try a single session, or lock in regular recovery and save. Packs are valid for 12 months, for one person, and are non-refundable and non-transferable, except as required by law.</p>
<table>
<thead><tr><th>Option</th><th>Price</th><th>Per session</th></tr></thead>
<tbody>
<tr><td><a href="${BOOK}">Single session</a></td><td>$120</td><td>$120</td></tr>
<tr><td><a href="${SESSION}#packs">5-session pack</a></td><td>$550 (was $600)</td><td>About $110</td></tr>
<tr><td><a href="${SESSION}#packs">10-session pack (best value)</a></td><td>$999 (was $1,200)</td><td>About $99.90</td></tr>
</tbody>
</table>
<h2>Want it every week?</h2>
<p>Our <a href="/membership">Performance and Recovery Memberships</a> include one De-Compression Recovery Stack every week plus two Photobiotic Assisted Stretching sessions, so recovery becomes part of your routine instead of an afterthought.</p>
<h2>De-Compression questions, answered</h2>
${FAQS.map(([q, a]) => `<h3>${q}</h3>\n<p>${a}</p>`).join("\n")}
<h2>Recover like you mean it</h2>
<p>Twenty minutes. Three tools. One calm room in the heart of Perth. Whether you are recovering from training, a long shift or a long week, the De-Compression Recovery Stack gives you a simple, reliable way to switch off and come back stronger.</p>
<p><a href="${BOOK}"><strong>Book your 20-minute session</strong></a></p>
<p>StretchFLEX, 111 Trinity Arcade, 72 St Georges Terrace, Perth · <a href="tel:0432569077">0432 569 077</a></p>`;

export const post: Post = {
  slug: SLUG,
  path: PATH,
  title: TITLE,
  date: PUBLISHED,
  modified: PUBLISHED,
  excerpt:
    "Heavy legs. A busy head. A week that will not slow down. The De-Compression Recovery Stack combines pneumatic compression, vagus nerve stimulation and guided breathing in one calm 20-minute session in Perth CBD.",
  minutes: 5,
  image: IMAGE,
  html,
  jsonLd: [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQS.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ],
};

const SEO_TITLE = "De-Compression Recovery Stack Perth | 20-Minute Recovery | StretchFLEX";
const DESCRIPTION =
  "Switch off in 20 minutes. Pneumatic compression, vagus nerve stimulation and guided breathing in one calm recovery session in Perth CBD. From $99.90.";

/** Its SEO, in the same shape as the live posts' (src/content/wp/seo.json). */
export const seo: SeoEntry = {
  title: SEO_TITLE,
  description: DESCRIPTION,
  robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
  canonical: PATH,
  ogLocale: "en_AU",
  ogType: "article",
  ogTitle: SEO_TITLE,
  ogDescription: "Heavy legs, busy head? 20 minutes in our Recovery Lounge is all it takes to switch off.",
  ogUrl: PATH,
  ogSiteName: "Assisted Stretching Perth | StretchFLEX",
  ogImage: { url: IMAGE.src, width: 1920, height: 1080, type: "image/jpeg" },
  publisher: "https://www.facebook.com/profile.php?id=61583797823853",
  published: `${PUBLISHED}+08:00`,
  modified: `${PUBLISHED}+08:00`,
  author: "Ray Mancini",
  twitter: [
    ["Written by", "Ray Mancini"],
    ["Est. reading time", "5 minutes"],
  ],
  schema: {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        "@id": `${URL}#article`,
        headline: TITLE,
        description: DESCRIPTION,
        datePublished: `${PUBLISHED}+08:00`,
        dateModified: `${PUBLISHED}+08:00`,
        author: { "@type": "Person", "@id": "https://stretchflex.au/#ray-mancini", name: "Ray Mancini", url: "https://stretchflex.au/ray-mancini" },
        publisher: { "@id": "https://stretchflex.au/#business" },
        mainEntityOfPage: { "@id": URL },
        image: `https://stretchflex.au${IMAGE.src}`,
        articleSection: ["Recovery"],
        keywords: ["Compression", "Vagus Nerve", "Breathwork", "Stress", "Perth CBD"],
        about: [
          { "@type": "Thing", name: "Pneumatic compression" },
          { "@type": "Thing", name: "Vagus nerve stimulation" },
          { "@type": "Thing", name: "Recovery" },
        ],
        inLanguage: "en-AU",
      },
      {
        "@type": "WebPage",
        "@id": URL,
        url: URL,
        name: SEO_TITLE,
        isPartOf: { "@id": "https://stretchflex.au/#website" },
        breadcrumb: {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "https://stretchflex.au/" },
            { "@type": "ListItem", position: 2, name: "Blog", item: "https://stretchflex.au/blog" },
            { "@type": "ListItem", position: 3, name: TITLE },
          ],
        },
        inLanguage: "en-AU",
      },
    ],
  },
  sitemap: { lastmod: `${PUBLISHED}+08:00` },
};
