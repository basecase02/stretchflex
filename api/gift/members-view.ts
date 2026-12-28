// The studio's page of members (memberships bought online, ./membership.ts), beside the
// unfinished bookings and in the same look (./unfinished-view.ts). Behind the same sign-in.
//
//   GET  /api/gift/unfinished/members            ?tab=active|hold|attention|ended|all&days=7|30|90|365&lead=contact|contacted|later
//   GET  /api/gift/unfinished/members/download   the members in that tab, as a spreadsheet (CSV); with ?list=joining, the people who didn't finish joining
//   POST /api/gift/unfinished/members/lead       ticks someone who didn't finish joining off as contacted, puts them back, or deletes their details
//
// Each running membership also shows its sessions, live from Acuity (memberSessions in
// ./membership.ts): how many are left this week, the next booking and the last one.
//
// Above the members, the visits to the Join page, as the bookings page shows its visits: where
// people leave, the people who typed their name, phone and email there and left (to contact, as
// the bookings page lists its people), each day, by membership and by device.
import { PLANS } from "../../src/content/memberships";
import { therapistFor } from "../../src/lib/therapist";
import type { JoinReport, Lead, LeadTab, MemberSessions, StudioMember } from "./membership";
import { acuityTime, JOIN_STEPS, joinStepOf, LEAD_TABS, longDay } from "./membership";
import { DAYS, digits, isEmail, perth, VIEWS, type View } from "./unfinished-report";
import { chart, ENDS, esc, figures, hidden, icon, LOGO, PATH } from "./unfinished-view";

export const MEMBER_TABS = { active: "Active", hold: "On hold", attention: "Needs you", ended: "Ended", all: "All" } as const;
export type MemberTab = keyof typeof MEMBER_TABS;
export const readTab = (q: URLSearchParams): MemberTab => {
  const t = q.get("tab") ?? "";
  return t in MEMBER_TABS ? (t as MemberTab) : "active";
};
/** The dates the visits cover, as on the bookings page. */
export const readDays = (q: URLSearchParams) => DAYS.find((d) => d === Number(q.get("days"))) ?? 30;
/** Which of the people who didn't finish joining are shown. */
export const readLead = (q: URLSearchParams): LeadTab => {
  const t = q.get("lead") ?? "";
  return t in LEAD_TABS ? (t as LeadTab) : "contact";
};
/** The page's address for a view of it, without the path; what is as usual is left out. */
export const membersQuery = (tab: MemberTab, days: number, lead: LeadTab = "contact") => `?tab=${tab}&days=${days}${lead === "contact" ? "" : `&lead=${lead}`}`;
const here = (tab: MemberTab, days: number, lead: LeadTab = "contact") => `${PATH}/members${membersQuery(tab, days, lead)}`;
const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : 0);

const STATUS: Record<StudioMember["status"], string> = { active: "Active", "cancel-requested": "Asked to cancel", stopped: "Stopped", cancelled: "Cancelled" };
/** A hold to come or running now (a finished one is history). */
const holdOf = (m: StudioMember) => (m.status === "active" && m.hold && m.hold.state !== "done" ? m.hold : null);
/** Their weekly payment is taken by Square (api/gift/member-square.ts): a hold and a cancel are made there by the site itself, with nothing for the studio to do by hand. */
const onSquare = (m: StudioMember) => m.billing === "square";
/** The studio has a payment date to move in Acuity for a hold (it can once the payment before has been taken), or a payment taken during one to refund. */
const holdAsks = (m: StudioMember) => {
  const h = holdOf(m);
  return h ? (h.charged ? "refund" : !onSquare(m) && h.state === "booked" && h.toMove && h.canMove ? "move" : "") : "";
};
/** Notice given before the minimum term was finished, with its payments still to come: nothing to do in Acuity yet. */
const waitingToEnd = (m: StudioMember) => m.status === "cancel-requested" && Boolean(m.cancelAt) && m.weeksPaid < m.weeks;
const needsYou = (m: StudioMember) => (m.status === "cancel-requested" && !waitingToEnd(m) && !onSquare(m)) || m.status === "stopped" || Boolean(holdAsks(m));
export const inTab = (m: StudioMember, t: MemberTab) =>
  t === "all" ||
  (t === "active"
    ? m.status === "active" || m.status === "cancel-requested"
    : t === "hold"
      ? Boolean(holdOf(m))
      : t === "attention"
        ? needsYou(m)
        : m.status === "stopped" || m.status === "cancelled");

