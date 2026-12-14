"use client";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import BrandSelect from "@/components/BrandSelect";
import { ACCOUNT_TYPES, BANKS } from "@/lib/banks";
import type { SavedCustomer } from "@/lib/invoiceCustomers";
import type { InvoiceSettings } from "@/lib/invoiceStore";
import type { InvoiceTemplate } from "@/lib/invoiceTemplates";

const OTHER = "other";

// Bank details, VAT, saved templates and saved customers, away from the
// everyday work of making an invoice.
export default function InvoiceSetup({ settings, templates, customers, onUseTemplate }: {
  settings: InvoiceSettings; templates: InvoiceTemplate[]; customers: SavedCustomer[]; onUseTemplate: (id: string) => void;
}) {
  const router = useRouter();
  const [details, setDetails] = useState(settings);
  const [otherBank, setOtherBank] = useState(Boolean(settings.bank.bank) && !BANKS.some((bank) => bank.name === settings.bank.bank));
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ text: string; failed?: boolean; field?: string } | null>(null);
  const [removing, setRemoving] = useState("");
  const [listNote, setListNote] = useState("");

  const setBank = (changes: Partial<InvoiceSettings["bank"]>) => { setDetails((current) => ({ ...current, bank: { ...current.bank, ...changes } })); setNote(null); };
  const known = BANKS.find((bank) => bank.name === details.bank.bank);
  const bad = (field: string) => ({ "data-field": field, "aria-invalid": note?.field === field || undefined });

  async function save(event: FormEvent) {
    event.preventDefault();
    setBusy("details"); setNote(null);
    try {
      const response = await fetch("/api/invoices/settings", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(details) });
      const result = await response.json().catch(() => ({}));
      setNote(response.ok ? { text: result.message } : { text: result.error || "The details were not saved.", failed: true, field: result.field });
      if (response.ok) router.refresh();
      else if (result.field) window.setTimeout(() => document.querySelector<HTMLElement>(`[data-field="${result.field}"]`)?.focus(), 0);
    } catch { setNote({ text: "The details were not saved. Check your connection and try again.", failed: true }); }
    finally { setBusy(""); }
  }
  async function remove(key: string, url: string, done: string) {
    setBusy(key); setListNote("");
    try {
      const response = await fetch(url, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      setListNote(response.ok ? done : result.error || "Nothing was removed. Please try again.");
      if (response.ok) { setRemoving(""); router.refresh(); }
    } catch { setListNote("Nothing was removed. Check your connection and try again."); }
    finally { setBusy(""); }
  }
  const row = (key: string, name: string, hint: string, url: string, question: string, done: string, use?: () => void) => (
    <li key={key} className="inv-row">
      <div className="inv-row__main"><p><strong>{name}</strong></p>{hint && <p className="inv-hint">{hint}</p>}</div>
      <div className="inv-actions">
        {use && <button type="button" className="inv-button inv-button--quiet" aria-label={`Use ${name}`} onClick={use}>Use</button>}
        <button type="button" className="inv-button inv-button--quiet" aria-label={`Remove ${name}`} onClick={() => setRemoving(removing === key ? "" : key)}>Remove</button>
      </div>
      {removing === key && (
        <div role="group" aria-label={`Remove ${name}?`} className="inv-confirm">
          <p>{question}</p>
          <div className="inv-actions">
            <button type="button" className="inv-button" disabled={busy === key} onClick={() => remove(key, url, done)}>Yes, remove</button>
            <button type="button" className="inv-button inv-button--quiet" onClick={() => setRemoving("")}>Keep</button>
          </div>
        </div>
      )}
    </li>
  );

  return (
    <>
      <form onSubmit={save} className="surface-card inv-card" aria-label="Bank details" noValidate>
        <h3>Bank details</h3>
        <div className="inv-grid inv-grid--two">
          <div className="inv-field"><span>Bank</span>
            <BrandSelect label="Bank" placeholder="Choose a bank" searchable={false} field="bank" invalid={note?.field === "bank"} value={otherBank ? OTHER : details.bank.bank}
              options={[...BANKS.map((bank) => ({ value: bank.name, label: bank.name })), { value: OTHER, label: "Another bank" }]}
              onChange={(value) => {
                setOtherBank(value === OTHER);
                const bank = BANKS.find((entry) => entry.name === value);
                setBank({ bank: bank?.name ?? "", branch_code: bank?.branch_code ?? "" });
              }} />
          </div>
          {otherBank && <label className="inv-field"><span>Bank name</span><input {...bad("bank")} value={details.bank.bank} maxLength={60} onChange={(event) => setBank({ bank: event.target.value })} /></label>}
          <label className="inv-field"><span>Branch code</span><input {...bad("branch_code")} inputMode="numeric" autoComplete="off" value={details.bank.branch_code} onChange={(event) => setBank({ branch_code: event.target.value.replace(/\D/g, "").slice(0, 6) })} />
            {known && <small className="inv-hint">{known.note ?? "Filled in for you."}</small>}
          </label>
          <label className="inv-field"><span>Account holder</span><input {...bad("account_holder")} autoComplete="off" maxLength={80} value={details.bank.account_holder} onChange={(event) => setBank({ account_holder: event.target.value })} /></label>
          <label className="inv-field"><span>Account number</span><input {...bad("account_number")} inputMode="numeric" autoComplete="off" value={details.bank.account_number} onChange={(event) => setBank({ account_number: event.target.value.replace(/\D/g, "").slice(0, 13) })} /></label>
          <div className="inv-field"><span>Account type</span><BrandSelect label="Account type" placeholder="Choose a type" searchable={false} value={details.bank.account_type} options={ACCOUNT_TYPES.map((type) => ({ value: type, label: type }))} onChange={(value) => setBank({ account_type: value })} /></div>
        </div>
        <label className="inv-check"><input type="checkbox" checked={details.vat_registered} onChange={(event) => { setDetails((current) => ({ ...current, vat_registered: event.target.checked })); setNote(null); }} /> <span>VAT registered (adds 15% to new invoices)</span></label>
        {details.vat_registered && <label className="inv-field"><span>VAT number</span><input {...bad("vat_number")} inputMode="numeric" value={details.vat_number} onChange={(event) => { setDetails((current) => ({ ...current, vat_number: event.target.value.replace(/\D/g, "").slice(0, 10) })); setNote(null); }} /></label>}
        {note && <p role={note.failed ? "alert" : "status"} className={note.failed ? "inv-problem" : "inv-note"}>{note.text}</p>}
        <div><button type="submit" className="inv-button" disabled={busy === "details"}>{busy === "details" ? "Saving..." : "Save details"}</button></div>
      </form>
      {listNote && <p role="status" className="inv-note">{listNote}</p>}
      <details className="surface-card inv-card inv-more">
        <summary>Saved templates ({templates.length})</summary>
        {templates.length === 0 ? <p className="inv-hint">None yet. Press “Save as a template” when you preview an invoice.</p> : <ul className="inv-list">{templates.map((entry) => row(entry.id, entry.name, entry.items.map((item) => item.description).join(", "), `/api/invoices/templates/${entry.id}`, "Remove this template? Invoices already made from it do not change.", "Template removed.", () => onUseTemplate(entry.id)))}</ul>}
      </details>
      <details className="surface-card inv-card inv-more">
        <summary>Saved customers ({customers.length})</summary>
        {customers.length === 0 ? <p className="inv-hint">None yet. A new customer is saved as soon as you type their name on a new invoice.</p> : <ul className="inv-list">{customers.map((entry) => row(entry.id, entry.name, [entry.phone, entry.email].filter(Boolean).join(" · "), `/api/invoices/customers/${entry.id}`, "Remove these saved details? Their invoices stay.", "Customer removed."))}</ul>}
      </details>
    </>
  );
}
