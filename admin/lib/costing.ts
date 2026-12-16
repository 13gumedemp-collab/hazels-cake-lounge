// What a cake costs to make: ingredient prices, recipes and Hazel's time.
// Plain functions, used on the page as she types and on the server when saving,
// so the two always agree. Money is in cents; amounts in grams, ml or single items.
import { PRICE_GROUPS } from "@/lib/priceGuide";

export type Unit = "g" | "ml" | "each";
export interface Ingredient { id: string; name: string; unit: Unit; pack_size: number; pack_price_cents: number; previous_unit_cents: number | null; price_changed_on: string | null }
export interface RecipeItem { ingredient_id: string; amount: number }
export interface Recipe { id: string; name: string; items: RecipeItem[]; minutes: number }
export type Part = { recipe_id: string; times: number } | { ingredient_id: string; amount: number };
export interface CakeCost { id: string; name: string; parts: Part[]; extra_minutes: number; price_item: string | null; order_id: string | null; cost_cents: number; suggested_cents: number; updated_at: string }
export interface CostingSettings { hourly_cents: number; overhead_percent: number; margin_percent: number }
export interface Expense { id: string; spent_on: string; amount_cents: number; category: Category; note: string; ingredient_id: string | null; packs: number | null; order_id: string | null; receipt: boolean }

// Starting points, shown on the page and easy to change.
export const DEFAULT_SETTINGS: CostingSettings = { hourly_cents: 8000, overhead_percent: 10, margin_percent: 40 };

export const CATEGORIES = [
  { value: "ingredients", label: "Ingredients" }, { value: "packaging", label: "Boxes and decor" }, { value: "decorations", label: "Decorations" },
  { value: "equipment", label: "Equipment" }, { value: "delivery", label: "Delivery" }, { value: "other", label: "Other" },
] as const;
export type Category = (typeof CATEGORIES)[number]["value"];
export const categoryLabel = (value: string) => CATEGORIES.find((entry) => entry.value === value)?.label ?? "Other";
/** The four kinds offered when adding a spend. Older kinds still show in lists and totals. */
export const SPEND_KINDS = CATEGORIES.filter((entry) => ["ingredients", "packaging", "delivery", "other"].includes(entry.value));

// How a pack is described to people, and what that is in the stored unit.
export const PACK_UNITS = [
  { value: "kg", label: "kg", unit: "g", factor: 1000 }, { value: "g", label: "g", unit: "g", factor: 1 },
  { value: "L", label: "litres", unit: "ml", factor: 1000 }, { value: "ml", label: "ml", unit: "ml", factor: 1 },
  { value: "each", label: "items", unit: "each", factor: 1 },
] as const;
export type PackUnit = (typeof PACK_UNITS)[number]["value"];

/** The nicest way to say a pack size: 1000 g is "1 kg", 500 ml is "500 ml". */
export function packWords(unit: Unit, size: number): { amount: string; unit: PackUnit } {
  const trim = (value: number) => String(+value.toFixed(2));
  if (unit === "g") return size >= 1000 ? { amount: trim(size / 1000), unit: "kg" } : { amount: trim(size), unit: "g" };
  if (unit === "ml") return size >= 1000 ? { amount: trim(size / 1000), unit: "L" } : { amount: trim(size), unit: "ml" };
  return { amount: trim(size), unit: "each" };
}
export const unitWord = (unit: Unit) => (unit === "each" ? "" : unit);
export function amountWords(unit: Unit, amount: number): string {
  const trim = (value: number) => String(+value.toFixed(2));
  if (unit === "each") return `${trim(amount)} ${amount === 1 ? "item" : "items"}`;
  if (amount >= 1000) return `${trim(amount / 1000)} ${unit === "g" ? "kg" : "L"}`;
  return `${trim(amount)} ${unit}`;
}

/** Cents for one gram, millilitre or item. */
export const unitCents = (ingredient: Pick<Ingredient, "pack_price_cents" | "pack_size">) => ingredient.pack_price_cents / ingredient.pack_size;

export function recipeCost(recipe: Recipe, ingredients: Map<string, Ingredient>) {
  let cents = 0; const missing: string[] = [];
  for (const item of recipe.items) {
    const ingredient = ingredients.get(item.ingredient_id);
    if (!ingredient) { missing.push("an ingredient that was removed"); continue; }
    cents += unitCents(ingredient) * item.amount;
  }
  return { cents, minutes: recipe.minutes, missing };
}

