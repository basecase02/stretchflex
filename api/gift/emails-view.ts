// The studio's page of booking emails (./emails-report.ts, ./emails-log.ts): which arrived, which didn't and why, and a
// page for each one (its own link) with everything that happened to it, its booking in Acuity, and a
// form to correct the address and send it again. In the look of the other pages (./unfinished-view.ts).
//
//   GET  /api/gift/unfinished?view=emails   ?mail=bad|ok|wait|all&to=client|studio|all&kind=…&q=…&days=7|30|90|365
//   GET  /api/gift/unfinished/email?id=…    one email
//   POST /api/gift/unfinished/email/resend  sends it again
import { groupOf, isBlocked, kindOf, KINDS, mailFits, mailId, mailMatches, findMail, rawReason, resultOf, unsolved, whyOf, type Mail, type MailEvent, type MailRow } from "./emails-report";
import { isEmail, linkTo, MAIL, MAIL_TO, perth, type Ask, type MailTab, type MailTo } from "./unfinished-report";
import { ago, choose, count, current, dates, esc, hidden, icon, initials, note, PATH, topBar, views } from "./unfinished-view";

/** The most the page lists at once; the spreadsheet has them all. */
export const MOST = 1000;
const tag = (m: Pick<Mail, "status">) => `<span class="tag ${m.status === "complaint" ? "bad" : groupOf(m)}">${resultOf(m)}</span>`;
const linkOf = (m: { pk: string; sk: string }, more = "") => `${PATH}/email?id=${mailId(m)}${more}`;
const copy = (what: string, value: string) => `<button type="button" class="icon" data-copy="${esc(value)}" hidden aria-label="Copy ${what}" title="Copy ${what}">${icon("copy")}</button>`;
const acuityLink = (id: string) => `https://secure.acuityscheduling.com/appointments.php?action=detail&amp;id=${esc(id)}`;
const session = (m: Pick<MailRow, "session" | "time">) => [m.session && esc(m.session), m.time && esc(perth(m.time))].filter(Boolean).join("<br>");

function mailRow(m: MailRow, a: Ask, now: number) {
  const studio = m.audience === "studio", open = unsolved(m), address = m.to.join(", "), why = whyOf(m);
  return `<tr data-group="${m.group}" data-to="${esc(m.audience)}" data-kind="${esc(m.kind)}" data-find="${esc(findMail(m))}"${mailMatches(m, a) ? "" : " hidden"}>
<td><div class="who"><span class="face" aria-hidden="true">${esc(initials(m.name) || (studio ? "S" : "?"))}</span><span><b>${esc(m.name || (studio ? "Studio" : "No name"))}</b>${studio ? '<span class="soft small">Sent to the studio</span>' : `<span class="line">${esc(address)}${copy("email", address)}</span>`}</span></div></td>
<td><b>${esc(kindOf(m))}</b><br><span class="soft small">${session(m) || esc(m.subject)}</span></td>
<td><span class="tags">${tag(m)}</span>${why ? `<span class="small why">${esc(why)}</span>` : ""}${m.resent ? `<a class="small why" href="${linkOf(m.resent)}">Sent again ${ago(m.resent.createdAt, now)}: ${resultOf(m.resent).toLowerCase()}</a>` : ""}</td>
<td class="soft small"><span title="${esc(perth(m.sentAt ?? m.createdAt))}">${ago(m.sentAt ?? m.createdAt, now)}</span></td>
<td><a class="btn quiet" href="${linkOf(m)}" aria-label="${open ? "Fix and resend" : "See details"}: ${esc(kindOf(m))}, ${esc(m.name)}">${open ? "Fix and resend" : "See details"}</a></td></tr>`;
}

