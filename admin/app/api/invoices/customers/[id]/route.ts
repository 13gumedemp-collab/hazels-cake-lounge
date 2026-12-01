import { NextRequest, NextResponse } from "next/server";
import { CUSTOMER_PREFIX } from "@/lib/invoiceCustomers";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Only removes the saved invoice contact. Website customers are never touched.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to remove customers." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Customer not found." }, { status: 404 });
  const { error } = await supabaseAdmin().from("app_settings").delete().eq("key", CUSTOMER_PREFIX + id.toLowerCase());
  return error
    ? NextResponse.json({ error: "The customer was not removed. Please try again." }, { status: 503 })
    : NextResponse.json({ message: "Customer removed." });
}
