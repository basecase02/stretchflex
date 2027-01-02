// The new system's Lambda. It is called:
//   by Acuity's webhooks     HTTP POST /acuity          a booking or order changed
//   by mail apps             HTTP GET /email/logo.png   the logo in the emails
//   by SES, through SNS      { Records: [Sns] }         an email was delivered, bounced or complained about
//   by the schedules         { action: "check" }        every 10 minutes: compare Acuity with what we know
//                            { action: "daily" }        7 am Perth: yesterday's summary
//                            { action: "webhooks" }     every hour: are Acuity's webhooks still on?
//   by a client              HTTP GET/POST /email/unsubscribe  the follow-up's unsubscribe link (GET shows a button, POST opts out)
//   by itself                { action: "follow-up", id, at }  a booking waiting for its therapist, looked at again when the wait ends
//   by hand                  { action: "seed" }         first run: remember every booking, email nothing
//                            { action: "booking", id }  look at one booking now
//                            { action: "selftest" }     emails Amazon's test mailboxes: delivered, bounced, complaint
//                            { action: "log", key }     the email log for a key (appt#<id>, order#<id>, selftest#...)
import { GetParameterCommand, SSMClient } from "@aws-sdk/client-ssm";
import { SESv2Client, SendEmailCommand } from "@aws-sdk/client-sesv2";
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import { daily, emailLog, followUp, processAppointment, unsubscribe, reconcile, seed, resend, selftest, sesEvent, webhook, webhookHealth, type Config, type Deps } from "./notify";
import { testMark, unsubscribePage } from "./emails";
import { LOGO_PNG } from "./logo";
import { dynamoStore } from "./store";

const env = (name: string) => process.env[name] ?? "";
const list = (v: string) => v.split(",").map((s) => s.trim()).filter(Boolean);
const ssm = new SSMClient({});
const ses = new SESv2Client({});
const lambda = new LambdaClient({});
const params = new Map<string, Promise<string>>();

function param(name: string): Promise<string> {
  if (!params.has(name)) {
    const p = ssm.send(new GetParameterCommand({ Name: name, WithDecryption: true })).then((r) => r.Parameter?.Value ?? "");
    params.set(name, p);
    p.then((v) => !v && params.delete(name), () => params.delete(name));
  }
  return params.get(name)!;
}

