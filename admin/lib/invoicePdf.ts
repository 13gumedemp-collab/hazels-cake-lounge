import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { INVOICE_LOGO_BASE64 } from "./invoiceLogo.ts";
import { formatRand, lineTotal, prettyInvoiceDate, type InvoiceItem, type InvoiceTotals } from "./invoices.ts";

export interface InvoiceSeller {
  business_name: string;
  business_email: string;
  business_phone: string;
  vat_number: string;
  payment_details: string;
}

export interface InvoiceDocument {
  number: string;
  status: "issued" | "void";
  seller: InvoiceSeller;
  bill_to_name: string;
  bill_to_email: string;
  bill_to_phone: string;
  bill_to_address: string;
  issue_date: string;
  due_date: string | null;
  items: InvoiceItem[];
  totals: InvoiceTotals;
  vat_rate: number;
  notes: string;
}

const WIDTH = 595;
const HEIGHT = 842;
const LEFT = 50;
const RIGHT = WIDTH - 50;
const BOTTOM = 70;
const LOGO = 84;
const GOLD = rgb(0.58, 0.45, 0.16);
const INK = rgb(0.12, 0.11, 0.1);
const SOFT = rgb(0.4, 0.37, 0.33);
const LINE = rgb(0.85, 0.8, 0.7);

// The built-in PDF fonts only cover Western European characters. An emoji in an
// order note must not stop the invoice being made, so unsupported ones drop out.
export function printable(font: PDFFont, value: string): string {
  return [...value.replace(/\t/g, " ")].map((character) => {
    if (character === "\n") return character;
    try { font.encodeText(character); return character; } catch { return ""; }
  }).join("");
}

export function wrapText(font: PDFFont, value: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of printable(font, value).split("\n")) {
    let line = "";
    for (let word of paragraph.split(/ +/)) {
      const joined = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(joined, size) <= maxWidth) { line = joined; continue; }
      if (line) { lines.push(line); line = ""; }
      while (font.widthOfTextAtSize(word, size) > maxWidth) {
        let cut = word.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > maxWidth) cut -= 1;
        lines.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      line = word;
    }
    lines.push(line);
  }
  return lines;
}

