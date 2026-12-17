import "@/styles/vip-card.css";
import type { CSSProperties } from "react";
import { images } from "@/content/images";
import { CIRCLE_CARD } from "@/content/inner-circle";

/**
 * The Inner Circle member card, drawn in code so it is sharp at every size:
 * all of it is sized from the card's own width (styles/vip-card.css). The
 * logo is our logo file, shown in white and Flex red.
 */
export function VipCard() {
  return (
    <div className="vip" role="img" aria-label="The StretchFLEX Inner Circle VIP member card">
      <div className="vip__face" aria-hidden="true">
        <span className="vip__logo" style={{ "--logo": `url("${images.logo.src}")` } as CSSProperties} />
        <span className="vip__tier">{CIRCLE_CARD.tier}</span>
        <span className="vip__chip" />
        <span className="vip__mark">{CIRCLE_CARD.mark}</span>
        <span className="vip__name">{CIRCLE_CARD.name}</span>
        <span className="vip__line">{CIRCLE_CARD.line}</span>
      </div>
    </div>
  );
}
