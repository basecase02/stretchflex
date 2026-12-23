// Acuity's webhooks for the new email system.
// usage: node infra/notify-webhooks.mjs list|on|off     (STAGE=test by default, AWS_PROFILE=basecase02)
//   list  every webhook on the Acuity account, ours marked
//   on    registers ours that are missing (booked, rescheduled, cancelled, changed, order paid)
//   off   removes ours (others are never touched)
// Webhooks made through the API are signed with the API key that made them: the key the system checks.
import { execFileSync } from "node:child_process";

const STAGE = process.env.STAGE || "test";
const PROFILE = process.env.AWS_PROFILE || "basecase02";
const REGION = process.env.AWS_REGION || "ap-southeast-2";
const KEYS_ENV = process.env.KEYS_ENV || "prod";
// Keep in step with WEBHOOK_EVENTS in api/notify/notify.ts (the hourly check alarms on any missing).
const EVENTS = ["appointment.scheduled", "appointment.rescheduled", "appointment.canceled", "appointment.changed", "order.completed"];

const aws = (...args) => execFileSync("aws", [...args, "--profile", PROFILE, "--region", REGION, "--output", "text"], { encoding: "utf8", env: { ...process.env, MSYS_NO_PATHCONV: "1" } }).trim();
const param = (name) => aws("ssm", "get-parameter", "--name", `/raymancini/${KEYS_ENV}/stretchflex/${name}`, "--with-decryption", "--query", "Parameter.Value");
const target = aws("cloudformation", "describe-stacks", "--stack-name", `raymancini-stretchflex-${STAGE}-notify`, "--query", "Stacks[0].Outputs[?OutputKey=='WebhookUrl'].OutputValue");
if (!/^https:\/\/[a-z0-9]+\.execute-api\.[a-z0-9-]+\.amazonaws\.com\/acuity$/.test(target)) throw new Error(`no webhook address from the stack: ${target}`);
const auth = "Basic " + Buffer.from(`${param("acuity-user")}:${param("acuity-key")}`).toString("base64");

async function acuity(path, method = "GET", body) {
  const r = await fetch(`https://acuityscheduling.com/api/v1/${path}`, { method, headers: { Authorization: auth, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  if (!r.ok) throw new Error(`Acuity ${r.status} on ${method} ${path}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

const cmd = process.argv[2] ?? "list";
const all = await acuity("webhooks");
const ours = all.filter((w) => w.target === target);

if (cmd === "on") {
  for (const event of EVENTS) {
    if (ours.some((w) => w.event === event)) continue;
    const w = await acuity("webhooks", "POST", { event, target });
    console.log(`registered ${event} (id ${w?.id})`);
  }
} else if (cmd === "off") {
  for (const w of ours) {
    await acuity(`webhooks/${w.id}`, "DELETE");
    console.log(`removed ${w.event} (id ${w.id})`);
  }
} else if (cmd !== "list") {
  throw new Error("usage: node infra/notify-webhooks.mjs list|on|off");
}

console.log(`\nWebhooks on the Acuity account (ours point at ${target}):`);
for (const w of await acuity("webhooks")) console.log(`  ${w.target === target ? "ours " : "other"}  ${String(w.id).padEnd(10)} ${w.event.padEnd(26)} ${w.status ?? ""}`);
