// POST /api/gift/booking-answers: the questions on the page /before-your-session
// (src/components/before-your-session.tsx), saved on the booking in Acuity (see
// src/lib/session-questions.ts). GET /api/gift/booking-questions tells that page
// which questions a booking needs.
//
//   { appointment: "<Acuity appointment id>", k?: "<token>", answers: Answers } → { ok: true }
//
// The booking number isn't secret, so answers are only taken with the token from
// the client's email link (api/booking-token.ts), or, from the confirmation on
// the booking page, within 6 hours of booking; only for a booking still to come,
// in a session that asks them, and only once: a booking that already has
// answers is left alone. Answers go into the booking's own (internal)
// forms; if Acuity refuses that, into its notes; if that fails too, they are
// emailed to the studio, so they are never lost.
//
// The gender answer also decides the therapist: see assignTherapist. A booking
// that gets no answer is dealt with in ./unanswered.ts.
import { ASKING_TYPES, FIELDS, GENDERS, HEARD_FROM, LIGHT_TYPES, STRETCH_TYPES, type Answers } from "../../src/lib/session-questions";
import { BILJANA, RAY, therapistFor } from "../../src/lib/therapist";
import { tokenMatches } from "../booking-token";
import { acuity, param, sendMail } from "./services";

/** The studio's inbox (STUDIO_EMAIL: Basecase's on a test copy of the site). */
export const STUDIO = process.env.STUDIO_EMAIL || "info@stretchflex.au";
export const MARK = "Before your session (answered online after payment)";

type Result = { status: number; body: Record<string, unknown> };
const ok = (body: Record<string, unknown> = {}): Result => ({ status: 200, body: { ok: true, ...body } });
const no = (status: number, error: string): Result => ({ status, body: { error } });

export const text = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f<>]/g, " ").trim().slice(0, max);

/** The answers as the page sent them, checked; null if a required one is missing. */
function read(input: Record<string, unknown>, stretch: boolean): Answers | null {
  const a = (input ?? {}) as Record<string, unknown>;
  const answers: Answers = {
    firstVisit: a.firstVisit === "no" ? "no" : "yes",
    health: text(a.health, 2000),
    focus: text(a.focus, 2000),
    socks: a.socks === true,
    policy: a.policy === true,
    heardFrom: HEARD_FROM.includes(a.heardFrom as never) ? String(a.heardFrom) : "",
    gender: GENDERS.includes(a.gender as never) ? String(a.gender) : "",
    light: a.light === "yes" || a.light === "no" ? a.light : "",
  };
  // The gender isn't asked with these questions (the booking page asks it, before the times).
  if (!answers.health || !answers.socks || !answers.policy) return null;
  return answers;
}

/** What a booking holds for one question, "" if nothing. */
export const held = (appt: Record<string, any>, field: number) =>
  String(((appt.forms ?? []) as any[]).flatMap((f) => f.values ?? []).find((v: any) => Number(v.fieldID) === field)?.value ?? "").trim();

/** The same answers as lines of text, for notes and the email. */
function lines(a: Answers, stretch: boolean, light = false) {
  return [
    `First visit: ${a.firstVisit === "yes" ? "Yes" : "No"}`,
    `Injuries, surgery or health conditions: ${a.health}`,
    `Would like to work on: ${a.focus || "(not given)"}`,
    `Will bring clean socks: Yes`,
    `Agrees to the cancellation policy: Yes`,
    `Heard about StretchFLEX: ${a.heardFrom || "(not given)"}`,
    ...(stretch && a.gender ? [`Gender: ${a.gender}`] : []),
    ...(light && a.light ? [`Light therapy safety check (pregnant, pacemaker or implant, epilepsy, light-sensitive condition, skin cancer or blood clots, light-sensitising medication): ${a.light === "yes" ? "YES" : "No"}`] : []),
  ];
}

/**
 * Who stretches whom: src/lib/therapist.ts. A booking whose therapist is
 * already booked then is kept under StretchFLEX, never with the other one.
 * StretchFLEX has the stretch sessions but no open hours, so clients can't book it.
 */
export { BILJANA, RAY };
export const STRETCHFLEX = { name: "StretchFLEX", calendar: 14880151 };

/** Moves a booking to another calendar at the same time, without an email to the client; true if Acuity did it. */
export async function moveBooking(appt: Record<string, any>, calendar: number): Promise<boolean> {
  const moved = await acuity(`appointments/${appt.id}/reschedule?admin=true&noEmail=true`, {
    method: "PUT",
    body: { datetime: String(appt.datetime), calendarID: calendar, timezone: "Australia/Perth" },
  });
  return Number(moved.calendarID) === calendar;
}

