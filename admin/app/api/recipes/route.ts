import { NextRequest } from "next/server";
import { isUuid, parseRecipe } from "@/lib/costing";
import { only, toRecipe } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Adds a recipe, or changes one.
export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const body = await req.json().catch(() => null);
  const sb = supabaseAdmin();
  const { data: known, error: readError } = await sb.from("ingredients").select("id");
  if (readError) return only({ error: "The recipe was not saved. Please try again." }, 503);
  const parsed = parseRecipe(body, new Set((known ?? []).map((row: any) => row.id)));
  if ("error" in parsed) return only(parsed, 400);
  const row = { ...parsed.value, updated_at: new Date().toISOString() };
  const editing = isUuid(body?.id);
  const { data, error } = editing
    ? await sb.from("recipes").update(row).eq("id", body.id).select("*").single()
    : await sb.from("recipes").insert(row).select("*").single();
  if (error) return only({ error: error.code === "23505" ? "You already have a recipe with that name." : "The recipe was not saved. Please try again." }, error.code === "23505" ? 409 : 503);
  return only({ recipe: toRecipe(data) }, editing ? 200 : 201);
}
