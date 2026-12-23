// The token in a client's one-click link to their bookings page
// (https://stretchflex.au/my-bookings?r=<booking number>&k=<token>).
// Shared by the gift API (api/gift/my-bookings.ts, which checks it) and the new
// email system (api/notify, which puts the link in its emails). It is an HMAC of
// the booking number under the Acuity API key, which both servers already hold,
// so there is no other secret to keep. A new Acuity key makes old links ask for
// the email instead; nothing else breaks.
import { createHmac, timingSafeEqual } from "node:crypto";

export const bookingToken = (key: string, id: string | number) =>
  createHmac("sha256", key).update(`stretchflex-bookings:${id}`).digest("base64url").slice(0, 24);

export function tokenMatches(key: string, id: string | number, token: string): boolean {
  if (!key || !token) return false;
  const want = Buffer.from(bookingToken(key, id));
  const got = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}
