import { NextRequest } from "next/server";
import { isUuid } from "@/lib/costing";
import { only } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Removes a saved cake. Nothing else depends on it.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const { id } = await params;
  if (!isUuid(id)) return only({ error: "Cake not found." }, 404);
  const { data, error } = await supabaseAdmin().from("cake_costs").delete().eq("id", id).select("id").maybeSingle();
  if (error) return only({ error: "The cake was not removed. Please try again." }, 503);
  if (!data) return only({ error: "This cake was already removed." }, 404);
  return only({ removed: true });
}
