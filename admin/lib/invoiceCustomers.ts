// People Hazel invoices who may never have used the website. They are kept apart
// from website customers on purpose: adding someone here must not sign them up
// for reminders, emails or calls they never agreed to.
// was: earlier names and emails, so invoices made under them stay with the person.
export interface SavedCustomer { id: string; name: string; phone: string; email: string; was?: string[] }

export const CUSTOMER_PREFIX = "invoice_customer:";
export const MAX_SAVED_CUSTOMERS = 500;

export function parseCustomer(raw: unknown): { error: string; field: string } | { value: Omit<SavedCustomer, "id" | "was"> } {
  const body = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string).replace(/\s+/g, " ").trim() : "");
  const value = { name: text("name"), phone: text("phone"), email: text("email").toLowerCase() };
  if (!value.name || value.name.length > 120) return { error: "Enter the customer's name.", field: "bill_to_name" };
  if (value.phone.length > 40) return { error: "Keep the phone number under 40 characters.", field: "bill_to_phone" };
  if (value.email && (value.email.length > 200 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.email))) return { error: "Check the customer email address, or leave it empty.", field: "bill_to_email" };
  return { value };
}

export function readCustomers(rows: { key: string; value: unknown }[]): SavedCustomer[] {
  return rows.flatMap((row) => {
    if (!row.key.startsWith(CUSTOMER_PREFIX)) return [];
    const parsed = parseCustomer(row.value);
    if ("error" in parsed) return [];
    const was = (row.value as { was?: unknown }).was;
    return [{ id: row.key.slice(CUSTOMER_PREFIX.length), ...parsed.value, ...(Array.isArray(was) ? { was: was.filter((key): key is string => typeof key === "string") } : {}) }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

// The same person saved twice becomes one entry with the newest details.
export function sameCustomer(a: Omit<SavedCustomer, "id">, b: Omit<SavedCustomer, "id">): boolean {
  const digits = (value: string) => value.replace(/\D/g, "").slice(-9);
  if (a.email && b.email) return a.email === b.email;
  return a.name.toLowerCase() === b.name.toLowerCase() && digits(a.phone) === digits(b.phone);
}
