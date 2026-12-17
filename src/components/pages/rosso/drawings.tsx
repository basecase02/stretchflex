import "@/styles/cup.css";
import type { ReactNode } from "react";

/*
 * The Rosso page's drawings. All are plain SVG in the site's colours, plus
 * the one colour a coffee has to be.
 */

/**
 * A takeaway cup. What it says is real text, set on its sleeve (children),
 * and the sleeve's colour comes from `tone`.
 */
export function Cup({ tone, children }: { tone: "red" | "navy" | "blue"; children: ReactNode }) {
  return (
    <div className={`rx-cup rx-cup--${tone}`}>
      <svg className="rx-cup__art" viewBox="0 0 320 424" aria-hidden="true">
        <defs>
          {/* One light from the left, for the whole cup. */}
          <linearGradient id={`rx-round-${tone}`} x1="0" x2="1">
            <stop offset="0" stopColor="#06314e" stopOpacity="0.2" />
            <stop offset="0.2" stopColor="#ffffff" stopOpacity="0.16" />
            <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="1" stopColor="#06314e" stopOpacity="0.34" />
          </linearGradient>
        </defs>
        {/* Cup */}
        <path className="rx-cup__paper" d="M34 62 L286 62 L259 400 Q258 412 246 414 Q160 424 74 414 Q62 412 61 400 Z" />
        {/* Sleeve */}
        <path className="rx-cup__sleeve" d="M33 138 Q160 156 287 138 L271 338 Q160 356 49 338 Z" />
        <path d="M34 62 L286 62 L280 138 L287 138 L271 338 L264 338 L259 400 Q258 412 246 414 Q160 424 74 414 Q62 412 61 400 L56 338 L49 338 L33 138 L40 138 Z" fill={`url(#rx-round-${tone})`} />
        {/* Lid */}
        <path className="rx-cup__lid" d="M58 8 Q160 0 262 8 Q270 9 271 17 L277 44 Q300 45 301 54 L302 68 Q302 76 292 77 Q160 90 28 77 Q18 76 18 68 L19 54 Q20 45 43 44 L49 17 Q50 9 58 8 Z" />
        <path d="M43 44 Q160 55 277 44" fill="none" stroke="#06314e" strokeOpacity="0.18" strokeWidth="2" />
        <path d="M58 8 Q160 0 262 8 Q270 9 271 17 L277 44 Q300 45 301 54 L302 68 Q302 76 292 77 Q160 90 28 77 Q18 76 18 68 L19 54 Q20 45 43 44 L49 17 Q50 9 58 8 Z" fill={`url(#rx-round-${tone})`} opacity="0.8" />
      </svg>
      <div className="rx-cup__says">{children}</div>
    </div>
  );
}

/** A flat white from above: the cup, the coffee and a poured leaf. */
export function CoffeeFromAbove() {
  return (
    <svg viewBox="0 0 320 320" role="img" aria-label="A flat white seen from above">
      <defs>
        <radialGradient id="rx-crema" cx="0.42" cy="0.36" r="0.75">
          <stop offset="0" stopColor="#c98a52" />
          <stop offset="0.6" stopColor="#9c5c2c" />
          <stop offset="1" stopColor="#5f3114" />
        </radialGradient>
        <radialGradient id="rx-saucer" cx="0.4" cy="0.34" r="0.8">
          <stop offset="0" stopColor="#f0564b" />
          <stop offset="1" stopColor="#b9241b" />
        </radialGradient>
      </defs>
      <rect width="320" height="320" fill="url(#rx-saucer)" />
      <circle cx="160" cy="160" r="146" fill="none" stroke="#fff" strokeOpacity="0.22" strokeWidth="2" />
      {/* Cup and handle, with the shadow it casts on the saucer */}
      <ellipse cx="172" cy="176" rx="120" ry="116" fill="#06314e" opacity="0.28" />
      <rect x="226" y="216" width="58" height="28" rx="13" transform="rotate(42 240 230)" fill="#fff" />
      <circle cx="160" cy="160" r="114" fill="#fff" />
      <circle cx="160" cy="160" r="100" fill="#dfe8f1" />
      <circle cx="160" cy="163" r="97" fill="url(#rx-crema)" />
      {/* The pour */}
      <g fill="#fbeedd">
        <path d="M160 236 C112 214 88 178 98 144 C104 124 126 120 140 134 C148 142 155 152 160 164 C165 152 172 142 180 134 C194 120 216 124 222 144 C232 178 208 214 160 236 Z" />
        <path d="M160 152 C142 136 132 118 138 102 C142 92 154 92 160 102 C166 92 178 92 182 102 C188 118 178 136 160 152 Z" />
      </g>
      <g fill="none" stroke="#a5652f" strokeWidth="5" strokeLinecap="round">
        <path d="M160 222 C128 202 110 178 114 152" />
        <path d="M160 222 C192 202 210 178 206 152" />
        <path d="M160 202 C142 188 131 172 130 156" />
        <path d="M160 202 C178 188 189 172 190 156" />
      </g>
    </svg>
  );
}

/** A glass of coffee, filled to `level` (0 to 1). */
export function Glass({ level }: { level: number }) {
  // The inside of the glass runs from y=24 (rim) to y=148 (base) and narrows on the way down.
  const top = 148 - 112 * level;
  const inset = (y: number) => 16 + ((y - 14) / 140) * 14;
  const left = inset(top) + 5;
  const base = inset(148) + 5;
  const id = `rx-fill-${Math.round(level * 100)}`;
  return (
    <svg className="rx-glass" viewBox="13 10 114 150" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#8a4d22" />
          <stop offset="1" stopColor="#4a240d" />
        </linearGradient>
      </defs>
      <g className="rx-glass__coffee">
        <path d={`M${left} ${top} L${140 - left} ${top} L${140 - base} 142 Q${140 - base} 148 ${134 - base} 148 L${base + 6} 148 Q${base} 148 ${base} 142 Z`} fill={`url(#${id})`} />
        <rect x={left} y={top - 5} width={140 - 2 * left} height="11" rx="5" fill="#d39a62" />
      </g>
      <path className="rx-glass__wall" d="M16 14 L29 148 Q30 157 39 157 L101 157 Q110 157 111 148 L124 14" fill="none" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <path className="rx-glass__shine" d="M34 34 L41 122" fill="none" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
