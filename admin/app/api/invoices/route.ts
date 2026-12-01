import { NextRequest, NextResponse } from "next/server";
import { invoiceNumber, parseInvoice } from "@/lib/invoices";
import { UUID, hasAdminSession, readInvoiceContext } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to create invoices." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const requestId = body && typeof body.request_id === "string" ? body.request_id : "";
  if (!UUID.test(requestId)) return NextResponse.json({ error: "Please reload the page and try again." }, { status: 400 });

  const sb = supabaseAdmin();
  try {
    const { seller, vatRate } = await readInvoiceContext(sb);
    const parsed = parseInvoice(body, vatRate);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { value, totals } = parsed;
    // Save only what was shown in the preview. If the VAT, business or payment
    // details were changed meanwhile, the preview is shown again instead.
    const seen = body.preview && typeof body.preview === "object" ? body.preview : {};
    const sameSeller = (Object.keys(seller) as (keyof typeof seller)[]).every((key) => seen.seller?.[key] === seller[key]);
    if (seen.total_cents !== totals.total_cents || !sameSeller) {
      return NextResponse.json({ error: "The business, VAT or payment details changed while you were working. Check the invoice again, then save.", details_changed: true }, { status: 409 });
    }
    // A second try after a lost reply points to the invoice already made. Looking
    // first means the retry does not use up an invoice number.
    const already = async () => {
      const { data: existing, error: lookupError } = await sb.from("invoices").select("id, sequence").eq("request_id", requestId).maybeSingle();
      if (lookupError) throw new Error(lookupError.message);
      return existing ? NextResponse.json({ id: existing.id, number: invoiceNumber(existing.sequence), already_created: true }) : null;
    };
    const earlier = await already();
    if (earlier) return earlier;
    if (value.order_id) {
      const { data: order, error } = await sb.from("orders").select("id").eq("id", value.order_id).maybeSingle();
      if (error) throw new Error(error.message);
      if (!order) return NextResponse.json({ error: "That order no longer exists. Choose another, or start from scratch." }, { status: 400 });
    }
    const { data, error } = await sb.from("invoices").insert({
      ...value, request_id: requestId, seller, vat_rate: vatRate,
      subtotal_cents: totals.subtotal_cents, vat_cents: totals.vat_cents, total_cents: totals.total_cents,
      ...(totals.balance_cents === 0 ? { paid_on: value.issue_date } : {}),
    }).select("id, sequence").single();
    if (error?.code === "23505") {
      const raced = await already();
      if (raced) return raced;
    }
    if (error || !data) throw new Error(error?.message ?? "No invoice returned");
    return NextResponse.json({ id: data.id, number: invoiceNumber(data.sequence) }, { status: 201 });
  } catch (cause) {
    console.error("invoice create failed:", cause instanceof Error ? cause.message : "unknown");
    return NextResponse.json({ error: "The invoice was not saved. Please try again." }, { status: 503 });
  }
}
