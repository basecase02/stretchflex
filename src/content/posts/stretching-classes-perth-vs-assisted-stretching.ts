import type { Post } from "@/components/blog/posts";
import type { SeoEntry } from "@/lib/seo";
import loader from "@/lib/image-loader";

/**
 * "Stretching Classes in Perth vs One-on-One Assisted Stretching: Which Is
 * Right for You?", the client's article (StretchFLEX-Website-Blog-Stretching-
 * Classes-vs-Assisted-Stretching.docx, 26 December 2026), word for word, with
 * the settings from the document's SEO page: H1, title tag, address, meta
 * description, tags, author, the two photos' file names, alt text and places,
 * and Article + FAQPage schema.
 *
 * Not on the page, being the Word file's own dressing and not the article:
 * its cover, the "THE STRETCHFLEX JOURNAL" label over the title, and the
 * brand block on its last page (the site's footer says the same).
 * Labels the document sets in capitals ("QUICK ANSWER", "ABOUT THE AUTHOR",
 * the offer's button) are typed in sentence case here and set in capitals by
 * the styles, so they are read out as words.
 */

const SLUG = "stretching-classes-perth-vs-assisted-stretching";
const PATH = `/blogs/${SLUG}`;
const SITE = "https://stretchflex.au";
const URL = `${SITE}${PATH}`;
const TITLE = "Stretching Classes in Perth vs One-on-One Assisted Stretching: Which Is Right for You?";
/** The day it was published, Perth time (09:00, as on the other post written for this site). */
const PUBLISHED = "2026-12-26T09:00:00";
const AUTHOR = { name: "Ray Mancini", role: "Co-founder of StretchFLEX", href: "/ray-mancini" };
const TAGS = ["Assisted Stretching", "Stretch Therapy", "Perth CBD", "Mobility", "Guides"];

/** The feature photo, top of the post (file name and alt text from the document's Image SEO table). */
const IMAGE = {
  src: "/images/blog/stretching-classes-perth-vs-assisted-stretching.jpg",
  alt: "StretchFLEX therapist guiding a one-on-one assisted stretch in a private room in Perth CBD",
  width: 1920,
  height: 1080,
};
/** The second photo, under "What happens in a one-on-one session". */
const SESSION_PHOTO = {
  src: "/images/blog/one-on-one-stretch-therapy-perth-cbd.jpg",
  alt: "Client relaxing during a private stretch therapy session at StretchFLEX, Trinity Arcade, Perth",
  width: 1200,
  height: 800,
};

const REVIVE = "/our-packages/the-revive-stretch-session";
const PRIME = "/our-packages/the-prime-mobility-stretch-session";
const ULTIMATE = "/our-packages/the-ultimate-stretch";
const PHOTOBIOTIC = "/our-packages/photobiotic-assisted-stretching";
const MEMBERSHIP = "/membership";
const INTRO_OFFER = "/first-time-visitors/intro-offer";

const GROUP = "Group stretching class";
const ONE_ON_ONE = "One-on-one assisted stretching";

/** The comparison table: what is compared, the class, the one-on-one session. */
const COMPARED: [string, string, string][] = [
  ["Who does the work", "You hold every stretch yourself", "Your therapist moves and supports you"],
  ["Personal attention", "Shared across the whole class", "100% focused on you"],
  ["Tailored to your body", "One sequence for everyone", "Built around your goals, tight spots and history"],
  ["Depth of stretch", "Limited by your own flexibility and strength", "Deeper, safely, with expert support"],
  ["Left vs right imbalances", "Easy to miss", "Spotted and worked on evenly"],
  ["Privacy", "In a group", "Private, one-on-one"],
  ["Scheduling", "Set class times", "Book a time that suits you"],
  ["Cost per session", "Usually lower", "Higher, with more value per minute"],
  ["Best for", "Routine, community, general fitness", "Stiffness, recovery, targeted results, busy schedules"],
];

/** The price table: session, its page, length, price, who it is ideal for. */
const PRICES: [string, string, string, string, string][] = [
  ["The Revive Stretch", REVIVE, "30 min", "$65 ($45 first visit)", "Trying it for the first time, or a lunchtime reset"],
  ["Prime Mobility Stretch", PRIME, "45 min", "$95", "A full-body session with time for tighter areas"],
  ["The Ultimate Stretch", ULTIMATE, "60 min", "$120", "The most complete, unhurried session"],
];

