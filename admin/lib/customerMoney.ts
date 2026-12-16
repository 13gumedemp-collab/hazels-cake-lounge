import type { SavedCustomer } from "@/lib/invoiceCustomers";

// What each person has paid and still owes on invoices (void invoices left out).
// Website customers are matched by email, then by name when only one has that name.
// Everyone else Hazel has invoiced, or saved for invoices, is listed on their own.
// Nothing here signs anyone up for reminders: invoice customers stay apart.

export interface BilledRow {
  bill_to_name: string | null;
  bill_to_email: string | null;
  bill_to_phone: string | null;
  total_cents: number | string | null;
  amount_paid_cents: number | string | null;
  status: string | null;
}
export interface PersonMoney { invoices: number; paid_cents: number; owed_cents: number }
export interface InvoicePerson extends PersonMoney { key: string; name: string; email: string; phone: string }
export interface WebsitePerson { id: string; full_name: string; email: string | null }

const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();
const lower = (value: unknown) => clean(value).toLowerCase();
const none = (): PersonMoney => ({ invoices: 0, paid_cents: 0, owed_cents: 0 });

export function invoicePeople(website: WebsitePerson[], saved: SavedCustomer[], invoices: BilledRow[]): { byWebsite: Map<string, PersonMoney>; others: InvoicePerson[] } {
  const byWebsite = new Map<string, PersonMoney>();
  const websiteByEmail = new Map<string, string>();
  const nameCount = new Map<string, number>();
  for (const person of website) {
    if (person.email) websiteByEmail.set(lower(person.email), person.id);
    nameCount.set(lower(person.full_name), (nameCount.get(lower(person.full_name)) || 0) + 1);
  }
  const websiteByName = new Map<string, string>();
  for (const person of website) if (nameCount.get(lower(person.full_name)) === 1) websiteByName.set(lower(person.full_name), person.id);

  const others = new Map<string, InvoicePerson>();
  const add = (name: string, email: string, phone: string): InvoicePerson => {
    const key = email ? `e:${email}` : `n:${lower(name)}`;
    const found = others.get(key);
    if (found) return found;
    const person = { key, name: clean(name) || "No name", email, phone: clean(phone), ...none() };
    others.set(key, person);
    return person;
  };
  const otherByName = (name: string) => [...others.values()].find((person) => lower(person.name) === lower(name));

  for (const person of saved) {
    const email = lower(person.email);
    if (email && websiteByEmail.has(email)) continue;
    if (!email && websiteByName.has(lower(person.name))) continue;
    add(person.name, email, person.phone);
  }

  for (const row of invoices) {
    if (row.status === "void") continue;
    const email = lower(row.bill_to_email), name = clean(row.bill_to_name);
    const total = Math.max(0, Number(row.total_cents) || 0), paid = Math.min(total, Math.max(0, Number(row.amount_paid_cents) || 0));
    let money: PersonMoney | undefined;
    const websiteId = email ? websiteByEmail.get(email) : websiteByName.get(lower(name));
    if (websiteId) {
      money = byWebsite.get(websiteId) ?? none();
      byWebsite.set(websiteId, money);
    } else if (email) {
      let person = others.get(`e:${email}`);
      const byName = person ? undefined : otherByName(name);
      if (byName && !byName.email) {
        // Saved without an email, invoiced with one: the same person.
        others.delete(byName.key);
        byName.email = email; byName.key = `e:${email}`;
        others.set(byName.key, byName);
        person = byName;
      }
      money = person ?? add(name, email, row.bill_to_phone ?? "");
    } else {
      money = otherByName(name) ?? add(name, "", row.bill_to_phone ?? "");
    }
    money.invoices += 1;
    money.paid_cents += paid;
    money.owed_cents += total - paid;
    if (!websiteId) {
      const person = money as InvoicePerson;
      if (!person.phone && row.bill_to_phone) person.phone = clean(row.bill_to_phone);
    }
  }
  return { byWebsite, others: [...others.values()].sort((a, b) => a.name.localeCompare(b.name)) };
}
