// Invoice rules shared by the form, the API and the PDF. All money is held in
// whole cents so totals never pick up floating-point rounding errors.

export interface InvoiceItem {
  description: string;
  quantity: number;
  unit_price_cents: number;
}

export interface InvoiceInput {
  order_id: string | null;
  bill_to_name: string;
  bill_to_email: string;
  bill_to_phone: string;
  bill_to_address: string;
  issue_date: string;
  due_date: string | null;
  items: InvoiceItem[];
  discount_cents: number;
  amount_paid_cents: number;
  notes: string;
}

export interface InvoiceTotals {
  subtotal_cents: number;
  discount_cents: number;
  vat_cents: number;
  total_cents: number;
  amount_paid_cents: number;
  balance_cents: number;
}

export const MAX_ITEMS = 20;
const MAX_CENTS = 100_000_000; // R1 000 000.00 per amount
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Accepts "850", "850.5", "850,50", "R 1 250.00". Returns null when it is not
// an amount, so a typing mistake is reported instead of becoming R0.00.
export function toCents(value: unknown): number | null {
  if (typeof value === "number") value = String(value);
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/^R\s*/i, "").replace(/[\s ]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const [rand, cents = ""] = text.split(".");
  const total = Number(rand) * 100 + Number(cents.padEnd(2, "0"));
  return Number.isSafeInteger(total) && total <= MAX_CENTS ? total : null;
}

// Tidies an amount while it is typed or pasted: no letters, one decimal point,
// at most two decimals. "R 1,250.00" and "1 250" become 1250.00 and 1250.
export function cleanMoney(value: string): string {
  let text = value.replace(/[^\d.,]/g, "");
  if (text.includes(",") && text.includes(".")) text = text.replace(/,/g, "");
  text = text.replace(/,/g, ".");
  const [whole, ...rest] = text.split(".");
  const rand = whole.replace(/^0+(?=\d)/, "").slice(0, 7);
  return rest.length ? `${rand || "0"}.${rest.join("").slice(0, 2)}` : rand;
}

export function formatRand(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const absolute = Math.abs(Math.round(cents));
  const rand = String(Math.floor(absolute / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${sign}R ${rand}.${String(absolute % 100).padStart(2, "0")}`;
}

export function invoiceNumber(sequence: number): string {
  return `INV-${String(sequence).padStart(4, "0")}`;
}

export function prettyInvoiceDate(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

// What the PDF can print: Western European text. Used by the on-screen preview
// so it never shows an emoji that the downloaded invoice would leave out.
const EXTRA_PRINTABLE = "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ";
export function pdfSafe(value: string): string {
  return [...value.replace(/\t/g, " ")].filter((character) => {
    const code = character.codePointAt(0)!;
    return character === "\n" || (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || EXTRA_PRINTABLE.includes(character);
  }).join("");
}

export function lineTotal(item: InvoiceItem): number {
  return item.quantity * item.unit_price_cents;
}

// vatRate is a percentage and is added on top. It is 0 unless Hazel has turned
// VAT on in Settings, because only a registered business may charge it.
export function invoiceTotals(input: Pick<InvoiceInput, "items" | "discount_cents" | "amount_paid_cents">, vatRate = 0): InvoiceTotals {
  const subtotal = input.items.reduce((sum, item) => sum + lineTotal(item), 0);
  const taxable = subtotal - input.discount_cents;
  const vat = Math.round((taxable * vatRate) / 100);
  const total = taxable + vat;
  return {
    subtotal_cents: subtotal,
    discount_cents: input.discount_cents,
    vat_cents: vat,
    total_cents: total,
    amount_paid_cents: input.amount_paid_cents,
    balance_cents: total - input.amount_paid_cents,
  };
}

function text(value: unknown, max: number): string | null {
  const clean = typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";
  return clean.length <= max ? clean : null;
}

function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// Every message is written for the person filling in the form.
export function parseInvoice(raw: unknown, vatRate = 0): { error: string; field?: string } | { value: InvoiceInput; totals: InvoiceTotals } {
  const body = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const name = text(body.bill_to_name, 120);
  if (!name) return { error: name === null ? "Keep the customer name under 120 characters." : "Enter who the invoice is for.", field: "bill_to_name" };
  const email = text(body.bill_to_email, 200);
  if (email === null || (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))) return { error: "Check the customer email address, or leave it empty.", field: "bill_to_email" };
  const phone = text(body.bill_to_phone, 40);
  if (phone === null) return { error: "Keep the phone number under 40 characters.", field: "bill_to_phone" };
  const address = text(body.bill_to_address, 300);
  if (address === null) return { error: "Keep the address under 300 characters.", field: "bill_to_address" };
  const notes = text(body.notes, 600);
  if (notes === null) return { error: "Keep the note under 600 characters.", field: "notes" };
  if (!isDate(body.issue_date)) return { error: "Choose the invoice date.", field: "issue_date" };
  const due = body.due_date ? body.due_date : null;
  if (due !== null && !isDate(due)) return { error: "Choose a valid due date, or leave it empty.", field: "due_date" };
  if (due !== null && due < body.issue_date) return { error: "The due date cannot be before the invoice date.", field: "due_date" };
  const order = body.order_id ? String(body.order_id) : null;
  if (order && !UUID.test(order)) return { error: "That order could not be found. Choose it again." };

  if (!Array.isArray(body.items) || body.items.length === 0) return { error: "Add at least one item.", field: "items" };
  if (body.items.length > MAX_ITEMS) return { error: `Use up to ${MAX_ITEMS} items on one invoice.` };
  const items: InvoiceItem[] = [];
  for (const [index, entry] of body.items.entries()) {
    const row = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    const description = text(row.description, 200);
    if (!description) return { error: `Item ${index + 1}: describe what is being charged, in up to 200 characters.`, field: `item-${index}-description` };
    const quantity = Number(row.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) return { error: `Item ${index + 1}: use a whole number from 1 to 1000 for the quantity.`, field: `item-${index}-quantity` };
    const price = toCents(row.unit_price);
    if (price === null) return { error: `Item ${index + 1}: enter the price as an amount, for example 850 or 850.50.`, field: `item-${index}-unit_price` };
    items.push({ description, quantity, unit_price_cents: price });
  }

  const discount = body.discount === undefined || body.discount === "" ? 0 : toCents(body.discount);
  if (discount === null) return { error: "Enter the discount as an amount, or leave it empty.", field: "discount" };
  const paid = body.amount_paid === undefined || body.amount_paid === "" ? 0 : toCents(body.amount_paid);
  if (paid === null) return { error: "Enter the amount already paid as an amount, or leave it empty.", field: "amount_paid" };

  const value: InvoiceInput = {
    order_id: order, bill_to_name: name, bill_to_email: email, bill_to_phone: phone, bill_to_address: address,
    issue_date: body.issue_date, due_date: due, items, discount_cents: discount, amount_paid_cents: paid, notes,
  };
  const totals = invoiceTotals(value, vatRate);
  if (totals.subtotal_cents <= 0) return { error: "The invoice total must be more than R 0.00.", field: "item-0-unit_price" };
  if (discount > totals.subtotal_cents) return { error: "The discount cannot be more than the items.", field: "discount" };
  if (paid > totals.total_cents) return { error: "The amount paid cannot be more than the invoice total.", field: "amount_paid" };
  if (totals.total_cents > MAX_CENTS) return { error: "That total is too large. Check the quantities and prices." };
  return { value, totals };
}