const nameOf = (m: StudioMember) => `${m.firstName} ${m.lastName}`.trim();
const initials = (name: string) => name.split(/\s+/).filter((w) => /^\p{L}/u.test(w)).slice(0, 2).map((w) => [...w][0].toUpperCase()).join("");
const day = (iso: string) => (iso ? longDay(Date.parse(iso)) : "");
const dayOf = (perth: string) => longDay(Date.parse(`${perth}T00:00:00+08:00`));
const weekEnds = (m: StudioMember) => {
  const t = acuityTime(m.expiration);
  return Number.isFinite(t) ? longDay(t) : "";
};
const money = (n: number) => `$${n.toLocaleString("en-AU")}`;
const copy = (what: string, value: string) => `<button type="button" class="icon" data-copy="${esc(value)}" hidden aria-label="Copy ${what}" title="Copy ${what}">${icon("copy")}</button>`;

/** A hold in words: when, when payments start again, and what the studio still has to do in Acuity. */
function holdText(m: StudioMember) {
  const h = holdOf(m);
  if (!h) return "";
  const todo = holdAsks(m);
  return `${h.state === "on" ? "On hold" : "Hold booked"} ${esc(dayOf(h.from))} to ${esc(dayOf(h.to))}. Payments start again ${esc(dayOf(h.resume))}.${
    todo === "refund"
      ? ` Charged during the hold: refund it in ${onSquare(m) ? "Square" : "Acuity"}.`
      : todo === "move"
        ? ` Move the next payment date to ${esc(dayOf(h.resume))} in Acuity.`
        : onSquare(m)
          ? " Nothing for you to do."
          : h.state === "booked" && h.toMove
            ? " We’ll email you when the date can be moved."
            : ""
  }`;
}

function statusOf(m: StudioMember) {
  const hold = holdOf(m);
  const more =
    m.status === "cancel-requested"
      ? onSquare(m)
        ? waitingToEnd(m)
          ? `Asked ${esc(day(m.cancelRequestedAt ?? ""))}. Ends ${esc(dayOf(m.cancelAt!))}, with the minimum term: payments stop by themselves after the one on ${esc(dayOf(m.cancelFrom))}.`
          : `Asked ${esc(day(m.cancelRequestedAt ?? ""))}. Ends ${esc(weekEnds(m) || "when the week ends")}: payments stop by themselves.`
        : waitingToEnd(m)
        ? `Asked ${esc(day(m.cancelRequestedAt ?? ""))}. Ends ${esc(dayOf(m.cancelAt!))}, with the minimum term: cancel it in Acuity after the payment on ${esc(dayOf(m.cancelFrom))}.`
        : `Asked ${esc(day(m.cancelRequestedAt ?? ""))}. Cancel it in Acuity before ${esc(weekEnds(m) || "the week ends")}.`
      : m.status === "stopped"
        ? `${esc(day(m.stoppedAt ?? ""))}.${m.owed.left ? ` ${m.owed.left} payment${m.owed.left === 1 ? "" : "s"} (${money(m.owed.amount)}) still owed.` : ""}`
        : m.status === "cancelled"
          ? esc(day(m.stoppedAt ?? ""))
          : hold
            ? holdText(m)
            : weekEnds(m)
              ? `Paid until ${esc(weekEnds(m))}`
              : "";
  return `<span class="badge ${m.status}">${hold?.state === "on" ? "On hold" : STATUS[m.status]}</span>${more ? `<br><span class="soft small">${more}</span>` : ""}`;
}

/** null: Acuity couldn't be reached. A member with no entry isn't running (stopped or cancelled). */
type Sessions = Map<string, MemberSessions> | null;
const leftOf = (s: MemberSessions) => s.left.map((l) => (l.left === null ? `${l.each} × ${l.name} a week` : `${l.left} of ${l.each} ${l.name} left`));

