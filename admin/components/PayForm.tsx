"use client";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { MoneyInput } from "@/components/InvoiceFields";
import type { OwedInvoice } from "@/lib/invoicePayments";
import { formatRand, toCents } from "@/lib/invoices";

export const owedOn = (invoices: OwedInvoice[]) => invoices.reduce((sum, row) => sum + row.total_cents - row.paid_cents, 0);

// "They paid": all of it, or part of it. Saved as paid today, oldest invoice first.
export default function PayForm({ invoices, onSaved }: { invoices: OwedInvoice[]; onSaved?: (left: number) => void }) {
  const router = useRouter();
  const name = useId();
  const [part, setPart] = useState(false);
  const [sum, setSum] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const owed = owedOn(invoices);
  const cents = part ? toCents(sum) ?? 0 : owed;

  async function save() {
    if (busy) return;
    setBusy(true); setProblem("");
    try {
      const response = await fetch("/api/invoices/pay", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: (cents / 100).toFixed(2), invoices: invoices.map((row) => ({ id: row.id, paid_cents: row.paid_cents })) }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setProblem(result.error || "The payment was not saved."); return; }
      setPart(false); setSum("");
      onSaved?.(owed - cents);
      router.refresh();
    } catch { setProblem("We could not tell if the payment was saved. Check your connection, then refresh the page."); }
    finally { setBusy(false); }
  }

  return (
    <form className="pay" onSubmit={(event) => { event.preventDefault(); if (cents && cents <= owed) void save(); }}>
      <fieldset className="pay-choice" disabled={busy}>
        <legend>How much did they pay?</legend>
        <label><input type="radio" name={name} checked={!part} onChange={() => { setPart(false); setProblem(""); }} /><span>All of it</span></label>
        <label><input type="radio" name={name} checked={part} onChange={() => { setPart(true); setProblem(""); }} /><span>Part of it</span></label>
      </fieldset>
      {part && (
        <div className="inv-field">
          <span>Amount they paid now</span>
          <MoneyInput aria-label="Amount they paid now" autoFocus disabled={busy} value={sum} onChange={setSum} />
          <span aria-live="polite">{cents > owed ? `That is more than the ${formatRand(owed)} they owe.` : `Still owed after this: ${formatRand(owed - cents)}`}</span>
        </div>
      )}
      {problem && <p role="alert" className="inv-problem">{problem}</p>}
      <button type="submit" className="inv-button" disabled={busy || !cents || cents > owed}>{busy ? "Saving..." : cents && cents <= owed ? `Save ${formatRand(cents)} paid` : "Save payment"}</button>
    </form>
  );
}