const FAQS: [string, string][] = [
  [
    "Is stretch therapy the same as assisted stretching?",
    "Yes. Stretch therapy and assisted stretching describe the same thing: a trained therapist stretching you one-on-one while you relax.",
  ],
  [
    "Is one-on-one assisted stretching better than a stretching class?",
    "It depends on your goals. Classes are great for routine and community. One-on-one assisted stretching is better for targeted results, deeper stretches, stiffness and recovery, because the session is built entirely around your body.",
  ],
  [
    "Do I need to be flexible to try assisted stretching?",
    "Not at all. Most clients book because they feel stiff. Your therapist works with the body you have today and adjusts the intensity to suit you.",
  ],
  [
    "How often should I book a one-on-one session?",
    "Most clients see the best results with one or two sessions a week, especially in the first few months. Your therapist will suggest a rhythm that suits your goals.",
  ],
  [
    "Where can I find one-on-one stretching near me in Perth?",
    "StretchFLEX is at 111 Trinity Arcade, 72 St Georges Terrace, Perth WA 6000, in the heart of the CBD. We are open Monday to Friday, 8:30 am to 5:30 pm, with Saturday sessions by appointment.",
  ],
];

/**
 * The resized copies the build makes of a picture (scripts/build-images.mjs,
 * src/lib/image-loader.ts), for a plain <img> inside the article's text. None
 * is wider than the picture itself. Empty under `next dev`, where only the
 * original file exists.
 */
function srcset(src: string, real: number): string {
  const made = [384, 640, 828, 1080, 1440]
    .map((width) => ({ url: loader({ src, width }), width: Math.min(width, real) }))
    .filter((size, i, all) => size.url !== src && all.findIndex((other) => other.width === size.width) === i);
  return made.map((size) => `${size.url} ${size.width}w`).join(", ");
}

const sessionPhotoSet = srcset(SESSION_PHOTO.src, SESSION_PHOTO.width);

