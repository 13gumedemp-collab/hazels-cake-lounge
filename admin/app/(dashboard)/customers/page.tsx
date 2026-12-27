import CustomerList, { type CustomerRow } from "@/components/CustomerList";
import { nextCake, readBook, realEmail, type BookOrder } from "@/lib/customerBook";
import { personRef, type PersonMoney } from "@/lib/customerMoney";
import { formatRand } from "@/lib/invoices";
import { sastToday } from "@/lib/occasions";
import { supabaseAdmin } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const date = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

export default async function CustomersPage() {
  const book = await readBook(supabaseAdmin()).catch((error) => { console.error("customers:", error instanceof Error ? error.message : "unknown"); return null; });
  const today = sastToday().toISOString().slice(0, 10);

  const row = (ref: string, name: string, search: string, money: PersonMoney | undefined, orders: BookOrder[]) => {
    const next = nextCake(orders, today);
    const asking = next && ["enquiry", "quoted"].includes(next.status || "enquiry");
    const last = [money?.last_invoice ?? "", ...orders.map((order) => order.created_at.slice(0, 10))].sort().at(-1) || "";
    const owed = money?.owed_cents ?? 0;
    return {
      owed, soon: next?.occasion_date ?? "",
      row: {
        ref, name, search,
        owes: owed > 0 ? `Owes ${formatRand(owed)}` : "",
        cake: next ? `${asking ? "Asked for" : "Cake due"} ${date(next.occasion_date!, { day: "numeric", month: "long" })}` : "",
        fact: last ? `Last order in ${date(last, { month: "long", year: "numeric" })}` : "No orders yet",
      } satisfies CustomerRow,
    };
  };
  // Whoever owes money first, then the next cakes due, then everyone else by name.
  const customers = book ? [
    ...book.website.map((person) => row(person.id, person.full_name, [realEmail(person.email), person.whatsapp_number].filter(Boolean).join(" "), book.people.byWebsite.get(person.id), person.orders ?? [])),
    ...book.people.others.map((person) => row(personRef(person), person.name, [person.email, person.phone].filter(Boolean).join(" "), person, [])),
  ].sort((a, b) => b.owed - a.owed || Number(!a.soon) - Number(!b.soon) || a.soon.localeCompare(b.soon) || a.row.name.localeCompare(b.row.name)).map((entry) => entry.row) : [];

  return (
    <div className="admin-page max-w-3xl mx-auto">
      <div className="page-heading mb-5"><h1>Customers</h1></div>
      {book ? <CustomerList customers={customers} /> : <p role="alert" className="surface-card p-6">Customers could not be loaded. Nothing has been changed. Please refresh the page.</p>}
    </div>
  );
}
