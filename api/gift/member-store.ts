// The members table: memberships bought in Acuity's checkout (./membership.ts),
// and the sign-ins to the member page. One table, rows told apart by their id:
//
//   m#<code id>      a member: their plan, Acuity's id for their code and how far into the term they are.
//                    The code itself is never kept here: it is read from Acuity by that id when it is needed.
//   o#<order id>     an Acuity order already handled, member or not (webhooks and the check both see orders)
//   a#<booking id>   a booking already checked for a code used by someone else
//   login#<email>    a sign-in code emailed to a member, for 10 minutes
//   s#<hash>         a signed-in member, for 30 days (only the key's hash is kept)
//   j#<visit id>     a visit to the Join page: the membership, how far it got, the device, and the
//                    name, phone and email typed there (a year)
//   q#<visit id>     that visit's payment page on Square, when memberships are paid there
//                    (./member-square.ts): the payment link, its order, and the details to join with (two weeks)
//   stray#<number>   a weekly membership found in Square that no member here has: said once (180 days)
//
// Rows with `expires` (seconds) delete themselves; member rows never do.
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, ScanCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const TABLE = () => process.env.MEMBERS_TABLE ?? "";

export type MemberStatus = "active" | "cancel-requested" | "stopped" | "cancelled";

export type Member = {
  id: string;
  kind: "member";
  /** Acuity's id for their code (the code itself stays in Acuity), the order that paid for it and the subscription it belongs to. */
  certId: number;
  orderId: number;
  product: number;
  /** The plan's slug in PLANS (src/content/memberships.ts). */
  plan: string;
  firstName: string;
  lastName: string;
  /** Lower case. */
  email: string;
  phone: string;
  /** Their answer to the studio's gender question on the Join page (it picks their therapist); not there if they joined in Acuity itself. */
  gender?: string;
  joinedAt: string;
  /** The first day the member may cancel (Perth date, yyyy-mm-dd): joined + 13 or 4 weeks. */
  minimumEnd: string;
  /** Weekly payments the minimum term asks for. */
  weeks: number;
  /** Weekly payments Acuity has taken, counted from the code's expiry moving on a week each time. */
  weeksPaid: number;
  /** The code's expiry as Acuity gives it ("2026-12-30 23:59", Perth time): the end of the week paid for. */
  expiration: string;
  status: MemberStatus;
  cancelRequestedAt?: string;
  /** Notice given before the minimum term was finished: the day the membership ends (Perth date), the end of the term. */
  cancelAt?: string;
  /** The studio has had its reminder to cancel the subscription in Acuity. */
  cancelReminded?: boolean;
  /**
   * The membership's one hold (Perth dates). It starts on a payment date: that payment (holdFrom)
   * isn't taken, and payments start again on holdResume, the day after holdTo.
   */
  holdFrom?: string;
  holdTo?: string;
  holdResume?: string;
  holdAskedAt?: string;
  /** asked: the studio knows of it. told: it has been told the date can be moved now. moved: Acuity shows it moved. charged: the payment was taken all the same. */
  holdStudio?: "asked" | "told" | "moved" | "charged" | "";
  /** The member has been told their hold is about to end. */
  holdEndTold?: boolean;
  stoppedAt?: string;
  /** Last time the daily check looked. */
  checkedAt?: string;
  /** The paid week (its `expiration`) they were last emailed their new sessions are ready for: one email a paid week (tellSessionsReady). */
  weekTold?: string;
  updatedAt: string;
  /**
   * Who takes the weekly payment: nothing here means Acuity's own subscription (as every membership was
   * until Square). "square": a Square subscription (./member-square.ts). Then `certId` is this week's code in
   * Acuity (0 when there is none: on hold, or a payment not made), `orderId` is 0, `product` is the Acuity
   * package the weekly codes are made under, and `expiration` is the day the next payment is due, at 23:59.
   */
  billing?: "square";
  /** Square: the subscription, its customer and the order of the payment page that began it. */
  subId?: string;
  customerId?: string;
  squareOrder?: string;
  /** Square: the invoices already counted (each paid one is a weekly payment). The newest 40 are kept. */
  invoices?: string[];
  /** Square: the week this week's code was made for (that week's `expiration`), so each paid week gets one code. */
  codeFor?: string;
  /** Square: the codes of earlier weeks, by their ids in Acuity (the newest 12): a booking made with one is still the member's. */
  certIds?: number[];
  /** Square: the pause booked there for the hold, and its end, so both can be taken back. */
  holdAction?: string;
  holdResumeAction?: string;
  /** Square: a hold booked here was found missing there, and that has been said (once). */
  holdWarned?: boolean;
  /** Square: the day a member who asked to cancel was told it ends. A payment due on or after it should never be taken. */
  cancelEnds?: string;
};

