// The studio's unfinished bookings page: who is listed, under which tab, and what is counted.
// Run: npm run test:unfinished
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isTestTag, tagFrom, tidyTag } from "../../src/lib/source-tag";
import { bookingList, bookingMatches, linkPage, linkTo, matches, NO_TAG, payOf, readAsk, sourceReport, sourcesSheet, STEPS, stepOf, studioReport, TRACKS_START, type Appointment } from "./unfinished-report";
import type { Arrival, Unfinished } from "./services";

const NOW = Date.parse("2027-01-10T03:00:00Z");
const MIN = 60_000;
const YEAR = 365 * 86_400;

let n = 0;
/** A visit as the booking page saves it, last seen `ago` minutes before now. */
const visit = (ago: number, v: Partial<Unfinished> = {}): Unfinished => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  firstName: "Jo",
  lastName: "Client",
  phone: "0412 345 678",
  email: "jo@example.com",
  session: "revive-stretch",
  time: "2027-01-15T10:00:00+0800",
  step: 4,
  device: "phone",
  updatedAt: new Date(NOW - ago * MIN).toISOString(),
  expires: Math.floor(NOW / 1000) + YEAR,
  ...v,
});
const report = (rows: Unfinished[], appointments: Appointment[] = []) => studioReport(rows, NOW, 30, appointments);
const names = (r: ReturnType<typeof report>, tab: string) => r.people.filter((p) => p.tab === tab).map((p) => `${p.firstName} ${p.lastName}`);

test("someone who stopped at payment over 30 minutes ago is listed to contact, with the step they reached", () => {
  const r = report([visit(45)]);
  assert.deepEqual(names(r, "contact"), ["Jo Client"]);
  assert.equal(r.people[0].step, 4);
  assert.equal(r.visits, 1);
  assert.equal(r.booked, 0);
});

test("someone still on the page (seen in the last 30 minutes) isn't listed yet, nor counted", () => {
  const r = report([visit(10)]);
  assert.equal(r.people.length, 0);
  assert.equal(r.visits, 0);
});

test("a visit that ended in a booking is never listed, and counts as booked", () => {
  const r = report([visit(45, { booked: "1832036347" })]);
  assert.equal(r.people.length, 0);
  assert.equal(r.visits, 1);
  assert.equal(r.booked, 1);
  assert.deepEqual(r.reached, STEPS.map(() => 1));
});

test("someone who left, then booked another way (phone, Acuity's page), moves to Booked since: matched by email or by phone in any format", () => {
  const byEmail = report([visit(120)], [{ email: "JO@example.com", datetimeCreated: new Date(NOW - 60 * MIN).toISOString() }]);
  assert.deepEqual(names(byEmail, "later"), ["Jo Client"]);
  const byPhone = report([visit(120, { email: "" })], [{ phone: "+61412345678", datetimeCreated: new Date(NOW - 60 * MIN).toISOString() }]);
  assert.deepEqual(names(byPhone, "later"), ["Jo Client"]);
  // A booking from well before the visit isn't "since".
  const before = report([visit(120)], [{ email: "jo@example.com", datetimeCreated: new Date(NOW - 10 * 86_400_000).toISOString() }]);
  assert.deepEqual(names(before, "contact"), ["Jo Client"]);
});

test("someone who came back (another visit, another device) is listed once, as their latest visit", () => {
  const r = report([visit(300, { step: 2, device: "computer" }), visit(60, { step: 4, firstName: "Joanne" })]);
  assert.equal(r.people.length, 1);
  assert.equal(r.people[0].firstName, "Joanne");
  assert.equal(r.people[0].step, 4);
  assert.equal(r.visits, 2);
});

test("someone who left once and booked on a later visit is not listed at all", () => {
  const r = report([visit(300, { step: 3 }), visit(60, { booked: "1832050000" })]);
  assert.equal(r.people.length, 0);
});

test("a name with no way to reach them is under Name only; a visit with nothing typed isn't listed but is counted", () => {
  const r = report([visit(60, { email: "", phone: "", firstName: "Sam", lastName: "" }), visit(60, { email: "", phone: "", firstName: "", lastName: "", step: 1 })]);
  assert.deepEqual(names(r, "nameless"), ["Sam "]);
  assert.equal(r.people.length, 1);
  assert.equal(r.visits, 2);
});

