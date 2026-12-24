// The look of the membership emails: the same as the booking emails (../notify/emails.ts), so a
// member's welcome and a booking's confirmation read as one studio. That file keeps its building
// blocks to itself, so the same ones are set out here: the logo over a white card on the pale
// ground, the blue framed panel with the one thing the reader looks for set large (there the
// session's time, here the membership code), facts in rows, pill buttons, and the studio's footer.
// A member's email has the panel; the studio's is plain and scannable, every fact on its own line.
// Tables and inline styles throughout, so they hold up in Gmail, Outlook and Apple Mail.
import { ADDRESS, PHONE, SITE_URL } from "../../src/content/site";

const NAVY = "#06314e";
const BLUE = "#0f75bc";
const ROSE = "#e6eff8";
const GROUND = "#dde7f1";
const SOFT = "#3e5c70";
const RULE = "#d6e2ec";
const DISPLAY = "'Lilita One','Arial Rounded MT Bold','Arial Black',Arial,sans-serif";
const SANS = "'Albert Sans','Helvetica Neue',Helvetica,Arial,sans-serif";

export const WHY_MEMBER = "You're receiving this because you have a membership with StretchFLEX.";
export const WHY_STUDIO = "Sent by the StretchFLEX membership system to the studio.";

export type Letter = {
  /** Who reads it. A member's has the blue panel and the sign-off; the studio's is plain. */
  for: "member" | "studio";
  title: string;
  intro: string;
  /** In a member's email: the one thing they look for, large in the panel (their code), under its label. */
  big?: { label: string; value: string };
  /** A line under it in the panel. */
  line?: string;
  rows?: [label: string, value: string][];
  /** The first is the main one (navy); the rest are quiet. */
  buttons?: [href: string, label: string][];
  /** "How it works": a bold label and a sentence each. */
  facts?: { label: string; text: string }[];
  /** Paragraphs under everything else (the studio's phone number and email are linked). */
  after?: string[];
  /** The line under the footer saying why they got it. */
  why?: string;
};

const esc = (t: unknown) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** Escaped, with the studio's phone number, its email and any page of the site as links. */
const linked = (t: string) =>
  esc(t)
    .replace(/\bstretchflex\.au\/[a-z0-9/-]+/g, (page) => `<a href="https://${page}" style="color:${BLUE};">${page}</a>`)
    .replace(PHONE.label, `<a href="${PHONE.href}" style="color:${BLUE};font-weight:700;white-space:nowrap;text-decoration:none;">${PHONE.label}</a>`)
    .replace(/info@stretchflex\.au/, `<a href="mailto:info@stretchflex.au" style="color:${BLUE};">info@stretchflex.au</a>`);

/** The wordmark, from this API (./handler.ts serves it), as the booking emails take theirs from their own. */
function logo() {
  const src = `${process.env.SITE_ORIGIN ?? SITE_URL}/api/gift/email/logo.png`;
  return `<img src="${esc(src)}" width="168" height="36" alt="StretchFLEX" style="display:block;border:0;outline:none;font-family:Arial,sans-serif;font-size:24px;font-weight:bold;font-style:italic;color:${BLUE};">`;
}

