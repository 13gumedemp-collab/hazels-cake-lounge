import { NextRequest, NextResponse } from "next/server";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to change invoices." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Invoice not found." }, { status: 404 });
  const { data, error } = await supabaseAdmin().from("invoices")
    .update({ status: "void", voided_at: new Date().toISOString() })
    .eq("id", id).eq("status", "issued").select("id").maybeSingle();
  if (error) return NextResponse.json({ error: "The invoice was not changed. Please try again." }, { status: 503 });
  if (!data) return NextResponse.json({ error: "This invoice is already void or no longer exists." }, { status: 409 });
  return NextResponse.json({ status: "void" });
}