/** A member's sessions: what's left this week, the next booking and the last one. */
function sessionsOf(m: StudioMember, all: Sessions) {
  const s = all?.get(m.id);
  if (!s) return `<span class="soft small">${!all && (m.status === "active" || m.status === "cancel-requested") ? "Acuity couldn’t be reached" : "Not running"}</span>`;
  const [next, ...more] = s.next;
  const left = s.left.map((l) => `<span class="small">${l.left === null ? `${l.each} × ${esc(l.name)} a week` : `<b>${l.left} of ${l.each}</b> ${esc(l.name)} left`}</span>`).join("<br>");
  const ahead = next ? `Next: ${esc(next.when)}${next.with ? ` with ${esc(next.with)}` : ""}${more.length ? `, and ${more.length} more` : ""}` : "Nothing booked ahead";
  return `${left}<br><span class="soft small">${ahead}${s.last ? `<br>Last: ${esc(s.last.when)}` : ""}</span>`;
}

/** The answer to the gender question given on the Join page, and the therapist it means (the studio's rule). "" if it wasn't asked. */
const genderLine = (gender?: string) => (gender ? `<span class="soft small">${esc(gender)} · with ${esc(therapistFor(gender).name)}</span>` : "");

function row(m: StudioMember, sessions: Sessions) {
  const name = nameOf(m), dial = m.phone.replace(/[^\d+]/g, "");
  const share = Math.min(100, Math.round((m.weeksPaid / Math.max(1, m.weeks)) * 100));
  // Their code is read from Acuity with their sessions (it isn't kept in our table).
  const code = sessions?.get(m.id)?.code ?? "", running = m.status === "active" || m.status === "cancel-requested";
  const find = [name, m.email, m.phone, m.planName, code, STATUS[m.status]].join(" ").toLowerCase();
  return `<tr data-find="${esc(find)}">
<td><div class="who"><span class="face" aria-hidden="true">${esc(initials(name) || "?")}</span><span><b>${esc(name || "No name given")}</b>${m.email ? `<span class="line"><a href="mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent("Your StretchFLEX membership")}">${icon("mail")}${esc(m.email)}</a>${copy("email", m.email)}</span>` : ""}${m.phone ? `<span class="line"><a href="tel:${esc(dial)}">${icon("phone")}${esc(m.phone)}</a>${copy("phone number", m.phone)}</span>` : ""}${genderLine(m.gender)}</span></div></td>
<td><b>${esc(m.planName)}</b> <span class="soft">${esc(m.price)}/week</span><br><span class="soft small">Joined ${esc(day(m.joinedAt))}</span></td>
<td><span class="meter${share >= 100 ? " full" : ""}" aria-hidden="true"><i style="width:${share}%"></i></span><span class="small">${m.weeksPaid} of ${m.weeks} weekly payments</span><br><span class="soft small">${m.termDone ? "Minimum term complete" : `Can cancel from ${esc(dayOf(m.cancelFrom))}`}</span></td>
<td>${sessionsOf(m, sessions)}</td>
<td>${statusOf(m)}</td>
<td>${code ? `<span class="line"><span class="code">${esc(code)}</span>${copy("code", code)}</span>` : `<span class="soft small">${!running ? "Not running" : sessions ? (onSquare(m) ? "None this week" : "Not in Acuity") : "Acuity couldn’t be reached"}</span>`}</td></tr>`;
}

/** Visits to the Join page and where they stopped, in the look of the bookings page's "Where people leave". */
function journey(r: JoinReport) {
  const part = (n: number) => (r.visits ? (n / r.visits) * 100 : 0);
  const legs = JOIN_STEPS.map(({ name, leg }, i) => {
    const left = r.left[i], on = r.reached[i] - left;
    return `<div class="leg ${leg}"><span class="name">${name}</span><span class="bars" aria-hidden="true">${left ? `<i class="l" style="--s:${part(left)}%"></i>` : ""}${on ? `<i${left ? "" : ' class="only"'} style="--s:${part(on)}%"></i>` : ""}</span><span class="got"><b>${r.reached[i]}</b> got here</span><span class="went">${left ? `${left} left here` : "Nobody left here"}</span></div>`;
  });
  const website = JOIN_STEPS.filter((s) => s.where !== "Acuity").length;
  return `<section class="panel" aria-labelledby="trip"><div class="row"><h2 id="trip">Where people leave</h2><p class="key"><span><i></i>Carried on</span><span><i class="l"></i>Left here</span></p></div>
<div class="trip" style="--cols:${JOIN_STEPS.length + 1}"><span class="where w1" style="--span:${website}">On your website</span><span class="where w2" style="--span:${JOIN_STEPS.length - website}">${r.square ? "On Square" : "In Acuity"}</span><span class="w3"></span>${legs.join("")}<div class="leg end"><span class="name">Joined</span><span class="bars" aria-hidden="true">${r.joined ? `<i class="only" style="--s:${part(r.joined)}%"></i>` : ""}</span><span class="got"><b>${r.joined}</b> joined</span><span class="went">${percent(r.joined, r.visits)}% of visits</span></div></div>
<p class="soft small" style="margin-top:14px">Every visit to the Join page, counted 30 minutes after it stops. People who typed their details and left are listed under Didn’t finish joining. Everyone who joins is listed under Memberships.</p></section>`;
}

