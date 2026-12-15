import { NextRequest } from "next/server";
import { isUuid } from "@/lib/costing";
import { only } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Removes a recipe, unless a saved cake still uses it.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const { id } = await params;
  if (!isUuid(id)) return only({ error: "Recipe not found." }, 404);
  const sb = supabaseAdmin();
  const { data: cakes, error: readError } = await sb.from("cake_costs").select("name, parts");
  if (readError) return only({ error: "The recipe was not removed. Please try again." }, 503);
  const using = (cakes ?? []).filter((row: any) => (row.parts ?? []).some((part: any) => part.recipe_id === id)).map((row: any) => row.name);
  if (using.length) return only({ error: `It is used in ${using.slice(0, 3).join(", ")}${using.length > 3 ? " and more" : ""}. Take it out of those first.` }, 409);
  const { data, error } = await sb.from("recipes").delete().eq("id", id).select("id").maybeSingle();
  if (error) return only({ error: "The recipe was not removed. Please try again." }, 503);
  if (!data) return only({ error: "This recipe was already removed." }, 404);
  return only({ removed: true });
}
