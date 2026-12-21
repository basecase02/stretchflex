import { GENDERS } from "./session-questions";

/**
 * Who stretches whom (the studio's rule, strict): women with Biljana, everyone
 * else with Ray. The numbers are their calendars in Acuity (Availability → the
 * calendar, the number in its link).
 *
 * Since 21 December 2026 the gender question is asked first, on stretch
 * sessions, and only that therapist's free times are shown; Acuity then books
 * that calendar, so its emails name the right therapist from the start.
 */
export const BILJANA = {
  id: "biljana",
  name: "Biljana",
  calendar: 14862428,
  /** Her face, cropped from her About page close-up and resized at build time (scripts/build-images.mjs). */
  photo: "/_img/images/team/biljana-mancini-face.jpg.256.webp",
} as const;
/** Ray's photo: his face, cropped the same way from his close-up. */
export const RAY = { id: "ray", name: "Ray", calendar: 14862429, photo: "/_img/images/team/ray-mancini-face.jpg.256.webp" } as const;
export type Therapist = typeof BILJANA | typeof RAY;

const WOMAN: (typeof GENDERS)[number] = "Woman or female";

export const therapistFor = (gender: string): Therapist => (gender === WOMAN ? BILJANA : RAY);
export const therapistById = (id: unknown): Therapist | null => (id === BILJANA.id ? BILJANA : id === RAY.id ? RAY : null);
