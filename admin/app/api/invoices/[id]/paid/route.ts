import { NextRequest, NextResponse } from "next/server";
import { isDay, sastDay } from "@/lib/analytics";
import { nextPayment } from "@/lib/invoicePayments";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { toCents } from "@/lib/invoices";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Records what has been paid on an invoice so far: { amount, on } for any amount, or
// { paid } to mark it as paid in full or take that back. Nothing is emailed and the
// order is not changed.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to change invoices." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const body = await req.json().catch(() => null);
  const amount = body && body.amount !== undefined ? (body.amount === "" ? 0 : toCents(body.amount)) : undefined;
  if (amount === null) return NextResponse.json({ error: "Enter what they have paid as an amount, for example 250." }, { status: 400 });
  if (!body || (amount === undefined && typeof body.paid !== "boolean")) return NextResponse.json({ error: "Please reload the page and try again." }, { status: 400 });
  const today = sastDay(new Date().toISOString());
  const on = body.on === undefined ? today : body.on;
  if ((body.paid || amount) && (!isDay(on) || on > today || on < "2020-01-01")) return NextResponse.json({ error: "Choose the day it was paid. It cannot be in the future." }, { status: 400 });

  const sb = supabaseAdmin();
  const { data: row, error: readError } = await sb.from("invoices").select("status, total_cents, amount_paid_cents, paid_before_cents, paid_on").eq("id", id).maybeSingle();
  if (readError) return NextResponse.json({ error: "The invoice was not changed. Please try again." }, { status: 503 });
  if (!row) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  if (row.status !== "issued") return NextResponse.json({ error: "A void invoice cannot be changed." }, { status: 409 });
  if (amount !== undefined && amount > row.total_cents) return NextResponse.json({ error: "They cannot have paid more than the invoice total." }, { status: 400 });
  const full = row.amount_paid_cents >= row.total_cents;
  if (amount === undefined ? body.paid === full : amount === row.amount_paid_cents) return NextResponse.json({ paid: full, amount_paid_cents: row.amount_paid_cents, paid_on: row.paid_on });

  const change = amount !== undefined ? nextPayment(row, amount, row.total_cents, on)
    : body.paid
    ? { amount_paid_cents: row.total_cents, paid_before_cents: row.amount_paid_cents, paid_on: on }
    : { amount_paid_cents: row.paid_before_cents ?? 0, paid_before_cents: null, paid_on: null };
  // Only if nothing changed in between, so two people cannot undo each other.
  const { data, error } = await sb.from("invoices").update(change)
    .eq("id", id).eq("status", "issued").eq("amount_paid_cents", row.amount_paid_cents).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "The invoice was not changed. Please try again." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Someone else has just changed this invoice. Refresh the page and look again." }, { status: 409 });
  return NextResponse.json({ paid: change.amount_paid_cents >= row.total_cents, amount_paid_cents: change.amount_paid_cents, paid_on: change.paid_on });
}
