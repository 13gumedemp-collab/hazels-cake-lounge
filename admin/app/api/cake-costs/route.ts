import { NextRequest } from "next/server";
import { parseQuote, quoteSums, readSettings } from "@/lib/costing";
import { only, sastToday, toIngredient, toQuote } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Saves the price worked out for a cake, before it is made, so it can go on the quote.
// Each ingredient's cost is remembered for next time: a new ingredient is added to the
// list, and a changed cost replaces the old one (the old one is kept to show the rise).
export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const body = await req.json().catch(() => null);
  const sb = supabaseAdmin();
  const [ingredientRows, settingsRow] = await Promise.all([
    sb.from("ingredients").select("*").limit(2000),
    sb.from("app_settings").select("value").eq("key", "costing").maybeSingle(),
  ]);
  if (ingredientRows.error || settingsRow.error) return only({ error: "The price was not saved. Please try again." }, 503);
  const known = (ingredientRows.data ?? []).map(toIngredient);
  const parsed = parseQuote(body, new Set(known.map((row) => row.id)));
  if ("error" in parsed) return only(parsed, 400);
  const { value } = parsed;
  const settings = readSettings(settingsRow.data?.value);
  const today = sastToday(), now = new Date().toISOString();

  // Remember each ingredient's cost for this kind of cake.
  const byName = new Map(known.map((row) => [row.name.toLowerCase(), row]));
  const byId = new Map(known.map((row) => [row.id, row]));
  const lines = [];
  for (const line of value.lines) {
    let row = (line.ingredient_id && byId.get(line.ingredient_id)) || byName.get(line.name.toLowerCase()) || null;
    if (!row) {
      const created = await sb.from("ingredients").insert({ name: line.name, unit: "each", pack_size: 1, pack_price_cents: line.cost_cents }).select("*").single();
      if (created.error) {
        // Added by someone else a moment ago: use theirs.
        const again = await sb.from("ingredients").select("*").ilike("name", line.name).limit(1).maybeSingle();
        if (again.error || !again.data) return only({ error: "The price was not saved. Please try again." }, 503);
        row = toIngredient(again.data);
      } else row = toIngredient(created.data);
      byName.set(row.name.toLowerCase(), row); byId.set(row.id, row);
    } else if (row.pack_price_cents !== line.cost_cents || row.pack_size !== 1) {
      const before = row.pack_price_cents / (row.pack_size || 1);
      const { error } = await sb.from("ingredients").update({ unit: "each", pack_size: 1, pack_price_cents: line.cost_cents, previous_unit_cents: before, price_changed_on: today, updated_at: now }).eq("id", row.id);
      if (error) return only({ error: "The price was not saved. Please try again." }, 503);
      row = { ...row, unit: "each", pack_size: 1, pack_price_cents: line.cost_cents, previous_unit_cents: before, price_changed_on: today };
      byId.set(row.id, row); byName.set(row.name.toLowerCase(), row);
    }
    lines.push({ ingredient_id: row.id, name: row.name, cost_cents: line.cost_cents });
  }

  const sums = quoteSums(lines, value.extras_cents, value.hours, settings);
  const record = {
    name: value.name, order_id: value.order_id, price_item: null, extra_minutes: Math.round(value.hours * 60),
    parts: [...lines, { extras_cents: value.extras_cents }], cost_cents: sums.costCents, suggested_cents: sums.suggestedCents, updated_at: now,
  };
  const saved = value.id
    ? await sb.from("cake_costs").update(record).eq("id", value.id).select("*").single()
    : await sb.from("cake_costs").insert(record).select("*").single();
  if (saved.error || !saved.data) { console.error("quote:", saved.error?.message); return only({ error: "The price was not saved. Please try again." }, 503); }
  return only({ quote: toQuote(saved.data), ingredients: [...byId.values()].sort((a, b) => a.name.localeCompare(b.name)) }, value.id ? 200 : 201);
}
