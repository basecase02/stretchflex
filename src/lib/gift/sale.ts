import { ACUITY_VALUE_PRODUCTS, GIFT_EXPERIENCES, describe } from "./catalog";
import type { Sale } from "@/lib/track";

/** A gift as the ads see it, from its title (which is all the thank-you page is told). */
export function giftSale(title: string): Sale {
  const experience = GIFT_EXPERIENCES.find((e) => e.name === title);
  if (experience) return { id: `gift-${experience.id}`, name: `Gift: ${title}`, value: experience.price };
  const amount = Object.keys(ACUITY_VALUE_PRODUCTS).map(Number).find((a) => describe({ kind: "value", amount: a })?.title === title);
  return { id: "gift-value", name: `Gift: ${title}`, value: amount ?? 0 };
}