/** A visit's payment page on Square (a payment link for the membership's weekly plan), and who is joining. */
export type Checkout = {
  id: string;
  kind: "checkout";
  /** The plan's slug in PLANS, and the weekly plan in Square it was opened on. */
  plan: string;
  variation: string;
  linkId: string;
  orderId: string;
  /** The orders of this visit's earlier payment pages (its details were changed after one was made), newest first. */
  orders?: string[];
  url: string;
  /** What the link was made from: asked again with the same details, the same link is given. */
  key: string;
  /** How many payment pages Square has been asked for in this visit: each is asked for under a key of its own. */
  made?: number;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  gender?: string;
  /** When the visit first went to pay. */
  at: string;
  /** When Square first showed it paid. */
  paidAt?: string;
  /** The member it became, once paid. */
  member?: string;
  /** Paid, with no subscription in Square ten minutes on: said once (an alarm), not at every look. */
  warned?: boolean;
  /** Not paid, and a membership with no member is under the same phone number: said once. */
  phoneTold?: boolean;
  expires: number;
};

export type Row = Record<string, any> & { id: string };

export async function getRow<T = Row>(id: string): Promise<T | null> {
  const r = await db.send(new GetCommand({ TableName: TABLE(), Key: { id }, ConsistentRead: true }));
  return (r.Item as T) ?? null;
}

/** Writes a row only if there is none with its id yet. False if there was. */
export async function putNew(row: Row): Promise<boolean> {
  try {
    await db.send(new PutCommand({ TableName: TABLE(), Item: row, ConditionExpression: "attribute_not_exists(id)" }));
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

export async function putRow(row: Row) {
  await db.send(new PutCommand({ TableName: TABLE(), Item: row }));
}

export async function deleteRow(id: string) {
  await db.send(new DeleteCommand({ TableName: TABLE(), Key: { id } }));
}

/** Sets fields on a row that exists. */
export async function updateRow(id: string, fields: Record<string, unknown>) {
  const all = Object.entries(fields);
  if (!all.length) return;
  await db.send(
    new UpdateCommand({
      TableName: TABLE(),
      Key: { id },
      UpdateExpression: "SET " + all.map((_, i) => `#f${i} = :v${i}`).join(", "),
      ConditionExpression: "attribute_exists(id)",
      ExpressionAttributeNames: Object.fromEntries(all.map(([k], i) => [`#f${i}`, k])),
      ExpressionAttributeValues: Object.fromEntries(all.map(([, v], i) => [`:v${i}`, v])),
    }),
  );
}

/** Adds one to a row's count of tries and returns it (sign-in codes). */
export async function addTry(id: string): Promise<number> {
  const r = await db.send(
    new UpdateCommand({
      TableName: TABLE(),
      Key: { id },
      UpdateExpression: "ADD #t :one",
      ConditionExpression: "attribute_exists(id)",
      ExpressionAttributeNames: { "#t": "tries" },
      ExpressionAttributeValues: { ":one": 1 },
      ReturnValues: "UPDATED_NEW",
    }),
  );
  return Number(r.Attributes?.tries ?? 0);
}

/** Every row of one kind (the table is small, so it is scanned). */
async function allOf<T>(kind: string): Promise<T[]> {
  const out: T[] = [];
  let start: Record<string, any> | undefined;
  do {
    const r = await db.send(
      new ScanCommand({ TableName: TABLE(), FilterExpression: "#k = :m", ExpressionAttributeNames: { "#k": "kind" }, ExpressionAttributeValues: { ":m": kind }, ExclusiveStartKey: start }),
    );
    out.push(...((r.Items as T[]) ?? []));
    start = r.LastEvaluatedKey;
  } while (start);
  return out;
}

/** Every member. */
export const allMembers = () => allOf<Member>("member");

/** A visit to the Join page (src/lib/join-visit.ts), with the name, phone and email typed on its details step and the answer to its gender question. */
export type JoinVisit = {
  id: string;
  kind: "join";
  /** The plan's slug in PLANS. */
  plan: string;
  /** How far it got: 1 the terms, 2 the details, 3 Acuity's "Add to cart", 4 Acuity's cart and payment. */
  step: number;
  device: "phone" | "computer";
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  /** One of GENDERS (src/lib/session-questions.ts), or "". */
  gender?: string;
  /** The tag of the link they came in by (?source=instagram&campaign=…, src/lib/source.ts). */
  source?: string;
  campaign?: string;
  /** The page's count of what it has sent: the latest wins. */
  n?: number;
  /** The Acuity order that paid, or "page" when the page heard it from the server. */
  joined?: string;
  /** When the studio ticked them off as contacted ("" once put back). */
  contacted?: string;
  /** When the studio was emailed that they left without paying (once a visit). */
  alerted?: string;
  startedAt: string;
  updatedAt: string;
  expires: number;
};

export const allJoins = () => allOf<JoinVisit>("join");

/** Every payment page opened on Square that hasn't deleted itself yet. */
export const allCheckouts = () => allOf<Checkout>("checkout");

/** Saves a visit as the page has it now. The page sends the whole visit each time, so only the latest (`n`) is kept: a late or repeated request changes nothing. */
export async function saveJoin(id: string, v: Pick<JoinVisit, "plan" | "step" | "device" | "firstName" | "lastName" | "phone" | "email" | "gender" | "updatedAt" | "expires" | "source" | "campaign">, n: number): Promise<boolean> {
  // The tag of the link they came in by: once a visit has one it keeps it.
  const tag: { set: string; names: Record<string, string>; values: Record<string, string> } = v.source ? { set: ", #so = :so, #ca = :ca", names: { "#so": "source", "#ca": "campaign" }, values: { ":so": v.source, ":ca": v.campaign ?? "" } } : { set: "", names: {}, values: {} };
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE(),
        Key: { id },
        UpdateExpression: "SET #k = :k, #p = :p, #s = :s, #d = :d, #fn = :fn, #ln = :ln, #ph = :ph, #em = :em, #g = :g, #u = :u, #e = :e, #n = :n, #b = if_not_exists(#b, :u)" + tag.set,
        ConditionExpression: "attribute_not_exists(#n) OR #n < :n",
        ExpressionAttributeNames: { "#k": "kind", "#p": "plan", "#s": "step", "#d": "device", "#fn": "firstName", "#ln": "lastName", "#ph": "phone", "#em": "email", "#g": "gender", "#u": "updatedAt", "#e": "expires", "#n": "n", "#b": "startedAt", ...tag.names },
        ExpressionAttributeValues: { ...tag.values, ":k": "join", ":p": v.plan, ":s": v.step, ":d": v.device, ":fn": v.firstName ?? "", ":ln": v.lastName ?? "", ":ph": v.phone ?? "", ":em": v.email ?? "", ":g": v.gender ?? "", ":u": v.updatedAt, ":e": v.expires, ":n": n },
      }),
    );
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

