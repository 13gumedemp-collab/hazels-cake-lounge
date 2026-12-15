import { NextRequest } from "next/server";
import { cakeBreakdown, isUuid, parseCakeCost } from "@/lib/costing";
import { only, readCosting, toCakeCost } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Saves a worked-out cake. The cost is worked out again here from today's prices.
export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const body = await req.json().catch(() => null);
  const sb = supabaseAdmin();
  const costing = await readCosting(sb).catch(() => null);
  if (!costing) return only({ error: "The cake was not saved. Please try again." }, 503);
  const parsed = parseCakeCost(body, new Set(costing.recipes.map((row) => row.id)), new Set(costing.ingredients.map((row) => row.id)));
  if ("error" in parsed) return only(parsed, 400);
  const sums = cakeBreakdown(parsed.value.parts, parsed.value.extra_minutes, costing.recipes, costing.ingredients, costing.settings);
  const row = { ...parsed.value, cost_cents: sums.costCents, suggested_cents: sums.suggestedCents, updated_at: new Date().toISOString() };
  const editing = isUuid(body?.id);
  const { data, error } = editing
    ? await sb.from("cake_costs").update(row).eq("id", body.id).select("*").single()
    : await sb.from("cake_costs").insert(row).select("*").single();
  if (error || !data) { console.error("cake cost:", error?.message); return only({ error: "The cake was not saved. Please try again." }, 503); }
  return only({ cake: toCakeCost(data) }, editing ? 200 : 201);
}
