// Makes public/images/membership/<plan>-card-blank.webp from each <plan>-card-front.webp: the member card
// without its "MEMBER NAME" placeholder, so a member's own name can be drawn there (NamedCard,
// src/components/pages/membership/named-card.tsx). Run by hand if a card's picture ever changes:
//   node scripts/blank-member-cards.mjs
//
// The metal is brushed in horizontal streaks, so the name's rows are refilled from the clean rows just above them
// (same columns), each row then nudged to the brightness of its own row as measured in the clean metal to the
// right of the name. The edges are feathered. Nothing else on the card is touched. It also prints each card's
// ink colour (the placeholder's own), which NamedCard uses for the name.
import sharp from "sharp";
import { fileURLToPath } from "node:url";
const SRC = fileURLToPath(new URL("../public/images/membership/", import.meta.url));
const OUT = SRC;
const R0 = 459, R1 = 504, C0 = 28, C1 = 502, SHIFT = 48, FX = 30, FY = 3, REF0 = 510, REF1 = 670;
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
for (const n of ["revive", "prime", "ultimate", "bronze", "silver", "gold"]) {
  const { data, info } = await sharp(`${SRC}${n}-card-front.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, out = Buffer.from(data);
  const at = (x, y, c) => data[(y * W + x) * 4 + c];
  const rowMean = (y, c) => { let s = 0; for (let x = REF0; x < REF1; x++) s += at(x, y, c); return s / (REF1 - REF0); };
  // the ink of the name: the mean of the pixels that stand well clear of the metal
  const metal = [0, 1, 2].map((c) => rowMean(440, c)), lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b, base = lum(...metal);
  let ink = [0, 0, 0], k = 0;
  for (let y = 466; y <= 497; y++) for (let x = 61; x <= 453; x++) { const p = [at(x, y, 0), at(x, y, 1), at(x, y, 2)]; if (Math.abs(lum(...p) - base) > 70) { ink = ink.map((v, i) => v + p[i]); k++; } }
  ink = ink.map((v) => Math.round(v / Math.max(1, k)));
  for (let y = R0; y <= R1; y++) {
    const fix = [0, 1, 2].map((c) => rowMean(y, c) - rowMean(y - SHIFT, c));
    const ay = Math.min(smooth((y - R0 + 1) / FY), smooth((R1 - y + 1) / FY));
    for (let x = C0; x <= C1; x++) {
      const a = Math.min(smooth((x - C0 + 1) / FX), smooth((C1 - x + 1) / FX)) * ay, i = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) out[i + c] = Math.max(0, Math.min(255, Math.round(at(x, y, c) * (1 - a) + (at(x, y - SHIFT, c) + fix[c]) * a)));
    }
  }
  await sharp(out, { raw: { width: W, height: info.height, channels: 4 } }).webp({ quality: 90, alphaQuality: 100 }).toFile(`${OUT}${n}-card-blank.webp`);
  console.log(n, "ink", `rgb(${ink.join(" ")})`, "from", k, "pixels; metal", metal.map(Math.round).join(","));
}
