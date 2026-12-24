// Renders every email of the new system with sample bookings, for review: one HTML file per email
// and an index.json of subjects. usage: node infra/preview-notify.mjs <out dir>
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as T from "../api/notify/emails";
import type { Appt } from "../api/notify/rules";

const out = process.argv[2] ?? "previews";
mkdirSync(out, { recursive: true });

const now = Date.parse("2027-01-11T01:00:00Z"); // Mon 11 Jan, 9 am Perth
const page = "https://app.acuityscheduling.com/schedule.php?owner=40885174&action=appt&id%5B%5D=sample";
const answers = (first: string, gender: string) => [
  {
    id: 3430292,
    name: "Before your session",
    values: [
      { fieldID: 19463752, name: 'Any injuries, surgery or health conditions we should know about? (Write "None" if not)', value: "Tight lower back after long days at a desk" },
      { fieldID: 19463753, name: "What would you like to work on? (Tight areas, goals, training or sport)", value: "Hips, Lower back" },
      { fieldID: 19463757, name: "How did you hear about StretchFLEX?", value: "Instagram" },
      { fieldID: 19463751, name: "Is this your first visit to StretchFLEX?", value: first },
    ],
  },
  { id: 3450295, name: "Your therapist", values: [{ fieldID: 19581389, name: "How do you describe your gender?", value: gender }] },
];

const sarah: Appt = {
  id: 1832204417,
  datetime: "2027-01-14T10:30:00+0800",
  datetimeCreated: "2027-01-10T19:00:00-0600",
  calendarID: 14862428,
  calendar: "Biljana",
  type: "First Visit: The Revive Stretch ($45)",
  appointmentTypeID: 101324648,
  duration: "30",
  firstName: "Sarah",
  lastName: "Nguyen",
  email: "sarah@example.com",
  phone: "0412 345 678",
  paid: "yes",
  amountPaid: "45.00",
  confirmationPage: page,
  forms: answers("Yes", "Woman or female"),
};
const tom: Appt = {
  ...sarah,
  id: 1832211890,
  datetime: "2027-01-12T17:45:00+0800",
  calendarID: 14862429,
  calendar: "Ray",
  type: "Prime Mobility Stretch",
  appointmentTypeID: 100598223,
  duration: "45",
  firstName: "Tom",
  lastName: "Walsh",
  email: "tom@example.com",
  phone: "0423 456 789",
  amountPaid: "95.00",
  forms: answers("No", "Man or male"),
};

const ctx = (therapist: string, by: T.Ctx["by"] = "client"): T.Ctx => ({ therapist, nowMs: now, by, sequence: 1 });
const mails: [string, string, T.Mail][] = [
  ["client-booked", "Client: booked (first visit)", T.clientBooked(sarah, ctx("Biljana"))],
  ["client-new-time", "Client: new time", T.clientRescheduled({ ...tom, datetime: "2027-01-15T17:45:00+0800" }, { datetime: tom.datetime }, ctx("Ray"))],
  ["client-reminder", "Client: reminder, the day before", T.clientReminder(tom, { ...ctx("Ray"), nowMs: Date.parse("2027-01-11T07:30:00Z") })],
  ["client-cancelled", "Client: cancelled", T.clientCancelled(tom, ctx("Ray"))],
  ["client-reminder-today", "Client: reminder on the day (booked less than a day ahead)", T.clientReminder(tom, { ...ctx("Ray"), nowMs: Date.parse(tom.datetime.replace(/([+-]\d{2})(\d{2})$/, "$1:$2")) - 2 * 3_600_000 })],
  ["client-followup", "Client: follow-up after the session", T.clientFollowUp(tom, ctx("Ray"), { unsubscribe: "https://example.com/email/unsubscribe?h=sample&t=sample" })],
  ["client-followup-next", "Client: follow-up, already booked again", T.clientFollowUp(tom, ctx("Ray"), { next: { ...tom, datetime: "2027-01-19T17:45:00+0800" }, unsubscribe: "https://example.com/email/unsubscribe?h=sample&t=sample" })],
  ["unsubscribe-page", "Unsubscribe page", { subject: "(web page)", text: "", html: T.unsubscribePage("ok", "h=sample&t=sample") }],
  ["unsubscribe-done", "Unsubscribe page, done", { subject: "(web page)", text: "", html: T.unsubscribePage("done", "") }],
  ["studio-new", "Studio: new booking", T.studioNew(sarah, ctx("Biljana"))],
  ["studio-rescheduled", "Studio: rescheduled", T.studioRescheduled({ ...tom, datetime: "2027-01-15T17:45:00+0800" }, { datetime: tom.datetime, calendar: "Ray" }, ctx("Ray"))],
  ["studio-cancelled", "Studio: cancelled", T.studioCancelled(tom, ctx("Ray"))],
  ["studio-sale", "Studio: shop sale", T.studioSale({ id: 98100221, title: "5 Session Pack: The Revive Stretch", total: "300.00", status: "paid", firstName: "Priya", lastName: "Shah", email: "priya@example.com", phone: "0434 567 890" })],
  [
    "daily",
    "Daily summary",
    T.dailySummary({
      day: "2027-01-10",
      events: [
        { at: "9:12 am", line: "New booking: Sarah Nguyen, First Visit: The Revive Stretch ($45), Thu 14 Jan, 10:30 am (online by the client)" },
        { at: "2:40 pm", line: "Rescheduled: Tom Walsh, Prime Mobility Stretch, Fri 15 Jan, 5:45 pm, was Tue 12 Jan, 5:45 pm (online by the client)" },
      ],
      emails: { sent: 6, delivered: 6, problems: [] },
      today: [
        { at: "10:00 am", line: "The Ultimate Stretch with Ray: Ben Carter" },
        { at: "1:30 pm", line: "The Revive Stretch with Biljana: Mia Rossi" },
      ],
      webhooks: "all on (5)",
    }),
  ],
];

const index = mails.map(([file, label, m]) => {
  writeFileSync(join(out, `${file}.html`), m.html);
  writeFileSync(join(out, `${file}.txt`), m.text);
  return { file, label, subject: m.subject, attachments: (m.attachments ?? []).map((a) => a.name) };
});
writeFileSync(join(out, "index.json"), JSON.stringify(index, null, 2));
console.log(index.map((i) => `${i.label}: ${i.subject}${i.attachments.length ? ` [+ ${i.attachments.join(", ")}]` : ""}`).join("\n"));
