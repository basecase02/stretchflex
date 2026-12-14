/**
 * What the ads need to know: who started booking, who bought and who got in
 * touch. Each goes to Meta (the pixel in src/components/analytics.tsx) and to
 * Google Tag Manager's dataLayer, where it can become a Google Ads conversion.
 *
 * Only what was bought and for how much. No names, emails, phone numbers,
 * health answers or gift codes: the privacy policy (section 5) says health
 * information is never used for marketing.
 */

export type Sale = { id: string; name: string; value: number };

type AdWindow = Window & { fbq?: (...args: unknown[]) => void; dataLayer?: object[] };

const CURRENCY = "AUD";

/** The pixel loads after the page, so an early event waits for it (10 seconds at most). */
function toMeta(event: string, data: object, eventID?: string) {
  let tries = 0;
  const send = () => {
    const { fbq } = window as AdWindow;
    if (fbq) fbq("track", event, data, ...(eventID ? [{ eventID }] : []));
    else if (tries++ < 40) setTimeout(send, 250);
  };
  send();
}

function toGoogle(data: object) {
  const w = window as AdWindow;
  (w.dataLayer ??= []).push(data);
}

const metaSale = ({ id, name, value }: Sale) => ({
  content_ids: [id],
  content_name: name,
  content_type: "product",
  num_items: 1,
  value,
  currency: CURRENCY,
});

const googleSale = ({ id, name, value }: Sale) => ({
  value,
  currency: CURRENCY,
  items: [{ item_id: id, item_name: name, price: value, quantity: 1 }],
});

/** A session or gift has been picked and the visitor is on the way to paying for it. */
export function trackCheckout(sale: Sale) {
  toMeta("InitiateCheckout", metaSale(sale));
  toGoogle({ ecommerce: null });
  toGoogle({ event: "begin_checkout", ecommerce: googleSale(sale) });
}

const SEEN_KEY = "stretchflex-sales";

/** True the first time this browser sees an order, so reloading a thank-you page counts nothing twice. */
function firstTime(order: string): boolean {
  try {
    const seen: string[] = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    if (seen.includes(order)) return false;
    localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, order].slice(-50)));
  } catch {}
  return true;
}

/**
 * Bought. `order` is the booking or gift it belongs to; it stays in this
 * browser (a gift's is its code, which must not leave). A booking is also a
 * "Schedule", and one that cost nothing (paid with a gift or a pack) is only that.
 */
export function trackPurchase(sale: Sale, order: string, booking: boolean) {
  if (!firstTime(order)) return;
  const eventID = order.startsWith("gift-") ? crypto.randomUUID() : order;
  if (booking) toMeta("Schedule", metaSale(sale), `${eventID}-schedule`);
  if (sale.value <= 0) return;
  toMeta("Purchase", metaSale(sale), eventID);
  toGoogle({ ecommerce: null });
  toGoogle({ event: "purchase", ecommerce: { transaction_id: eventID, ...googleSale(sale) } });
}

/** An enquiry was sent. */
export function trackLead(name: string) {
  toMeta("Lead", { content_name: name });
  toGoogle({ event: "generate_lead", lead_source: name });
}

/** The phone number was tapped. */
export function trackCall() {
  toMeta("Contact", { content_name: "Phone call" });
}

/* ───────── Bookings ─────────
   Acuity's scheduler is a frame from another site, so the page can't see a
   booking being made. The code in infra/acuity-conversion-code.html, pasted
   into Acuity (Integrations → Custom Conversion Tracking), tells the page. */

/** `appointment` is false for a package or gift bought in the scheduler; `id` is Acuity's own id for it. */
export type Booked = { order: string; id: string; appointment: boolean; name: string; value: number | null };

const clean = (value: unknown) => {
  const text = typeof value === "string" || typeof value === "number" ? String(value).slice(0, 120).trim() : "";
  // Acuity leaves a variable it has nothing for as it is, e.g. "%appointmentType%" for a package.
  return /^%\w+%$/.test(text) ? "" : text.replace(/&amp;/g, "&").replace(/&#0?39;|&quot;/g, "'");
};

/** Whether a message came from inside this frame (or a frame within it). */
export function isFrom(source: MessageEventSource | null, frame: HTMLIFrameElement | null): boolean {
  if (!source || !frame?.contentWindow) return false;
  let from = source as Window;
  for (let depth = 0; depth < 5; depth++) {
    if (from === frame.contentWindow) return true;
    if (!from.parent || from.parent === from) return false;
    from = from.parent;
  }
  return false;
}

/** The booking in a message from Acuity, or null if the message is about something else. */
export function readBooked(data: unknown): Booked | null {
  if (!data || typeof data !== "object" || (data as { stretchflex?: unknown }).stretchflex !== "booked") return null;
  const { type, id, price, name } = data as Record<string, unknown>;
  const order = clean(id);
  if (!order) return null;
  const amount = clean(price).replace(/[^\d.]/g, "");
  return {
    order: `${clean(type) || "appointment"}-${order}`,
    id: order,
    appointment: clean(type) !== "order",
    name: clean(name) || "Package or gift",
    value: amount && Number.isFinite(Number(amount)) ? Number(amount) : null,
  };
}
