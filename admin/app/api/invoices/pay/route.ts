import { NextRequest, NextResponse } from "next/server";
import { sastDay } from "@/lib/analytics";
import { nextPayment, sharePayment } from "@/lib/invoicePayments";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { formatRand, invoiceNumber, toCents } from "@/lib/invoices";
import { supabaseAdmin } from "@/lib/supabaseServer";

const CHANGED = "Something changed on these invoices. Refresh the page and look again.";

// One payment made today by one person: { amount, invoices: [{ id, paid_cents }] }, where
// paid_cents is what the page showed as paid. It pays the oldest invoice first. Sending
// the same payment twice is refused, because the amounts no longer match.
export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to save a payment." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const amount = toCents(body?.amount);
  if (!amount) return NextResponse.json({ error: "Enter how much they paid, for example 250." }, { status: 400 });
  const shown = new Map<string, number>();
  for (const row of Array.isArray(body?.invoices) ? body.invoices.slice(0, 100) : []) {
    if (typeof row?.id === "string" && UUID.test(row.id) && Number.isSafeInteger(row.paid_cents)) shown.set(row.id, row.paid_cents);
  }
  if (!shown.size) return NextResponse.json({ error: "Please refresh the page and try again." }, { status: 400 });

  const sb = supabaseAdmin();
  const { data, error } = await sb.from("invoices").select("id, sequence, status, total_cents, amount_paid_cents, paid_before_cents, paid_on").in("id", [...shown.keys()]).order("sequence");
  if (error) return NextResponse.json({ error: "The payment was not saved. Please try again." }, { status: 503 });
  const rows = data ?? [];
  if (rows.length !== shown.size || rows.some((row) => row.status !== "issued" || row.amount_paid_cents !== shown.get(row.id))) return NextResponse.json({ error: CHANGED }, { status: 409 });
  const parts = sharePayment(rows.map((row) => ({ id: row.id, number: invoiceNumber(row.sequence), total_cents: row.total_cents, paid_cents: row.amount_paid_cents })), amount);
  if (!parts) return NextResponse.json({ error: "That is more than they owe." }, { status: 400 });

  const today = sastDay(new Date().toISOString());
  let saved = 0;
  for (const part of parts) {
    const row = rows.find((entry) => entry.id === part.id)!;
    const { data: done, error: failed } = await sb.from("invoices").update(nextPayment(row, part.paid_cents, row.total_cents, today))
      .eq("id", row.id).eq("status", "issued").eq("amount_paid_cents", row.amount_paid_cents).select("id").maybeSingle();
    if (failed || !done) {
      const message = saved ? `Only ${formatRand(saved)} of it was saved. Refresh the page to see what is still owed.` : failed ? "The payment was not saved. Please try again." : CHANGED;
      return NextResponse.json({ error: message }, { status: failed ? 503 : 409 });
    }
    saved += part.paid_cents - row.amount_paid_cents;
  }
  return NextResponse.json({ saved_cents: saved });
}
