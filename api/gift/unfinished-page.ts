// The studio's page of unfinished bookings (./unfinished.ts): who to contact,
// and where visits to the booking page stop. stretchflex.au/unfinished-bookings
// redirects here. Numbers: ./unfinished-report.ts. Looks: ./unfinished-view.ts.
//
//   GET  /api/gift/unfinished             the page, or the sign-in form (readAsk: dates, tab, filters, sorting)
//   GET  /api/gift/unfinished?view=bookings  the bookings clients made, and how (website, Acuity's page)
//   GET  /api/gift/unfinished?view=sources   where visitors came from, by the tags on links (?source=instagram), and a link maker
//   GET  /api/gift/unfinished/download    the people as shown, as a spreadsheet (CSV); with ?view=sources, the Sources table
//   GET  /api/gift/unfinished/members     the members, and visits to the Join page (./members-view.ts)
//   POST /api/gift/unfinished/members/lead  someone who didn't finish joining: contacted, put back, or deleted
//   GET  /api/gift/unfinished?view=emails    the booking emails, delivered or not and why; /email one of them; POST /email/resend (./emails-view.ts)
//   POST /api/gift/unfinished/contacted   ticks someone off, or puts them back
//   GET  /api/gift/unfinished/forgot      …and POST signin, choose, forgot, reset, signout
//   GET  /api/gift/unfinished/font-400, font-600
//
// It is made here, not a page of the site, so that none of the site's scripts
// (Google Tag Manager, Meta Pixel) ever run beside clients' details: the
// Content-Security-Policy allows the page's own script and nothing else.
// Signing in: ./studio-signin.ts, for 7 days.
import { createHash, randomBytes } from "node:crypto";
import albert400 from "../../infra/gift-assets/albert-400.ttf";
import albert600 from "../../infra/gift-assets/albert-600.ttf";
import { acuity, allArrivals, allUnfinished, getUnfinished, madeKnown, saveUnfinished, type Unfinished } from "./services";
import { choosePassword, resetPassword, sendCode, signIn, type SignIn } from "./studio-signin";
import { bookingList, linkTo, readAsk, sourceReport, sourcesSheet, spreadsheet, studioReport, type Appointment, type MadeBy } from "./unfinished-report";
import { bookingsPage, dashboard, document, enterPage, field, hidden, note, PATH, sourcesPage } from "./unfinished-view";
import { mailAndOthers, mailsConnected, mailsSince, sendAgain } from "./emails-log";
import { mailId, mailRows, mailsSheet, readMailId } from "./emails-report";
import { emailPage, emailsPage, goodAddresses } from "./emails-view";
import { inTab, leadsSheet, membersPage, membersQuery, membersSheet, readDays, readLead, readTab } from "./members-view";
import { contactedLead, joinReport, joinSources, memberSessions, removeLead, studioMembers } from "./membership";

const COOKIE = "sf_unfinished";
const VIEW_DAYS = 7;
const KEY = /^[\w-]{43}$/;
const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

type Request = { query: URLSearchParams; raw: string; cookies: string };

const seconds = () => Math.floor(Date.now() / 1000);
/** Sign-ins are kept only as a hash, so the table can't be used to sign in. */
const hash = (key: string) => createHash("sha256").update(key).digest("hex");

const HEADERS = {
  "cache-control": "no-store",
  // Not "no-referrer": with that, browsers send forms with "Origin: null".
  "referrer-policy": "same-origin",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex, nofollow",
};
const cookie = (value: string, age: number) => `${COOKIE}=${value}; Path=${PATH}; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`;
const go = (to = "", cookies: string[] = []) => ({ statusCode: 303, headers: { ...HEADERS, location: PATH + to }, cookies, body: "" });
const html = (body: string, title?: string) => {
  const nonce = randomBytes(16).toString("base64");
  return {
    statusCode: 200,
    headers: {
      ...HEADERS,
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
    },
    body: document(nonce, body, title),
  };
};
const font = (bytes: Uint8Array) => ({
  statusCode: 200, isBase64Encoded: true, headers: { "content-type": "font/ttf", "cache-control": "public, max-age=31536000, immutable" }, body: Buffer.from(bytes).toString("base64"),
});

/* ───────────────────────────── signing in ───────────────────────────── */

const RULE = "At least 10 characters, with a small letter and a number.";
const signInForm = (email = "", said = "") =>
  html(enterPage({
    title: "Sign in", lead: "See who started a booking and didn’t finish.", action: "signin", button: "Sign in", busy: "Signing in…", note: said,
    fields: field("email", "Email", "email", "username", email) + field("password", "Password", "password", "current-password"), after: `<a href="${PATH}/forgot">Forgot your password?</a>`,
  }), "Sign in");
