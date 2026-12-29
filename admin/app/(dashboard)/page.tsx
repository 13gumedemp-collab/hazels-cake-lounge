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

// Home answers one question: how much is owed, and by whom.
export default async function Home() {
  const book = await readBook(supabaseAdmin()).catch((error) => { console.error("home:", error instanceof Error ? error.message : "unknown"); return null; });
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