/**
 * Bookings made on the site are already with the right therapist (the gender
 * question comes first there), so this does nothing for them. Others, such as
 * Acuity's "Schedule another appointment" button, go to whichever therapist is
 * free, before anyone has been asked their gender. Once they answer, the booking moves to the right
 * therapist, at the same time and without an email to the client. If that
 * therapist isn't free then, it goes under StretchFLEX and the studio is
 * emailed to sort it out. Whatever happens here, the answers are still saved.
 */
export async function assignTherapist(appt: Record<string, any>, gender: string) {
  const right = therapistFor(gender);
  let now = ([BILJANA, RAY, STRETCHFLEX] as { name: string; calendar: number }[]).find((t) => t.calendar === Number(appt.calendarID));
  if (!now || now === right) return;
  const time = String(appt.datetime);
  let why = `${right.name} isn't free at that time`;
  try {
    const free = (await acuity(
      `availability/times?appointmentTypeID=${appt.appointmentTypeID}&calendarID=${right.calendar}&date=${time.slice(0, 10)}&timezone=${encodeURIComponent("Australia/Perth")}`,
    )) as unknown as any[];
    if (free.some((t) => new Date(t.time).getTime() === new Date(time).getTime())) {
      why = "it couldn't be moved automatically";
      if (await moveBooking(appt, right.calendar)) return;
    }
  } catch (e) {
    why = "it couldn't be moved automatically";
    console.error("assign therapist", appt.id, e);
  }
  if (now !== STRETCHFLEX) {
    try {
      if (await moveBooking(appt, STRETCHFLEX.calendar)) now = STRETCHFLEX;
    } catch (e) {
      console.error("keep under StretchFLEX", appt.id, e);
    }
  }
  const who = `${text(appt.firstName, 60)} ${text(appt.lastName, 60)}`.trim() || `booking ${appt.id}`;
  const where = now === STRETCHFLEX ? "It is kept at that time under StretchFLEX, with no therapist yet." : `It is still with ${now.name}.`;
  const body = `${who}, ${text(appt.type, 80)}, ${text(appt.date, 40)} ${text(appt.time, 20)} (Acuity booking ${appt.id}) should be with ${right.name}, but ${why}. ${where} Please move it in Acuity, or call the client on ${text(appt.phone, 30) || "(no phone given)"} to choose another time.`;
  await sendMail({
    to: STUDIO,
    subject: `Needs ${right.name}, now under ${now.name}: ${who}`,
    text: body,
    html: `<p style="font:15px/1.5 sans-serif">${body.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</p>`,
  }).catch((e) => console.error("assign therapist email", appt.id, e));
}

/**
 * POST /api/gift/booking-gender: the gender answer given before the times, saved
 * on the booking the moment Acuity says it is made, so it is there even if the
 * client closes the page before the other questions (and ./unanswered.ts leaves
 * the booking alone). Only for a stretch booking made in the last few hours that
 * has no answer yet; the booking is checked to be with the right therapist.
 */
export async function saveGender(raw: string): Promise<Result> {
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(raw);
  } catch {
    return no(400, "Bad request");
  }
  const id = String(input.appointment ?? "");
  const gender = String(input.gender ?? "");
  if (!/^\d{1,12}$/.test(id) || !GENDERS.includes(gender as never)) return no(400, "Bad request");
  let appt: Record<string, any>;
  try {
    appt = await acuity(`appointments/${id}`);
  } catch (e) {
    if ((e as { status?: number }).status === 404) return no(422, "Not found");
    throw e;
  }
  if (!STRETCH_TYPES.includes(Number(appt.appointmentTypeID)) || appt.canceled) return no(422, "Not a stretch booking");
  if (!(Date.now() - new Date(appt.datetimeCreated).getTime() < 6 * 3_600_000) || !(new Date(appt.datetime).getTime() > Date.now())) return no(422, "Too late");
  if (held(appt, FIELDS.gender) || String(appt.notes ?? "").includes(MARK)) return ok({ already: true });

  await assignTherapist(appt, gender);
  try {
    const saved = await acuity(`appointments/${id}?admin=true&noEmail=true`, { method: "PUT", body: { fields: [{ id: FIELDS.gender, value: gender }] } });
    if (held(saved, FIELDS.gender) === gender) return ok();
    console.error("gender not kept in form", id);
  } catch (e) {
    console.error("gender into form", id, e);
  }
  // The questions after payment try again, with the notes and the studio's email to fall back on.
  return ok({ saved: false });
}

/** May this visitor answer for this booking: the token from their email, or within 6 hours of booking (the confirmation's link). */
async function mayAnswer(appt: Record<string, any>, token: string): Promise<boolean> {
  if (token) return tokenMatches(await param(process.env.ACUITY_KEY_PARAM ?? ""), String(appt.id), token);
  return Date.now() - new Date(appt.datetimeCreated).getTime() < 6 * 3_600_000;
}