export interface Breakdown { ingredientsCents: number; minutes: number; timeCents: number; extrasCents: number; costCents: number; suggestedCents: number; missing: string[] }

/** Everything in a cake, Hazel's time, a share for gas and electricity, and a price with her profit, rounded up to R10. */
export function cakeBreakdown(parts: Part[], extraMinutes: number, recipes: Recipe[], ingredients: Ingredient[], settings: CostingSettings): Breakdown {
  const byIngredient = new Map(ingredients.map((entry) => [entry.id, entry]));
  const byRecipe = new Map(recipes.map((entry) => [entry.id, entry]));
  let ingredientsCents = 0, minutes = Math.max(0, extraMinutes || 0); const missing: string[] = [];
  for (const part of parts) {
    if ("recipe_id" in part) {
      const recipe = byRecipe.get(part.recipe_id);
      if (!recipe) { missing.push("a recipe that was removed"); continue; }
      const cost = recipeCost(recipe, byIngredient);
      ingredientsCents += cost.cents * part.times; minutes += cost.minutes * part.times; missing.push(...cost.missing);
    } else {
      const ingredient = byIngredient.get(part.ingredient_id);
      if (!ingredient) { missing.push("an ingredient that was removed"); continue; }
      ingredientsCents += unitCents(ingredient) * part.amount;
    }
  }
  const timeCents = (minutes / 60) * settings.hourly_cents;
  const extrasCents = (ingredientsCents + timeCents) * (settings.overhead_percent / 100);
  const costCents = Math.round(ingredientsCents + timeCents + extrasCents);
  const suggestedCents = costCents ? Math.ceil((costCents * (1 + settings.margin_percent / 100)) / 1000) * 1000 : 0;
  return { ingredientsCents: Math.round(ingredientsCents), minutes, timeCents: Math.round(timeCents), extrasCents: Math.round(extrasCents), costCents, suggestedCents, missing: [...new Set(missing)] };
}

// The Price Guide, as choices and as cents.
export const PRICE_ITEMS = PRICE_GROUPS.flatMap((group) => group.items.map((entry) => ({ key: `${entry.item}|${entry.size}`, label: `${entry.item}, ${entry.size}`, cents: Math.round(Number(entry.price.replace(/[^0-9.]/g, "")) * 100) })));
export const priceListCents = (key: string | null) => PRICE_ITEMS.find((entry) => entry.key === key)?.cents ?? null;

/** Ingredients that went up by 5% or more in the last 45 days, and the recipes they are in. */
export function priceRises(ingredients: Ingredient[], recipes: Recipe[], today: string, days = 45) {
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - days * 864e5).toISOString().slice(0, 10);
  return ingredients.flatMap((ingredient) => {
    if (!ingredient.previous_unit_cents || !ingredient.price_changed_on || ingredient.price_changed_on < since) return [];
    const percent = ((unitCents(ingredient) - ingredient.previous_unit_cents) / ingredient.previous_unit_cents) * 100;
    if (percent < 5) return [];
    return [{ ingredient, percent: Math.round(percent), recipes: recipes.filter((recipe) => recipe.items.some((item) => item.ingredient_id === ingredient.id)).map((recipe) => recipe.name) }];
  }).sort((a, b) => b.percent - a.percent);
}

// ---- Checks for what the page sends. Each returns a plain message on a problem.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text = (value: unknown, max: number) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "");
const number = (value: unknown) => (typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN);
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
export function isDay(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
}
/** "12.50" or 12.5 to 1250 cents, or null. */
export function cents(value: unknown): number | null {
  const amount = number(value);
  return Number.isFinite(amount) && amount >= 0 && amount <= 1_000_000 ? Math.round(amount * 100) : null;
}

export function parseIngredient(raw: any): { error: string } | { value: Omit<Ingredient, "id" | "previous_unit_cents" | "price_changed_on"> } {
  const name = text(raw?.name, 80);
  if (!name) return { error: "Give the ingredient a name." };
  const pack = PACK_UNITS.find((entry) => entry.value === raw?.pack_unit);
  const size = number(raw?.pack_amount);
  if (!pack || !Number.isFinite(size) || size <= 0 || size * pack.factor > 1_000_000) return { error: "Say how big the pack is, for example 1 kg or 12 items." };
  const price = cents(raw?.pack_price);
  if (price === null) return { error: "Say what the pack costs." };
  return { value: { name, unit: pack.unit, pack_size: +(size * pack.factor).toFixed(2), pack_price_cents: price } };
}

