import { NextRequest, NextResponse } from "next/server";
import { invoiceNumber } from "@/lib/invoices";
import { buildInvoicePdf } from "@/lib/invoicePdf";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to download invoices." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const { data, error } = await supabaseAdmin().from("invoices").select("*").eq("id", id).maybeSingle();
  if (error) return NextResponse.json({ error: "The invoice could not be opened. Please try again." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });

  // Built from the details saved on the day, so an old invoice never changes
  // when the phone number, VAT or payment details are edited later.
  const number = invoiceNumber(data.sequence);
  const bytes = await buildInvoicePdf({
    number, status: data.status, seller: data.seller, vat_rate: Number(data.vat_rate), items: data.items, notes: data.notes,
    bill_to_name: data.bill_to_name, bill_to_email: data.bill_to_email, bill_to_phone: data.bill_to_phone, bill_to_address: data.bill_to_address,
    issue_date: data.issue_date, due_date: data.due_date,
    totals: {
      subtotal_cents: data.subtotal_cents, discount_cents: data.discount_cents, vat_cents: data.vat_cents, total_cents: data.total_cents,
      amount_paid_cents: data.amount_paid_cents, balance_cents: data.total_cents - data.amount_paid_cents,
    },
  });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      // Phones open a PDF in a viewer even when it is asked to be saved. Sent as
      // a plain file with a .pdf name, it is saved instead.
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