const chooseForm = (email: string, session: string, user: string, said = "") =>
  html(enterPage({
    title: "Choose your password", lead: RULE, action: "choose", button: "Save and sign in", busy: "Saving…", note: said,
    fields: hidden("email", email) + hidden("session", session) + hidden("user", user) + field("password", "New password", "password", "new-password"),
  }), "Choose your password");
const forgotForm = (email = "", said = "") =>
  html(enterPage({
    title: "Get a new password", lead: "We’ll email you a code to choose a new one.", action: "forgot", button: "Email me a code", busy: "Sending…", note: said,
    fields: field("email", "Email", "email", "username", email), after: `<a href="${PATH}">Back</a>`,
  }), "Get a new password");
const resetForm = (email: string, said: string) =>
  html(enterPage({
    title: "Choose a new password", lead: RULE, action: "reset", button: "Save", busy: "Saving…", note: said,
    fields: hidden("email", email) + field("code", "Code from the email", "text", "one-time-code") + field("password", "New password", "password", "new-password"), after: `<a href="${PATH}/forgot">Send another code</a>`,
  }), "Choose a new password");

async function signedIn(cookies: string): Promise<{ row: string; email: string } | null> {
  const key = cookies.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1) ?? "";
  if (!KEY.test(key)) return null;
  const row = `view#${hash(key)}`;
  const kept = await getUnfinished(row);
  return kept && Number(kept.expires) > seconds() ? { row, email: String(kept.who ?? "") } : null;
}

async function enter(result: SignIn, email: string, retry: (error: string) => ReturnType<typeof html>) {
  if ("error" in result) return retry(result.error);
  if ("choose" in result) return chooseForm(email, result.choose, result.user);
  const key = randomBytes(32).toString("base64url");
  await saveUnfinished(`view#${hash(key)}`, { who: email, expires: seconds() + VIEW_DAYS * 86_400 });
  return go("", [cookie(key, VIEW_DAYS * 86_400)]);
}

/* ───────────────────────────── Acuity ───────────────────────────── */

let kept: { at: number; days: number; list: Appointment[] } | null = null;
/** Acuity's bookings from the start of the period on, cancelled ones too, kept for a minute; null if it can't be reached. */
async function appointments(days: number): Promise<Appointment[] | null> {
  if (kept && kept.days >= days && Date.now() - kept.at < 60_000) return kept.list;
  const from = new Date(Date.now() - days * 864e5).toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
  try {
    const list = (await acuity(`appointments?minDate=${from}&max=5000&excludeForms=true&showall=true`)) as unknown;
    if (!Array.isArray(list)) throw new Error("Acuity sent no list");
    kept = { at: Date.now(), days, list: list as Appointment[] };
    return kept.list;
  } catch (e) {
    console.error("unfinished, Acuity", e);
    return null;
  }
}

/** At most this many bookings are looked up each time the page opens (each is one call to Acuity); the rest the next time. */
const LOOK_UP = 40;
const MADE_DAYS = 400;
let apiUser: string | null = null;
/**
 * Who made each booking: Acuity's list leaves out scheduledBy, so each booking is looked up once
 * and remembered (made#<id>). No scheduledBy: the client, in Acuity's scheduler (the website's or
 * Acuity's own page). The API's user: the website's server. Anyone else: the studio, in Acuity.
 */
async function madeBy(list: Appointment[], since: number): Promise<MadeBy> {
  const made = await madeKnown().catch((e) => (console.error("unfinished, made#", e), new Map<string, string>()));
  const todo = list.filter((a) => a.id && !made.has(String(a.id)) && Date.parse(a.datetimeCreated ?? "") >= since).slice(0, LOOK_UP);
  if (!todo.length) return made;
  try {
    apiUser ??= String(((await acuity("me")) as { email?: string }).email ?? "").toLowerCase();
  } catch {
    apiUser = null;
  }
  for (let i = 0; i < todo.length; i += 4) {
    await Promise.all(
      todo.slice(i, i + 4).map(async (a) => {
        try {
          const one = (await acuity(`appointments/${a.id}`)) as { scheduledBy?: string | null };
          const by = String(one.scheduledBy ?? "").trim().toLowerCase();
          const who = !by ? "client" : apiUser && by === apiUser ? "website" : "studio";
          made.set(String(a.id), who);
          await saveUnfinished(`made#${a.id}`, { by: who, expires: seconds() + MADE_DAYS * 86_400 });
        } catch (e) {
          console.error("unfinished, who made", a.id, e);
        }
      }),
    );
  }
  return made;
}