const planOf = (r: { plan: string }) => PLANS.find((p) => p.slug === r.plan);
const leadName = (r: { firstName?: string; lastName?: string }) => `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim();
const ago = (iso: string, now: number) => {
  const minutes = Math.max(1, Math.round((now - Date.parse(iso)) / 60_000));
  const [n, unit] = minutes < 60 ? [minutes, "minute"] : minutes < 1440 ? [Math.round(minutes / 60), "hour"] : [Math.round(minutes / 1440), "day"];
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
};

/** Someone who typed their details on the Join page and left, as the bookings page shows its people. */
function leadRow(p: Lead, now: number, back: string) {
  const name = leadName(p), plan = planOf(p), at = joinStepOf(p), phone = p.phone ?? "", email = p.email ?? "";
  const dial = phone.replace(/[^\d+]/g, "");
  const undo = p.tab === "contacted";
  const act = (more: string, button: string) => `<form method="post" action="${PATH}/members/lead">${hidden("id", p.id)}${hidden("back", back)}${more}${button}</form>`;
  return `<tr>
<td><div class="who"><span class="face" aria-hidden="true">${esc(initials(name) || "?")}</span><span><b>${esc(name || "No name given")}</b><span class="soft small ago">${ago(p.updatedAt, now)}</span></span></div></td>
<td>${email ? `<div class="line">${isEmail(email) ? `<a href="mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Your StretchFLEX membership")}">${icon("mail")}${esc(email)}</a>${copy("email", email)}` : esc(email)}</div>` : ""}${phone ? `<div class="line">${digits(phone).length >= 8 ? `<a href="tel:${esc(dial)}">${icon("phone")}${esc(phone)}</a>${copy("phone number", phone)}` : esc(phone)}</div>` : ""}${genderLine(p.gender)}</td>
<td>${plan ? `<b>${esc(plan.name)}</b> <span class="soft">${esc(plan.price)}/week</span>` : '<span class="soft">Not chosen</span>'}</td>
<td><span class="dots" style="--n:${JOIN_STEPS.length}" aria-hidden="true">${JOIN_STEPS.map((x) => `<i${x.step < at.step ? ' class="on"' : x.step === at.step ? ' class="at"' : ""}></i>`).join("")}</span><span class="at-name">${at.name}</span><span class="soft small">${at.where === "Acuity" ? (p.square ? "On Square’s payment page" : "In Acuity") : "On your website"}, step ${at.step} of ${JOIN_STEPS.length}</span></td>
<td class="seen"><span title="${esc(perth(p.updatedAt))}">${ago(p.updatedAt, now)}</span></td>
<td><div class="acts">${p.tab === "contact" || undo ? act(undo ? hidden("undo", "1") : "", `<button class="btn quiet" aria-label="${undo ? "Put back" : "Mark as contacted"}: ${esc(name)}">${icon(undo ? "undo" : "check")}${undo ? "Put back" : "Mark contacted"}</button>`) : ""}<details class="gone"><summary class="btn quiet" aria-label="Delete the details of ${esc(name)}">Delete</summary><div class="sure"><p>Delete ${esc(name || "this person")}’s details for good?</p>${act(hidden("remove", "1"), `<button class="btn">Yes, delete</button>`)}</div></details></div></td></tr>`;
}

/** The people who typed their details on the Join page and left: to contact, contacted, and those who joined since. */
function leads(r: JoinReport, tab: MemberTab, o: { days: number; lead: LeadTab; now: number }) {
  const back = membersQuery(tab, o.days, o.lead);
  const list = r.people.filter((p) => p.tab === o.lead);
  const empty: Record<LeadTab, [string, string]> = {
    contact: ["Nobody to contact", "People who type their details on the Join page, tick the box to agree and leave without paying show here 30 minutes later."],
    contacted: ["Nobody marked as contacted yet", "When you’ve called or emailed someone, mark them and they move here."],
    later: ["Nobody yet", "Someone who joins after leaving moves here by itself."],
  };
  return `<section class="panel" id="joining" style="scroll-margin-top:80px"><div class="row"><h2>Didn’t finish joining</h2>${list.length ? `<a class="btn" href="${PATH}/members/download${back}&list=joining">${icon("download")}Download spreadsheet</a>` : ""}</div>
