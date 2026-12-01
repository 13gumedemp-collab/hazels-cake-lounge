import { MAX_ITEMS, toCents } from "./invoices.ts";

// A template holds what is being charged, never who it is for, so saving one
// cannot leak a customer's details into the next customer's invoice.
export interface InvoiceTemplate {
  id: string;
  name: string;
  items: { description: string; quantity: number; unit_price: string }[];
  discount: string;
  notes: string;
}

export const TEMPLATE_PREFIX = "invoice_template:";
export const MAX_TEMPLATES = 100;

function money(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return "";
  const cents = toCents(value);
  return cents === null ? null : (cents / 100).toFixed(2);
}

export function parseTemplate(raw: unknown): { error: string } | { value: Omit<InvoiceTemplate, "id"> } {
  const body = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const name = typeof body.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
  if (!name) return { error: "Give the template a name." };
  if (name.length > 60) return { error: "Keep the template name under 60 characters." };
  if (!Array.isArray(body.items) || body.items.length === 0) return { error: "Add at least one item before saving a template." };
  if (body.items.length > MAX_ITEMS) return { error: `Use up to ${MAX_ITEMS} items in a template.` };
  const items: InvoiceTemplate["items"] = [];
  for (const [index, entry] of body.items.entries()) {
    const row = entry && typeof entry === "object" ? (entry as Record<string, unknown>) : {};
    const description = typeof row.description === "string" ? row.description.trim() : "";
    if (!description || description.length > 200) return { error: `Item ${index + 1}: describe it in up to 200 characters.` };
    const quantity = Number(row.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) return { error: `Item ${index + 1}: use a whole number from 1 to 1000 for the quantity.` };
    const unit_price = money(row.unit_price);
    if (unit_price === null) return { error: `Item ${index + 1}: enter the price as an amount, or leave it empty.` };
    items.push({ description, quantity, unit_price });
  }
  const discount = money(body.discount);
  if (discount === null) return { error: "Enter the discount as an amount, or leave it empty." };
  const notes = typeof body.notes === "string" ? body.notes.replace(/\r\n?/g, "\n").trim() : "";
  if (notes.length > 600) return { error: "Keep the note under 600 characters." };
  return { value: { name, items, discount, notes } };
}

// Reads saved rows back safely; anything unreadable is left out, not shown.
export function readTemplates(rows: { key: string; value: unknown }[]): InvoiceTemplate[] {
  return rows.flatMap((row) => {
    if (!row.key.startsWith(TEMPLATE_PREFIX)) return [];
    const parsed = parseTemplate(row.value);
    return "error" in parsed ? [] : [{ id: row.key.slice(TEMPLATE_PREFIX.length), ...parsed.value }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}