async function acuity(path: string, init?: { method: string; body: unknown }) {
  const [user, key] = await Promise.all([param(env("ACUITY_USER_PARAM")), param(env("ACUITY_KEY_PARAM"))]);
  if (!user || !key) throw new Error("Acuity API key missing");
  const res = await fetch(`https://acuityscheduling.com/api/v1/${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: "Basic " + Buffer.from(`${user}:${key}`).toString("base64"), "Content-Type": "application/json" },
    body: init ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw Object.assign(new Error(`Acuity ${res.status} on ${path.split("?")[0]}: ${json?.message ?? json?.error ?? "error"}`), { status: res.status });
  return json;
}

let me: Promise<string> | null = null;
/** The Acuity user our API key belongs to: the website's bookings say scheduledBy = this email. */
const apiUser = () => (me ??= acuity("me").then((m) => String(m?.email ?? "")).catch((e) => ((me = null), Promise.reject(e))));

/** A CloudWatch metric, written as a log line (Embedded Metric Format): the alarms read these. */
function metric(name: string, value = 1) {
  console.log(JSON.stringify({ _aws: { Timestamp: Date.now(), CloudWatchMetrics: [{ Namespace: env("METRIC_NAMESPACE") || "StretchFLEX/notify", Dimensions: [[]], Metrics: [{ Name: name, Unit: "Count" }] }] }, [name]: value }));
}

const cfg = (): Config => ({
  studioTo: list(env("STUDIO_TO")),
  copyTo: list(env("COPY_TO")),
  dailyTo: list(env("DAILY_TO")),
  clientReplyTo: env("CLIENT_REPLY_TO") || undefined,
  clientEmails: env("CLIENT_EMAILS") === "on",
  clientOnlyTo: list(env("CLIENT_ONLY_TO").toLowerCase()),
  websiteSendsNew: env("WEBSITE_SENDS_NEW") !== "no",
  websiteHolds: env("WEBSITE_HOLDS") !== "no",
  studioTomorrow: env("STUDIO_TOMORROW") !== "no",
  followUps: env("FOLLOW_UPS") === "yes",
  unsubscribeBase: env("ASSET_BASE") || undefined,
  webhookUrl: env("WEBHOOK_URL"),
  siteOrigin: env("SITE_ORIGIN") || undefined,
  maxAttempts: Number(env("MAX_ATTEMPTS") || 5),
});

export const deps = (): Deps => ({
  acuity,
  // This function, run again on its own (not waited for): { action: "follow-up" } below.
  later: env("AWS_LAMBDA_FUNCTION_NAME")
    ? async (id, at) => {
        await lambda.send(new InvokeCommand({ FunctionName: env("AWS_LAMBDA_FUNCTION_NAME"), InvocationType: "Event", Payload: Buffer.from(JSON.stringify({ action: "follow-up", id, at })) }));
      }
    : undefined,
  acuityKey: () => param(env("ACUITY_KEY_PARAM")),
  apiUser,
  store: dynamoStore(env("TABLE")),
  async send(mail) {
    // In test mode (a subject prefix is set) every email also carries a bold TEST bar.
    const m = env("SUBJECT_PREFIX").trim() ? testMark(mail) : mail;
    const r = await ses.send(
      new SendEmailCommand({
        FromEmailAddress: env("MAIL_FROM"),
        Destination: { ToAddresses: m.to, BccAddresses: m.bcc.length ? m.bcc : undefined },
        ReplyToAddresses: m.replyTo ? [m.replyTo] : undefined,
        Content: { Simple: { Subject: { Data: [env("SUBJECT_PREFIX").trim(), m.subject].filter(Boolean).join(" "), Charset: "UTF-8" }, Body: { Text: { Data: m.text, Charset: "UTF-8" }, Html: { Data: m.html, Charset: "UTF-8" } },
            Headers: m.headers?.length ? m.headers.map((h) => ({ Name: h.name, Value: h.value })) : undefined,
            Attachments: m.attachments?.length
              ? m.attachments.map((x) => ({ FileName: x.name, ContentType: x.type, RawContent: Buffer.from(x.content, "utf8"), ContentDisposition: "ATTACHMENT" as const }))
              : undefined,
          },
        },
        ConfigurationSetName: env("CONFIG_SET") || undefined,
        EmailTags: [{ Name: "kind", Value: m.kind.replace(/[^A-Za-z0-9_-]/g, "-") || "email" }],
      }),
    );
    if (!r.MessageId) throw new Error("SES gave no message id");
    return r.MessageId;
  },
  now: () => Date.now(),
  cfg: cfg(),
  metric,
  log: { info: (...a) => console.log(...a), error: (...a) => console.error(...a) },
});

type HttpEvent = { requestContext?: { http?: { method?: string; path?: string } }; rawPath?: string; rawQueryString?: string; headers?: Record<string, string | undefined>; body?: string; isBase64Encoded?: boolean };
type SnsEvent = { Records: { Sns?: { Message?: string } }[] };
type Action = { action: string; id?: string | number; key?: string; at?: number; sk?: string; to?: string[]; note?: string; by?: string };

export async function handler(event: HttpEvent | SnsEvent | Action) {
  const d = deps();

  if ("Records" in event && Array.isArray(event.Records)) {
    for (const r of event.Records) {
      let message: any;
      try {
        message = JSON.parse(r.Sns?.Message ?? "");
      } catch {
        continue;
      }
      await sesEvent(d, message);
    }
    return { ok: true };
  }

  if ("requestContext" in event && event.requestContext?.http) {
    const method = event.requestContext.http.method;
    const path = event.rawPath ?? event.requestContext.http.path ?? "";
    const reply = (status: number, body: Record<string, unknown>) => ({ statusCode: status, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (method === "GET" && /\/email\/logo\.png$/.test(path))
      return { statusCode: 200, headers: { "content-type": "image/png", "cache-control": "public, max-age=31536000, immutable" }, body: LOGO_PNG, isBase64Encoded: true };
    if (/\/email\/unsubscribe$/.test(path) && (method === "GET" || method === "POST")) {
      // GET shows a button; POST (the button, or a mail app's one-click unsubscribe) opts out.
      const q = new URLSearchParams(event.rawQueryString ?? "");
      const state = await unsubscribe(d, q.get("h") ?? "", q.get("t") ?? "", method === "POST");
      const query = new URLSearchParams({ h: q.get("h") ?? "", t: q.get("t") ?? "" }).toString();
      return { statusCode: state === "bad" ? 400 : 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" }, body: unsubscribePage(state, query) };
    }
    if (method !== "POST" || !/\/acuity$/.test(path)) return reply(404, { error: "not found" });
    const body = event.isBase64Encoded ? Buffer.from(event.body ?? "", "base64").toString("utf8") : event.body ?? "";
    const signature = Object.entries(event.headers ?? {}).find(([k]) => k.toLowerCase() === "x-acuity-signature")?.[1] ?? "";
    try {
      const r = await webhook(d, body, signature);
      return reply(r.status, r.body);
    } catch (e) {
      // 500 makes Acuity send it again; the 10-minute check would catch it anyway.
      d.metric("WebhookFailed");
      d.log.error("webhook failed", String((e as Error)?.message ?? e).slice(0, 300));
      return reply(500, { error: "try again" });
    }
  }

  const a = event as Action;
  switch (a.action) {
    case "check":
      return reconcile(d);
    case "daily":
      return daily(d);
    case "webhooks": {
      const h = await webhookHealth(d);
      if (!h.ok) d.log.error("webhooks", h.text);
      return h;
    }
    case "seed":
      return seed(d);
    case "selftest":
      return selftest(d);
    case "log":
      if (!/^(appt|order|daily|selftest)#[\w:.-]+$/.test(String(a.key ?? ""))) throw new Error("log needs a key");
      return emailLog(d, String(a.key));
    // From the studio's Emails page (api/gift/emails-page.ts): send one from the log again.
    case "resend":
      if (!/^(appt|order|tomorrow)#[\w:.-]+$/.test(String(a.key ?? "")) || !String(a.sk ?? "").startsWith("email#") || !Array.isArray(a.to)) throw new Error("resend needs a key, an email and an address");
      return resend(d, String(a.key), String(a.sk), a.to.map(String), String(a.note ?? ""), String(a.by ?? ""));
    case "booking":
      if (!/^\d{1,12}$/.test(String(a.id ?? ""))) throw new Error("booking needs an id");
      return processAppointment(d, String(a.id), "check");
    case "follow-up":
      if (!/^\d{1,12}$/.test(String(a.id ?? "")) || !Number.isFinite(Number(a.at))) throw new Error("follow-up needs an id and a time");
      return followUp(d, String(a.id), Number(a.at));
    default:
      throw new Error(`unknown action: ${String(a.action)}`);
  }
}