export function parseRecipe(raw: any, known: Set<string>): { error: string } | { value: Omit<Recipe, "id"> } {
  const name = text(raw?.name, 100);
  if (!name) return { error: "Give the recipe a name." };
  const rows = Array.isArray(raw?.items) ? raw.items : [];
  const items: RecipeItem[] = [];
  for (const row of rows.slice(0, 60)) {
    const amount = number(row?.amount);
    if (!isUuid(row?.ingredient_id) || !known.has(row.ingredient_id)) return { error: "Choose each ingredient from your list." };
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return { error: "Say how much of each ingredient goes in." };
    items.push({ ingredient_id: row.ingredient_id, amount: +amount.toFixed(2) });
  }
  if (!items.length) return { error: "Add at least one ingredient." };
  const minutes = Math.round(number(raw?.minutes) || 0);
  if (minutes < 0 || minutes > 6000) return { error: "Say how many minutes it takes, or leave it at 0." };
  return { value: { name, items, minutes } };
}

export function parseCakeCost(raw: any, recipes: Set<string>, ingredients: Set<string>): { error: string } | { value: Pick<CakeCost, "name" | "parts" | "extra_minutes" | "price_item" | "order_id"> } {
  const name = text(raw?.name, 100);
  if (!name) return { error: "Give this cake a name, for example \"Two-tier chocolate, 20 cm\"." };
  const parts: Part[] = [];
  for (const row of (Array.isArray(raw?.parts) ? raw.parts : []).slice(0, 40)) {
    if (isUuid(row?.recipe_id) && recipes.has(row.recipe_id)) {
      const times = number(row.times);
      if (!Number.isFinite(times) || times <= 0 || times > 100) return { error: "Say how many of each recipe goes in." };
      parts.push({ recipe_id: row.recipe_id, times: +times.toFixed(2) });
    } else if (isUuid(row?.ingredient_id) && ingredients.has(row.ingredient_id)) {
      const amount = number(row.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return { error: "Say how much of each extra goes in." };
      parts.push({ ingredient_id: row.ingredient_id, amount: +amount.toFixed(2) });
    } else return { error: "Choose each part from your recipes and ingredients." };
  }
  if (!parts.length) return { error: "Add at least one recipe or ingredient." };
  const extra = Math.round(number(raw?.extra_minutes) || 0);
  if (extra < 0 || extra > 6000) return { error: "Say how many extra minutes, or leave it at 0." };
  const price_item = typeof raw?.price_item === "string" && PRICE_ITEMS.some((entry) => entry.key === raw.price_item) ? raw.price_item : null;
  const order_id = isUuid(raw?.order_id) ? raw.order_id : null;
  return { value: { name, parts, extra_minutes: extra, price_item, order_id } };
}

export function parseSettings(raw: any): { error: string } | { value: CostingSettings } {
  const hourly = cents(raw?.hourly);
  const overhead = number(raw?.overhead_percent), margin = number(raw?.margin_percent);
  if (hourly === null) return { error: "Say what an hour of your time is worth." };
  if (!Number.isFinite(overhead) || overhead < 0 || overhead > 100) return { error: "Gas and electricity should be between 0% and 100%." };
  if (!Number.isFinite(margin) || margin < 0 || margin > 500) return { error: "Profit should be between 0% and 500%." };
  return { value: { hourly_cents: hourly, overhead_percent: Math.round(overhead), margin_percent: Math.round(margin) } };
}
export function readSettings(value: unknown): CostingSettings {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const ok = (key: keyof CostingSettings, max: number) => (typeof raw[key] === "number" && (raw[key] as number) >= 0 && (raw[key] as number) <= max ? (raw[key] as number) : DEFAULT_SETTINGS[key]);
  return { hourly_cents: ok("hourly_cents", 100_000_000), overhead_percent: ok("overhead_percent", 100), margin_percent: ok("margin_percent", 500) };
}

export function parseExpense(form: { get: (key: string) => unknown }, today: string): { error: string } | { value: Omit<Expense, "id" | "receipt"> } {
  const amount = cents(form.get("amount"));
  if (!amount) return { error: "Say how much you spent." };
  const category = String(form.get("category") ?? "");
  if (!CATEGORIES.some((entry) => entry.value === category)) return { error: "Choose what it was for." };
  const spent_on = String(form.get("spent_on") ?? "");
  if (!isDay(spent_on) || spent_on > today) return { error: "Choose the day you spent it, today or earlier." };
  const ingredient = form.get("ingredient_id"), order = form.get("order_id");
  const packsRaw = number(form.get("packs"));
  const ingredient_id = category === "ingredients" && isUuid(ingredient) ? ingredient : null;
  const packs = ingredient_id && Number.isFinite(packsRaw) && packsRaw > 0 && packsRaw <= 10000 ? +packsRaw.toFixed(2) : null;
  if (ingredient_id && !packs) return { error: "Say how many packs you bought, so the price can be kept up to date." };
  return { value: { spent_on, amount_cents: amount, category: category as Category, note: text(form.get("note"), 200), ingredient_id, packs, order_id: isUuid(order) ? order : null } };
}


// ---- Pricing a cake for a quote, before it is made.
// Ingredients are remembered by what they cost last time (prices change, so each
// one can be changed), plus boxes and decor, plus hours of work.
export interface QuoteLine { ingredient_id: string | null; name: string; cost_cents: number }
export interface Quote {
  id: string; name: string; order_id: string | null; lines: QuoteLine[]; extras_cents: number; hours: number;
  cost_cents: number; suggested_cents: number; updated_at: string;
}
export function quoteSums(lines: { cost_cents: number }[], extrasCents: number, hours: number, settings: CostingSettings) {
  const ingredientsCents = lines.reduce((sum, line) => sum + (line.cost_cents || 0), 0);
  const timeCents = Math.round((hours || 0) * settings.hourly_cents);
  const costCents = ingredientsCents + (extrasCents || 0) + timeCents;
  // The price to quote: cost plus the profit Hazel wants, rounded up to the next R10.
  const suggestedCents = costCents ? Math.ceil((costCents * (1 + settings.margin_percent / 100)) / 1000) * 1000 : 0;
  return { ingredientsCents, extrasCents: extrasCents || 0, timeCents, costCents, suggestedCents };
}
export function parseQuote(raw: any, knownIngredients: Set<string>): { error: string } | { value: { id: string | null; name: string; order_id: string | null; lines: QuoteLine[]; extras_cents: number; hours: number } } {
  const name = text(raw?.name, 100);
  if (!name) return { error: "Say what cake it is, for example Chocolate cake, 8 inch." };
  const rows = Array.isArray(raw?.lines) ? raw.lines : [];
  if (rows.length > 30) return { error: "Use 30 ingredients or fewer." };
  const lines: QuoteLine[] = [];
  for (const row of rows) {
    const lineName = text(row?.name, 80);
    const cost = cents(row?.cost);
    if (!lineName && cost === null) continue;
    if (!lineName) return { error: "Give each ingredient a name." };
    if (cost === null) return { error: `Say what the ${lineName} costs for this cake.` };
    const id = isUuid(row?.ingredient_id) && knownIngredients.has(row.ingredient_id) ? row.ingredient_id : null;
    lines.push({ ingredient_id: id, name: lineName, cost_cents: cost });
  }
  const extras = raw?.extras === "" || raw?.extras === undefined || raw?.extras === null ? 0 : cents(raw.extras);
  if (extras === null) return { error: "Check the amount for boxes and decor." };
  const hours = raw?.hours === "" || raw?.hours === undefined || raw?.hours === null ? 0 : number(raw.hours);
  if (!Number.isFinite(hours) || hours < 0 || hours > 100) return { error: "Hours of work should be between 0 and 100." };
  if (!lines.length && !extras && !hours) return { error: "Add an ingredient, boxes and decor, or hours of work." };
  const orderId = isUuid(raw?.order_id) ? raw.order_id : null;
  return { value: { id: isUuid(raw?.id) ? raw.id : null, name, order_id: orderId, lines, extras_cents: extras, hours: Math.round(hours * 100) / 100 } };
}