<nav class="tabs" aria-label="People who didn’t finish joining">${(Object.keys(LEAD_TABS) as LeadTab[]).map((t) => `<a href="${here(tab, o.days, t)}#joining"${t === o.lead ? ' aria-current="true"' : ""}>${LEAD_TABS[t]}<span>${r.count(t)}</span></a>`).join("")}</nav>
${list.length ? `<p class="showing soft small">${list.length} ${list.length === 1 ? "person" : "people"}. They typed their details on the Join page and left before paying. Their details delete themselves 12 months after their last visit.</p>
<table class="leads"><thead><tr><th>Name</th><th>Contact</th><th>Membership</th><th>Left at</th><th class="seen">Last seen</th><th><span class="sr">Action</span></th></tr></thead><tbody>${list.map((p) => leadRow(p, o.now, back)).join("")}</tbody></table>` : `<div class="none"><h2>${empty[o.lead][0]}</h2><p>${empty[o.lead][1]}</p></div>`}</section>`;
}

/** The people who didn't finish joining, in a tab, as a spreadsheet: one row each. */
export function leadsSheet(r: JoinReport, lead: LeadTab) {
  const stamp: Intl.DateTimeFormatOptions = { weekday: undefined, year: "numeric" };
  const head = ["Name", "Email", "Phone", "Gender", "Therapist", "Membership", "Weekly price", "Left at", "Where", "Last seen (Perth)", "Status"];
  const rows = r.people.filter((p) => p.tab === lead).map((p) => [leadName(p), p.email ?? "", p.phone ?? "", p.gender ?? "", p.gender ? therapistFor(p.gender).name : "", planOf(p)?.name ?? "", planOf(p)?.price ?? "", joinStepOf(p).name, p.square && joinStepOf(p).where === "Acuity" ? "Square" : joinStepOf(p).where, perth(p.updatedAt, stamp), LEAD_TABS[p.tab]]);
  return "\ufeff" + [head, ...rows].map((row) => row.map(sheetCell).join(",")).join("\r\n") + "\r\n";
}

/** What needs the studio, above the list: holds and cancellations to make in Acuity, and memberships that stopped early. */
function asks(list: StudioMember[]) {
  const items = list.flatMap((m) => {
    const name = esc(nameOf(m) || m.email);
    const todo = holdAsks(m);
    if (todo === "refund")
      return [`<p class="note bad">${icon("alert")}<span><b>${name}</b> was charged on ${esc(dayOf(m.hold!.from))}, during their ${esc(m.planName)} hold (${esc(dayOf(m.hold!.from))} to ${esc(dayOf(m.hold!.to))}). ${onSquare(m) ? "Refund that payment in Square." : `Refund that payment in Acuity and change the next payment date to ${esc(dayOf(m.hold!.resume))} (Subscribers, then ${name}).`}</span></p>`];
    if (todo === "move")
      return [`<p class="note">${icon("alert")}<span><b>${name}</b>’s ${esc(m.planName)} membership goes on hold ${esc(dayOf(m.hold!.from))} to ${esc(dayOf(m.hold!.to))}. Change the next payment date in Acuity from ${esc(dayOf(m.hold!.from))} to ${esc(dayOf(m.hold!.resume))} (Subscribers, then ${name}, then Next payment date).</span></p>`];
    if (waitingToEnd(m)) return [];
    if (m.status === "cancel-requested" && onSquare(m)) return [];
    if (m.status === "cancel-requested")
      return [`<p class="note">${icon("alert")}<span><b>${name}</b> asked to cancel ${esc(m.planName)} on ${esc(day(m.cancelRequestedAt ?? ""))}. Cancel the subscription in Acuity (Clients, then ${name}, then Subscriptions) before ${esc(weekEnds(m) || "their week ends")}.</span></p>`];
    if (m.status === "stopped" && m.owed.left)
      return [`<p class="note bad">${icon("alert")}<span><b>${name}</b>’s ${esc(m.planName)} membership stopped${onSquare(m) ? "" : " in Acuity"} on ${esc(day(m.stoppedAt ?? ""))}, before the end of the minimum term: ${m.owed.left} weekly payment${m.owed.left === 1 ? "" : "s"} (${money(m.owed.amount)}) still owed. A payment may have failed: please contact them.</span></p>`];
    return [];
  });
  return items.length ? `<div class="asks">${items.join("")}</div>` : "";
}

/** The dashboard's page switch (views in ./unfinished-view.ts), as it shows on this page: Members is the page you are on. */
const PAGES = `<nav class="views" aria-label="Pages">${(Object.keys(VIEWS) as View[]).map((v) => `<a href="${PATH}${v === "unfinished" ? "" : `?view=${v}`}">${VIEWS[v]}</a>`).join("")}<a href="${PATH}/members" aria-current="true">Members</a></nav>`;

export function membersPage(
  all: StudioMember[],
  tab: MemberTab,
  o: { email: string; joins: JoinReport; days: number; sessions: Sessions; lead?: LeadTab; now?: number; done?: Lead; gone?: boolean },
) {
  const r = o.joins, lead = o.lead ?? "contact", now = o.now ?? Date.now();
  const toContact = r.count("contact");
  const back = membersQuery(tab, o.days, lead);
  const undone = o.done && o.done.tab !== "contacted";
  const active = all.filter((m) => m.status === "active" || m.status === "cancel-requested");
  const weekly = active.reduce((n, m) => n + m.weekly, 0);
  const list = all.filter((m) => inTab(m, tab));
  const count = (t: MemberTab) => all.filter((m) => inTab(m, t)).length;
  const sheet = `${PATH}/members/download?tab=${tab}`;
  const empty: Record<MemberTab, [string, string]> = {
    active: ["No members yet", "When someone joins a membership on the website, they show here straight away, and you get an email."],
    hold: ["Nobody is on hold", "Members who book a hold from their member page show here, with the dates and what to change in Acuity."],
    attention: ["Nothing needs you", "Holds and cancellations to make in Acuity, and memberships that stopped early, show here."],
    ended: ["No memberships have ended", "Memberships that stop or are cancelled show here."],
    all: ["No members yet", "When someone joins a membership on the website, they show here straight away, and you get an email."],
  };
  return `<header class="top"><div>${LOGO}<details class="me"><summary><span class="face" aria-hidden="true">S</span><b>Studio</b>${icon("down")}<span class="sr">Account menu</span></summary><div class="menu"><p><span class="soft small">Signed in as</span><br><b>${esc(o.email)}</b></p>${list.length ? `<a href="${sheet}">${icon("download")}Download spreadsheet</a>` : ""}<a href="${PATH}/forgot">${icon("key")}Change password</a><form method="post" action="${PATH}/signout"><button>${icon("out")}Sign out</button></form></div></details></div></header>