function page(o: { title: string; preheader: string; hero?: string; body: string; why: string }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light"><title>${esc(o.title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Albert+Sans:wght@400;600;700&amp;family=Lilita+One&amp;display=swap" rel="stylesheet">
<style>
@media (max-width:620px){
 .pad{padding-left:22px!important;padding-right:22px!important}
 .hero{padding:26px 22px 26px!important}
 .big{font-size:42px!important;line-height:46px!important}
 .h1{font-size:28px!important;line-height:32px!important}
 .stack,.stack tbody,.stack tr,.stack td{display:block!important;width:100%!important}
 .stack td.gap{height:10px!important}
 .btn a{display:block!important;text-align:center!important}
 .lab{width:96px!important}
}
a{color:${BLUE}}
</style></head>
<body style="margin:0;padding:0;background:${GROUND};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(o.preheader)}${"&#8199;&#65279;&#847; ".repeat(40)}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="${GROUND}" style="background:${GROUND};">
<tr><td align="center" style="padding:28px 12px 36px;">
<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;">
<tr><td style="padding:0 6px 18px;">${logo()}</td></tr>
<tr><td bgcolor="#ffffff" style="background:#ffffff;border-radius:28px;padding:10px;">
${o.hero ?? ""}
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="pad" style="padding:${o.hero ? "26px" : "22px"} 26px 26px;font-family:${SANS};color:${NAVY};font-size:15px;line-height:23px;">
${o.body}
</td></tr></table>
</td></tr>
<tr><td style="padding:20px 8px 0;font-family:${SANS};font-size:12px;line-height:19px;color:${SOFT};">
StretchFLEX, ${esc(ADDRESS)}<br>
<a href="${PHONE.href}" style="color:${SOFT};">${PHONE.label}</a> &nbsp;|&nbsp; <a href="mailto:info@stretchflex.au" style="color:${SOFT};">info@stretchflex.au</a> &nbsp;|&nbsp; <a href="${SITE_URL}" style="color:${SOFT};">stretchflex.au</a><br>
${esc(o.why)}
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/** The blue framed panel: the heading, then the code large under its label. */
function hero(o: { heading: string; big?: Letter["big"]; line?: string }) {
  const image = "background-image:radial-gradient(115% 80% at 50% 20%,#1b87d4 0%,#0f75bc 46%,#0b63a3 100%);";
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr><td class="hero" bgcolor="${BLUE}" style="background:${BLUE};${image}border-radius:22px;padding:30px 30px 30px;font-family:${SANS};color:#ffffff;">
<div class="h1" style="font-family:${DISPLAY};font-size:32px;line-height:36px;color:#ffffff;">${esc(o.heading)}</div>
${o.big ? `<div style="padding-top:22px;font-size:17px;line-height:22px;font-weight:700;color:#d9ebf9;">${esc(o.big.label)}</div>
<div class="big" style="font-family:${DISPLAY};font-size:52px;line-height:58px;letter-spacing:3px;color:#ffffff;">${esc(o.big.value)}</div>` : ""}
${o.line ? `<div style="padding-top:${o.big ? "10px" : "16px"};font-size:16px;line-height:23px;color:#e6f1fb;">${esc(o.line)}</div>` : ""}
</td></tr></table>`;
}

function rows(list: [string, string][]) {
  const shown = list.filter(([, v]) => v);
  if (!shown.length) return "";
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 20px;">
${shown
  .map(
    ([k, v], i) => `<tr><td class="lab" valign="top" style="padding:10px 14px 10px 0;width:128px;font-family:${SANS};font-size:14px;line-height:21px;color:${SOFT};${i ? `border-top:1px solid ${RULE};` : ""}">${esc(k)}</td>
<td valign="top" style="padding:10px 0;font-family:${SANS};font-size:15px;line-height:21px;font-weight:600;color:${NAVY};${i ? `border-top:1px solid ${RULE};` : ""}">${linked(v)}</td></tr>`,
  )
  .join("\n")}
</table>`;
}

function buttons(list: [string, string][]) {
  const shown = list.filter(([href]) => href);
  if (!shown.length) return "";
  const one = ([href, label]: [string, string], i: number) =>
    `<td class="btn" style="border-radius:999px;background:${i === 0 ? NAVY : ROSE};"><a href="${esc(href)}" style="display:inline-block;padding:14px 24px;font-family:${SANS};font-size:15px;line-height:20px;font-weight:700;color:${i === 0 ? "#ffffff" : NAVY};text-decoration:none;border-radius:999px;">${esc(label)}</a></td>`;
  return `<table role="presentation" class="stack" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 14px;"><tr>${shown.map((b, i) => (i ? `<td class="gap" style="width:10px;"></td>` : "") + one(b, i)).join("")}</tr></table>`;
}

const p = (t: string, style = "") => `<p style="margin:0 0 14px;font-family:${SANS};font-size:15px;line-height:23px;color:${NAVY};${style}">${t}</p>`;
const small = (t: string) => p(t, `font-size:13px;line-height:20px;color:${SOFT};`);
const h2 = (t: string) => `<div style="padding:10px 0 10px;font-family:${DISPLAY};font-size:22px;line-height:26px;color:${NAVY};">${esc(t)}</div>`;
const rule = `<div style="height:1px;line-height:1px;font-size:1px;background:${RULE};margin:8px 0 18px;">&nbsp;</div>`;

/** One email, as HTML and as plain text. */
export function letter(o: Letter): { html: string; text: string } {
  const member = o.for === "member";
  const facts = o.facts?.length ? [h2("How it works"), ...o.facts.map((f) => p(`<strong>${esc(f.label)}.</strong> ${esc(f.text)}`))].join("\n") : "";
  const body = member
    ? [
        p(linked(o.intro)),
        rows(o.rows ?? []),
        buttons(o.buttons ?? []),
        facts ? `${rule}${facts}` : "",
        o.after?.length ? rule + o.after.map((x) => small(linked(x))).join("\n") : "",
        p("See you soon,<br>The StretchFLEX team", "margin:6px 0 0;"),
      ]
    : [
        `<div class="h1" style="font-family:${DISPLAY};font-size:30px;line-height:34px;color:${NAVY};padding:6px 0 10px;">${esc(o.title)}</div>`,
        p(linked(o.intro)),
        rows(o.rows ?? []),
        buttons(o.buttons ?? []),
        ...(o.after ?? []).map((x) => small(linked(x))),
      ];
  const html = page({
    title: o.title,
    preheader: o.intro,
    hero: member ? hero({ heading: o.title, big: o.big, line: o.line }) : undefined,
    body: body.filter(Boolean).join("\n"),
    why: o.why ?? (member ? WHY_MEMBER : WHY_STUDIO),
  });
  const text = [
    o.title,
    "",
    ...(o.big ? [`${o.big.label}: ${o.big.value}`] : []),
    ...(o.line ? [o.line] : []),
    ...(o.big || o.line ? [""] : []),
    o.intro,
    "",
    ...(o.rows ?? []).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    ...(o.buttons?.length ? ["", ...o.buttons.filter(([href]) => href).map(([href, label]) => `${label}: ${href}`)] : []),
    ...(o.facts?.length ? ["", "How it works", ...o.facts.map((f) => `- ${f.label}. ${f.text}`)] : []),
    ...(o.after?.length ? ["", ...o.after] : []),
    "",
    ...(member ? ["See you soon,", "The StretchFLEX team", ""] : []),
    `StretchFLEX, ${ADDRESS}`,
    `${PHONE.label} | info@stretchflex.au | stretchflex.au`,
  ]
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
  return { html, text };
}
