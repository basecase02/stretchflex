// The new system's memory, in one DynamoDB table (pk, sk; items expire through `expires`):
//   meta / start              when the system started
//   appt#<id> / snap          what we last knew about a booking (see rules.ts)
//   appt#<id> / email#...     every email owed for it: the email log
//   order#<id> / snap         an order already handled
//   daily#<day> / email#...   the daily summary
//   msg#<SES id> / msg        which email an SES message was, for delivery reports
//   day#<YYYY-MM-DD> / ev#... what happened that day, for the daily summary
// Index byTime (gsi1pk = "email", createdAt; all fields) lists emails by when they were made.
// Every expression names its attributes through #placeholders, so no reserved word can break it.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { EmailItem, Store } from "./notify";

const DAY = 86_400;
const secs = (ms: number) => Math.floor(ms / 1000);
const failedCheck = (e: unknown) => (e as { name?: string })?.name === "ConditionalCheckFailedException";

export function dynamoStore(table: string, client = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } })): Store {
  const get = async (pk: string, sk: string) => (await client.send(new GetCommand({ TableName: table, Key: { pk, sk }, ConsistentRead: true }))).Item;

  async function queryAll(input: Omit<ConstructorParameters<typeof QueryCommand>[0], "TableName">) {
    const items: Record<string, any>[] = [];
    let ExclusiveStartKey: Record<string, any> | undefined;
    do {
      const r = await client.send(new QueryCommand({ TableName: table, ...input, ExclusiveStartKey }));
      items.push(...(r.Items ?? []));
      ExclusiveStartKey = r.LastEvaluatedKey;
    } while (ExclusiveStartKey);
    return items;
  }

  return {
    async meta() {
      const m = await get("meta", "start");
      return m ? { start: Number(m.start) } : null;
    },

    async setMeta(m) {
      await client
        .send(new PutCommand({ TableName: table, Item: { pk: "meta", sk: "start", start: m.start }, ConditionExpression: "attribute_not_exists(#pk)", ExpressionAttributeNames: { "#pk": "pk" } }))
        .catch((e) => {
          if (!failedCheck(e)) throw e;
        });
    },

    async snap(key) {
      return ((await get(key, "snap"))?.snap as any) ?? null;
    },

    async saveSnap(key, snap, prevSeenAt) {
      // A booking's memory is kept until 60 days after its session; an order's for a year.
      const session = Date.parse(String((snap as { datetime?: string }).datetime ?? "").replace(/([+-]\d{2})(\d{2})$/, "$1:$2"));
      const expires = Number.isFinite(session) ? secs(session) + 60 * DAY : secs(Date.now()) + 365 * DAY;
      try {
        await client.send(
          new PutCommand({
            TableName: table,
            Item: { pk: key, sk: "snap", snap, seenAt: snap.seenAt, expires },
            ConditionExpression: prevSeenAt === null ? "attribute_not_exists(#pk)" : "#seen = :prev",
            ExpressionAttributeNames: prevSeenAt === null ? { "#pk": "pk" } : { "#seen": "seenAt" },
            ExpressionAttributeValues: prevSeenAt === null ? undefined : { ":prev": prevSeenAt },
          }),
        );
        return true;
      } catch (e) {
        if (failedCheck(e)) return false;
        throw e;
      }
    },

    async addEmail(e) {
      try {
        await client.send(
          new PutCommand({
            TableName: table,
            Item: { ...e, gsi1pk: "email", pending: "yes", expires: secs(Date.now()) + 400 * DAY },
            ConditionExpression: "attribute_not_exists(#pk)",
            ExpressionAttributeNames: { "#pk": "pk" },
          }),
        );
        return true;
      } catch (x) {
        if (failedCheck(x)) return false;
        throw x;
      }
    },

    async claim(pk, sk, nowIso, staleBefore, maxAttempts) {
      try {
        const r = await client.send(
          new UpdateCommand({
            TableName: table,
            Key: { pk, sk },
            UpdateExpression: "SET #st = :sending, #claimed = :now, #tries = if_not_exists(#tries, :zero) + :one",
            ConditionExpression:
              "attribute_exists(#pk) AND (#st = :due OR (#st = :failed AND #tries < :max) OR (#st = :sending AND #claimed < :stale AND #tries < :max))",
            ExpressionAttributeNames: { "#pk": "pk", "#st": "status", "#claimed": "claimedAt", "#tries": "attempts" },
            ExpressionAttributeValues: { ":sending": "sending", ":due": "due", ":failed": "failed", ":now": nowIso, ":stale": staleBefore, ":max": maxAttempts, ":zero": 0, ":one": 1 },
            ReturnValues: "ALL_NEW",
          }),
        );
        return (r.Attributes as EmailItem) ?? null;
      } catch (e) {
        if (failedCheck(e)) return null;
        throw e;
      }
    },

    async sent(pk, sk, messageId, nowIso) {
      await client.send(
        new UpdateCommand({
          TableName: table,
          Key: { pk, sk },
          UpdateExpression: "SET #st = :sent, #at = :now, #mid = :mid, #del = if_not_exists(#del, :empty) REMOVE #pending, #err",
          ExpressionAttributeNames: { "#st": "status", "#at": "sentAt", "#mid": "messageId", "#del": "delivery", "#pending": "pending", "#err": "lastError" },
          ExpressionAttributeValues: { ":sent": "sent", ":now": nowIso, ":mid": messageId, ":empty": {} },
        }),
      );
      await client.send(new PutCommand({ TableName: table, Item: { pk: `msg#${messageId}`, sk: "msg", epk: pk, esk: sk, expires: secs(Date.now()) + 30 * DAY } }));
    },

    async failed(pk, sk, error, nowIso, giveUp) {
      await client.send(
        new UpdateCommand({
          TableName: table,
          Key: { pk, sk },
          UpdateExpression: giveUp ? "SET #st = :st, #err = :err, #failedAt = :now REMOVE #pending" : "SET #st = :st, #err = :err, #failedAt = :now",
          ExpressionAttributeNames: { "#st": "status", "#err": "lastError", "#failedAt": "failedAt", ...(giveUp ? { "#pending": "pending" } : {}) },
          ExpressionAttributeValues: { ":st": giveUp ? "given-up" : "failed", ":err": error, ":now": nowIso },
        }),
      );
    },

    async delivery(messageId, recipient, status, nowIso, reason) {
      const m = await get(`msg#${messageId}`, "msg");
      if (!m) return null;
      const e = (await get(m.epk, m.esk)) as EmailItem | undefined;
      if (!e) return null;
      const addr = recipient.trim().toLowerCase();
      const isTo = e.to.some((t) => t.trim().toLowerCase() === addr);
      // Reports can arrive in any order: a late "delivered" or "delayed" never hides a bounce or complaint.
      const had = e.delivery?.[addr];
      if ((status === "delivered" || status === "delayed") && had && had !== "delayed") return e;
      // The email's own status follows its main recipient: delivered, or what went wrong.
      const own = isTo && (status === "delivered" ? e.status === "sent" : status !== "delayed") ? status : null;
      await client.send(
        new UpdateCommand({
          TableName: table,
          Key: { pk: m.epk, sk: m.esk },
          UpdateExpression: `SET #del.#r = :s, #last = :now, #log = list_append(if_not_exists(#log, :none), :line)${own ? ", #st = :own" : ""}`,
          ExpressionAttributeNames: { "#del": "delivery", "#r": addr, "#last": "deliveryAt", "#log": "log", ...(own ? { "#st": "status" } : {}) },
          ExpressionAttributeValues: { ":s": status, ":now": nowIso, ":none": [], ":line": [{ at: nowIso, to: addr, status, reason }], ...(own ? { ":own": own } : {}) },
        }),
      );
      return e;
    },

    async open() {
      // Anything still owed from the last 3 days (older ones were given up on or need a person).
      const items = await queryAll({
        IndexName: "byTime",
        KeyConditionExpression: "#g = :g AND #c >= :since",
        FilterExpression: "attribute_exists(#pending)",
        ExpressionAttributeNames: { "#g": "gsi1pk", "#c": "createdAt", "#pending": "pending" },
        ExpressionAttributeValues: { ":g": "email", ":since": new Date(Date.now() - 3 * DAY * 1000).toISOString() },
      });
      return items as EmailItem[];
    },

    async since(isoTime) {
      const items = await queryAll({
        IndexName: "byTime",
        KeyConditionExpression: "#g = :g AND #c >= :since",
        ExpressionAttributeNames: { "#g": "gsi1pk", "#c": "createdAt" },
        ExpressionAttributeValues: { ":g": "email", ":since": isoTime },
      });
      return items as EmailItem[];
    },

    async addEvent(day, id, at, line) {
      await client
        .send(
          new PutCommand({
            TableName: table,
            Item: { pk: `day#${day}`, sk: `ev#${id}`, at, line, expires: secs(Date.now()) + 400 * DAY },
            ConditionExpression: "attribute_not_exists(#pk)",
            ExpressionAttributeNames: { "#pk": "pk" },
          }),
        )
        .catch((e) => {
          if (!failedCheck(e)) throw e;
        });
    },

    async emails(pk) {
      const items = await queryAll({ KeyConditionExpression: "#pk = :pk AND begins_with(#sk, :e)", ExpressionAttributeNames: { "#pk": "pk", "#sk": "sk" }, ExpressionAttributeValues: { ":pk": pk, ":e": "email#" }, ConsistentRead: true });
      return items as EmailItem[];
    },

    async clientMark(hash, mark) {
      const item = await get(`client#${hash}`, mark);
      return item ? { at: String(item.at ?? "") } : null;
    },
    async setClientMark(hash, mark, at) {
      await client.send(new PutCommand({ TableName: table, Item: { pk: `client#${hash}`, sk: mark, at } }));
    },
    async events(day) {
      const items = await queryAll({ KeyConditionExpression: "#pk = :pk", ExpressionAttributeNames: { "#pk": "pk" }, ExpressionAttributeValues: { ":pk": `day#${day}` } });
      return items.map((i) => ({ at: String(i.at), line: String(i.line) }));
    },
  };
}