/** Ticks a visit off as contacted (`at`), or puts it back (""). Only a visit to the Join page. */
/**
 * Marks a visit as emailed about, so the studio is told once: true only for the run that marks it
 * (two runs at the same moment can't both). `at` "": the mark is taken off again (the email didn't go).
 */
export async function alertedJoin(id: string, at: string): Promise<boolean> {
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE(),
        Key: { id },
        UpdateExpression: "SET #a = :a",
        ConditionExpression: at ? "#k = :k AND (attribute_not_exists(#a) OR #a = :none)" : "#k = :k",
        ExpressionAttributeNames: { "#a": "alerted", "#k": "kind" },
        ExpressionAttributeValues: at ? { ":a": at, ":k": "join", ":none": "" } : { ":a": at, ":k": "join" },
      }),
    );
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

export async function contactedJoin(id: string, at: string): Promise<boolean> {
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE(),
        Key: { id },
        UpdateExpression: "SET #c = :c",
        ConditionExpression: "#k = :k",
        ExpressionAttributeNames: { "#c": "contacted", "#k": "kind" },
        ExpressionAttributeValues: { ":c": at, ":k": "join" },
      }),
    );
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

/** Deletes a visit and the details typed in it, for good (someone asked not to be contacted, or to be removed). Only a visit to the Join page. */
export async function removeJoin(id: string): Promise<boolean> {
  try {
    await db.send(new DeleteCommand({ TableName: TABLE(), Key: { id }, ConditionExpression: "#k = :k", ExpressionAttributeNames: { "#k": "kind" }, ExpressionAttributeValues: { ":k": "join" } }));
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}

/** The visit ended in a paid membership. Once. */
export async function joinedVisit(id: string, order: string, at: string): Promise<boolean> {
  try {
    await db.send(
      new UpdateCommand({
        TableName: TABLE(),
        Key: { id },
        UpdateExpression: "SET #j = :j, #u = :u",
        ConditionExpression: "attribute_exists(id) AND attribute_not_exists(#j)",
        ExpressionAttributeNames: { "#j": "joined", "#u": "updatedAt" },
        ExpressionAttributeValues: { ":j": order, ":u": at },
      }),
    );
    return true;
  } catch (e) {
    if ((e as Error).name === "ConditionalCheckFailedException") return false;
    throw e;
  }
}
