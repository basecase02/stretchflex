// POST /api/gift/arrival: someone opened the site by a tagged link (?source=instagram,
// src/lib/source.ts), once a day per browser and tag. Counted, not listed: one row a day per tag,
// arrive#<Perth day>#<source>#<campaign>, with how many came and on what (phone or computer), for the
// Sources view of the studio's page (./unfinished-page.ts). Nothing about the person is sent or kept.
//
//   { source, campaign?, page?, device } → counted, with the page the link opened (one of LINK_PAGES, or "other")
import { ROBOT, tidyTag } from "../../src/lib/source-tag";
import { countArrival } from "./services";
import { linkPage } from "./unfinished-report";

type Result = { status: number; body: Record<string, unknown> };
const bad: Result = { status: 400, body: { error: "Bad request" } };
const KEEP_DAYS = 400;

export async function saveArrival(raw: string, userAgent = ""): Promise<Result> {
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(raw) ?? {};
  } catch {
    return bad;
  }
  const source = tidyTag(input.source);
  if (!source) return bad;
  // A robot that runs the page's script anyway: answered, not counted.
  if (ROBOT.test(userAgent)) return { status: 200, body: { ok: true } };
  const now = Date.now();
  const day = new Date(now).toLocaleDateString("en-CA", { timeZone: "Australia/Perth" });
  await countArrival({
    day, source, campaign: tidyTag(input.campaign), page: linkPage(input.page), device: input.device === "phone" ? "phone" : "computer",
    expires: Math.floor(now / 1000) + KEEP_DAYS * 86_400,
  });
  return { status: 200, body: { ok: true } };
}