/** Everyone whose visit ended lately, as the page lists them, for the studio's alert (./unfinished-alert.ts); null if Acuity can't be reached. */
export async function recentPeople(all: Unfinished[], now: number, days: number) {
  const booked = await appointments(days);
  return booked && studioReport(all, now, days, booked, await madeBy(booked, now - days * 864e5)).people;
}

/* ───────────────────────────── one email ───────────────────────────── */

const SITE = () => (process.env.SITE_ORIGIN ?? "https://stretchflex.au").replace(/\/+$/, "");
async function oneEmail(id: string, email: string, query: URLSearchParams, o: { error?: string; typed?: { to: string; note: string } } = {}) {
  const at = mailsConnected() ? readMailId(id) : null;
  const found = at && (await mailAndOthers(at));
  if (!found) return go("?view=emails");
  const booking = at.pk.startsWith("appt#") ? ((await acuity(`appointments/${at.pk.slice(5)}`).catch(() => null)) as Appointment | null) : null;
  // Opened by its own link, so a test's email shows too.
  const rows = mailRows([...found.others, found.mail].sort((a, b) => b.createdAt.localeCompare(a.createdAt)), booking ? [booking] : [], true);
  const mail = rows.find((m) => m.sk === at.sk);
  if (!mail) return go("?view=emails");
  return html(emailPage({ mail, others: rows.filter((m) => m !== mail).reverse() }, readAsk(query), { email, now: Date.now(), site: SITE(), sent: query.has("sent"), error: o.error ?? "", typed: o.typed }), "Email");
}

/* ───────────────────────────── routes ───────────────────────────── */

