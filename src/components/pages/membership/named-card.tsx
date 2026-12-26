import "@/styles/named-card.css";
import Image from "next/image";
import type { CSSProperties } from "react";

/**
 * The lettering on each card, as measured from its picture (scripts/blank-member-cards.mjs prints it):
 * dark on the light metals, light on Prime's gunmetal and Ultimate's black.
 */
const INK: Record<string, { ink: string; light?: boolean }> = {
  revive: { ink: "rgb(92 84 73)" },
  prime: { ink: "rgb(225 228 232)", light: true },
  ultimate: { ink: "rgb(207 190 152)", light: true },
  bronze: { ink: "rgb(103 63 42)" },
  silver: { ink: "rgb(65 70 76)" },
  gold: { ink: "rgb(94 67 16)" },
};

/**
 * A member's card with their own name on it, where the card's picture says "MEMBER NAME" (the
 * user's ask, 26 December 2026). The picture is the same card with that placeholder taken out
 * (<plan>-card-blank.webp), and the name is drawn over it in the same place, size and colour, as
 * live text that grows and shrinks with the card (src/styles/named-card.css). A long name is set
 * smaller so it still fits on one line.
 *
 * Without a name (nobody has given one yet), it is the card as it always was, placeholder and all.
 * The other placeholders on the card (member number, "since") are the picture's own and stay.
 */
export function NamedCard({ slug, plan, name, sizes, priority }: { slug: string; plan: string; name: string; sizes: string; priority?: boolean }) {
  const shown = name.replace(/\s+/g, " ").trim().slice(0, 44);
  const look = INK[slug];
  if (!shown || !look) return <Image src={`/images/membership/${slug}-card-front.webp`} alt={`${plan} member card`} width={1040} height={656} sizes={sizes} priority={priority} />;
  return (
    <span className={`ncard${look.light ? " ncard--light" : ""}`} style={{ "--ncard-ink": look.ink, "--ncard-n": [...shown].length } as CSSProperties}>
      <Image src={`/images/membership/${slug}-card-blank.webp`} alt={`${plan} member card, ${shown}`} width={1040} height={656} sizes={sizes} priority={priority} />
      <span className="ncard__name" aria-hidden="true">
        {shown}
      </span>
    </span>
  );
}
