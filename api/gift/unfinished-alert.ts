// Emails the studio when someone newly shows under "To contact" on its page of unfinished bookings
// (./unfinished-page.ts): they gave their details, left without booking, and haven't been back for
// 30 minutes. Run by the sweep every 10 minutes. Once for each person, not for each visit: someone
// who tries again within a day is the same person to call. The emails go to ALERT_TO, as do the ones
// about people who didn't finish joining (alertJoins in ./membership.ts).
import { isEmail, nameOf, perth, sessionOf, shownStep, stepOf, STEPS, studioReport, toAlert } from "./unfinished-report";
import { alertTo, tellStudio } from "./membership";
import { alertedUnfinished, allUnfinished } from "./services";
import { recentPeople } from "./unfinished-page";

/** The address saved by the booking page is public, so somebody could send made-up visits: no more than this many a run. */
const MOST = 10;
const SITE = () => (process.env.SITE_ORIGIN ?? "https://stretchflex.au").replace(/\/+$/, "");

export async function alertUnfinished(now = Date.now()): Promise<{ told: number }> {
  const all = await allUnfinished();
  // Acuity is asked only when there may be someone to tell the studio about.
  if (!toAlert(studioReport(all, now, 2).people, all, now).length) return { told: 0 };
  const people = await recentPeople(all, now, 2);
  // Acuity can't be reached, so they may have booked: the next run looks again.
  if (!people) return { told: 0 };
  const list = toAlert(people, all, now);
  let told = 0;
  for (const p of list.slice(0, MOST)) {
    // Marked first, so two runs can't both send; unmarked again if the email doesn't go, for the next run.
    if (!(await alertedUnfinished(p.id, new Date(now).toISOString()))) continue;
    const name = nameOf(p), s = sessionOf(p), at = stepOf(p), who = name || p.email || p.phone || "someone";
    const step = STEPS.findIndex((x) => x.step === shownStep(p)) + 1;
    try {
      await tellStudio(
        `To contact: ${who} didn’t finish booking${s ? ` ${s.name}` : ""}`,
        {
          title: "Someone didn’t finish booking",
          intro: `${name || "Someone"} started booking ${s ? s.name : "a session"} online and stopped at “${at.name}”. They haven’t booked. Their details are below if you’d like to help them finish.`,
          rows: [
            ["Name", name || "No name given"],
            ["Email", p.email || "Not given"],
            ["Phone", p.phone || "Not given"],
            ["Session", s ? `${s.name}, $${s.price}` : "Not chosen"],
            ["Time chosen", p.time ? perth(p.time) : "Not chosen"],
            ["Got as far as", `${at.name} (${at.where === "Acuity" ? "in Acuity" : "on your website"}${step ? `, step ${step} of ${STEPS.length}` : ""})`],
            ["Last seen", perth(p.updatedAt)],
          ],
          buttons: [[`${SITE()}/api/gift/unfinished#people`, "Open your dashboard"]],
          after: ["You get this about 30 minutes after they stop. When you’ve spoken to them, mark them as contacted on your dashboard."],
          why: "Sent by the StretchFLEX booking system to the studio.",
        },
        isEmail(p.email) ? p.email : undefined,
        alertTo(),
      );
      told++;
    } catch (e) {
      await alertedUnfinished(p.id, "").catch(() => {});
      console.error("unfinished alert", p.id, e);
    }
  }
  if (list.length > MOST) console.warn("unfinished bookings: ten emails sent in this run, the rest wait for the next one");
  return { told };
}