test("contacted after their visit: under Contacted; a newer visit after that is to contact again", () => {
  const v = visit(120);
  const r = report([{ ...v, contacted: new Date(NOW - 30 * MIN).toISOString() }]);
  assert.deepEqual(names(r, "contacted"), ["Jo Client"]);
  const again = report([{ ...v, contacted: new Date(NOW - 200 * MIN).toISOString() }]);
  assert.deepEqual(names(again, "contact"), ["Jo Client"]);
});

test("the funnel: how many reached each step, and where they left (the session list, male or female, time, details, payment)", () => {
  const none = { firstName: "", lastName: "", email: "", phone: "", v: 2 };
  const r = report([
    visit(60, { ...none, step: 1, session: "", time: "" }),
    visit(60, { ...none, step: 2, time: "" }),
    visit(60, { ...none, step: 3, time: "" }),
    visit(60, { v: 2, step: 4, email: "a@x.com", phone: "" }),
    visit(60, { v: 2, step: 5, email: "b@x.com", phone: "" }),
    visit(60, { v: 2, step: 6, email: "c@x.com", phone: "" }),
    visit(60, { v: 2, step: 6, email: "d@x.com", phone: "", booked: "1832050001" }),
  ]);
  if (TRACKS_START) {
    assert.deepEqual(STEPS.map((s) => s.name), ["Choosing a session", "Male or female", "Choosing a time", "Typing their details", "Payment"]);
    assert.deepEqual(r.reached, [7, 6, 5, 4, 3]);
    assert.deepEqual(r.left, [1, 1, 1, 1, 2]);
  } else {
    // The live page doesn't save the first two yet: they aren't shown, and the steps start at Choosing a time.
    assert.deepEqual(STEPS.map((s) => s.name), ["Choosing a time", "Typing their details", "Payment"]);
    assert.deepEqual(r.reached, [5, 4, 3]);
    assert.deepEqual(r.left, [1, 1, 2]);
  }
  assert.equal(r.booked, 1);
  // Acuity's "Your information" (5) and its card form (6) are the one step, Payment.
  assert.deepEqual(r.people.map((p) => stepOf(p).name).sort(), ["Payment", "Payment", "Typing their details"]);
});

test("visits saved before 24 December 2026 (numbered from Choosing a time) are moved up to match", () => {
  const r = report([visit(60, { step: 1, email: "a@x.com", phone: "" }), visit(60, { step: 2, email: "b@x.com", phone: "" }), visit(60, { step: 4, email: "c@x.com", phone: "" }), visit(60, { step: 4, email: "d@x.com", phone: "", booked: "1832050001" })]);
  assert.deepEqual(r.reached, TRACKS_START ? [4, 4, 4, 3, 2] : [4, 3, 2]);
  assert.deepEqual(r.left, TRACKS_START ? [0, 0, 1, 1, 1] : [1, 1, 1]);
  assert.deepEqual(r.people.map((p) => stepOf(p).name), ["Choosing a time", "Typing their details", "Payment"]);
});

test("Basecase's own tests are left out of the list and the numbers", () => {
  const r = report([visit(60, { firstName: "Basecasetest1", lastName: "Test" }), visit(60, { firstName: "Probe", lastName: "Basecasetest1" }), visit(60, { email: "info@basecasetech.com.au", phone: "" }), visit(60, { firstName: "asdas", lastName: "test", email: "a@x.com" })]);
  assert.equal(r.people.length, 0);
  assert.equal(r.visits, 0);
});

test("the page's booked message lost (a phone closing the tab): Acuity's booking made just then counts it as booked", () => {
  const made = new Date(NOW - 57 * MIN).toISOString();
  const r = report([visit(60, { v: 2, step: 6 })], [{ id: 1, email: "jo@example.com", datetimeCreated: made }]);
  assert.equal(r.people.length, 0);
  assert.equal(r.booked, 1);
  // …but not one the studio made for them (they rang after giving up): that's Booked since.
  const rang = studioReport([visit(60, { v: 2, step: 6 })], NOW, 30, [{ id: 2, email: "jo@example.com", datetimeCreated: made }], new Map([["2", "studio"]]));
  assert.equal(rang.booked, 0);
  assert.deepEqual(rang.people.map((p) => p.tab), ["later"]);
  // A cancelled booking still says they booked on this visit; it doesn't count as Booked since.
  const gone = report([visit(60, { v: 2, step: 6 })], [{ id: 3, email: "jo@example.com", datetimeCreated: made, canceled: true }]);
  assert.equal(gone.booked, 1);
});

