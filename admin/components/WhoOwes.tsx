"use client";
import Link from "next/link";
import { useState } from "react";
import PayForm, { owedOn } from "@/components/PayForm";
import type { OwedInvoice } from "@/lib/invoicePayments";
import { formatRand } from "@/lib/invoices";

export interface Owing { ref: string; name: string; invoices: OwedInvoice[] }

// Tapping a name opens the payment right there, with nothing to load.
export default function WhoOwes({ people }: { people: Owing[] }) {
  const [open, setOpen] = useState("");
  const [note, setNote] = useState("");
  return (
    <section>
      {people.length > 0 && <h2>Who owes</h2>}
      <p role="status" className={note ? "inv-note" : "sr-only"}>{note}</p>
      {people.length > 0 && (
        <ul className="cust-list surface-card">
          {people.map((person) => (
            <li key={person.ref}>
              <button type="button" className="owes-name" aria-expanded={open === person.ref} onClick={() => { setNote(""); setOpen(open === person.ref ? "" : person.ref); }}>
                <strong>{person.name}</strong><span className="is-owing">{formatRand(owedOn(person.invoices))}</span>
              </button>
              {open === person.ref && (
                <section className="owes-pay" aria-label={`Payment from ${person.name}`}>
                  <PayForm invoices={person.invoices} onSaved={(left) => { setOpen(""); setNote(left ? `Saved. ${person.name} still owes ${formatRand(left)}.` : `Saved. ${person.name} has paid everything.`); }} />
                  <Link href={`/customers/${person.ref}`} className="inv-link">See everything about {person.name}</Link>
                </section>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
