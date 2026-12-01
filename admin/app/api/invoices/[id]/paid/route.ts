import { NextRequest, NextResponse } from "next/server";
import { isDay, sastDay } from "@/lib/analytics";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Marks an invoice as paid in full, or takes that back. Nothing is emailed and
// the order is not changed.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to change invoices." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body.paid !== "boolean") return NextResponse.json({ error: "Please reload the page and try again." }, { status: 400 });
  const today = sastDay(new Date().toISOString());
  const on = body.on === undefined ? today : body.on;
  if (body.paid && (!isDay(on) || on > today || on < "2020-01-01")) return NextResponse.json({ error: "Choose the day it was paid. It cannot be in the future." }, { status: 400 });

  const sb = supabaseAdmin();
  const { data: row, error: readError } = await sb.from("invoices").select("status, total_cents, amount_paid_cents, paid_before_cents, paid_on").eq("id", id).maybeSingle();
  if (readError) return NextResponse.json({ error: "The invoice was not changed. Please try again." }, { status: 503 });
  if (!row) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  if (row.status !== "issued") return NextResponse.json({ error: "A void invoice cannot be changed." }, { status: 409 });
  const full = row.amount_paid_cents >= row.total_cents;
  if (body.paid === full) return NextResponse.json({ paid: full, amount_paid_cents: row.amount_paid_cents, paid_on: row.paid_on });

  const change = body.paid
    ? { amount_paid_cents: row.total_cents, paid_before_cents: row.amount_paid_cents, paid_on: on }
    : { amount_paid_cents: row.paid_before_cents ?? 0, paid_before_cents: null, paid_on: null };
  // Only if nothing changed in between, so two people cannot undo each other.
  const { data, error } = await sb.from("invoices").update(change)
    .eq("id", id).eq("status", "issued").eq("amount_paid_cents", row.amount_paid_cents).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "The invoice was not changed. Please try again." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Someone else has just changed this invoice. Refresh the page and look again." }, { status: 409 });
  return NextResponse.json({ paid: body.paid, amount_paid_cents: change.amount_paid_cents, paid_on: change.paid_on });
}