test("bookings: how each was made, newest first, tests and older ones left out", () => {
  const at = (ago: number) => new Date(NOW - ago * MIN).toISOString();
  const list: Appointment[] = [
    { id: 11, firstName: "Ana", email: "ana@x.com", datetimeCreated: at(300) },
    { id: 12, firstName: "Ben", email: "ben@x.com", datetimeCreated: at(200) },
    { id: 13, firstName: "Cal", email: "cal@x.com", datetimeCreated: at(100) },
    { id: 14, firstName: "Dee", email: "dee@x.com", datetimeCreated: at(50) },
    { id: 15, firstName: "Eve", email: "eve@x.com", datetimeCreated: at(40) },
    { id: 16, firstName: "Basecasetest1", email: "info@basecasetech.com.au", datetimeCreated: at(30) },
    { id: 17, firstName: "Old", email: "old@x.com", datetimeCreated: at(40 * 24 * 60) },
  ];
  const made = new Map([["11", "client"], ["12", "client"], ["13", "studio"], ["15", "client"]]);
  const visits = [visit(300, { booked: "11", email: "ana@x.com" }), visit(42, { v: 2, step: 6, email: "eve@x.com", phone: "" })];
  const b = bookingList(list, made, visits, NOW, 30);
  assert.deepEqual(b.map((x) => `${x.firstName} ${x.how || "?"} ${x.who}`), ["Eve Website online", "Dee ? online", "Cal Studio studio", "Ben Acuity page online", "Ana Website online"]);
});

test("older than the range chosen, or past its year: not listed", () => {
  const r = report([visit(40 * 24 * 60), visit(60, { expires: Math.floor(NOW / 1000) - 1 })]);
  assert.equal(r.people.length, 0);
});

/* ───────────────────────────── sources (tags on links) ───────────────────────────── */

test("tags are tidied one way: small letters, dashes, the platforms' short names, utm_ as well", () => {
  assert.equal(tidyTag(" Instagram "), "instagram");
  assert.equal(tidyTag("IG"), "instagram");
  assert.equal(tidyTag("fb"), "facebook");
  assert.equal(tidyTag("Linked In!"), "linkedin");
  assert.equal(tidyTag("Summer Sale 2027"), "summer-sale-2027");
  assert.equal(tidyTag("<script>"), "script");
  assert.equal(tidyTag("x".repeat(60)).length, 40);
  assert.equal(tidyTag("---"), "");
  assert.deepEqual(tagFrom("?source=Instagram&campaign=Jan%20Intro"), { source: "instagram", campaign: "jan-intro" });
  assert.deepEqual(tagFrom("?utm_source=fb&utm_medium=paid&utm_campaign=xmas"), { source: "facebook", campaign: "xmas" });
  assert.deepEqual(tagFrom("?session=revive-stretch&source=linkedin"), { source: "linkedin", campaign: "" });
  assert.equal(tagFrom("?session=revive-stretch"), null);
  assert.equal(tagFrom("?source="), null);
  assert.equal(isTestTag({ source: "basecasetest" }), true);
  assert.equal(isTestTag({ source: "instagram", campaign: "test" }), true);
  assert.equal(isTestTag({ source: "instagram", campaign: "contest-jan" }), false);
});

