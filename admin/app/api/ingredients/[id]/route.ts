import { NextRequest } from "next/server";
import { isUuid } from "@/lib/costing";
import { only } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Removes an ingredient, unless a recipe or a saved cake still uses it.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const { id } = await params;
  if (!isUuid(id)) return only({ error: "Ingredient not found." }, 404);
  const sb = supabaseAdmin();
  const [recipes, cakes] = await Promise.all([sb.from("recipes").select("name, items"), sb.from("cake_costs").select("name, parts")]);
  if (recipes.error || cakes.error) return only({ error: "The ingredient was not removed. Please try again." }, 503);
  const using = [
    ...(recipes.data ?? []).filter((row: any) => (row.items ?? []).some((item: any) => item.ingredient_id === id)).map((row: any) => row.name),
    ...(cakes.data ?? []).filter((row: any) => (row.parts ?? []).some((part: any) => part.ingredient_id === id)).map((row: any) => row.name),
  ];
  if (using.length) return only({ error: `It is used in ${using.slice(0, 3).join(", ")}${using.length > 3 ? " and more" : ""}. Take it out of those first.` }, 409);
  const { data, error } = await sb.from("ingredients").delete().eq("id", id).select("id").maybeSingle();
  if (error) return only({ error: "The ingredient was not removed. Please try again." }, 503);
  if (!data) return only({ error: "This ingredient was already removed." }, 404);
  return only({ removed: true });
}
