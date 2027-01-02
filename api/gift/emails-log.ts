// The booking emails for the studio's Emails page (./emails-view.ts): what was sent, whether it
// arrived, and why not. They are made, sent and tracked by the booking email system (../notify, a
// stack of its own): its log is only read here, and "send again" asks that system to do it, so the
// new one is tracked like any other. NOTIFY_TABLE and NOTIFY_FUNCTION name it (the live site only).
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";
import type { Mail } from "./emails-report";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const lambda = new LambdaClient({});
const env = (name: string) => process.env[name] ?? "";
export const mailsConnected = () => Boolean(env("NOTIFY_TABLE"));

const FIELDS = ["pk", "sk", "kind", "audience", "to", "subject", "status", "attempts", "createdAt", "sentAt", "failedAt", "deliveryAt", "messageId", "lastError", "delivery", "log", "again", "by"];
const names = (list: string[]) => ({ ProjectionExpression: list.map((_, i) => `#p${i}`).join(", "), ExpressionAttributeNames: Object.fromEntries(list.map((f, i) => [`#p${i}`, f])) });

const DAY = 864e5;
/** Every email made in the period, newest first. A month at a time, side by side, so a year opens as quickly. */
export async function mailsSince(since: number, now: number): Promise<Mail[]> {
  const parts: [number, number][] = [];
  for (let from = since; from < now; from += 30 * DAY) parts.push([from, Math.min(from + 30 * DAY, now + DAY)]);
  const got = await Promise.all(
    parts.map(async ([from, to]) => {
      const out: Mail[] = [];
      let start: Record<string, unknown> | undefined;
      const p = names(FIELDS);
      do {
        const r = await db.send(
          new QueryCommand({
            TableName: env("NOTIFY_TABLE"), IndexName: "byTime", KeyConditionExpression: "#g = :g AND #c BETWEEN :from AND :to", ProjectionExpression: p.ProjectionExpression,
            ExpressionAttributeNames: { ...p.ExpressionAttributeNames, "#g": "gsi1pk", "#c": "createdAt" },
            ExpressionAttributeValues: { ":g": "email", ":from": new Date(from).toISOString(), ":to": new Date(to - 1).toISOString() }, ExclusiveStartKey: start,
          }),
        );
        out.push(...((r.Items as Mail[]) ?? []));
        start = r.LastEvaluatedKey;
      } while (start);
      return out;
    }),
  );
  return got.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** One email with its words, and the other emails about the same booking, oldest first. */
export async function mailAndOthers(at: { pk: string; sk: string }): Promise<{ mail: Mail; others: Mail[] } | null> {
  const one = (await db.send(new GetCommand({ TableName: env("NOTIFY_TABLE"), Key: at, ConsistentRead: true, ...names([...FIELDS, "text"]) }))).Item as Mail | undefined;
  if (!one) return null;
  const p = names(FIELDS);
  const r = await db.send(
    new QueryCommand({
      TableName: env("NOTIFY_TABLE"), KeyConditionExpression: "#k = :k AND begins_with(#s, :e)", ProjectionExpression: p.ProjectionExpression,
      ExpressionAttributeNames: { ...p.ExpressionAttributeNames, "#k": "pk", "#s": "sk" }, ExpressionAttributeValues: { ":k": at.pk, ":e": "email#" }, ConsistentRead: true,
    }),
  );
  return { mail: one, others: ((r.Items as Mail[]) ?? []).filter((m) => m.sk !== at.sk).sort((a, b) => a.createdAt.localeCompare(b.createdAt)) };
}

export type Resent = { ok: boolean; sk?: string; error?: string };
export async function sendAgain(at: { pk: string; sk: string }, to: string[], note: string, by: string): Promise<Resent> {
  const r = await lambda.send(new InvokeCommand({ FunctionName: env("NOTIFY_FUNCTION"), Payload: Buffer.from(JSON.stringify({ action: "resend", key: at.pk, sk: at.sk, to, note, by })) }));
  const said = Buffer.from(r.Payload ?? []).toString("utf8");
  if (r.FunctionError) throw new Error(`booking emails, send again: ${said.slice(0, 300)}`);
  return JSON.parse(said) as Resent;
}