<main>${PAGES}<div class="head"><div><h1>Members</h1><p>${active.length ? `<b>${active.length} active member${active.length === 1 ? "" : "s"}</b>, <b>${money(weekly)}</b> a week.` : "No active members yet."} ${r.visits ? `<b>${percent(r.joined, r.visits)}%</b> of ${r.visits} visit${r.visits === 1 ? "" : "s"} to the Join page joined.` : ""}${toContact ? ` <b>${toContact} ${toContact === 1 ? "person" : "people"} to contact</b> who didn’t finish joining.` : ""} Checked with ${all.some(onSquare) ? (all.some((m) => !onSquare(m)) ? "Acuity and Square" : "Square") : "Acuity"} every morning.</p></div>
<nav class="seg" aria-label="Dates">${DAYS.map((d) => `<a href="${here(tab, d, lead)}"${d === o.days ? ' aria-current="true"' : ""}>${d === 365 ? "1 year" : `${d} days`}</a>`).join("")}</nav></div>
${o.sessions ? "" : `<div class="asks"><p class="note bad">${icon("alert")}<span>Acuity couldn’t be reached just now, so members’ sessions and bookings aren’t shown. Everything else is up to date. Try again in a minute.</span></p></div>`}${asks(all)}
${journey(r)}
${leads(r, tab, { days: o.days, lead, now })}
${chart(r, ENDS.join)}<div class="two">${figures("By membership", "Membership", r.plans, ENDS.join)}${figures("By device", "Device", r.devices, ENDS.join)}</div>
<section class="panel" id="memberships" style="scroll-margin-top:80px"><div class="row"><h2>Memberships</h2>${list.length ? `<a class="btn" href="${sheet}">${icon("download")}Download spreadsheet</a>` : ""}</div>
<nav class="tabs" aria-label="Members">${(Object.keys(MEMBER_TABS) as MemberTab[]).map((t) => `<a href="${here(t, o.days, lead)}#memberships"${t === tab ? ' aria-current="true"' : ""}>${MEMBER_TABS[t]}<span>${count(t)}</span></a>`).join("")}</nav>
${list.length ? `<form class="tools" role="search"><div class="find">${icon("search")}<label class="sr" for="mq">Search</label><input id="mq" type="search" placeholder="Search name, email, phone, membership or code" autocomplete="off"></div></form>
<p class="showing soft small"><span id="mcount" aria-live="polite">${list.length} member${list.length === 1 ? "" : "s"}</span></p>` : ""}
<table class="roster"${list.length ? "" : " hidden"}><thead><tr><th>Member</th><th>Membership</th><th>Minimum term</th><th>Sessions</th><th>Status</th><th>Code</th></tr></thead><tbody>${list.map((m) => row(m, o.sessions)).join("")}</tbody></table>
<div class="none" id="mnone"${list.length ? " hidden" : ""}><h2>${list.length ? "Nobody matches" : empty[tab][0]}</h2><p>${list.length ? "Try another name, email or code." : empty[tab][1]}</p></div></section></main>
${o.done ? `<div class="toast" role="status"><span>${esc(leadName(o.done) || "Done")} ${undone ? "is back on your list" : "marked as contacted"}</span><form method="post" action="${PATH}/members/lead">${hidden("id", o.done.id)}${hidden("back", back)}${undone ? "" : hidden("undo", "1")}<button class="btn">Undo</button></form></div>` : o.gone ? `<div class="toast" role="status" style="padding-right:18px"><span>Their details are deleted</span></div>` : ""}
<span id="said" class="sr" aria-live="polite"></span><template id="tick">${icon("check")}</template>`;
}

/** One cell of a spreadsheet. A cell starting with = + - @ would run as a formula in Excel (a phone number like +61 4… is fine). */
function sheetCell(v: unknown) {
  const t = String(v ?? "");
  const safe = /^[=+\-@\t\r]/.test(t) && !/^\+[\d ]+$/.test(t) ? `'${t}` : t;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const sheetSessions = (s?: MemberSessions) => (s ? [leftOf(s).join("; "), s.next[0] ? `${s.next[0].when}, ${s.next[0].session}` : "", s.last ? `${s.last.when}, ${s.last.session}` : ""] : ["", "", ""]);