/** The booking a questions link is for: checked, or the reason it can't be answered. */
async function questionsBooking(id: string, token: string): Promise<Record<string, any> | Result> {
  if (!/^\d{1,12}$/.test(id)) return no(400, "Bad request");
  let appt: Record<string, any>;
  try {
    appt = await acuity(`appointments/${id}`);
  } catch (e) {
    if ([400, 404].includes((e as { status?: number }).status ?? 0)) return no(422, "We couldn't find that booking. Please call us on 0432 569 077.");
    throw e;
  }
  if (!(await mayAnswer(appt, token))) return no(422, "This link has expired. Please call us on 0432 569 077 and we'll take your answers by phone.");
  if (appt.canceled) return no(422, "This booking is cancelled.");
  if (!ASKING_TYPES.includes(Number(appt.appointmentTypeID))) return no(422, "This booking doesn't need these questions.");
  if (new Date(appt.datetime).getTime() < Date.now()) return no(422, "This booking has already happened.");
  return appt;
}
const isResult = (v: Record<string, any> | Result): v is Result => typeof (v as Result).status === "number" && "body" in v;

/** GET /api/gift/booking-questions?r=&k=: which questions the page asks, and whether they're answered already. */
export async function bookingQuestions(id: string, token: string): Promise<Result> {
  const appt = await questionsBooking(id, token);
  if (isResult(appt)) return appt;
  return ok({
    typeId: Number(appt.appointmentTypeID),
    session: text(appt.type, 80),
    time: String(appt.datetime ?? ""),
    answered: Boolean(held(appt, FIELDS.health) || String(appt.notes ?? "").includes(MARK)),
  });
}

export async function saveAnswers(raw: string): Promise<Result> {
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(raw);
  } catch {
    return no(400, "Bad request");
  }
  const id = String(input.appointment ?? "");
  const found = await questionsBooking(id, String(input.k ?? "").trim());
  if (isResult(found)) return found;
  const appt = found;
  const type = Number(appt.appointmentTypeID);

  const stretch = STRETCH_TYPES.includes(type);
  const light = LIGHT_TYPES.includes(type);
  const answers = read(input.answers as Record<string, unknown>, stretch);
  if (!answers) return no(400, "Please answer the questions marked as required.");

  // Answered already (a second tap, or the page reloaded): keep the first answers.
  if (held(appt, FIELDS.health) || String(appt.notes ?? "").includes(MARK)) return ok({ already: true });

  // A gender answer only comes from the booking page; it applies the therapist rule if it hasn't yet.
  if (stretch && answers.gender && !held(appt, FIELDS.gender)) await assignTherapist(appt, answers.gender);

  const fields = [
    { id: FIELDS.firstVisit, value: answers.firstVisit },
    { id: FIELDS.health, value: answers.health },
    { id: FIELDS.focus, value: answers.focus },
    { id: FIELDS.socks, value: "yes" },
    { id: FIELDS.policy, value: "yes" },
    { id: FIELDS.heardFrom, value: answers.heardFrom },
    ...(stretch && answers.gender && !held(appt, FIELDS.gender) ? [{ id: FIELDS.gender, value: answers.gender }] : []),
    ...(light ? [{ id: FIELDS.light, value: answers.light ?? "" }] : []),
  ].filter((f) => f.value); // an optional question left blank stays blank

  // Acuity can answer "saved" and still drop answers for a form it won't take, so the answer is read back.
  try {
    const saved = await acuity(`appointments/${id}?admin=true&noEmail=true`, { method: "PUT", body: { fields } });
    if (held(saved, FIELDS.health)) return ok();
    console.error("answers not kept in forms", id);
  } catch (e) {
    console.error("answers into forms", id, e);
  }

  const written = [MARK, ...lines(answers, stretch, light)].join("\n");
  try {
    const notes = String(appt.notes ?? "").trim();
    const saved = await acuity(`appointments/${id}?admin=true&noEmail=true`, { method: "PUT", body: { notes: notes ? `${notes}\n\n${written}` : written } });
    if (String(saved.notes ?? "").includes(MARK)) return ok();
    console.error("answers not kept in notes", id);
  } catch (e) {
    console.error("answers into notes", id, e);
  }

  const who = `${text(appt.firstName, 60)} ${text(appt.lastName, 60)}`.trim();
  const when = `${text(appt.date, 40)} ${text(appt.time, 20)}`.trim();
  const body = [`${who}, ${text(appt.type, 80)}, ${when} (Acuity booking ${id})`, "", ...lines(answers, stretch, light)].join("\n");
  await sendMail({
    to: STUDIO,
    subject: `Before your session: ${who || `booking ${id}`}`,
    text: `${body}\n\nAcuity didn't take these answers, so please add them to the booking.`,
    html: `<pre style="font:14px/1.5 sans-serif;white-space:pre-wrap">${body.replace(/&/g, "&amp;").replace(/</g, "&lt;")}\n\nAcuity didn't take these answers, so please add them to the booking.</pre>`,
  });
  return ok();
}
