import type { SavedCustomer } from "@/lib/invoiceCustomers";

// What each person has paid and still owes on invoices (void invoices left out).
// Website customers are matched by email, then by name when only one has that name.
// Everyone else Hazel has invoiced, or saved for invoices, is listed on their own.
// Someone whose name or email was changed keeps the invoices made before that.
// Nothing here signs anyone up for reminders: invoice customers stay apart.

export interface BilledRow {
  id?: string;
  issue_date?: string | null;
  bill_to_name: string | null;
  bill_to_email: string | null;
  bill_to_phone: string | null;
  total_cents: number | string | null;
  amount_paid_cents: number | string | null;
  status: string | null;
}
export interface PersonMoney { invoices: number; paid_cents: number; owed_cents: number; invoice_ids: string[]; last_invoice: string }
export interface InvoicePerson extends PersonMoney { key: string; name: string; email: string; phone: string; saved_ids: string[] }
export interface WebsitePerson { id: string; full_name: string; email: string | null }
export interface People { byWebsite: Map<string, PersonMoney>; others: InvoicePerson[]; savedOnWebsite: Map<string, string> }

const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();
const lower = (value: unknown) => clean(value).toLowerCase();
const none = (): PersonMoney => ({ invoices: 0, paid_cents: 0, owed_cents: 0, invoice_ids: [], last_invoice: "" });

/** The keys an invoice with these details is found by. */
export const personKeys = (name: unknown, email: unknown) => [lower(name) && `n:${lower(name)}`, lower(email) && `e:${lower(email)}`].filter(Boolean) as string[];

export function invoicePeople(website: WebsitePerson[], saved: SavedCustomer[], invoices: BilledRow[]): People {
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
  const savedOnWebsite = new Map<string, string>();
  // Earlier names and emails, and who they belong to now.
  const before = new Map<string, { site?: string; person?: InvoicePerson }>();
  const add = (name: string, email: string, phone: string): InvoicePerson => {
    const key = email ? `e:${email}` : `n:${lower(name)}`;
    const found = others.get(key);
    if (found) return found;
    const person = { key, name: clean(name) || "No name", email, phone: clean(phone), saved_ids: [], ...none() };
    others.set(key, person);
    return person;
  };
  const otherByName = (name: string) => [...others.values()].find((person) => lower(person.name) === lower(name));

  for (const entry of saved) {
    const email = lower(entry.email);
    const site = email ? websiteByEmail.get(email) : websiteByName.get(lower(entry.name));
    if (site) {
      savedOnWebsite.set(entry.id, site);
      for (const key of [`n:${lower(entry.name)}`, ...(entry.was ?? [])]) if (!before.has(key)) before.set(key, { site });
      continue;
    }
    const person = add(entry.name, email, entry.phone);
    person.saved_ids.push(entry.id);
    for (const key of entry.was ?? []) if (!before.has(key)) before.set(key, { person });
  }

  for (const row of invoices) {
    if (row.status === "void") continue;
    const email = lower(row.bill_to_email), name = clean(row.bill_to_name);
    const total = Math.max(0, Number(row.total_cents) || 0), paid = Math.min(total, Math.max(0, Number(row.amount_paid_cents) || 0));
    let site = email ? websiteByEmail.get(email) : websiteByName.get(lower(name));
    let person = site ? undefined : email ? others.get(`e:${email}`) : otherByName(name);
    if (!site && !person) {
      const earlier = before.get(email ? `e:${email}` : `n:${lower(name)}`);
      site = earlier?.site; person = earlier?.person;
    }
    if (!site && !person && email) {
      const byName = otherByName(name);
      if (byName && !byName.email) {
        // Saved without an email, invoiced with one: the same person.
        others.delete(byName.key);
        byName.email = email; byName.key = `e:${email}`;
        others.set(byName.key, byName);
        person = byName;
      }
    }
    let money: PersonMoney;
    if (site) {
      money = byWebsite.get(site) ?? none();
      byWebsite.set(site, money);
    } else {
      person = person ?? add(name, email, row.bill_to_phone ?? "");
      if (!person.phone && row.bill_to_phone) person.phone = clean(row.bill_to_phone);
      money = person;
    }
    money.invoices += 1;
    money.paid_cents += paid;
    money.owed_cents += total - paid;
    if (row.id) money.invoice_ids.push(row.id);
    if (row.issue_date && row.issue_date > money.last_invoice) money.last_invoice = row.issue_date;
  }
  return { byWebsite, others: [...others.values()].sort((a, b) => a.name.localeCompare(b.name)), savedOnWebsite };
}

/** Invoice customers have no account, so their page is found by their saved entry or one of their invoices. */
export const personRef = (person: InvoicePerson) => `i-${person.saved_ids[0] ?? person.invoice_ids[0] ?? ""}`;
export function findPerson(people: People, ref: string): { site?: string; person?: InvoicePerson } {
  const id = ref.replace(/^i-/, "");
  const person = people.others.find((entry) => entry.saved_ids.includes(id) || entry.invoice_ids.includes(id));
  if (person) return { person };
  const site = people.savedOnWebsite.get(id) ?? [...people.byWebsite].find(([, money]) => money.invoice_ids.includes(id))?.[0];
  return site ? { site } : {};
}