/** The members in a tab as a spreadsheet: one row each. */
export function membersSheet(all: StudioMember[], tab: MemberTab, sessions: Sessions = null) {
  const cell = sheetCell;
  const head = ["Name", "Email", "Phone", "Gender", "Therapist", "Membership", "Weekly price", "Joined", "Weekly payments made", "Minimum term (payments)", "Can cancel from", "Status", "Asked to cancel", "Membership ends", "Hold from", "Hold to", "Payments start again", "Stopped", "Still owed", "Code", "Sessions this week", "Next session", "Last session"];
  const rows = all
    .filter((m) => inTab(m, tab))
    .map((m) => [nameOf(m), m.email, m.phone, m.gender ?? "", m.gender ? therapistFor(m.gender).name : "", m.planName, m.price, day(m.joinedAt), m.weeksPaid, m.weeks, m.termDone ? "Now" : dayOf(m.cancelFrom), holdOf(m)?.state === "on" ? "On hold" : STATUS[m.status], day(m.cancelRequestedAt ?? ""), m.status === "cancel-requested" ? (m.cancelAt ? dayOf(m.cancelAt) : weekEnds(m)) : "", m.hold ? dayOf(m.hold.from) : "", m.hold ? dayOf(m.hold.to) : "", m.hold ? dayOf(m.hold.resume) : "", day(m.stoppedAt ?? ""), m.owed.left ? money(m.owed.amount) : "", sessions?.get(m.id)?.code ?? "", ...sheetSessions(sessions?.get(m.id))]);
  return "\ufeff" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
