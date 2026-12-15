import { NextRequest } from "next/server";
import { isUuid, parseIngredient } from "@/lib/costing";
import { only, sastToday, toIngredient } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

const taken = (code?: string) => code === "23505";

// Adds an ingredient, or changes one. A new price keeps the old one, so a rise can be shown.
export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const body = await req.json().catch(() => null);
  const parsed = parseIngredient(body);
  if ("error" in parsed) return only(parsed, 400);
  const sb = supabaseAdmin(), now = new Date().toISOString();
  if (isUuid(body?.id)) {
    const { data: current } = await sb.from("ingredients").select("*").eq("id", body.id).maybeSingle();
    if (!current) return only({ error: "This ingredient was removed. Please refresh the page." }, 404);
    const before = Number(current.pack_price_cents) / Number(current.pack_size), after = parsed.value.pack_price_cents / parsed.value.pack_size;
    const sameUnit = current.unit === parsed.value.unit;
    const change = !sameUnit ? { previous_unit_cents: null, price_changed_on: null } : Math.abs(after - before) > 1e-6 ? { previous_unit_cents: before, price_changed_on: sastToday() } : {};
    const { data, error } = await sb.from("ingredients").update({ ...parsed.value, ...change, updated_at: now }).eq("id", body.id).select("*").single();
    if (error) return only({ error: taken(error.code) ? "You already have an ingredient with that name." : "The ingredient was not saved. Please try again." }, taken(error.code) ? 409 : 503);
    return only({ ingredient: toIngredient(data) });
  }
  const { data, error } = await sb.from("ingredients").insert(parsed.value).select("*").single();
  if (error) return only({ error: taken(error.code) ? "You already have an ingredient with that name." : "The ingredient was not saved. Please try again." }, taken(error.code) ? 409 : 503);
  return only({ ingredient: toIngredient(data) }, 201);
}
