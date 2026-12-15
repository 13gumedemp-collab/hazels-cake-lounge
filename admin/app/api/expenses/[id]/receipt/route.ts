import { NextRequest, NextResponse } from "next/server";
import { isUuid } from "@/lib/costing";
import { RECEIPTS, only } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Opens a slip photo through a link that works for one minute.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const { id } = await params;
  if (!isUuid(id)) return only({ error: "Slip not found." }, 404);
  const sb = supabaseAdmin();
  const { data } = await sb.from("expenses").select("receipt_path").eq("id", id).maybeSingle();
  if (!data?.receipt_path) return only({ error: "There is no slip for this expense." }, 404);
  const { data: link, error } = await sb.storage.from(RECEIPTS).createSignedUrl(data.receipt_path, 60);
  if (error || !link?.signedUrl) return only({ error: "The slip could not be opened. Please try again." }, 503);
  return NextResponse.redirect(link.signedUrl, { status: 302, headers: { "Cache-Control": "private, no-store" } });
}
