import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { buildInvoicePdf, printable, wrapText } from "../lib/invoicePdf.ts";
import { invoiceTotals, pdfSafe } from "../lib/invoices.ts";
import { INVOICE_LOGO_BASE64 } from "../lib/invoiceLogo.ts";

const seller = { business_name: "Hazel's Cake Lounge", business_email: "hello@example.test", business_phone: "000 000 0000", vat_number: "", payment_details: "Fixture Bank\nAccount: EXAMPLE ONLY" };
const document = (changes = {}) => {
  const items = changes.items ?? [{ description: "Pikachu birthday cake", quantity: 1, unit_price_cents: 85000 }];
  const vat_rate = changes.vat_rate ?? 0;
  return {
    number: "INV-0001", status: "issued", seller, bill_to_name: "Fixture Customer", bill_to_email: "fixture@example.test", bill_to_phone: "", bill_to_address: "",
    issue_date: "2026-11-30", due_date: "2026-12-07", notes: "", vat_rate,
    totals: invoiceTotals({ items, discount_cents: 5000, amount_paid_cents: 42500 }, vat_rate), ...changes, items,
  };
};

test("makes a readable one-page PDF", async () => {
  const bytes = await buildInvoicePdf(document());
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), "%PDF-");
  assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
  if (process.env.INVOICE_SAMPLE) writeFileSync(process.env.INVOICE_SAMPLE, bytes);
});

test("twenty long items, a long note and VAT flow onto more pages without failing", async () => {
  const items = Array.from({ length: 20 }, (_, index) => ({ description: `Item ${index + 1} ${"vanilla sponge with gold leaf ".repeat(6)}`.slice(0, 200), quantity: 2, unit_price_cents: 12345 }));
  const bytes = await buildInvoicePdf(document({ items, vat_rate: 15, notes: "Please keep chilled. ".repeat(28) }));
  assert.ok((await PDFDocument.load(bytes)).getPageCount() >= 2);
  if (process.env.INVOICE_LONG_SAMPLE) writeFileSync(process.env.INVOICE_LONG_SAMPLE, bytes);
});

test("emoji and other unsupported characters never stop an invoice", async () => {
  await buildInvoicePdf(document({ bill_to_name: "Nomsa 🎂 Dlamini", notes: "Σας ευχαριστώ 🎉\tthank you", items: [{ description: "Cake 🎂 “special”", quantity: 1, unit_price_cents: 100 * 600 }] }));
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  assert.equal(printable(font, "Café 🎂 “x”"), "Café  “x”");
});

test("the on-screen preview shows exactly the characters the PDF can print", async () => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  for (let code = 0x20; code < 0x3000; code += 1) {
    const character = String.fromCodePoint(code);
    assert.equal(pdfSafe(character), printable(font, character), code.toString(16));
  }
  assert.equal(pdfSafe("Cake 🎂 for Zoë\tnow"), printable(font, "Cake 🎂 for Zoë\tnow"));
});

test("wrapping never loses text and never overflows", async () => {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.TimesRoman);
  const long = `${"word ".repeat(40)}${"x".repeat(300)} end`;
  const lines = wrapText(font, long, 11, 285);
  assert.ok(lines.every((line) => font.widthOfTextAtSize(line, 11) <= 285));
  assert.equal(lines.join("").replace(/ /g, ""), long.replace(/ /g, ""));
});

test("the logo in the PDF is the same file the preview shows", async () => {
  assert.equal(readFileSync(new URL("../public/invoice-logo.png", import.meta.url)).toString("base64"), INVOICE_LOGO_BASE64);
  const pdf = await PDFDocument.create();
  const logo = await pdf.embedPng(INVOICE_LOGO_BASE64);
  assert.equal(logo.width, logo.height);
});

test("a very long business name or email still fits beside the logo", async () => {
  await buildInvoicePdf(document({ seller: { ...seller, business_name: "Hazel's Cake Lounge and Celebration Bakery of Johannesburg", business_email: `${"long".repeat(20)}@example.test` } }));
});

test("a void invoice still downloads", async () => {
  await buildInvoicePdf(document({ status: "void" }));
});
