import { NextRequest, NextResponse } from "next/server";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { invoiceNumber } from "@/lib/invoices";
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