const html = `<p>If you have been searching for <strong>stretching classes in Perth</strong>, you have probably noticed two very different options. There are group classes, where an instructor leads a room of people through a sequence. And there is one-on-one <strong>assisted stretching</strong>, sometimes called <strong>stretch therapy</strong>, where a trained therapist stretches you personally while you relax on a padded table.</p>
<p>Both can help you move better. But they work in different ways, suit different people and deliver different results. This guide compares them side by side, so you can choose the option that fits your body, your goals and your week.</p>
<section class="post-quick on-dark" aria-labelledby="quick-answer">
<p class="post-quick__label" id="quick-answer">Quick answer</p>
<ul>
<li>Group stretching classes are social and usually cheaper per session, but you stretch yourself and the instruction is shared across the room.</li>
<li>One-on-one assisted stretching is private and fully tailored: a therapist moves and supports your body into stretches you cannot reach alone.</li>
<li>If you are very stiff, returning to movement, short on time or want faster, more targeted results, one-on-one is usually the better fit.</li>
<li>Many people do both: a class for routine and a private session for deeper, focused work.</li>
<li>At StretchFLEX in Perth CBD, your first 30-minute one-on-one session is $45 (usually $65).</li>
</ul>
</section>
<h2 id="what-is-a-stretching-class">What is a stretching class?</h2>
<p>A stretching class is a group session led by an instructor. Depending on the studio, it might be a dedicated stretch or mobility class, or part of a yoga, Pilates or gym timetable. Everyone follows the same sequence at the same time, and you hold each position yourself.</p>
<p>Classes are a great way to build a habit, meet people and add regular movement to your week. The trade-off is that the session is designed for the whole room, not for your body in particular.</p>
<h2 id="what-is-one-on-one-assisted-stretching">What is one-on-one assisted stretching (stretch therapy)?</h2>
<p>Assisted stretching is a private session with a trained stretch therapist. You lie on a padded table while the therapist positions your body, applies a controlled stretch and guides your breathing. Because they provide the leverage and support, your muscles can relax more fully than when you hold a stretch yourself.</p>
<p>Sessions often combine passive stretching with techniques based on proprioceptive neuromuscular facilitation (PNF), where you gently contract a muscle against the therapist's resistance, relax, and then ease further into the stretch. It is fully tailored: your therapist focuses on the areas that matter to you, whether that is tight hips, a stiff neck or a lower back that never quite loosens.</p>
<h2 id="side-by-side">Stretching classes vs assisted stretching: side by side</h2>
<table class="post-cmp" role="table" aria-labelledby="side-by-side">
<thead role="rowgroup"><tr role="row"><td class="post-cmp__corner" role="presentation"></td><th scope="col" role="columnheader">${GROUP}</th><th class="post-cmp__us" scope="col" role="columnheader">${ONE_ON_ONE}</th></tr></thead>
<tbody role="rowgroup">
${COMPARED.map(([what, group, oneOnOne]) => `<tr role="row"><th scope="row" role="rowheader">${what}</th><td role="cell">${group}</td><td class="post-cmp__us" role="cell">${oneOnOne}</td></tr>`).join("\n")}
</tbody>
</table>
<h2 id="benefits-of-stretching-classes">The benefits of stretching classes</h2>
<ul>
<li><strong>Community and motivation:</strong> some people stay consistent because of the group and the instructor.</li>
<li><strong>Lower cost per session:</strong> classes are often cheaper than private sessions.</li>
<li><strong>Learning a routine:</strong> a good class teaches sequences you can repeat at home.</li>
<li><strong>Variety:</strong> many studios combine stretching with yoga, Pilates or strength work.</li>
</ul>
<h2 id="where-stretching-classes-fall-short">Where stretching classes fall short</h2>
<ul>
<li><strong>You do the holding:</strong> part of your body is always working to keep the position, so the target muscle never fully lets go.</li>
<li><strong>One size fits all:</strong> the sequence cannot adapt to your tight hips, old injury or stiff side.</li>
<li><strong>Limited correction:</strong> in a full room, the instructor cannot watch every rep or adjust everyone's position.</li>
<li><strong>It can feel intimidating:</strong> if you are very stiff or new to movement, keeping up with a class can put you off before you start.</li>
</ul>
<h2 id="benefits-of-one-on-one-assisted-stretching">The benefits of one-on-one assisted stretching</h2>
<ul>
<li><strong>Deeper, safer range:</strong> your therapist controls the angle, pressure and timing, so you reach positions you cannot reach alone, without forcing them.</li>
<li><strong>Completely tailored:</strong> every session starts with your goals and adapts to how your body feels that day.</li>
<li><strong>Expert eyes on you:</strong> imbalances between your left and right side, and areas you tend to avoid, are found and addressed.</li>
<li><strong>Genuine relaxation:</strong> you lie back and let go while someone else does the work. Many clients say it is the calmest part of their week.</li>
<li><strong>Time-efficient:</strong> a 30-minute private session is focused entirely on you, with no waiting for the class to move on.</li>
<li><strong>Flexible booking:</strong> choose a time that suits you, including lunch breaks for Perth CBD workers.</li>
</ul>
<h2 id="which-one-is-right-for-you">Which one is right for you?</h2>
<h3>A stretching class may suit you if:</h3>
<ul>
<li>You are already fairly flexible and active.</li>
<li>You enjoy group exercise and the social side of a class.</li>
<li>You mainly want general movement and a weekly routine.</li>
</ul>
<h3>One-on-one assisted stretching may suit you better if:</h3>
<ul>
<li>You feel stiff, tight or restricted, and stretching on your own has not helped.</li>
<li>You sit at a desk for long hours or do physical, repetitive work.</li>
<li>You train, run, cycle or play golf and want better mobility and recovery.</li>
<li>You are over 50 and want gentle, guided work at your own pace.</li>
<li>You prefer privacy, or feel self-conscious stretching in a group.</li>
<li>You are short on time and want every minute focused on your body.</li>
</ul>
<h2 id="can-you-do-both">Can you do both?</h2>
<p>Absolutely, and many StretchFLEX clients do. A class or home routine keeps you moving through the week, while a regular one-on-one session goes deeper on the areas a class cannot reach. Your therapist can also suggest simple stretches to keep your progress going between sessions.</p>
<h2 id="what-happens-in-a-one-on-one-session">What happens in a one-on-one session at StretchFLEX</h2>
<figure class="post-pic"><img src="${SESSION_PHOTO.src}"${sessionPhotoSet ? ` srcset="${sessionPhotoSet}" sizes="(min-width: 800px) 760px, 92vw"` : ""} alt="${SESSION_PHOTO.alt}" width="${SESSION_PHOTO.width}" height="${SESSION_PHOTO.height}" loading="lazy" decoding="async"></figure>
<ol>
<li><strong>Arrive at Trinity Arcade:</strong> find us at 111 Trinity Arcade, 72 St Georges Terrace, Perth. Wear comfortable clothes you can move in.</li>
<li><strong>Fresh socks:</strong> clean socks are required at every appointment. Grip socks are available at reception.</li>
<li><strong>A short consultation:</strong> your therapist asks about your goals, lifestyle, any injuries and the areas you want to focus on.</li>
<li><strong>Your private stretch:</strong> you relax on a padded table while your therapist guides you through a tailored sequence. You stay in control of the intensity throughout.</li>
<li><strong>Your next steps:</strong> you leave knowing what your body needs and how often to come back to keep improving.</li>
</ol>
<p>You choose the therapist you work with, so you can build a relationship with someone who gets to know your body.</p>
<h2 id="sessions-and-prices">One-on-one stretching sessions and prices</h2>
<table class="post-prices" role="table" aria-labelledby="sessions-and-prices">
<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Session</th><th scope="col" role="columnheader">Length</th><th scope="col" role="columnheader">Price</th><th scope="col" role="columnheader">Ideal for</th></tr></thead>
<tbody role="rowgroup">
${PRICES.map(([name, href, length, price, ideal]) => `<tr role="row"><th scope="row" role="rowheader"><a href="${href}">${name}</a></th><td role="cell">${length}</td><td role="cell">${price}</td><td role="cell" data-label="Ideal for">${ideal}</td></tr>`).join("\n")}
</tbody>
</table>
<p>Regular clients save with a <a href="${MEMBERSHIP}">membership</a>, from $89 a week. For a deeper recovery session, <a href="${PHOTOBIOTIC}">Photobiotic Assisted Stretching</a> adds 14 minutes of LED red and near-infrared light to your stretch.</p>
<h2 id="frequently-asked-questions">Frequently asked questions</h2>
${FAQS.map(([q, a]) => `<h3>${q}</h3>\n<p>${a}</p>`).join("\n")}
<aside class="post-offer on-dark" aria-labelledby="offer-title">
<p class="post-offer__title" id="offer-title">Try one-on-one stretching for $45</p>
<p>Feel the difference a private session makes. Book The Revive Stretch, our 30-minute one-on-one assisted stretching session, for $45 (usually $65).</p>
<p><a class="btn btn--caps btn--red" href="${INTRO_OFFER}">Claim your $45 first stretch <span class="post-offer__go" aria-hidden="true">&gt;</span></a></p>
<p class="post-offer__small post-offer__web"><span>stretchflex.au/</span><wbr><span>first-time-visitors/</span><wbr><span>intro-offer</span></p>
<p class="post-offer__small">111 Trinity Arcade, 72 St Georges Terrace, Perth WA 6000 <span aria-hidden="true">|</span> <a href="tel:0432569077">0432 569 077</a> <span aria-hidden="true">|</span> <a href="mailto:info@stretchflex.au">info@stretchflex.au</a></p>
</aside>
<p class="post-related"><strong>Related reading:</strong> <a href="/blogs/assisted-stretching-vs-massage-perth">Assisted Stretching vs Massage</a> <span aria-hidden="true">|</span> <a href="/blogs/how-often-should-you-do-assisted-stretching">How Often Should You Do Assisted Stretching?</a> <span aria-hidden="true">|</span> <a href="/blogs/why-am-i-so-stiff-even-though-i-exercise">Why Am I So Stiff Even Though I Exercise?</a></p>
<aside class="post-author" aria-labelledby="about-the-author">
<p class="post-author__label" id="about-the-author">About the author</p>
<p>Ray Mancini is the co-founder of StretchFLEX and an AUSactive Level 3 Registered Professional with more than 25 years of experience in strength, conditioning and performance training. He designs StretchFLEX's mobility and recovery protocols.</p>
</aside>
<p class="post-fine"><em>This article is general information only and is not medical advice. StretchFLEX services are not a substitute for diagnosis or treatment by a qualified health professional. If you have an injury or medical condition, speak with your doctor or physiotherapist before booking. Prices may change; see stretchflex.au for the latest.</em></p>`;

