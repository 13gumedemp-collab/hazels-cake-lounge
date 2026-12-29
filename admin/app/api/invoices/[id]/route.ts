import { NextRequest, NextResponse } from "next/server";
import { sastDay } from "@/lib/analytics";
import { nextPayment } from "@/lib/invoicePayments";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { invoiceNumber, parseInvoice } from "@/lib/invoices";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Used by "Make a copy", so a mistake can be corrected without retyping it all.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to open invoices." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const { data, error } = await supabaseAdmin().from("invoices")
    .select("order_id, bill_to_name, bill_to_email, bill_to_phone, bill_to_address, items, discount_cents, amount_paid_cents, paid_before_cents, notes").eq("id", id).maybeSingle();
  if (error) return NextResponse.json({ error: "The invoice could not be opened. Please try again." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  // A copy starts with what had been paid when the invoice was made, not with a
  // payment that came in afterwards.
  const { paid_before_cents, ...invoice } = data;
  return NextResponse.json({ ...invoice, amount_paid_cents: paid_before_cents ?? invoice.amount_paid_cents }, { headers: { "Cache-Control": "private, no-store" } });
}

// Changes a saved invoice. It keeps its number, the business details and the VAT
// rate it was made with. Nothing is emailed.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to change invoices." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const body = await req.json().catch(() => null);
  const failed = () => NextResponse.json({ error: "The invoice was not changed. Please try again." }, { status: 503 });
  const sb = supabaseAdmin();
  const { data: row, error } = await sb.from("invoices").select("status, order_id, vat_rate, total_cents, amount_paid_cents, paid_before_cents, paid_on").eq("id", id).maybeSingle();
  if (error) return failed();
  if (!row) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  if (row.status !== "issued") return NextResponse.json({ error: "A void invoice cannot be changed." }, { status: 409 });
  const parsed = parseInvoice(body, Number(row.vat_rate) || 0);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const { value, totals } = parsed;
  const changedMeanwhile = () => NextResponse.json({ error: "This invoice was changed somewhere else while you were editing. Open it again to see the latest." }, { status: 409 });
  // Only on top of what was opened, so a payment added on another phone is never lost.
  if (body.opened?.total_cents !== row.total_cents || body.opened?.amount_paid_cents !== row.amount_paid_cents) return changedMeanwhile();
  if (value.order_id && value.order_id !== row.order_id) {
    const { data: order, error: orderError } = await sb.from("orders").select("id").eq("id", value.order_id).maybeSingle();
    if (orderError) return failed();
    if (!order) return NextResponse.json({ error: "That order no longer exists. Choose another, or start from scratch." }, { status: 400 });
  }
  const payment = nextPayment(row, value.amount_paid_cents, totals.total_cents, sastDay(new Date().toISOString()));
  const { data, error: saveError } = await sb.from("invoices").update({
    ...value, ...payment, subtotal_cents: totals.subtotal_cents, vat_cents: totals.vat_cents, total_cents: totals.total_cents,
  }).eq("id", id).eq("status", "issued").eq("total_cents", row.total_cents).eq("amount_paid_cents", row.amount_paid_cents).select("id").maybeSingle();
  if (saveError) { console.error("invoice change:", saveError.message); return failed(); }
  if (!data) return changedMeanwhile();
  return NextResponse.json({ id, paid_on: payment.paid_on }, { headers: { "Cache-Control": "private, no-store" } });
}

// Deletes an invoice made by mistake, so it no longer counts anywhere. The
// invoices after it move up one number, so the list has no gap.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to change invoices." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const { data, error } = await supabaseAdmin().rpc("delete_invoice", { p_id: id });
  if (error) {
    console.error("delete invoice:", error.message);
    return NextResponse.json({ error: "The invoice was not deleted. Please try again." }, { status: 503 });
  }
  if (!data) return NextResponse.json({ error: "This invoice was already deleted." }, { status: 404 });
  return NextResponse.json({ number: invoiceNumber(Number(data.number)), moved: Number(data.moved) }, { headers: { "Cache-Control": "private, no-store" } });
}
