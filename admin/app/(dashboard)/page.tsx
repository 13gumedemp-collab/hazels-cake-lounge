import Link from "next/link";
import { readBook } from "@/lib/customerBook";
import { personRef } from "@/lib/customerMoney";
import { formatRand } from "@/lib/invoices";
import { supabaseAdmin } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

function greeting() {
  const hour = new Date(Date.now() + 2 * 36e5).getUTCHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

// Home puts first what matters most: how much is owed, and by whom. Under the total
// are the only other numbers that need something done.
export default async function Home() {
  const sb = supabaseAdmin();
  const day = (ahead: number) => new Date(Date.now() + 2 * 36e5 + ahead * 864e5).toISOString().slice(0, 10);
  const count = (query: PromiseLike<{ count: number | null; error: unknown }>) => query.then(({ count: found, error }) => (error ? null : found ?? 0), () => null);
  const [newOrders, cakes, reminders, book] = await Promise.all([
    count(sb.from("orders").select("id", { count: "exact", head: true }).eq("status", "enquiry")),
    count(sb.from("orders").select("id", { count: "exact", head: true }).in("status", ["deposit_paid", "baking", "ready"]).gte("occasion_date", day(0)).lte("occasion_date", day(7))),
    count(sb.from("whatsapp_reminders_due").select("id", { count: "exact", head: true }).eq("status", "pending")),
    readBook(sb).catch((error) => { console.error("home:", error instanceof Error ? error.message : "unknown"); return null; }),
  ]);
  const todo = [
    { label: "New orders", value: newOrders, href: "/orders" },
    { label: "Cakes due this week", value: cakes, href: "/orders" },
    { label: "Reminders to send", value: reminders, href: "/reminders" },
  ].filter((row) => row.value !== null);
  const owing = book ? [
    ...book.website.map((person) => ({ ref: person.id, name: person.full_name, owed: book.people.byWebsite.get(person.id)?.owed_cents ?? 0 })),
    ...book.people.others.map((person) => ({ ref: personRef(person), name: person.name, owed: person.owed_cents })),
  ].filter((person) => person.owed > 0).sort((a, b) => b.owed - a.owed || a.name.localeCompare(b.name)) : [];
  const total = owing.reduce((sum, person) => sum + person.owed, 0);

  return (
    <div className="admin-page max-w-3xl mx-auto cust">
      <h1>{greeting()}, Hazel.</h1>
      {!book ? <p role="alert" className="surface-card p-6">What you are owed could not be loaded. Nothing has been changed. Please refresh the page.</p> : (
        <>
          <section className="surface-card home-owed">
            <p>Owed to you</p>
            <strong>{formatRand(total)}</strong>
            <small>{owing.length ? `By ${owing.length} ${owing.length === 1 ? "customer" : "customers"}` : "Nobody owes you anything. Every invoice is paid."}</small>
          </section>
          {todo.length > 0 && (
            <nav className="home-todo" aria-label="To do">
              {todo.map((row) => <Link key={row.label} href={row.href} className={`surface-card ${row.value ? "" : "is-none"}`}><strong>{row.value}</strong><span>{row.label}</span></Link>)}
            </nav>
          )}
          {owing.length > 0 && (
            <section><h2>Who owes</h2>
              <ul className="cust-list surface-card">
                {owing.map((person) => (
                  <li key={person.ref}><Link href={`/customers/${person.ref}`}><strong>{person.name}</strong><span className="is-owing">{formatRand(person.owed)}</span></Link></li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