/** The article's words, counted as a reader meets them (tags and the bare web address left out). */
const WORDS = html
  .replace(/<p class="post-offer__small post-offer__web">[^]*?<\/p>/, " ")
  .replace(/<[^>]+>/g, " ")
  .replace(/&gt;/g, " ")
  .trim()
  .split(/\s+/).length;
/** Reading time as on the other posts: 200 words a minute, rounded up. */
const MINUTES = Math.ceil(WORDS / 200);

export const post: Post = {
  slug: SLUG,
  path: PATH,
  title: TITLE,
  date: PUBLISHED,
  modified: PUBLISHED,
  // The article's own opening paragraph.
  excerpt:
    "If you have been searching for stretching classes in Perth, you have probably noticed two very different options. There are group classes, where an instructor leads a room of people through a sequence. And there is one-on-one assisted stretching, sometimes called stretch therapy, where a trained therapist stretches you personally while you relax on a padded table.",
  minutes: MINUTES,
  image: { src: IMAGE.src, alt: IMAGE.alt },
  author: AUTHOR,
  html,
  jsonLd: [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "@id": `${URL}#faq`,
      isPartOf: { "@id": URL },
      inLanguage: "en-AU",
      mainEntity: FAQS.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ],
};

const SEO_TITLE = "Stretching Classes Perth vs One-on-One Assisted Stretching";
const DESCRIPTION =
  "Comparing stretching classes in Perth with one-on-one assisted stretching (stretch therapy)? See the differences, cost and who each suits. First visit $45.";
