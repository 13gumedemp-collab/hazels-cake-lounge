// Reading and saving expenses, ingredient prices, recipes and cake costs.
// Server only: everything goes through the service role.
import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { readSettings, type CakeCost, type CostingSettings, type Expense, type Ingredient, type Quote, type QuoteLine, type Recipe } from "@/lib/costing";

export const RECEIPTS = "expense-receipts";
export const only = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export const sastToday = () => new Date(Date.now() + 2 * 36e5).toISOString().slice(0, 10);

export const toIngredient = (row: any): Ingredient => ({
  id: row.id, name: row.name, unit: row.unit, pack_size: Number(row.pack_size), pack_price_cents: Number(row.pack_price_cents),
  previous_unit_cents: row.previous_unit_cents === null || row.previous_unit_cents === undefined ? null : Number(row.previous_unit_cents), price_changed_on: row.price_changed_on ?? null,
});
export const toRecipe = (row: any): Recipe => ({ id: row.id, name: row.name, items: Array.isArray(row.items) ? row.items.map((item: any) => ({ ingredient_id: item.ingredient_id, amount: Number(item.amount) })) : [], minutes: Number(row.minutes) || 0 });
export const toCakeCost = (row: any): CakeCost => ({
  id: row.id, name: row.name, parts: Array.isArray(row.parts) ? row.parts : [], extra_minutes: Number(row.extra_minutes) || 0, price_item: row.price_item ?? null, order_id: row.order_id ?? null,
  cost_cents: Number(row.cost_cents) || 0, suggested_cents: Number(row.suggested_cents) || 0, updated_at: row.updated_at,
});
/** A saved quote: its ingredient lines, boxes and decor, and hours of work. */
export const toQuote = (row: any): Quote => {
  const parts: any[] = Array.isArray(row.parts) ? row.parts : [];
  const lines: QuoteLine[] = parts.filter((part) => typeof part?.name === "string" && Number.isFinite(Number(part?.cost_cents))).map((part) => ({ ingredient_id: part.ingredient_id ?? null, name: part.name, cost_cents: Number(part.cost_cents) }));
  const extras = parts.find((part) => Number.isFinite(Number(part?.extras_cents)));
  return {
    id: row.id, name: row.name, order_id: row.order_id ?? null, lines, extras_cents: extras ? Number(extras.extras_cents) : 0, hours: (Number(row.extra_minutes) || 0) / 60,
    cost_cents: Number(row.cost_cents) || 0, suggested_cents: Number(row.suggested_cents) || 0, updated_at: row.updated_at,
  };
};
export const toExpense = (row: any): Expense => ({
  id: row.id, spent_on: typeof row.spent_on === "string" ? row.spent_on.slice(0, 10) : new Date(row.spent_on).toISOString().slice(0, 10), amount_cents: Number(row.amount_cents), category: row.category, note: row.note ?? "",
  ingredient_id: row.ingredient_id ?? null, packs: row.packs === null || row.packs === undefined ? null : Number(row.packs), order_id: row.order_id ?? null, receipt: Boolean(row.receipt_path),
});

export async function readCosting(sb: SupabaseClient) {
  const [ingredients, recipes, costs, settings] = await Promise.all([
    sb.from("ingredients").select("*").order("name"),
    sb.from("recipes").select("*").order("name"),
    sb.from("cake_costs").select("*").order("updated_at", { ascending: false }).limit(500),
    sb.from("app_settings").select("value").eq("key", "costing").maybeSingle(),
  ]);
  const error = ingredients.error || recipes.error || costs.error || settings.error;
  if (error) throw new Error(error.message);
  return {
    ingredients: (ingredients.data ?? []).map(toIngredient), recipes: (recipes.data ?? []).map(toRecipe), costs: (costs.data ?? []).map(toCakeCost),
    raw: costs.data ?? [],
    settings: readSettings(settings.data?.value) as CostingSettings,
  };
}

/** A new pack price for an ingredient. The old price per gram is kept, so a rise can be pointed out. */
export async function setPackPrice(sb: SupabaseClient, id: string, packPriceCents: number, on: string) {
  const { data: current, error } = await sb.from("ingredients").select("pack_price_cents, pack_size").eq("id", id).maybeSingle();
  if (error || !current) return;
  const before = Number(current.pack_price_cents) / Number(current.pack_size), after = packPriceCents / Number(current.pack_size);
  if (Math.abs(after - before) < 1e-6) return;
  await sb.from("ingredients").update({ pack_price_cents: packPriceCents, previous_unit_cents: before, price_changed_on: on, updated_at: new Date().toISOString() }).eq("id", id);
}