/** Everything under /api/gift/unfinished; null if there is no such page. */
export async function unfinishedRoute(method: string, path: string, { query, raw, cookies }: Request) {
  if (method === "GET" && path === "/font-400") return font(albert400);
  if (method === "GET" && path === "/font-600") return font(albert600);
  const me = await signedIn(cookies);
  if (method === "GET") {
    if (path === "/forgot") return forgotForm(me?.email);
    if (path === "/members" || path === "/members/download") {
      if (!me) return go();
      const tab = readTab(query), days = readDays(query), lead = readLead(query), now = Date.now();
      const all = await studioMembers();
      const day = new Date().toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
      // The people who typed their details on the Join page and left, as a spreadsheet: only when there is someone in it.
      if (path === "/members/download" && query.get("list") === "joining") {
        const joins = await joinReport(days, now, all);
        if (!joins.count(lead)) return go(`/members${membersQuery(tab, days, lead)}#joining`);
        return {
          statusCode: 200,
          headers: { ...HEADERS, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="stretchflex-unfinished-joins-${day}.csv"` },
          body: leadsSheet(joins, lead),
        };
      }
      // Their sessions left this week and their bookings, live from Acuity (null if it can't be reached).
      const sessions = await memberSessions(all);
      if (path === "/members") {
        const joins = await joinReport(days, now, all);
        return html(membersPage(all, tab, { email: me.email, joins, days, sessions, lead, now, done: joins.people.find((p) => p.id === query.get("done")), gone: query.has("gone") }), "Members");
      }
      // A download only when there is someone in it.
      if (!all.some((m) => inTab(m, tab))) return go(`/members?tab=${tab}`);
      return {
        statusCode: 200,
        headers: { ...HEADERS, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="stretchflex-members-${day}.csv"` },
        body: membersSheet(all, tab, sessions),
      };
    }
    if (path === "/email") return me ? oneEmail(query.get("id") ?? "", me.email, query) : go();
    if (path !== "" && path !== "/download") return null;
    if (!me) return path ? go() : signInForm("", query.has("out") ? note("You’re signed out.", "good") : "");
    const ask = readAsk(query), now = Date.now();
    if (ask.view === "emails") {
      const connected = mailsConnected();
      const [mails, booked] = await Promise.all([connected ? mailsSince(now - ask.days * 864e5, now) : [], appointments(ask.days)]);
      const rows = mailRows(mails, booked ?? []);
      if (path === "") return html(emailsPage(rows, ask, { email: me.email, now, acuityDown: !booked, connected }), "Emails");
      const day = new Date(now).toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
      return {
        statusCode: 200,
        headers: { ...HEADERS, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="stretchflex-emails-${day}.csv"` },
        body: mailsSheet(rows, ask),
      };
    }
    const [all, booked] = await Promise.all([allUnfinished(), appointments(ask.days)]);
    const made = await madeBy(booked ?? [], now - ask.days * 864e5);
    if (path === "" && ask.view === "bookings")
      return html(bookingsPage(bookingList(booked ?? [], made, all, now, ask.days), ask, { email: me.email, now, acuityDown: !booked }), "Bookings");
    if (ask.view === "sources") {
      const arrivals = await allArrivals().catch((e) => (console.error("unfinished, arrivals", e), []));
      const site = (process.env.SITE_ORIGIN ?? "https://stretchflex.au").replace(/\/+$/, "");
      const sources = sourceReport(all, arrivals, now, ask.days, booked ?? [], made, await joinSources(ask.days, now, await studioMembers()));
      if (path === "/download") {
        const day = new Date(now).toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
        return {
          statusCode: 200,
          headers: { ...HEADERS, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="stretchflex-sources-${ask.days}-days-${day}.csv"` },
          body: sourcesSheet(sources, !booked),
        };
      }
      return html(sourcesPage(sources, ask, { email: me.email, now, acuityDown: !booked, site }), "Sources");
    }
    const report = studioReport(all, now, ask.days, booked ?? [], made);
    if (path === "") return html(dashboard(report, ask, { email: me.email, now, done: report.people.find((p) => p.id === query.get("done")), acuityDown: !booked }));
    const day = new Date(now).toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
    return {
      statusCode: 200,
      headers: { ...HEADERS, "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="unfinished-bookings-${day}.csv"` },
      body: spreadsheet(report.people, ask),
    };
  }
  if (method !== "POST") return null;
  const body = new URLSearchParams(raw);
  const email = (body.get("email") ?? "").trim().toLowerCase().slice(0, 120);
  const password = (body.get("password") ?? "").slice(0, 256);
  if (path === "/signin") {
    if (!email || !password) return signInForm(email, note("Add your email and password."));
    return enter(await signIn(email, password), email, (e) => signInForm(email, note(e)));
  }
  if (path === "/choose") {
    const session = (body.get("session") ?? "").slice(0, 4000);
    const user = (body.get("user") ?? "").slice(0, 128);
    // Cognito's ticket is used up by a try it refuses, except for a weak password.
    return enter(await choosePassword(user, password, session), email, (e) => (e.startsWith("Choose") ? chooseForm(email, session, user, note(e)) : signInForm(email, note(e))));
  }
  if (path === "/forgot") {
    const { error } = await sendCode(email);
    return error ? forgotForm(email, note(error)) : resetForm(email, note(`If ${email} can sign in here, we’ve emailed it a code.`, "good"));
  }
  if (path === "/reset") {
    const { error } = await resetPassword(email, (body.get("code") ?? "").trim().slice(0, 20), password);
    return error ? resetForm(email, note(error)) : signInForm(email, note("Your new password is saved. Please sign in.", "good"));
  }
  if (path === "/signout") {
    if (me) await saveUnfinished(me.row, { expires: 0 });
    return go("?out=1", [cookie("", 0)]);
  }
  if (path === "/members/lead") {
    if (!me) return go();
    const id = body.get("id") ?? "", back = new URLSearchParams(body.get("back") ?? "");
    const remove = Boolean(body.get("remove"));
    const ok = remove ? await removeLead(id) : await contactedLead(id, Boolean(body.get("undo")));
    return go(`/members${membersQuery(readTab(back), readDays(back), readLead(back))}${ok ? (remove ? "&gone=1" : `&done=${encodeURIComponent(id)}`) : ""}#joining`);
  }
  if (path === "/email/resend") {
    if (!me) return go();
    const id = body.get("id") ?? "", typed = { to: (body.get("to") ?? "").slice(0, 400), note: (body.get("note") ?? "").slice(0, 500) };
    const at = mailsConnected() ? readMailId(id) : null, to = goodAddresses(typed.to);
    if (!at) return go("?view=emails");
    if (!to) return oneEmail(id, me.email, query, { error: "address", typed });
    try {
      const r = await sendAgain(at, to, typed.note, me.email);
      if (r.ok && r.sk) return go(`/email?id=${mailId({ pk: at.pk, sk: r.sk })}&sent=1`);
      return oneEmail(id, me.email, query, { error: r.error ?? "down", typed });
    } catch (e) {
      console.error("emails, send again", e);
      return oneEmail(id, me.email, query, { error: "down", typed });
    }
  }
  if (path === "/contacted") {
    if (!me) return go();
    const id = body.get("id") ?? "";
    const ok = ID.test(id) && (await getUnfinished(id));
    if (ok) await saveUnfinished(id, { contacted: body.get("undo") ? "" : new Date().toISOString() });
    return go(`${linkTo(readAsk(new URLSearchParams(body.get("back") ?? "")))}${ok ? `&done=${id}` : ""}#people`);
  }
  return null;
}
