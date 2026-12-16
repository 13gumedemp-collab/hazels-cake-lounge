import { NextRequest, NextResponse } from "next/server";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { invoiceNumber } from "@/lib/invoices";
import { supabaseAdmin } from "@/lib/supabaseServer";

const only = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

// One saved invoice, as it was made, for the preview inside the Command Centre.
// The same details as the PDF: the business details saved on the day, the items,
// the amounts and what has been paid so far.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again to open invoices." }, 401);
  const { id } = await params;
  if (!UUID.test(id)) return only({ error: "Invoice not found." }, 404);
  const { data, error } = await supabaseAdmin().from("invoices").select("*").eq("id", id).maybeSingle();
  if (error) return only({ error: "The invoice could not be opened. Please try again." }, 503);
  if (!data) return only({ error: "Invoice not found." }, 404);
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const seller = data.seller && typeof data.seller === "object" ? data.seller : {};
  const total = Number(data.total_cents) || 0, paid = Number(data.amount_paid_cents) || 0;
  return only({
    number: invoiceNumber(data.sequence),
    status: data.status,
    seller: {
      business_name: text(seller.business_name), business_email: text(seller.business_email), business_phone: text(seller.business_phone),
      vat_number: text(seller.vat_number), payment_details: text(seller.payment_details),
    },
    vat_rate: Number(data.vat_rate) || 0,
    value: {
      order_id: data.order_id, bill_to_name: text(data.bill_to_name), bill_to_email: text(data.bill_to_email), bill_to_phone: text(data.bill_to_phone),
      bill_to_address: text(data.bill_to_address), issue_date: data.issue_date, due_date: data.due_date, items: Array.isArray(data.items) ? data.items : [],
      discount_cents: Number(data.discount_cents) || 0, amount_paid_cents: paid, notes: text(data.notes),
    },
    totals: {
      subtotal_cents: Number(data.subtotal_cents) || 0, discount_cents: Number(data.discount_cents) || 0, vat_cents: Number(data.vat_cents) || 0,
      total_cents: total, amount_paid_cents: paid, balance_cents: total - paid,
    },
  });
}