test("sources: arrivals, started booking, details, booked and money taken, by source and campaign", () => {
  const day = (ago: number) => new Date(NOW - ago * 864e5).toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
  const arrivals: Arrival[] = [
    { day: day(0), source: "instagram", campaign: "jan", count: 5, phone: 4, computer: 1, "at:/membership": 3, "at:/": 2 },
    { day: day(3), source: "instagram", campaign: "", count: 3, phone: 3 },
    { day: day(1), source: "linkedin", campaign: "", count: 2, computer: 2 },
    { day: day(40), source: "instagram", campaign: "jan", count: 50, phone: 50 },
    { day: day(0), source: "basecasetest", campaign: "", count: 9, phone: 9 },
  ];
  const made = new Date(NOW - 57 * MIN).toISOString();
  const visits = [
    visit(60, { source: "instagram", campaign: "jan", booked: "21" }),
    visit(90, { source: "instagram", campaign: "jan", email: "kim@example.com", phone: "0499 111 222" }),
    visit(120, { source: "instagram", firstName: "", lastName: "", email: "", phone: "", step: 1 }),
    visit(60, { source: "linkedin", v: 2, step: 6, email: "lee@example.com", phone: "" }),
    visit(60, { email: "pat@example.com", phone: "", booked: "23" }),
    visit(60, { source: "basecasetest", booked: "24" }),
  ];
  const appointments: Appointment[] = [
    { id: 21, email: "jo@example.com", amountPaid: "65.00", datetimeCreated: made },
    { id: 22, email: "lee@example.com", amountPaid: "95.00", datetimeCreated: made },
    { id: 23, email: "pat@example.com", amountPaid: "45.00", datetimeCreated: made },
  ];
  const r = sourceReport(visits, arrivals, NOW, 30, appointments);
  assert.deepEqual(r.tagged.map((g) => g.source), ["instagram", "linkedin"]);
  const ig = r.tagged[0];
  assert.deepEqual([ig.arrivals, ig.phone, ig.visits, ig.details, ig.booked, ig.taken], [8, 7, 3, 2, 1, 65]);
  assert.deepEqual(ig.campaigns.map((c) => [c.campaign, c.arrivals, c.visits, c.booked]), [["jan", 5, 2, 1], ["", 3, 1, 0]]);
  // Its booking message lost, LinkedIn's visit still counts as booked by the Acuity booking made just then.
  const li = r.tagged[1];
  assert.deepEqual([li.arrivals, li.visits, li.booked, li.taken, li.campaigns.length], [2, 1, 1, 95, 0]);
  assert.deepEqual([r.untagged.visits, r.untagged.booked, r.untagged.taken], [1, 1, 45]);
  assert.deepEqual([r.arrivals, r.booked, r.taken], [10, 2, 160]);
  // The same numbers as a spreadsheet: each source, its campaigns under it, then the visits without a tag.
  const sheet = sourcesSheet(r).replace("\ufeff", "").split("\r\n").map((l) => l.slice(1, -1).split('","'));
  assert.deepEqual(sheet.slice(1), [
    ["Instagram", "All campaigns", "Memberships (3), Home page (2)", "8", "7", "1", "3", "2", "1", "65.00", "13%"],
    ["Instagram", "jan", "Memberships (3), Home page (2)", "5", "4", "1", "2", "2", "1", "65.00", "20%"],
    ["Instagram", "No campaign", "", "3", "3", "0", "1", "0", "0", "0.00", "0%"],
    ["LinkedIn", "", "", "2", "0", "2", "1", "1", "1", "95.00", "50%"],
    ["No tag", "", "", "", "", "", "1", "1", "1", "45.00", ""],
  ]);
  assert.match(sourcesSheet(r, true), /Acuity could not be reached/);
  // Memberships count too, and a visit counts at once, not only 30 minutes after it stops.
  const j = sourceReport([visit(1, { source: "facebook", campaign: "mums", firstName: "", lastName: "", email: "", phone: "", step: 1 })], [], NOW, 30, [], new Map(), [
    { source: "facebook", campaign: "mums", details: true, booked: true, taken: 89 },
    { source: "facebook", campaign: "mums", details: false, booked: false, taken: 0 },
    { source: "", campaign: "", details: true, booked: false, taken: 0 },
  ]);
  assert.deepEqual([j.tagged[0].visits, j.tagged[0].details, j.tagged[0].booked, j.tagged[0].taken, j.untagged.visits], [3, 1, 1, 89, 1]);
  assert.deepEqual([linkPage("/membership"), linkPage("/book-your-session?session=revive-stretch"), linkPage("/<b>"), linkPage(undefined)], ["/membership", "/book-your-session?session=revive-stretch", "other", "other"]);
});