export async function buildInvoicePdf(invoice: InvoiceDocument): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const serif = await pdf.embedFont(StandardFonts.TimesRoman);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  pdf.setTitle(`${invoice.number} ${invoice.seller.business_name}`);
  pdf.setAuthor(invoice.seller.business_name);

  let page: PDFPage = pdf.addPage([WIDTH, HEIGHT]);
  let y = HEIGHT - 70;

  const draw = (value: string, x: number, options: { font?: PDFFont; size?: number; color?: typeof INK; at?: number } = {}) => {
    const font = options.font ?? serif;
    page.drawText(printable(font, value).replace(/\n/g, " "), { x, y: options.at ?? y, size: options.size ?? 11, font, color: options.color ?? INK });
  };
  const drawRight = (value: string, x: number, options: { font?: PDFFont; size?: number; color?: typeof INK; at?: number } = {}) => {
    const font = options.font ?? serif;
    const clean = printable(font, value);
    draw(clean, x - font.widthOfTextAtSize(clean, options.size ?? 11), options);
  };
  const room = (needed: number) => {
    if (y - needed >= BOTTOM) return;
    page = pdf.addPage([WIDTH, HEIGHT]);
    y = HEIGHT - 70;
  };
  const block = (value: string, x: number, width: number, size = 10, color = SOFT) => {
    for (const line of wrapText(serif, value, size, width)) {
      room(size + 4);
      draw(line, x, { size, color });
      y -= size + 4;
    }
  };

  // Heading: logo on the left, the business beside it, the invoice on the right
  const logo = await pdf.embedPng(INVOICE_LOGO_BASE64);
  const logoTop = HEIGHT - 44;
  page.drawImage(logo, { x: LEFT, y: logoTop - LOGO, width: LOGO, height: LOGO });
  const textLeft = LEFT + LOGO + 16;
  const fit = (value: string, font: PDFFont, size: number, width: number) => {
    const clean = printable(font, value);
    while (size > 8 && font.widthOfTextAtSize(clean, size) > width) size -= 0.5;
    return size;
  };
  const nameSize = fit(invoice.seller.business_name, bold, 22, 255);
  y = logoTop - 32;
  draw(invoice.seller.business_name, textLeft, { font: bold, size: nameSize });
  drawRight(invoice.seller.vat_number ? "TAX INVOICE" : "INVOICE", RIGHT, { font: bold, size: 16, color: GOLD });
  drawRight(invoice.number, RIGHT, { font: bold, at: y - 18 });
  for (const line of [invoice.seller.business_phone, invoice.seller.business_email, invoice.seller.vat_number && `VAT no. ${invoice.seller.vat_number}`]) {
    if (!line) continue;
    y -= 15;
    draw(line, textLeft, { size: fit(line, serif, 10, 300), color: SOFT });
  }
  y = Math.min(y, logoTop - LOGO) - 16;
  page.drawLine({ start: { x: LEFT, y }, end: { x: RIGHT, y }, thickness: 1, color: GOLD });
  y -= 24;

  // Who and when
  const top = y;
  draw("Billed to", LEFT, { font: bold, size: 10, color: GOLD });
  y -= 16;
  block(invoice.bill_to_name, LEFT, 270, 11, INK);
  for (const line of [invoice.bill_to_email, invoice.bill_to_phone, invoice.bill_to_address]) if (line) block(line, LEFT, 270);
  const afterCustomer = y;
  y = top;
  const meta = (label: string, value: string) => {
    draw(label, 360, { font: bold, size: 10, color: GOLD });
    drawRight(value, RIGHT, { size: 10 });
    y -= 16;
  };
  meta("Invoice date", prettyInvoiceDate(invoice.issue_date));
  if (invoice.due_date) meta("Payment due", prettyInvoiceDate(invoice.due_date));
  y = Math.min(afterCustomer, y) - 14;

  // Items
  const heading = () => {
    draw("Item", LEFT, { font: bold, size: 10, color: GOLD });
    drawRight("Qty", 370, { font: bold, size: 10, color: GOLD });
    drawRight("Price", 460, { font: bold, size: 10, color: GOLD });
    drawRight("Amount", RIGHT, { font: bold, size: 10, color: GOLD });
    y -= 7;
    page.drawLine({ start: { x: LEFT, y }, end: { x: RIGHT, y }, thickness: 0.7, color: LINE });
    y -= 16;
  };
  room(60);
  heading();
  for (const item of invoice.items) {
    const lines = wrapText(serif, item.description, 11, 285);
    if (y - lines.length * 15 < BOTTOM) { page = pdf.addPage([WIDTH, HEIGHT]); y = HEIGHT - 70; heading(); }
    drawRight(String(item.quantity), 370);
    drawRight(formatRand(item.unit_price_cents), 460);
    drawRight(formatRand(lineTotal(item)), RIGHT);
    for (const line of lines) { draw(line, LEFT); y -= 15; }
    y -= 5;
  }

  // Totals stay together on one page
  const { totals } = invoice;
  const rows: [string, string, boolean][] = [["Subtotal", formatRand(totals.subtotal_cents), false]];
  if (totals.discount_cents) rows.push(["Discount", formatRand(-totals.discount_cents), false]);
  if (invoice.vat_rate) rows.push([`VAT (${invoice.vat_rate}%)`, formatRand(totals.vat_cents), false]);
  rows.push(["Total", formatRand(totals.total_cents), true]);
  if (totals.amount_paid_cents) rows.push(["Paid", formatRand(-totals.amount_paid_cents), false]);
  rows.push(["Balance due", formatRand(totals.balance_cents), true]);
  room(rows.length * 18 + 20);
  page.drawLine({ start: { x: 330, y: y + 6 }, end: { x: RIGHT, y: y + 6 }, thickness: 0.7, color: LINE });
  y -= 10;
  for (const [label, value, strong] of rows) {
    draw(label, 330, { font: strong ? bold : serif });
    drawRight(value, RIGHT, { font: strong ? bold : serif });
    y -= 18;
  }
  y -= 10;

  if (invoice.notes) {
    room(40);
    draw("Note", LEFT, { font: bold, size: 10, color: GOLD });
    y -= 16;
    block(invoice.notes, LEFT, RIGHT - LEFT);
    y -= 10;
  }
  if (invoice.seller.payment_details) {
    room(60);
    draw("How to pay", LEFT, { font: bold, size: 10, color: GOLD });
    y -= 16;
    block(`${invoice.seller.payment_details}\nReference: ${invoice.number}`, LEFT, RIGHT - LEFT);
  }

  const pages = pdf.getPages();
  pages.forEach((current, index) => {
    const label = `${invoice.number}   Page ${index + 1} of ${pages.length}`;
    current.drawText(label, { x: WIDTH / 2 - serif.widthOfTextAtSize(label, 9) / 2, y: 40, size: 9, font: serif, color: SOFT });
  });
  return pdf.save();
}