export function emailsPage(rows: MailRow[], a: Ask, o: { email: string; now: number; acuityDown: boolean; connected: boolean }) {
  const period = a.days === 365 ? "the last year" : `the last ${a.days} days`;
  const clients = rows.filter((m) => m.audience === "client");
  const lost = clients.filter(unsolved).length, arrived = clients.filter((m) => m.group === "ok").length;
  const fits = rows.filter((m) => mailFits(m, a)), shown = fits.filter((m) => mailMatches(m, a)).length;
  const inTab = (t: MailTab) => (t === "all" ? fits.length : fits.filter((m) => m.group === t).length);
  const filtered = Boolean(a.q || a.kind);
  const clear = linkTo(a, { q: "", kind: "" });
  // Every one that didn't arrive is always listed; the rest up to the most the page takes.
  let room = MOST;
  const listed = rows.filter((m) => m.group === "bad" || room-- > 0);
  const says = (key: string, title: string, text: string, button = "") => `<div data-why="${key}"${(filtered ? "filter" : a.mail) === key ? "" : " hidden"}><h2>${title}</h2><p>${text}</p>${button}</div>`;
  return `${topBar(o.email, "")}
<main>${views(a)}<div class="head"><div><h1>Emails</h1><p>${!clients.length ? `No booking emails to clients in ${period}.` : `<b>${arrived} of ${count(clients.length, "email")}</b> to clients arrived in ${period}. ${lost ? `<b>${lost} didn’t.</b>` : "Nothing needs fixing."}`}</p></div>${dates(a)}</div>
${o.connected ? "" : note("The booking emails aren’t connected to this copy of the site.", "")}${o.acuityDown ? note("We couldn’t reach Acuity just now, so some names and sessions may be missing.", "") : ""}
<section class="panel" id="list" style="scroll-margin-top:80px"><div class="row"><h2>Booking emails</h2><a class="btn" data-sheet href="${PATH}/download${linkTo(a)}">${icon("download")}Download spreadsheet</a></div>
<nav class="tabs" aria-label="Result">${(Object.keys(MAIL) as MailTab[]).map((t) => `<a data-mail-link="${t}" href="${linkTo(a, { mail: t })}#list"${current(t === a.mail)}>${MAIL[t]}<span>${inTab(t)}</span></a>`).join("")}</nav>
<form class="tools" role="search">${hidden("view", "emails")}${hidden("days", String(a.days))}${hidden("mail", a.mail)}<div class="find">${icon("search")}<label class="sr" for="q">Search</label><input id="q" name="q" type="search" value="${esc(a.q)}" placeholder="Search name, email, session or reason" autocomplete="off"><button type="button" class="icon" id="wipe" aria-label="Clear search"${a.q ? "" : " hidden"}>${icon("x")}</button></div>
${choose("kind", "Kind of email", "Any email", Object.entries(KINDS), a.kind)}<div class="pick"><label class="sr" for="to">Sent to</label><select id="to" name="to">${(Object.keys(MAIL_TO) as MailTo[]).map((t) => `<option value="${t}"${t === a.to ? " selected" : ""}>${MAIL_TO[t]}</option>`).join("")}</select>${icon("down")}</div></form>
<p class="showing soft small"><span id="count" aria-live="polite">${count(shown, "email")}</span><a id="clear" data-clear href="${clear}"${filtered ? "" : " hidden"}>Clear search and filters</a></p>
<table class="mails" data-ask="${esc(JSON.stringify({ days: a.days, mail: a.mail, to: a.to, kind: a.kind, q: a.q }))}"${shown ? "" : " hidden"}><thead><tr><th>Client</th><th>Email</th><th>Result and reason</th><th>Sent</th><th><span class="sr">Details</span></th></tr></thead><tbody>${listed.map((m) => mailRow(m, a, o.now)).join("")}</tbody></table>
<div class="none" id="none"${shown ? " hidden" : ""}>${says("bad", "Every email arrived", "An email that doesn’t arrive shows here, with the reason and a way to send it again.")}${says("ok", "None yet", "Emails show here once the client’s mail company has taken them.")}${says("wait", "Nothing waiting", "Emails on their way show here for a moment.")}${says("all", "No emails yet", "Emails about bookings show here as soon as they’re sent.")}${says("filter", "No match", "No emails match your search and filters.", `<a class="btn quiet" data-clear href="${clear}">Clear search and filters</a>`)}</div>
<p class="soft small" style="margin-top:16px">${listed.length < rows.length ? `The newest ${MOST.toLocaleString("en-AU")} are listed, and every one that didn’t arrive. The spreadsheet has them all. ` : ""}Booking emails only: confirmations, changes, reminders and thank-yous. Delivered means the client’s mail company took it; it can still land in their spam folder.</p></section></main>
<span id="said" class="sr" aria-live="polite"></span><template id="tick">${icon("check")}</template>`;
}