test("bookings carry the tag of the visit they were made on; the people list filters by tag", () => {
  const at = new Date(NOW - 57 * MIN).toISOString();
  const list: Appointment[] = [
    { id: 31, firstName: "Ana", email: "ana@x.com", datetimeCreated: at },
    { id: 32, firstName: "Ben", email: "ben@x.com", datetimeCreated: at },
  ];
  const visits = [visit(60, { booked: "31", email: "ana@x.com", source: "facebook", campaign: "xmas" }), visit(60, { email: "ben@x.com" })];
  const b = bookingList(list, new Map(), visits, NOW, 30);
  assert.deepEqual(b.map((x) => `${x.firstName} ${x.source || "-"} ${x.campaign || "-"}`).sort(), ["Ana facebook xmas", "Ben - -"]);

  const people = report([visit(45, { source: "instagram" }), visit(45, { email: "sam@example.com", phone: "0400 000 001" })]).people;
  const ask = readAsk(new URLSearchParams());
  assert.equal(people.filter((p) => matches(p, { ...ask, tag: "instagram" })).length, 1);
  assert.equal(people.filter((p) => matches(p, { ...ask, tag: NO_TAG })).length, 1);
  assert.equal(people.filter((p) => matches(p, ask)).length, 2);
  assert.equal(readAsk(new URLSearchParams("view=sources&tag=IG")).tag, "instagram");
  assert.equal(readAsk(new URLSearchParams("view=sources")).view, "sources");
});

test("the Bookings page filters by how a booking was paid for and by whether it still stands", () => {
  const at = new Date(NOW - 57 * MIN).toISOString();
  const list: Appointment[] = [
    { id: 41, firstName: "Paid", email: "a@x.com", datetimeCreated: at, paid: "yes", amountPaid: "65.00", price: "65.00" },
    { id: 42, firstName: "Owing", email: "b@x.com", datetimeCreated: at, paid: "no", amountPaid: "0.00", price: "65.00" },
    { id: 43, firstName: "Gone", email: "c@x.com", datetimeCreated: at, paid: "no", amountPaid: "0.00", price: "95.00", canceled: true },
    { id: 44, firstName: "Code", email: "d@x.com", datetimeCreated: at, paid: "yes", amountPaid: "0.00", price: "65.00", certificate: "ABC" },
    { id: 45, firstName: "Free", email: "e@x.com", datetimeCreated: at, paid: "no", amountPaid: "0.00", price: "0.00" },
  ];
  const b = bookingList(list, new Map(), [], NOW, 30);
  assert.deepEqual(Object.fromEntries(b.map((x) => [x.firstName, payOf(x)])), { Paid: "paid", Owing: "unpaid", Gone: "unpaid", Code: "code", Free: "free" });
  const ask = { ...readAsk(new URLSearchParams("view=bookings")), who: "all" as const };
  const names = (change: Partial<typeof ask>) => b.filter((x) => bookingMatches(x, { ...ask, ...change })).map((x) => x.firstName).sort();
  assert.deepEqual(names({}), ["Code", "Free", "Gone", "Owing", "Paid"]);
  assert.deepEqual(names({ pay: "paid" }), ["Paid"]);
  assert.deepEqual(names({ pay: "unpaid" }), ["Gone", "Owing"]);
  assert.deepEqual(names({ pay: "unpaid", state: "kept" }), ["Owing"]);
  assert.deepEqual(names({ pay: "code" }), ["Code"]);
  assert.deepEqual(names({ state: "off" }), ["Gone"]);
  assert.deepEqual(names({ state: "kept", q: "paid" }), ["Paid"]);
  // The choice is kept in the address, and anything else typed there is ignored.
  const read = readAsk(new URLSearchParams("view=bookings&pay=unpaid&state=kept"));
  assert.deepEqual([read.pay, read.state], ["unpaid", "kept"]);
  assert.equal(linkTo(read), "?view=bookings&days=30&pay=unpaid&state=kept");
  assert.equal(linkTo(read, { pay: "", state: "" }), "?view=bookings&days=30");
  assert.deepEqual([readAsk(new URLSearchParams("pay=x&state=y")).pay, readAsk(new URLSearchParams("pay=x&state=y")).state], ["", ""]);
});
