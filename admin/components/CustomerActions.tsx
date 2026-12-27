"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export interface CustomerDetails {
  ref: string;
  name: string;
  phone: string;
  email: string;
  website: boolean;
  savedId: string; // invoice customers: their saved entry, when they have one
  invoiceId: string; // and otherwise one of their invoices
  whatsapp: string;
}

// The three things to do from a customer's page.
export default function CustomerActions({ customer }: { customer: CustomerDetails }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: customer.name, phone: customer.phone, email: customer.email });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setNote(null);
    try {
      const response = await fetch(customer.website ? `/api/customers/${customer.ref}` : "/api/invoices/customers", {
        method: customer.website ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(customer.website ? { name: form.name, phone: form.phone } : { ...form, id: customer.savedId || undefined, invoice: customer.invoiceId || undefined }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setNote({ text: result.error || "The changes were not saved. Please try again.", bad: true }); return; }
      setEditing(false); setNote({ text: "Saved." });
      if (!customer.website && result.id && customer.ref !== `i-${result.id}`) router.replace(`/customers/i-${result.id}`);
      else router.refresh();
    } catch { setNote({ text: "The changes were not saved. Check your connection and try again.", bad: true }); }
    finally { setBusy(false); }
  }

  return (
    <>
      <div className="inv-actions cust-actions">
        {customer.whatsapp && <a className="inv-button" href={`https://wa.me/${customer.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp</a>}
        {/* A full page load, so the invoice always starts fresh with these details. */}
        <a className={`inv-button ${customer.whatsapp ? "inv-button--quiet" : ""}`} href={`/invoices?customer=${customer.ref}`}>New invoice</a>
        <button type="button" className="inv-button inv-button--quiet" aria-expanded={editing} onClick={() => { setForm({ name: customer.name, phone: customer.phone, email: customer.email }); setNote(null); setEditing(!editing); }}>Edit</button>
      </div>
      {note && <p role={note.bad ? "alert" : "status"} className={note.bad ? "inv-problem" : "inv-note"}>{note.text}</p>}
      {editing && (
        <form className="surface-card inv-card" aria-label="Edit customer" onSubmit={save}>
          <label className="inv-field"><span>Name</span><input value={form.name} maxLength={120} autoComplete="off" onChange={(event) => set("name", event.target.value)} /></label>
          <label className="inv-field"><span>Phone</span><input type="tel" value={form.phone} maxLength={40} autoComplete="off" onChange={(event) => set("phone", event.target.value)} /></label>
          {customer.website
            ? <p className="inv-hint">Their email stays the same, because it is what they sign in to the website with.</p>
            : <label className="inv-field"><span>Email (optional)</span><input type="email" inputMode="email" autoCapitalize="none" value={form.email} maxLength={200} autoComplete="off" onChange={(event) => set("email", event.target.value)} /></label>}
          <div className="inv-actions">
            <button type="submit" className="inv-button" disabled={busy}>{busy ? "Saving..." : "Save"}</button>
            <button type="button" className="inv-button inv-button--quiet" onClick={() => { setEditing(false); setNote(null); }}>Cancel</button>
          </div>
        </form>
      )}
    </>
  );
}
