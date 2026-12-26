/**
 * The gender answer given on the Join page (and kept with a membership), handed to the booking
 * page so a member isn't asked it twice.
 *
 * The booking page asks the gender question first on stretch sessions and picks the therapist
 * from the answer (src/lib/therapist.ts: women with Biljana, everyone else with Ray). It keeps
 * the answer for the tab under its own key (GENDER_KEY in src/components/booking-embed.tsx) and
 * reads it back when it opens. Writing the same key here is all it takes: the booking page then
 * opens on that therapist's times, with its own "Change" still there. Its code is not changed.
 * If that key is ever renamed, nothing breaks: the booking page just asks the question itself.
 */
import { GENDERS } from "./session-questions";

const BOOKING_PAGE_KEY = "stretchflex-gender";

export const isGender = (v: unknown): v is string => GENDERS.includes(v as never);

/** `keepTheirs`: leave an answer already given in this tab (it is the newer one). */
export function giveBookingPageGender(gender: unknown, keepTheirs = false) {
  if (!isGender(gender)) return;
  try {
    if (keepTheirs && isGender(sessionStorage.getItem(BOOKING_PAGE_KEY))) return;
    sessionStorage.setItem(BOOKING_PAGE_KEY, gender);
  } catch {}
}
