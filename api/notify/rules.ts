// Which emails a booking is owed, from what Acuity says now and what we last knew about it
// (its "snapshot"). No AWS or Acuity calls here, so every case can be tested on its own.
//
// A booking is owed:
//   new          once, when it is first a real booking (paid, or made by the studio or the client)
//   rescheduled  each time its time changes
//   cancelled    once, when it is cancelled
// and nothing for what the system does by itself: a time the website held for payment and let go,
// or a booking moved to another therapist's calendar at the same time.

/** An appointment as Acuity's API returns it (only the fields used here). */
export type Appt = {
  id: number;
  datetime: string;
  datetimeCreated?: string;
  calendarID: number | string;
  calendar?: string;
  type?: string;
  appointmentTypeID?: number;
  canceled?: boolean;
  paid?: string;
  amountPaid?: string;
  price?: string;
  certificate?: string | null;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  scheduledBy?: string | null;
  confirmationPage?: string;
};

/** Who made the booking: the client in Acuity's scheduler, the studio in Acuity, or the website's server (through the API). */
export type Maker = "client" | "studio" | "website";

export type Snapshot = {
  datetime: string;
  calendarID: number;
  calendar: string;
  type: string;
  canceled: boolean;
  paid: string;
  madeBy: Maker;
  /** The "new" email was sent, or deliberately not needed. */
  announced: boolean;
  /** The "cancelled" email was sent, or deliberately not needed. */
  cancelNoticed: boolean;
  /** How many times its time has changed (each change gets its own email). */
  changes: number;
  firstSeen: string;
  seenAt: string;
};

export type Change = {
  kind: "new" | "rescheduled" | "cancelled";
  /** Tells one change of a kind from the next, so each is emailed once. */
  version: string;
  was?: { datetime: string; calendar: string };
  studio: boolean;
  client: boolean;
};

export type Settings = {
  /** When the new system started (ms): bookings made earlier are never announced, so turning it on sends nothing old. */
  start: number;
  /** The Acuity user the website's server books with: its bookings say scheduledBy = this. */
  apiUser: string;
  /** The website's own server already emails "New booking" and "Booked" for the bookings it makes. */
  websiteSendsNew: boolean;
  /** Our system sends the client's emails (Acuity's own client emails switched off). */
  clientEmails: boolean;
};

/** Acuity writes "+0800" where JavaScript wants "+08:00". NaN if it can't be read. */
export const when = (acuityTime: string | undefined | null) =>
  acuityTime ? Date.parse(String(acuityTime).replace(/([+-]\d{2})(\d{2})$/, "$1:$2")) : NaN;

export function madeBy(a: Appt, apiUser: string): Maker {
  const by = String(a.scheduledBy ?? "").trim().toLowerCase();
  if (!by) return "client";
  return apiUser && by === apiUser.toLowerCase() ? "website" : "studio";
}

export function decide(a: Appt, snap: Snapshot | null, s: Settings, now: string): { snap: Snapshot; changes: Change[]; note: string } {
  const by = snap?.madeBy ?? madeBy(a, s.apiUser);
  const paid = String(a.paid ?? "") === "yes";
  // A time the website's server holds while the client pays on Acuity's payment page.
  const held = by === "website" && !paid;
  const next: Snapshot = {
    datetime: a.datetime,
    calendarID: Number(a.calendarID),
    calendar: String(a.calendar ?? snap?.calendar ?? ""),
    type: String(a.type ?? snap?.type ?? ""),
    canceled: Boolean(a.canceled),
    paid: String(a.paid ?? ""),
    madeBy: by,
    announced: snap?.announced ?? false,
    cancelNoticed: snap?.cancelNoticed ?? false,
    changes: snap?.changes ?? 0,
    firstSeen: snap?.firstSeen ?? now,
    seenAt: now,
  };
  const changes: Change[] = [];

  // First sight of a booking made before the system started: remember it, email nothing.
  if (!snap && !(when(a.datetimeCreated) >= s.start)) {
    next.announced = true;
    next.cancelNoticed = next.canceled;
    return { snap: next, changes, note: "made before the new system started" };
  }

  if (a.canceled) {
    if (next.cancelNoticed) return { snap: next, changes, note: "cancellation already handled" };
    next.cancelNoticed = true;
    next.announced = true;
    if (held) return { snap: next, changes, note: "a time held for payment was let go" };
    changes.push({ kind: "cancelled", version: "1", studio: true, client: s.clientEmails });
    return { snap: next, changes, note: "cancelled" };
  }

  if (!next.announced) {
    if (held) return { snap: next, changes, note: "waiting for payment" };
    next.announced = true;
    if (by === "website" && s.websiteSendsNew) return { snap: next, changes, note: "the website emails these itself" };
    // The studio knows about a booking it made; the client is told either way.
    const studio = by !== "studio";
    if (studio || s.clientEmails) changes.push({ kind: "new", version: "1", studio, client: s.clientEmails });
    return { snap: next, changes, note: studio ? "new booking" : "new booking made by the studio" };
  }

  if (snap && a.datetime !== snap.datetime) {
    next.changes = (snap.changes ?? 0) + 1;
    changes.push({
      kind: "rescheduled",
      version: String(next.changes),
      was: { datetime: snap.datetime, calendar: snap.calendar },
      studio: true,
      client: s.clientEmails,
    });
    return { snap: next, changes, note: "rescheduled" };
  }

  // Same time, maybe another calendar: the system assigning a therapist. Nothing to send.
  return { snap: next, changes, note: snap && Number(a.calendarID) !== snap.calendarID ? "moved to another calendar" : "no change" };
}

/** True when what Acuity's list shows differs from the snapshot, so the booking needs a closer look. */
export function differs(a: Appt, snap: Snapshot | null): boolean {
  if (!snap) return true;
  return (
    a.datetime !== snap.datetime ||
    Boolean(a.canceled) !== snap.canceled ||
    Number(a.calendarID) !== snap.calendarID ||
    String(a.paid ?? "") !== snap.paid ||
    !snap.announced
  );
}

/* ─────────────── Wording shared by the emails ─────────────── */

const PERTH = "Australia/Perth";

/** "Tue 5 Jan, 10:30 am" in Perth time. */
export function perth(acuityTime: string): string {
  const t = when(acuityTime);
  if (!Number.isFinite(t)) return String(acuityTime ?? "");
  const d = new Date(t);
  const day = d.toLocaleDateString("en-AU", { timeZone: PERTH, weekday: "short", day: "numeric", month: "short" });
  const time = d.toLocaleTimeString("en-AU", { timeZone: PERTH, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s+/g, " ").toLowerCase();
  return `${day}, ${time}`;
}

/** The Perth date (YYYY-MM-DD) a moment falls on. */
export const perthDay = (ms: number) => new Date(ms).toLocaleDateString("en-CA", { timeZone: PERTH });

/** What the refund policy says for a cancellation made `hours` before the session. */
export function refundRule(hours: number): string {
  if (hours >= 48) return "48 hours' notice or more: full refund, or a free reschedule.";
  if (hours >= 24) return "24 to 48 hours' notice: a free reschedule, or a 50% refund.";
  return "Under 24 hours' notice: charged in full (no refund).";
}

export const fullName = (a: Pick<Appt, "firstName" | "lastName">) => `${a.firstName ?? ""} ${a.lastName ?? ""}`.trim();

export const money = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) && n > 0 ? `$${Number.isInteger(n) ? n : n.toFixed(2)}` : "";
};
