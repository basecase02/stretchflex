// The studio's Emails page: which emails are listed, under which tab, the reason in words, and who the alert is about.
// Run: node infra/test-notify.mjs api/gift/emails-report.test.ts
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { mailId, mailMatches, mailRows, mailsSheet, readMailId, unsolved, whyOf, type Mail } from "./emails-report";
import { linkTo, readAsk, toAlert, type Person } from "./unfinished-report";

const mail = (o: Partial<Mail> = {}): Mail => ({ pk: "appt#101", sk: "email#new#1#client", kind: "new", audience: "client", to: ["jo@example.com"], subject: "Your session is booked", status: "delivered", createdAt: "2027-01-02T01:00:00.000Z", ...o });
const bad = (reason: string, status = "bounced") => mail({ status, log: [{ at: "2027-01-02T01:00:05.000Z", to: "jo@example.com", status, reason }] });
const appointments = [{ id: 101, firstName: "Jo", lastName: "Client", email: "jo@example.com", type: "The Revive Stretch", datetime: "2027-01-05T10:00:00+0800" }, { id: 102, firstName: "Sam", lastName: "Test", email: "sam@example.com" }];

test("the reason in plain words", () => {
  assert.match(whyOf(bad("Permanent/NoEmail | 5.1.1 | smtp; 550 5.1.1 no such user")), /doesn’t exist/);
  assert.match(whyOf(bad("Permanent/OnAccountSuppressionList")), /^Blocked/);
  assert.match(whyOf(bad("Permanent/Suppressed")), /^Blocked/);
  assert.match(whyOf(bad("Transient/MailboxFull | 5.2.2 | smtp; 552 5.2.2 mailbox full", "soft-bounced")), /full/);
  assert.match(whyOf(bad("Transient/General | 4.7.1 | smtp; 451 4.7.1 blocked by policy", "soft-bounced")), /blocked it/);
  assert.match(whyOf(bad("Transient/General", "soft-bounced")), /didn’t take it this time/);
  assert.match(whyOf(mail({ status: "bounced", delivery: { "jo@example.com": "bounced" } })), /wasn’t being saved/);
  assert.match(whyOf(mail({ status: "given-up", lastError: "x" })), /couldn’t be sent/);
  assert.equal(whyOf(mail()), "");
  // Our own hidden copy bouncing isn't the client's email failing.
  assert.equal(whyOf(mail({ log: [{ at: "", to: "copy@example.com", status: "bounced", reason: "x" }] })), "");
});

test("tests and our own daily summary are left out; names come from Acuity, or the studio's own email", () => {
  const list = [mail(), mail({ pk: "appt#102", to: ["sam@example.com"] }), mail({ pk: "daily#2027-01-02", audience: "ops" }), mail({ pk: "appt#103", sk: "email#new#1#studio", audience: "studio", subject: "New booking: Lee Example, The Revive Stretch, Tue" }), mail({ pk: "appt#103", to: ["lee@example.com"] })];
  assert.deepEqual(mailRows(list, appointments).map((r) => r.name), ["Jo Client", "Lee Example", "Lee Example"]);
  assert.equal(mailRows([mail({ pk: "appt#102" })], appointments, true).length, 1);
});

test("one sent again and delivered no longer needs fixing, but stays under Not delivered", () => {
  const first = bad("Permanent/NoEmail"), again = mail({ sk: "email#new#1#client#again#2027-01-02T02:00", again: first.sk, createdAt: "2027-01-02T02:00:00.000Z", to: ["jo.right@example.com"] });
  const rows = mailRows([again, first], appointments);
  assert.equal(unsolved(rows[1]), false);
  assert.equal(rows[1].resent?.sk, again.sk);
  assert.equal(unsolved(mailRows([{ ...again, status: "bounced" }, first], appointments)[1]), true);
  const ask = readAsk(new URLSearchParams("view=emails"));
  assert.deepEqual(rows.filter((r) => mailMatches(r, ask)).map((r) => r.sk), [first.sk]);
  assert.equal(mailsSheet(rows, ask).split("\r\n").length, 2);
});

test("search and filters, and the page's address", () => {
  const rows = mailRows([bad("Transient/MailboxFull", "soft-bounced"), mail({ kind: "reminder" })], appointments);
  const shown = (q: string) => rows.filter((r) => mailMatches(r, readAsk(new URLSearchParams(q)))).length;
  assert.equal(shown("view=emails&mail=all"), 2);
  assert.equal(shown("view=emails&mail=all&kind=reminder"), 1);
  assert.equal(shown("view=emails&q=full+jo"), 1);
  assert.equal(shown("view=emails&q=nobody"), 0);
  assert.equal(shown("view=emails&mail=all&to=studio"), 0);
  assert.equal(linkTo(readAsk(new URLSearchParams("view=emails&mail=ok&to=all&kind=reminder&q=jo&days=7"))), "?view=emails&days=7&mail=ok&to=all&kind=reminder&q=jo");
});

test("an email's link leads to that email only", () => {
  const at = { pk: "appt#101", sk: "email#reminder#2027-01-05T10:00:00+0800#client#again#2027-01-02T02:00" };
  assert.deepEqual(readMailId(mailId(at)), at);
  for (const no of ["", "x", mailId({ pk: "meta", sk: "start" }), mailId({ pk: "appt#1", sk: "snap" }), mailId({ pk: "client#abc", sk: "email#x" }), Buffer.from("appt#1\nemail#a\nb").toString("base64url")]) assert.equal(readMailId(no), null);
});

test("the alert: once for each person, only those to contact, only from the last day", () => {
  const now = Date.parse("2027-01-10T03:00:00Z"), ago = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const p = (o: Partial<Person>): Person => ({ id: "a", firstName: "Jo", email: "jo@example.com", updatedAt: ago(1), expires: 9e9, tab: "contact", ...o });
  assert.equal(toAlert([p({})], [], now).length, 1);
  assert.equal(toAlert([p({ alerted: ago(0.5) })], [], now).length, 0);
  assert.equal(toAlert([p({ tab: "later" }), p({ tab: "contacted" }), p({ tab: "nameless" })], [], now).length, 0);
  assert.equal(toAlert([p({ updatedAt: ago(25) })], [], now).length, 0);
  // Tried again the same day: already told. A week later: told again.
  assert.equal(toAlert([p({})], [p({ id: "b", alerted: ago(5) })], now).length, 0);
  assert.equal(toAlert([p({})], [p({ id: "b", alerted: ago(24 * 7) })], now).length, 1);
});
