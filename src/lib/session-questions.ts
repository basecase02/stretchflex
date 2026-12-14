/**
 * The questions asked after payment, the last step of booking (client's
 * request, 14 December 2026: time → your details → payment → these).
 *
 * They are Acuity's own intake forms, marked "internal use only" in Acuity so
 * its scheduler doesn't ask them before payment. The booking page asks them
 * once Acuity says the booking is made, and /api/gift/booking-answers writes
 * the answers into that booking's forms (or, if Acuity refuses, its notes),
 * so the studio sees them on the booking as before.
 *
 * Field ids: Acuity → Intake Form Questions → the form (the number in each
 * field's "field_…" id on the edit page). Options must match Acuity's exactly.
 */

/** "Before your session" (form 3430292), on every session. */
export const FIELDS = {
  firstVisit: 19463751,
  health: 19463752,
  focus: 19463753,
  socks: 19463754,
  policy: 19463756,
  heardFrom: 19463757,
  /** "Your therapist" (form 3450295), on stretch sessions only. */
  gender: 19581389,
} as const;

export const HEARD_FROM = ["Google", "Instagram", "Facebook", "Friend or family", "Walked past the studio", "My workplace", "Other"] as const;

/** As the Australian Bureau of Statistics words them (2020 Standard). */
export const GENDER_QUESTION = "How do you describe your gender?";
export const GENDERS = ["Man or male", "Woman or female", "Non-binary", "I use a different term", "Prefer not to answer"] as const;

export const FOCUS_AREAS = ["Neck", "Shoulders", "Upper back", "Lower back", "Hips", "Hamstrings", "Calves", "Whole body"] as const;

export const POLICY_TEXT =
  "48 hours' notice for a full refund or free reschedule; 24 to 48 hours for a free reschedule or 50% refund; under 24 hours or no-shows are charged in full";

/** What the booking page sends. */
export type Answers = {
  firstVisit: "yes" | "no";
  health: string;
  focus: string;
  socks: boolean;
  policy: boolean;
  heardFrom: string;
  gender: string;
};

/** Acuity appointment types that get the gender question ("Your therapist"): every session with stretching. */
export const STRETCH_TYPES = [100593536, 100598223, 100598234, 101324648, 100598276, 100598282, 100598286];

/** Every type with "Before your session". */
export const ASKING_TYPES = [...STRETCH_TYPES, 100598302, 100598308];
