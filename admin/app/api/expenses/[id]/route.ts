import { NextRequest } from "next/server";
import { isUuid } from "@/lib/costing";
import { RECEIPTS, only } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Removes an expense added by mistake, and its slip photo.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const { id } = await params;
  if (!isUuid(id)) return only({ error: "Expense not found." }, 404);
  const sb = supabaseAdmin();
  const { data, error } = await sb.from("expenses").delete().eq("id", id).select("receipt_path").maybeSingle();
  if (error) return only({ error: "The expense was not removed. Please try again." }, 503);
  if (!data) return only({ error: "This expense was already removed." }, 404);
  if (data.receipt_path) await sb.storage.from(RECEIPTS).remove([data.receipt_path]);
  return only({ removed: true });
}
