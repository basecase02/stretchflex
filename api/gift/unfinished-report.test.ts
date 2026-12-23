// The studio's unfinished bookings page: who is listed, under which tab, and what is counted.
// Run: npm run test:unfinished
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { STEPS, studioReport, type Appointment } from "./unfinished-report";
import type { Unfinished } from "./services";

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

test("the funnel: how many reached each step, and where they left", () => {
  const r = report([visit(60, { step: 1, email: "a@x.com", phone: "" }), visit(60, { step: 2, email: "b@x.com", phone: "" }), visit(60, { step: 4, email: "c@x.com", phone: "" }), visit(60, { step: 4, email: "d@x.com", phone: "", booked: "1832050001" })]);
  assert.deepEqual(STEPS.map((s) => s.step), [1, 2, 3, 4]);
  assert.deepEqual(r.reached, [4, 3, 2, 2]);
  assert.deepEqual(r.left, [1, 1, 0, 1]);
  assert.equal(r.booked, 1);
});

test("older than the range chosen, or past its year: not listed", () => {
  const r = report([visit(40 * 24 * 60), visit(60, { expires: Math.floor(NOW / 1000) - 1 })]);
  assert.equal(r.people.length, 0);
});