/** Everything that happened to an email, in order. */
function story(m: Mail): { at: string; title: string; text?: string; raw?: string; bad?: boolean }[] {
  const seen = new Set<string>();
  const events: MailEvent[] = m.log ?? Object.entries(m.delivery ?? {}).map(([to, status]) => ({ at: m.deliveryAt ?? "", to, status }));
  const own = new Set(m.to.map((t) => t.trim().toLowerCase()));
  const words: Record<string, string> = { delivered: "Delivered", bounced: "Refused", "soft-bounced": "Not taken", complaint: "Marked as spam", rejected: "Not sent", delayed: "Delayed" };
  return [
    { at: m.createdAt, title: m.again ? "Sent again from this page" : "Email made", text: m.again && m.by ? `By ${m.by}` : undefined },
    ...(m.sentAt ? [{ at: m.sentAt, title: "Sent", text: (m.attempts ?? 1) > 1 ? `After ${m.attempts} tries` : undefined }] : []),
    ...(!m.sentAt && m.lastError ? [{ at: m.failedAt ?? "", title: "Couldn’t be sent", text: `${m.attempts ?? 1} ${m.attempts === 1 ? "try" : "tries"} so far`, raw: m.lastError, bad: true }] : []),
    // Only the addresses it was for: our own hidden copy isn't the studio's concern. A report that came twice shows once.
    ...events.filter((e) => own.has(e.to) && !seen.has(`${e.to} ${e.status} ${e.reason}`) && seen.add(`${e.to} ${e.status} ${e.reason}`)).map((e) => ({ at: e.at, title: words[e.status] ?? e.status, text: e.to, raw: e.reason, bad: e.status !== "delivered" })),
  ];
}

