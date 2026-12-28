// Square and Acuity, as ./services.ts calls them, with a time limit. For the membership code only
// (./membership.ts, ./member-square.ts): every other caller uses ./services.ts as it always has.
//
// ./services.ts waits for an answer for as long as it takes. A call that never answers kept its run of this
// server going until the server's own limit, five minutes, while the visitor had been told "try again"
// after thirty seconds and had tried again. The account runs a small number of servers at once, and the
// site's pages are served by them too, so a Square or Acuity that hangs could have taken the whole site
// down with it.
//
// A call that only reads is given up after 12 seconds. So that nothing is made there and not known here, one that
// changes something (a booking, a code, a pause, a cancel) is waited for much longer, 100 seconds: long after its
// visitor's own wait is over (30), as before. A payment page is given up after 30: nothing is lost, the same page is
// answered when it is asked for again. Given up, a call is an error like any other from Square or Acuity, and is
// handled where those already are. (The call itself isn't stopped, only no longer waited for.)
import { acuity as askAcuity, square as askSquare } from "./services";

export const READ_MS = 12_000, PAGE_MS = 30_000, WRITE_MS = 100_000;

export function inTime<T>(work: Promise<T>, who: string, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => {
    timer = setTimeout(() => no(Object.assign(new Error(`${who} didn't answer in ${Math.round(ms / 1000)} seconds`), { status: 504 })), ms);
  });
  // Whatever the call brings after it was given up is nobody's to handle (an answer, or an error nobody is waiting for).
  work.catch(() => {});
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** How long Square is waited for: a GET or a search only reads. */
export const squareMs = (path: string, changes: boolean) => (!changes || /\/search$/.test(path) ? READ_MS : /^online-checkout\//.test(path) ? PAGE_MS : WRITE_MS);
export const square: typeof askSquare = (path, body, method) => inTime(askSquare(path, body, method), "Square", squareMs(path, Boolean(body || method)));
/** Acuity: a call with nothing to send only reads. */
export const acuity: typeof askAcuity = (path, init) => inTime(askAcuity(path, init), "Acuity", init ? WRITE_MS : READ_MS);
let place: Promise<string> | null = null;
/**
 * The StretchFLEX location in Square, chosen just as ./services.ts chooses it, and asked for once by a server.
 * Asked for here because ./services.ts keeps the answer whatever it was: one failed look-up there, and every
 * payment page that server is asked for fails until it is replaced. Here a failure is forgotten, and the next asks again.
 */
export function squareLocation(): Promise<string> {
  const asked = (place ??= square("locations").then((r) => {
    const all = (r.locations ?? []).filter((l: any) => l.status === "ACTIVE");
    const loc = all.find((l: any) => /stretchflex/i.test(l.name ?? "")) ?? all[0];
    if (!loc) throw new Error("No active Square location");
    return loc.id as string;
  }));
  asked.catch(() => {
    if (place === asked) place = null;
  });
  return asked;
}