const WHEN = `${PUBLISHED}+08:00`;
const IMAGE_URL = `${SITE}${IMAGE.src}`;
/** The same photo in the two other shapes Google asks an article for (4:3 and square); in the schema only, not on the page. */
const IMAGE_SHAPES = [IMAGE.src.replace(".jpg", "-4x3.jpg"), IMAGE.src.replace(".jpg", "-1x1.jpg")].map((src) => `${SITE}${src}`);

/** Its SEO, in the same shape as the live posts' (src/content/wp/seo.json): the tags, and Yoast's linked graph of article, page, photo and trail. */
export const seo: SeoEntry = {
  title: SEO_TITLE,
  description: DESCRIPTION,
  robots: "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1",
  canonical: PATH,
  ogLocale: "en_AU",
  ogType: "article",
  ogTitle: SEO_TITLE,
  ogDescription: DESCRIPTION,
  ogUrl: PATH,
  ogSiteName: "Assisted Stretching Perth | StretchFLEX",
  ogImage: { url: IMAGE.src, width: IMAGE.width, height: IMAGE.height, type: "image/jpeg" },
  publisher: "https://www.facebook.com/profile.php?id=61583797823853",
  published: WHEN,
  modified: WHEN,
  author: AUTHOR.name,
  section: TAGS[0],
  tags: TAGS,
  twitter: [
    ["Written by", AUTHOR.name],
    ["Est. reading time", `${MINUTES} minutes`],
  ],
  schema: {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Article",
        "@id": `${URL}#article`,
        isPartOf: { "@id": URL },
        author: { "@type": "Person", "@id": `${SITE}/#ray-mancini`, name: AUTHOR.name, url: `${SITE}${AUTHOR.href}` },
        headline: TITLE,
        description: DESCRIPTION,
        datePublished: WHEN,
        dateModified: WHEN,
        mainEntityOfPage: { "@id": URL },
        wordCount: WORDS,
        timeRequired: `PT${MINUTES}M`,
        publisher: { "@id": `${SITE}/#business` },
        image: [{ "@id": `${URL}#primaryimage` }, ...IMAGE_SHAPES],
        thumbnailUrl: IMAGE_URL,
        keywords: TAGS,
        articleSection: TAGS,
        about: [
          { "@type": "Thing", name: "Assisted stretching" },
          { "@type": "Thing", name: "Stretch therapy" },
          { "@type": "Thing", name: "Stretching classes" },
        ],
        inLanguage: "en-AU",
      },
      {
        "@type": "WebPage",
        "@id": URL,
        url: URL,
        name: SEO_TITLE,
        description: DESCRIPTION,
        isPartOf: { "@id": `${SITE}/#website` },
        primaryImageOfPage: { "@id": `${URL}#primaryimage` },
        image: { "@id": `${URL}#primaryimage` },
        thumbnailUrl: IMAGE_URL,
        datePublished: WHEN,
        dateModified: WHEN,
        breadcrumb: { "@id": `${URL}#breadcrumb` },
        inLanguage: "en-AU",
        potentialAction: [{ "@type": "ReadAction", target: [URL] }],
      },
      {
        "@type": "ImageObject",
        "@id": `${URL}#primaryimage`,
        inLanguage: "en-AU",
        url: IMAGE_URL,
        contentUrl: IMAGE_URL,
        width: IMAGE.width,
        height: IMAGE.height,
        caption: IMAGE.alt,
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${URL}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Home", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Blog", item: `${SITE}/blog` },
          { "@type": "ListItem", position: 3, name: TITLE },
        ],
      },
    ],
  },
  sitemap: { lastmod: WHEN },
};