export type OneMail = { mail: MailRow; others: MailRow[] };
const ERRORS: Record<string, string> = {
  address: "That address doesn’t look right. Please check it.", twice: "It was sent a moment ago. Give it a minute before sending it again.", missing: "We couldn’t find this email.",
  failed: "It couldn’t be sent just now. It will be tried again by itself every 10 minutes.", down: "We couldn’t send it just now. Please try again in a minute.",
};
export function emailPage({ mail: m, others }: OneMail, a: Ask, o: { email: string; now: number; site: string; sent: boolean; error: string; typed?: { to: string; note: string } }) {
  const studio = m.audience === "studio", why = whyOf(m), blocked = isBlocked(m), raw = rawReason(m);
  const past = m.time && Date.parse(m.time.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")) < o.now;
  const fresh = m.group === "wait" && o.now - Date.parse(m.createdAt) < 3 * 60_000;
  const careful = [
    blocked ? "This address is blocked, so sending to it again won’t work. Type a different one." : "",
    m.cancelled && m.kind !== "cancelled" ? "This booking has been cancelled." : past && m.kind !== "followup" ? "This session is over." : "",
    others.some((x) => x.audience === m.audience && !x.again && x.createdAt > m.createdAt) ? "There is a newer email about this booking, below." : "",
  ].filter(Boolean);
  const fact = (k: string, v: string) => (v ? `<dt>${k}</dt><dd>${v}</dd>` : "");
  return `${topBar(o.email, "")}
<main>${views({ ...a, view: "emails" })}<p class="back"><a href="${PATH}${linkTo({ ...a, view: "emails" })}">${icon("down")}All emails</a></p>
<div class="head"><div><h1>${esc(kindOf(m))}</h1><p>To ${studio ? "the studio" : `<b>${esc(m.name || m.to.join(", "))}</b>`}, ${esc(perth(m.sentAt ?? m.createdAt))}</p></div></div>
${o.sent ? note(`Sent to ${m.to.join(", ")}.`, "good") : ""}${o.error ? note(ERRORS[o.error] ?? ERRORS.down) : ""}
<div class="two one-mail"><section class="panel"${fresh ? " data-wait" : ""}><div class="row"><h2>What happened</h2><span class="tags">${tag(m)}</span></div>
${why ? `<p class="reason"><b>Reason</b>${esc(why)}</p>` : fresh ? '<p class="soft" style="margin-top:10px">This page updates by itself when their mail company answers.</p>' : ""}
<ol class="log">${story(m).map((e) => `<li${e.bad ? ' class="bad"' : ""}><b>${e.title}</b><span class="soft small">${esc([e.at && perth(e.at), e.text].filter(Boolean).join(" · "))}</span>${e.raw ? `<code>${esc(e.raw)}</code>` : ""}</li>`).join("")}</ol>
<dl class="facts">${fact("Sent to", esc(m.to.join(", ")))}${fact("Subject", esc(m.subject))}${fact("Client", esc(m.name))}${fact("Phone", m.phone ? `<a href="tel:${esc(m.phone.replace(/[^\d+]/g, ""))}">${esc(m.phone)}</a>` : "")}${fact("Session", session(m))}</dl>
<div class="ways">${m.appointment ? `<a class="btn quiet" href="${acuityLink(m.appointment)}" target="_blank" rel="noopener noreferrer">Open booking in Acuity</a>` : ""}<button type="button" class="btn quiet" data-copy="${esc(`${o.site}${linkOf(m)}`)}" hidden>${icon("copy")}Copy link to this log</button></div></section>
<section class="panel" id="resend"><h2>${m.group === "bad" ? "Fix and resend" : "Send it again"}</h2>${careful.map((t) => note(t, "")).join("")}
<form class="again" method="post" action="${PATH}/email/resend">${hidden("id", mailId(m))}
<label>Send to<input name="to" type="${m.to.length > 1 ? "text" : "email"}" value="${esc(o.typed?.to ?? m.to.join(", "))}" required maxlength="400" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
<label><span>Add a line on top <em class="soft">(optional)</em></span><textarea name="note" rows="3" maxlength="500" placeholder="e.g. Sorry, we had the wrong email for you.">${esc(o.typed?.note ?? "")}</textarea></label>
<button class="btn" data-busy="Sending…">${icon("mail")}Send email</button></form>
${!studio && m.appointment ? `<p class="soft small" style="margin-top:14px">This sends this email once. If the address was wrong, <a href="${acuityLink(m.appointment)}" target="_blank" rel="noopener noreferrer">change it in Acuity too</a>, so the next emails reach them.</p>` : ""}</section></div>
${others.length ? `<section class="panel"><h2>Other emails about this booking</h2><ul class="more">${others.map((x) => `<li><a href="${linkOf(x)}"><span><b>${esc(kindOf(x))}</b><span class="soft small">${x.audience === "studio" ? "To the studio" : esc(x.to.join(", "))} · ${esc(perth(x.sentAt ?? x.createdAt))}${x.again ? " · sent again" : ""}</span></span>${tag(x)}</a></li>`).join("")}</ul></section>` : ""}
${m.text ? `<section class="panel"><details class="means" style="margin:0"><summary>Read the email${icon("down")}</summary><pre class="words">${esc(m.text)}</pre></details></section>` : ""}
<p class="soft small" style="margin-top:16px">${raw ? "The grey lines are the mail company’s own words, for whoever looks after your email. " : ""}Log reference: ${esc(m.pk)} ${esc(m.sk)}</p></main>
<span id="said" class="sr" aria-live="polite"></span><template id="tick">${icon("check")}</template>`;
}
export const goodAddresses = (text: string) => {
  const list = text.split(/[,;\s]+/).filter(Boolean);
  return list.length && list.length <= 5 && list.every((t) => isEmail(t)) ? list : null;
};
