// Draws a certificate (src/lib/gift/certificate.ts) to PNG and PDF.
// Fonts, the logo and resvg's WebAssembly are bundled in (see scripts/build-api.mjs).
import { initWasm, Resvg } from "@resvg/resvg-wasm";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import wasm from "@resvg/resvg-wasm/index_bg.wasm";
import albert400 from "../../infra/gift-assets/albert-400.ttf";
import albert600 from "../../infra/gift-assets/albert-600.ttf";
import cormorant from "../../infra/gift-assets/cormorant-500.ttf";
import cormorantItalic from "../../infra/gift-assets/cormorant-500i.ttf";
import qwitcher from "../../infra/gift-assets/qwitcher-400.ttf";
import plateJpg from "../../infra/gift-assets/certificate-plate.jpg";
import { landscapeSvg, portraitSvg, type CertificateFields } from "../../src/lib/gift/certificate";

let ready: Promise<void> | null = null;
const init = () => (ready ??= initWasm(wasm));
const fonts = [albert400, albert600, cormorant, cormorantItalic, qwitcher];
const plate = "data:image/jpeg;base64," + Buffer.from(plateJpg as unknown as Uint8Array).toString("base64");

function qr(url: string) {
  const q = QRCode.create(url, { errorCorrectionLevel: "M" });
  return { size: q.modules.size, modules: Array.from(q.modules.data, Boolean) };
}

async function toPng(svg: string, width: number): Promise<Buffer> {
  await init();
  const r = new Resvg(svg, { font: { fontBuffers: fonts, loadSystemFonts: false, defaultFontFamily: "Albert Sans" }, fitTo: { mode: "width", value: width } });
  return Buffer.from(r.render().asPng());
}

/** The landscape certificate as an image (1200 px for email, larger for print). */
export const landscapePng = (f: CertificateFields, viewUrl: string, width = 1200) => toPng(landscapeSvg(f, { plate, qr: qr(viewUrl) }), width);

/** The portrait (mobile) certificate as an image. */
export const portraitPng = (f: CertificateFields, width = 900) => toPng(portraitSvg(f, { plate }), width);

/**
 * A landscape PDF (12 × 7.5 in) for printing: the certificate, and when the
 * gift carries more than one code (`codes`), a second page that lists them all.
 */
export async function certificatePdf(f: CertificateFields, viewUrl: string, codes: string[] = [f.code]): Promise<Buffer> {
  const image = await landscapePng(f, viewUrl, 2400);
  const doc = await PDFDocument.create();
  doc.setTitle(`StretchFLEX gift certificate for ${f.recipient}`);
  doc.setAuthor("StretchFLEX");
  doc.setSubject(`${f.title} · ${f.code}`);
  doc.setCreator("stretchflex.au");
  const page = doc.addPage([864, 482]);
  const png = await doc.embedPng(image);
  page.drawImage(png, { x: 0, y: 0, width: 864, height: 482 });
  if (codes.length > 1) {
    const [bold, plain] = [await doc.embedFont(StandardFonts.HelveticaBold), await doc.embedFont(StandardFonts.Helvetica)];
    const list = doc.addPage([864, 482]);
    const ink = rgb(0.03, 0.06, 0.1);
    // The built-in font has Latin characters only, and drawing any other throws.
    const latin = (t: string) => t.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "");
    list.drawText(`This gift includes ${codes.length} certificates`, { x: 54, y: 420, size: 22, font: bold, color: ink });
    list.drawText(latin(`Each code below is a separate certificate for ${f.title}, valid until ${f.validUntil}. Use one code per booking.`), { x: 54, y: 396, size: 11, font: plain, color: ink });
    // Up to 99 codes (the most Acuity's cart allows): four columns of 25.
    codes.forEach((code, i) => {
      list.drawText(latin(`${i + 1}.  ${code}`), { x: 54 + Math.floor(i / 25) * 194, y: 360 - (i % 25) * 13, size: 10.5, font: plain, color: ink });
    });
    list.drawText("StretchFLEX · 111 Trinity Arcade, 72 St Georges Terrace, Perth · stretchflex.au/book-your-session", { x: 54, y: 24, size: 9, font: plain, color: ink });
  }
  return Buffer.from(await doc.save());
}
