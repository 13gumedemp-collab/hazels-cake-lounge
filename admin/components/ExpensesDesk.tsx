"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BrandDate from "@/components/BrandDate";
import BrandSelect, { type BrandOption } from "@/components/BrandSelect";
import { MoneyInput } from "@/components/InvoiceFields";
import {
  CATEGORIES, PACK_UNITS, PRICE_ITEMS, amountWords, cakeBreakdown, categoryLabel, packWords, priceListCents, priceRises, recipeCost, unitCents,
  type CakeCost, type Category, type CostingSettings, type Expense, type Ingredient, type PackUnit, type Part, type Recipe,
} from "@/lib/costing";
import { formatRand } from "@/lib/invoices";

export interface OrderLite { id: string; status: string; created: string; date: string; name: string; what: string; price_cents: number | null; paid_cents: number }
export interface MoneyIn { day: string; cents: number }
type Tab = "spending" | "cost" | "profit" | "prices";
const TABS: { value: Tab; label: string }[] = [{ value: "spending", label: "Spending" }, { value: "cost", label: "Cake cost" }, { value: "profit", label: "Profit" }, { value: "prices", label: "Ingredients" }];
// One plain sentence under the tabs, so it is always clear what each one is for.
const LEADS: Record<Tab, string> = {
  spending: "Money you spent on the business. Add each slip here.",
  cost: "Work out what any cake costs you to make, and what to charge for it.",
  profit: "What you kept from each order after costs.",
  prices: "What you pay for each ingredient, and your recipes. Cake cost uses these.",
};

const rand = (cents: number) => formatRand(Math.round(cents));
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
const prettyDay = (value: string) => { const [y, m, d] = value.split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
const cleanNumber = (value: string) => value.replace(",", ".").replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 9);
const minutesWords = (minutes: number) => (minutes >= 60 ? `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${Math.round(minutes % 60)} min` : ""}` : `${Math.round(minutes)} min`);

async function send(url: string, init: RequestInit): Promise<{ ok: boolean; data: any }> {
  try {
    const response = await fetch(url, init);
    return { ok: response.ok, data: await response.json().catch(() => ({})) };
  } catch { return { ok: false, data: { error: "Check your connection and try again." } }; }
}
const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

// Phone photos are made smaller before they are sent, so slips save quickly.
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    return blob ? new File([blob], "slip.jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

function download(name: string, rows: (string | number)[][]) {
  const line = (cells: (string | number)[]) => cells.map((cell) => (/[",\n]/.test(String(cell)) ? `"${String(cell).replace(/"/g, '""')}"` : cell)).join(",");
  const url = URL.createObjectURL(new Blob([`﻿${rows.map(line).join("\r\n")}`], { type: "application/octet-stream" }));
  const link = document.createElement("a"); link.href = url; link.download = name;
  document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export default function ExpensesDesk(props: { expenses: Expense[]; ingredients: Ingredient[]; recipes: Recipe[]; cakes: CakeCost[]; settings: CostingSettings; orders: OrderLite[]; income: MoneyIn[]; today: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("spending");
  const [expenses, setExpenses] = useState(props.expenses);
  const [ingredients, setIngredients] = useState(props.ingredients);
  const [recipes, setRecipes] = useState(props.recipes);
  const [cakes, setCakes] = useState(props.cakes);
  const [settings, setSettings] = useState(props.settings);
  const [openCake, setOpenCake] = useState<{ cake: CakeCost | null; order?: string; key: number }>({ cake: null, key: 0 });
  // Fresh from the server after a save elsewhere on the page.
  useEffect(() => setExpenses(props.expenses), [props.expenses]);
  useEffect(() => setIngredients(props.ingredients), [props.ingredients]);
  useEffect(() => setRecipes(props.recipes), [props.recipes]);
  useEffect(() => setCakes(props.cakes), [props.cakes]);
  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get("tab");
    if (TABS.some((entry) => entry.value === wanted)) setTab(wanted as Tab);
  }, []);
  const go = (next: Tab) => {
    setTab(next);
    const query = new URLSearchParams(window.location.search); if (next === "spending") query.delete("tab"); else query.set("tab", next);
    window.history.replaceState(null, "", `${window.location.pathname}${query.toString() ? `?${query}` : ""}`);
    window.scrollTo({ top: 0 });
  };
  const rises = useMemo(() => priceRises(ingredients, recipes, props.today), [ingredients, recipes, props.today]);
  const shared = { ingredients, recipes, cakes, settings, orders: props.orders, today: props.today, refresh: () => router.refresh() };

  return (
    <div className="ex">
      <div role="tablist" aria-label="Expenses" className="inv-tabs ex-tabs">
        {TABS.map((entry) => <button key={entry.value} type="button" role="tab" id={`ex-tab-${entry.value}`} aria-selected={tab === entry.value} aria-controls="ex-panel" onClick={() => go(entry.value)}>{entry.label}</button>)}
      </div>
      <p className="ex-lead">{LEADS[tab]}</p>
      <div id="ex-panel" role="tabpanel" aria-labelledby={`ex-tab-${tab}`} className="ex-panel">
        {rises.length > 0 && (tab === "spending" || tab === "prices") && (
          <section className="ex-alert" aria-label="Prices that went up">
            {rises.slice(0, 4).map((rise) => (
              <p key={rise.ingredient.id}><strong>{rise.ingredient.name} went up {rise.percent}%</strong>{rise.recipes.length ? `. It is in ${rise.recipes.slice(0, 3).join(", ")}${rise.recipes.length > 3 ? " and more" : ""}, so check those prices.` : "."}</p>
            ))}
          </section>
        )}
        {tab === "spending" && <Spending {...shared} expenses={expenses} setExpenses={setExpenses} income={props.income} />}
        {tab === "cost" && <CakeCostTab {...shared} key={openCake.key} start={openCake.cake} startOrder={openCake.order} setCakes={setCakes} setSettings={setSettings} goPrices={() => go("prices")} />}
        {tab === "profit" && <Profit {...shared} expenses={expenses} work={(order) => { setOpenCake({ cake: null, order, key: Date.now() }); go("cost"); }} />}
        {tab === "prices" && <Prices {...shared} setIngredients={setIngredients} setRecipes={setRecipes} />}
      </div>
    </div>
  );
}

interface Shared { ingredients: Ingredient[]; recipes: Recipe[]; cakes: CakeCost[]; settings: CostingSettings; orders: OrderLite[]; today: string; refresh: () => void }
const orderOptions = (orders: OrderLite[]): BrandOption[] => [{ value: "", label: "Not for an order" }, ...orders.filter((row) => row.status !== "cancelled").slice(0, 150).map((row) => ({ value: row.id, label: row.name, hint: [row.what, row.date && prettyDay(row.date)].filter(Boolean).join(" · ") }))];

// ---------------------------------------------------------------- Spending
function Spending({ expenses, setExpenses, ingredients, orders, today, income, refresh }: Shared & { expenses: Expense[]; setExpenses: (fn: (rows: Expense[]) => Expense[]) => void; income: MoneyIn[] }) {
  const blank = { amount: "", category: "" as Category | "", spent_on: today, note: "", ingredient_id: "", packs: "1", order_id: "" };
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);
  const [slip, setSlip] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [removing, setRemoving] = useState("");
  const [shown, setShown] = useState(60);
  const fileInput = useRef<HTMLInputElement>(null);
  const month = today.slice(0, 7), lastMonth = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const spentIn = (key: string) => expenses.filter((row) => row.spent_on.startsWith(key)).reduce((sum, row) => sum + row.amount_cents, 0);
  const byId = new Map(ingredients.map((row) => [row.id, row])), orderById = new Map(orders.map((row) => [row.id, row]));
  const set = (key: keyof typeof blank, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function save() {
    if (busy) return;
    setBusy("save"); setNote(null);
    const data = new FormData();
    for (const [key, value] of Object.entries(form)) if (value) data.set(key, value);
    if (form.category !== "ingredients" || !form.ingredient_id) { data.delete("ingredient_id"); data.delete("packs"); }
    if (slip) data.set("receipt", await shrink(slip));
    const result = await send("/api/expenses", { method: "POST", body: data });
    setBusy("");
    if (!result.ok) { setNote({ text: result.data.error || "The expense was not saved. Please try again.", bad: true }); return; }
    setExpenses((rows) => [result.data.expense, ...rows].sort((a, b) => b.spent_on.localeCompare(a.spent_on)));
    setForm(blank); setSlip(null); setAdding(false);
    setNote({ text: `${rand(result.data.expense.amount_cents)} saved.${form.ingredient_id ? " The ingredient price is up to date." : ""}` });
    refresh();
  }
  async function remove(row: Expense) {
    setBusy(row.id);
    const result = await send(`/api/expenses/${row.id}`, { method: "DELETE" });
    setBusy(""); setRemoving("");
    if (!result.ok && result.data.error !== "This expense was already removed.") { setNote({ text: result.data.error || "The expense was not removed.", bad: true }); return; }
    setExpenses((rows) => rows.filter((entry) => entry.id !== row.id)); setNote({ text: "Expense removed." }); refresh();
  }
  function monthly() {
    const keys = new Set([...expenses.map((row) => row.spent_on.slice(0, 7)), ...income.map((row) => row.day.slice(0, 7)), month]);
    const months = [...keys].filter((key) => key <= month).sort().slice(-24);
    const sum = (rows: { cents: number }[]) => rows.reduce((total, row) => total + row.cents, 0) / 100;
    download(`hazels-monthly-summary-${month}.csv`, [
      ["Month", "Money in (R)", "Spent (R)", "Profit (R)", ...CATEGORIES.map((entry) => `${entry.label} (R)`)],
      ...months.map((key) => {
        const spent = expenses.filter((row) => row.spent_on.startsWith(key));
        const inn = sum(income.filter((row) => row.day.startsWith(key))), out = spent.reduce((total, row) => total + row.amount_cents, 0) / 100;
        return [monthName(key), inn.toFixed(2), out.toFixed(2), (inn - out).toFixed(2), ...CATEGORIES.map((entry) => (spent.filter((row) => row.category === entry.value).reduce((total, row) => total + row.amount_cents, 0) / 100).toFixed(2))];
      }),
    ]);
  }
  function everything() {
    download(`hazels-expenses-${today}.csv`, [
      ["Date", "What for", "Ingredient", "Packs", "Note", "Order", "Amount (R)", "Slip"],
      ...expenses.map((row) => [row.spent_on, categoryLabel(row.category), row.ingredient_id ? byId.get(row.ingredient_id)?.name ?? "" : "", row.packs ?? "", row.note, row.order_id ? orderById.get(row.order_id)?.name ?? "" : "", (row.amount_cents / 100).toFixed(2), row.receipt ? "Yes" : "No"]),
    ]);
  }

  const groups: [string, Expense[]][] = [];
  for (const row of expenses.slice(0, shown)) {
    const key = row.spent_on.slice(0, 7);
    if (groups.at(-1)?.[0] !== key) groups.push([key, []]);
    groups.at(-1)![1].push(row);
  }
  return (
    <>
      <section className="surface-card ex-total">
        <div><p>Spent this month</p><strong>{rand(spentIn(month))}</strong><small>{rand(spentIn(lastMonth))} last month</small></div>
        {!adding && <button type="button" className="inv-button" onClick={() => { setAdding(true); setNote(null); }}>Add an expense</button>}
      </section>
      {note && <p role="status" className={note.bad ? "inv-problem" : "inv-note"}>{note.text}</p>}
      {adding && (
        <form className="surface-card inv-card ex-form" aria-label="Add an expense" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <h3>Add an expense</h3>
          <div className="inv-field"><span>How much?</span><MoneyInput aria-label="How much" value={form.amount} onChange={(value) => set("amount", value)} /></div>
          <fieldset className="ex-chips"><legend>What was it for?</legend>
            {CATEGORIES.map((entry) => (
              <label key={entry.value} className={form.category === entry.value ? "is-on" : ""}><input type="radio" name="category" value={entry.value} checked={form.category === entry.value} onChange={() => set("category", entry.value)} />{entry.label}</label>
            ))}
          </fieldset>
          {form.category === "ingredients" && ingredients.length > 0 && (
            <div className="inv-grid inv-grid--two">
              <div className="inv-field"><span>Which ingredient? (optional)</span><BrandSelect label="Which ingredient" searchable={ingredients.length > 6} value={form.ingredient_id} onChange={(value) => set("ingredient_id", value)} options={[{ value: "", label: "Several, or not on my list" }, ...ingredients.map((row) => ({ value: row.id, label: row.name, hint: `${packWords(row.unit, row.pack_size).amount} ${packWords(row.unit, row.pack_size).unit} for ${rand(row.pack_price_cents)}` }))]} /></div>
              {form.ingredient_id && <label className="inv-field"><span>How many packs?</span><input inputMode="decimal" value={form.packs} onChange={(event) => set("packs", cleanNumber(event.target.value))} /></label>}
            </div>
          )}
          {form.category === "ingredients" && form.ingredient_id && <p className="inv-hint">Saving this also updates its price under Ingredients.</p>}
          <div className="inv-grid inv-grid--two">
            <div className="inv-field"><span>Day</span><BrandDate label="Day" value={form.spent_on} max={today} onChange={(value) => set("spent_on", value)} /></div>
            <div className="inv-field"><span>For an order? (optional)</span><BrandSelect label="For an order" searchable={orders.length > 6} value={form.order_id} onChange={(value) => set("order_id", value)} options={orderOptions(orders)} /></div>
          </div>
          <label className="inv-field"><span>Note (optional)</span><input value={form.note} maxLength={200} placeholder="For example, Makro" onChange={(event) => set("note", event.target.value)} /></label>
          <div className="ex-slip">
            <input ref={fileInput} type="file" accept="image/*,application/pdf" hidden onChange={(event) => setSlip(event.target.files?.[0] ?? null)} />
            {slip ? <p>Slip added: {slip.name} <button type="button" className="inv-link" onClick={() => { setSlip(null); if (fileInput.current) fileInput.current.value = ""; }}>Remove</button></p>
              : <button type="button" className="inv-button inv-button--quiet" onClick={() => fileInput.current?.click()}>Add a photo of the slip</button>}
          </div>
          <div className="inv-actions">
            <button type="submit" className="inv-button" disabled={busy === "save"}>{busy === "save" ? "Saving..." : "Save"}</button>
            <button type="button" className="inv-button inv-button--quiet" onClick={() => { setAdding(false); setForm(blank); setSlip(null); setNote(null); }}>Cancel</button>
          </div>
        </form>
      )}
      {expenses.length === 0 ? <p className="inv-hint ex-empty">Nothing yet. Add what you spend on ingredients, boxes and the rest, and it adds up here.</p> : groups.map(([key, rows]) => (
        <section key={key} className="ex-month" aria-label={monthName(key)}>
          <h3><span>{monthName(key)}</span><span>{rand(rows.reduce((sum, row) => sum + row.amount_cents, 0))}</span></h3>
          <ul className="ex-rows">
            {rows.map((row) => (
              <li key={row.id} className="surface-card ex-row">
                <div className="ex-row__main">
                  <p><strong>{categoryLabel(row.category)}</strong>{row.ingredient_id && byId.get(row.ingredient_id) ? ` · ${byId.get(row.ingredient_id)!.name}${row.packs ? `, ${+row.packs} ${row.packs === 1 ? "pack" : "packs"}` : ""}` : ""}</p>
                  <p className="inv-hint">{[prettyDay(row.spent_on), row.note, row.order_id && orderById.get(row.order_id)?.name].filter(Boolean).join(" · ")}</p>
                </div>
                <strong className="ex-row__amount">{rand(row.amount_cents)}</strong>
                <div className="ex-row__acts">
                  {row.receipt && <a className="inv-link" href={`/api/expenses/${row.id}/receipt`} target="_blank" rel="noopener">Slip</a>}
                  <button type="button" className="inv-link" onClick={() => setRemoving(removing === row.id ? "" : row.id)}>Remove</button>
                </div>
                {removing === row.id && (
                  <div className="inv-confirm ex-confirm" role="group" aria-label="Remove this expense?">
                    <p>Remove this {rand(row.amount_cents)} expense{row.receipt ? " and its slip" : ""}? This cannot be undone.</p>
                    <div className="inv-actions"><button type="button" className="inv-button" disabled={busy === row.id} onClick={() => remove(row)}>Yes, remove it</button><button type="button" className="inv-button inv-button--quiet" onClick={() => setRemoving("")}>Keep it</button></div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {expenses.length > shown && <button type="button" className="inv-button inv-button--quiet ex-more" onClick={() => setShown(shown + 60)}>Show more</button>}
      <div className="ex-downloads">
        <button type="button" className="inv-button inv-button--quiet" onClick={monthly}>Download monthly summary</button>
        {expenses.length > 0 && <button type="button" className="inv-button inv-button--quiet" onClick={everything}>Download all expenses</button>}
        <p className="inv-hint">Opens in Excel or Google Sheets.</p>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- Cake cost
type Row = { key: number; pick: string; amount: string };
const toRows = (parts: Part[]): Row[] => parts.map((part, index) => ("recipe_id" in part ? { key: index + 1, pick: `r:${part.recipe_id}`, amount: String(part.times) } : { key: index + 1, pick: `i:${part.ingredient_id}`, amount: String(part.amount) }));
const toParts = (rows: Row[]): Part[] => rows.filter((row) => row.pick && Number(row.amount) > 0).map((row) => (row.pick.startsWith("r:") ? { recipe_id: row.pick.slice(2), times: Number(row.amount) } : { ingredient_id: row.pick.slice(2), amount: Number(row.amount) }));

function CakeCostTab({ ingredients, recipes, cakes, settings, orders, start, startOrder, setCakes, setSettings, goPrices, refresh }: Shared & { start: CakeCost | null; startOrder?: string; setCakes: (fn: (rows: CakeCost[]) => CakeCost[]) => void; setSettings: (value: CostingSettings) => void; goPrices: () => void }) {
  const [id, setId] = useState(start?.id ?? "");
  const [name, setName] = useState(start?.name ?? "");
  const [rows, setRows] = useState<Row[]>(start ? toRows(start.parts) : [{ key: 1, pick: "", amount: "1" }]);
  const [extra, setExtra] = useState(String(start?.extra_minutes ?? 0));
  const [priceItem, setPriceItem] = useState(start?.price_item ?? "");
  const [order, setOrder] = useState(start?.order_id ?? startOrder ?? "");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [mine, setMine] = useState({ hourly: (settings.hourly_cents / 100).toFixed(2), overhead: String(settings.overhead_percent), margin: String(settings.margin_percent) });
  const [removing, setRemoving] = useState("");
  const live: CostingSettings = { hourly_cents: Math.round((Number(mine.hourly) || 0) * 100), overhead_percent: Number(mine.overhead) || 0, margin_percent: Number(mine.margin) || 0 };
  const sums = cakeBreakdown(toParts(rows), Number(extra) || 0, recipes, ingredients, live);
  const listed = priceListCents(priceItem || null);
  const byIngredient = new Map(ingredients.map((row) => [row.id, row]));
  const nextKey = Math.max(0, ...rows.map((row) => row.key)) + 1;
  const picks: BrandOption[] = [
    ...recipes.map((row) => ({ value: `r:${row.id}`, label: row.name, hint: `${rand(recipeCost(row, byIngredient).cents)} each`, group: "Recipes" })),
    ...ingredients.map((row) => ({ value: `i:${row.id}`, label: row.name, hint: row.unit === "each" ? "by the item" : `by the ${row.unit}`, group: "Extras, by amount" })),
  ];
  if (!recipes.length && !ingredients.length) return (
    <section className="surface-card inv-card ex-empty-card"><h3>Work out what a cake costs</h3><p className="inv-hint">First add your ingredient prices and a recipe or two. Then any cake can be worked out here, even one that is not on your price list.</p><div><button type="button" className="inv-button" onClick={goPrices}>Add ingredients and recipes</button></div></section>
  );

  async function saveMine() {
    setBusy("mine"); setNote(null);
    const result = await send("/api/costing-settings", json("POST", { hourly: mine.hourly, overhead_percent: mine.overhead, margin_percent: mine.margin }));
    setBusy("");
    if (!result.ok) { setNote({ text: result.data.error || "Your numbers were not saved.", bad: true }); return; }
    setSettings(result.data.settings); setNote({ text: "Your numbers are saved." }); refresh();
  }
  async function save() {
    setBusy("save"); setNote(null);
    const result = await send("/api/cake-costs", json("POST", { id: id || undefined, name, parts: toParts(rows), extra_minutes: Number(extra) || 0, price_item: priceItem || null, order_id: order || null }));
    setBusy("");
    if (!result.ok) { setNote({ text: result.data.error || "The cake was not saved.", bad: true }); return; }
    const cake: CakeCost = result.data.cake;
    setId(cake.id); setCakes((list) => [cake, ...list.filter((row) => row.id !== cake.id)]);
    setNote({ text: `"${cake.name}" is saved.${cake.order_id ? " Its cost now shows under Profit." : ""}` }); refresh();
  }
  function open(cake: CakeCost) {
    setId(cake.id); setName(cake.name); setRows(toRows(cake.parts)); setExtra(String(cake.extra_minutes)); setPriceItem(cake.price_item ?? ""); setOrder(cake.order_id ?? ""); setNote(null);
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function fresh() { setId(""); setName(""); setRows([{ key: nextKey, pick: "", amount: "1" }]); setExtra("0"); setPriceItem(""); setOrder(""); setNote(null); }
  async function remove(cake: CakeCost) {
    setBusy(cake.id);
    const result = await send(`/api/cake-costs/${cake.id}`, { method: "DELETE" });
    setBusy(""); setRemoving("");
    if (!result.ok && result.data.error !== "This cake was already removed.") { setNote({ text: result.data.error, bad: true }); return; }
    setCakes((list) => list.filter((row) => row.id !== cake.id)); if (id === cake.id) fresh(); refresh();
  }

  return (
    <>
      <section className="surface-card inv-card" aria-label="Work out a cake">
        <h3>{id ? "Change this cake" : "Work out a cake"}</h3>
        <ul className="ex-parts">
          {rows.map((row) => {
            const recipe = row.pick.startsWith("r:"), ingredient = row.pick.startsWith("i:") ? byIngredient.get(row.pick.slice(2)) : undefined;
            return (
              <li key={row.key} className="ex-part">
                <div className="inv-field"><span>What goes in</span><BrandSelect label="What goes in" searchable={picks.length > 6} placeholder="Choose a recipe or extra" value={row.pick} options={picks} onChange={(value) => setRows((list) => list.map((entry) => (entry.key === row.key ? { ...entry, pick: value, amount: value.startsWith("r:") ? "1" : entry.amount } : entry)))} /></div>
                <label className="inv-field ex-part__amount"><span>{recipe || !row.pick ? "How many" : `How much${ingredient && ingredient.unit !== "each" ? ` (${ingredient.unit})` : ""}`}</span><input inputMode="decimal" value={row.amount} onChange={(event) => setRows((list) => list.map((entry) => (entry.key === row.key ? { ...entry, amount: cleanNumber(event.target.value) } : entry)))} /></label>
                {rows.length > 1 && <button type="button" className="inv-link ex-part__remove" aria-label="Take this out" onClick={() => setRows((list) => list.filter((entry) => entry.key !== row.key))}>Remove</button>}
              </li>
            );
          })}
        </ul>
        <div><button type="button" className="inv-button inv-button--quiet" onClick={() => setRows((list) => [...list, { key: nextKey, pick: "", amount: "1" }])}>Add a recipe or extra</button></div>
        <label className="inv-field"><span>Extra time, for example decorating (minutes)</span><input inputMode="numeric" value={extra} onChange={(event) => setExtra(cleanNumber(event.target.value).replace(".", ""))} /></label>

        <div className="ex-result" role="status" aria-live="polite">
          <p><span>Ingredients and extras</span><span>{rand(sums.ingredientsCents)}</span></p>
          <p><span>Your time ({minutesWords(sums.minutes)})</span><span>{rand(sums.timeCents)}</span></p>
          <p><span>Gas, electricity and wear</span><span>{rand(sums.extrasCents)}</span></p>
          <p className="ex-result__cost"><span>It costs you</span><strong>{rand(sums.costCents)}</strong></p>
          <p className="ex-result__price"><span>Suggested price</span><strong>{rand(sums.suggestedCents)}</strong></p>
          {listed !== null && sums.costCents > 0 && (
            <p className={`ex-result__list ${listed < sums.suggestedCents ? "is-low" : "is-good"}`}>Your price list says {rand(listed)}. You make {rand(listed - sums.costCents)} on it{listed < sums.suggestedCents ? ", less than you want." : "."}</p>
          )}
          {sums.missing.length > 0 && <p className="inv-problem">Something in here was removed from Ingredients. Choose it again.</p>}
        </div>

        <div className="inv-grid inv-grid--two">
          <label className="inv-field"><span>Name it, to save it</span><input value={name} maxLength={100} placeholder="For example, Two-tier chocolate, 20 cm" onChange={(event) => setName(event.target.value)} /></label>
          <div className="inv-field"><span>On your price list as (optional)</span><BrandSelect label="On your price list as" value={priceItem} onChange={setPriceItem} options={[{ value: "", label: "Not on my price list" }, ...PRICE_ITEMS.map((entry) => ({ value: entry.key, label: entry.label, hint: rand(entry.cents) }))]} /></div>
        </div>
        <div className="inv-field"><span>For an order? (optional)</span><BrandSelect label="For an order" searchable={orders.length > 6} value={order} onChange={setOrder} options={orderOptions(orders)} /></div>
        {note && <p role="status" className={note.bad ? "inv-problem" : "inv-note"}>{note.text}</p>}
        <div className="inv-actions">
          <button type="button" className="inv-button" disabled={busy === "save"} onClick={save}>{busy === "save" ? "Saving..." : id ? "Save changes" : "Save this cake"}</button>
          {(id || rows.some((row) => row.pick)) && <button type="button" className="inv-button inv-button--quiet" onClick={fresh}>Start a new one</button>}
        </div>
      </section>

      <details className="surface-card ex-mine">
        <summary>Your numbers: {rand(live.hourly_cents)} an hour, {live.overhead_percent}% for gas and electricity, {live.margin_percent}% profit</summary>
        <div className="inv-grid inv-grid--three">
          <div className="inv-field"><span>Your time, per hour</span><MoneyInput aria-label="Your time, per hour" value={mine.hourly} onChange={(value) => setMine({ ...mine, hourly: value })} /></div>
          <label className="inv-field"><span>Gas, electricity and wear (%)</span><input inputMode="numeric" value={mine.overhead} onChange={(event) => setMine({ ...mine, overhead: cleanNumber(event.target.value) })} /></label>
          <label className="inv-field"><span>Profit you want (%)</span><input inputMode="numeric" value={mine.margin} onChange={(event) => setMine({ ...mine, margin: cleanNumber(event.target.value) })} /></label>
        </div>
        <div><button type="button" className="inv-button inv-button--quiet" disabled={busy === "mine"} onClick={saveMine}>{busy === "mine" ? "Saving..." : "Save my numbers"}</button></div>
      </details>

      {cakes.length > 0 && (
        <section className="ex-month" aria-label="Saved cakes">
          <h3><span>Saved cakes</span><span>{cakes.length}</span></h3>
          <ul className="ex-rows">
            {cakes.map((cake) => {
              const now = cakeBreakdown(cake.parts, cake.extra_minutes, recipes, ingredients, settings), list = priceListCents(cake.price_item);
              return (
                <li key={cake.id} className="surface-card ex-row">
                  <div className="ex-row__main">
                    <p><strong>{cake.name}</strong></p>
                    <p className="inv-hint">Costs {rand(now.costCents)} · suggested {rand(now.suggestedCents)}{list !== null ? ` · price list ${rand(list)}` : ""}</p>
                    {list !== null && list < now.suggestedCents && <p className="ex-flag">Your price list may be too low</p>}
                  </div>
                  <div className="ex-row__acts">
                    <button type="button" className="inv-link" onClick={() => open(cake)}>Open</button>
                    <button type="button" className="inv-link" onClick={() => setRemoving(removing === cake.id ? "" : cake.id)}>Remove</button>
                  </div>
                  {removing === cake.id && (
                    <div className="inv-confirm ex-confirm" role="group" aria-label={`Remove ${cake.name}?`}>
                      <p>Remove &ldquo;{cake.name}&rdquo;? Your ingredients and recipes stay.</p>
                      <div className="inv-actions"><button type="button" className="inv-button" disabled={busy === cake.id} onClick={() => remove(cake)}>Yes, remove it</button><button type="button" className="inv-button inv-button--quiet" onClick={() => setRemoving("")}>Keep it</button></div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Profit
function Profit({ orders, cakes, expenses, today, work }: Shared & { expenses: Expense[]; work: (order: string) => void }) {
  const cost = new Map<string, number>();
  for (const cake of cakes) if (cake.order_id) cost.set(cake.order_id, (cost.get(cake.order_id) ?? 0) + cake.cost_cents);
  for (const row of expenses) if (row.order_id) cost.set(row.order_id, (cost.get(row.order_id) ?? 0) + row.amount_cents);
  const list = orders.filter((row) => row.status !== "cancelled" && row.price_cents !== null).slice(0, 80);
  const month = today.slice(0, 7);
  const thisMonth = list.filter((row) => (row.date || row.created).startsWith(month) && cost.has(row.id));
  const made = thisMonth.reduce((sum, row) => sum + (row.price_cents ?? 0) - (cost.get(row.id) ?? 0), 0);
  if (!list.length) return <p className="inv-hint ex-empty">No orders with a price yet. Once an order has a price, what it earned shows here.</p>;
  return (
    <>
      <section className="surface-card ex-total">
        <div><p>Profit on this month&rsquo;s orders</p><strong className={made < 0 ? "is-low" : ""}>{rand(made)}</strong><small>{thisMonth.length ? `On ${thisMonth.length} ${thisMonth.length === 1 ? "order" : "orders"} with a cost` : "Work out an order's cost to see it here"}</small></div>
      </section>
      <ul className="ex-rows">
        {list.map((row) => {
          const spent = cost.get(row.id), price = row.price_cents ?? 0;
          return (
            <li key={row.id} className="surface-card ex-row">
              <div className="ex-row__main">
                <p><strong>{row.name}</strong></p>
                <p className="inv-hint">{[row.what, row.date && prettyDay(row.date)].filter(Boolean).join(" · ")}</p>
                <p className="inv-hint">Price {rand(price)}{spent !== undefined ? ` · cost ${rand(spent)}` : ""}</p>
              </div>
              {spent !== undefined
                ? <strong className={`ex-row__amount ${price - spent < 0 ? "is-low" : "is-good"}`}>{rand(price - spent)}<small>{price ? `${Math.round(((price - spent) / price) * 100)}%` : ""}</small></strong>
                : <button type="button" className="inv-link ex-row__acts" onClick={() => work(row.id)}>Work out cost</button>}
            </li>
          );
        })}
      </ul>
      <p className="inv-hint">Cost is what you saved for that order under Cake cost, plus any expenses you marked for it.</p>
    </>
  );
}

// ---------------------------------------------------------------- Prices
function Prices({ ingredients, recipes, setIngredients, setRecipes, refresh }: Shared & { setIngredients: (fn: (rows: Ingredient[]) => Ingredient[]) => void; setRecipes: (fn: (rows: Recipe[]) => Recipe[]) => void }) {
  const blankIngredient = { id: "", name: "", pack_amount: "", pack_unit: "kg" as PackUnit, pack_price: "" };
  const [ing, setIng] = useState<typeof blankIngredient | null>(null);
  const [rec, setRec] = useState<{ id: string; name: string; minutes: string; rows: { key: number; ingredient_id: string; amount: string }[] } | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [removing, setRemoving] = useState("");
  const byId = new Map(ingredients.map((row) => [row.id, row]));

  async function saveIngredient() {
    if (!ing) return;
    setBusy("ing"); setNote(null);
    const result = await send("/api/ingredients", json("POST", { ...ing, id: ing.id || undefined }));
    setBusy("");
    if (!result.ok) { setNote({ text: result.data.error || "The ingredient was not saved.", bad: true }); return; }
    const saved: Ingredient = result.data.ingredient;
    setIngredients((rows) => [...rows.filter((row) => row.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
    setIng(null); setNote({ text: `${saved.name} is saved.` }); refresh();
  }
  async function saveRecipe() {
    if (!rec) return;
    setBusy("rec"); setNote(null);
    const result = await send("/api/recipes", json("POST", { id: rec.id || undefined, name: rec.name, minutes: Number(rec.minutes) || 0, items: rec.rows.filter((row) => row.ingredient_id).map((row) => ({ ingredient_id: row.ingredient_id, amount: Number(row.amount) })) }));
    setBusy("");
    if (!result.ok) { setNote({ text: result.data.error || "The recipe was not saved.", bad: true }); return; }
    const saved: Recipe = result.data.recipe;
    setRecipes((rows) => [...rows.filter((row) => row.id !== saved.id), saved].sort((a, b) => a.name.localeCompare(b.name)));
    setRec(null); setNote({ text: `${saved.name} is saved.` }); refresh();
  }
  async function remove(kind: "ingredients" | "recipes", id: string, label: string) {
    setBusy(id); setNote(null); setRemoving("");
    const result = await send(`/api/${kind}/${id}`, { method: "DELETE" });
    setBusy("");
    if (!result.ok) { setNote({ text: result.data.error || "It was not removed.", bad: true }); return; }
    if (kind === "ingredients") setIngredients((rows) => rows.filter((row) => row.id !== id)); else setRecipes((rows) => rows.filter((row) => row.id !== id));
    setNote({ text: `${label} removed.` }); refresh();
  }
  const recipeCostNow = rec ? recipeCost({ id: "", name: "", minutes: 0, items: rec.rows.filter((row) => row.ingredient_id && Number(row.amount) > 0).map((row) => ({ ingredient_id: row.ingredient_id, amount: Number(row.amount) })) }, byId).cents : 0;
  const per = (row: Ingredient) => (row.unit === "each" ? `${rand(unitCents(row))} each` : `${rand(unitCents(row) * 100)} per 100 ${row.unit}`);

  return (
    <>
      {note && <p role="status" className={note.bad ? "inv-problem" : "inv-note"}>{note.text}</p>}
      <section className="ex-month" aria-label="Ingredients">
        <h3><span>Ingredients</span>{!ing && <button type="button" className="inv-link" onClick={() => setIng(blankIngredient)}>Add one</button>}</h3>
        {ing && (
          <form className="surface-card inv-card ex-form" aria-label={ing.id ? "Change ingredient" : "Add an ingredient"} onSubmit={(event) => { event.preventDefault(); void saveIngredient(); }}>
            <label className="inv-field"><span>Name</span><input value={ing.name} maxLength={80} placeholder="For example, Cake flour" onChange={(event) => setIng({ ...ing, name: event.target.value })} /></label>
            <div className="inv-grid ex-pack">
              <label className="inv-field"><span>Pack size</span><input inputMode="decimal" value={ing.pack_amount} placeholder="2.5" onChange={(event) => setIng({ ...ing, pack_amount: cleanNumber(event.target.value) })} /></label>
              <div className="inv-field"><span>In</span><BrandSelect label="Pack size in" searchable={false} value={ing.pack_unit} onChange={(value) => setIng({ ...ing, pack_unit: value as PackUnit })} options={PACK_UNITS.map((entry) => ({ value: entry.value, label: entry.label }))} /></div>
              <div className="inv-field"><span>Pack price</span><MoneyInput aria-label="Pack price" value={ing.pack_price} onChange={(value) => setIng({ ...ing, pack_price: value })} /></div>
            </div>
            <div className="inv-actions"><button type="submit" className="inv-button" disabled={busy === "ing"}>{busy === "ing" ? "Saving..." : "Save"}</button><button type="button" className="inv-button inv-button--quiet" onClick={() => setIng(null)}>Cancel</button></div>
          </form>
        )}
        {ingredients.length === 0 && !ing ? <p className="inv-hint">None yet. Add what you buy, with the pack size and price, for example cake flour, 2.5 kg, R45.</p> : (
          <ul className="ex-rows">
            {ingredients.map((row) => {
              const pack = packWords(row.unit, row.pack_size);
              return (
                <li key={row.id} className="surface-card ex-row">
                  <div className="ex-row__main"><p><strong>{row.name}</strong></p><p className="inv-hint">{pack.amount} {PACK_UNITS.find((entry) => entry.value === pack.unit)?.label} for {rand(row.pack_price_cents)} · {per(row)}</p></div>
                  <div className="ex-row__acts">
                    <button type="button" className="inv-link" onClick={() => setIng({ id: row.id, name: row.name, pack_amount: pack.amount, pack_unit: pack.unit, pack_price: (row.pack_price_cents / 100).toFixed(2) })}>Change</button>
                    <button type="button" className="inv-link" onClick={() => setRemoving(removing === row.id ? "" : row.id)}>Remove</button>
                  </div>
                  {removing === row.id && (
                    <div className="inv-confirm ex-confirm" role="group" aria-label={`Remove ${row.name}?`}>
                      <p>Remove {row.name}? Recipes that use it must be changed first.</p>
                      <div className="inv-actions"><button type="button" className="inv-button" disabled={busy === row.id} onClick={() => remove("ingredients", row.id, row.name)}>Yes, remove it</button><button type="button" className="inv-button inv-button--quiet" onClick={() => setRemoving("")}>Keep it</button></div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="ex-month" aria-label="Recipes">
        <h3><span>Recipes</span>{!rec && ingredients.length > 0 && <button type="button" className="inv-link" onClick={() => setRec({ id: "", name: "", minutes: "0", rows: [{ key: 1, ingredient_id: "", amount: "" }] })}>Add one</button>}</h3>
        {rec && (
          <form className="surface-card inv-card ex-form" aria-label={rec.id ? "Change recipe" : "Add a recipe"} onSubmit={(event) => { event.preventDefault(); void saveRecipe(); }}>
            <label className="inv-field"><span>Name</span><input value={rec.name} maxLength={100} placeholder="For example, Chocolate sponge, 20 cm" onChange={(event) => setRec({ ...rec, name: event.target.value })} /></label>
            <ul className="ex-parts">
              {rec.rows.map((row) => {
                const ingredient = byId.get(row.ingredient_id);
                return (
                  <li key={row.key} className="ex-part">
                    <div className="inv-field"><span>Ingredient</span><BrandSelect label="Ingredient" searchable={ingredients.length > 6} placeholder="Choose one" value={row.ingredient_id} options={ingredients.map((entry) => ({ value: entry.id, label: entry.name }))} onChange={(value) => setRec({ ...rec, rows: rec.rows.map((item) => (item.key === row.key ? { ...item, ingredient_id: value } : item)) })} /></div>
                    <label className="inv-field ex-part__amount"><span>How much{ingredient ? (ingredient.unit === "each" ? " (items)" : ` (${ingredient.unit})`) : ""}</span><input inputMode="decimal" value={row.amount} onChange={(event) => setRec({ ...rec, rows: rec.rows.map((item) => (item.key === row.key ? { ...item, amount: cleanNumber(event.target.value) } : item)) })} /></label>
                    {rec.rows.length > 1 && <button type="button" className="inv-link ex-part__remove" aria-label="Take this out" onClick={() => setRec({ ...rec, rows: rec.rows.filter((item) => item.key !== row.key) })}>Remove</button>}
                  </li>
                );
              })}
            </ul>
            <div><button type="button" className="inv-button inv-button--quiet" onClick={() => setRec({ ...rec, rows: [...rec.rows, { key: Math.max(0, ...rec.rows.map((row) => row.key)) + 1, ingredient_id: "", amount: "" }] })}>Add an ingredient</button></div>
            <label className="inv-field"><span>Your time to make it (minutes)</span><input inputMode="numeric" value={rec.minutes} onChange={(event) => setRec({ ...rec, minutes: cleanNumber(event.target.value).replace(".", "") })} /></label>
            <p className="ex-live">Ingredients cost {rand(recipeCostNow)}</p>
            <div className="inv-actions"><button type="submit" className="inv-button" disabled={busy === "rec"}>{busy === "rec" ? "Saving..." : "Save"}</button><button type="button" className="inv-button inv-button--quiet" onClick={() => setRec(null)}>Cancel</button></div>
          </form>
        )}
        {recipes.length === 0 && !rec ? <p className="inv-hint">{ingredients.length ? "None yet. A recipe is what goes into one sponge, filling or icing, for example Chocolate sponge, 20 cm." : "Add your ingredients first, then your recipes."}</p> : (
          <ul className="ex-rows">
            {recipes.map((row) => {
              const cost = recipeCost(row, byId);
              return (
                <li key={row.id} className="surface-card ex-row">
                  <div className="ex-row__main"><p><strong>{row.name}</strong></p><p className="inv-hint">{rand(cost.cents)} in ingredients · {minutesWords(row.minutes)} · {row.items.map((item) => { const entry = byId.get(item.ingredient_id); return entry ? `${entry.name} ${amountWords(entry.unit, item.amount)}` : null; }).filter(Boolean).slice(0, 4).join(", ")}{row.items.length > 4 ? " and more" : ""}</p></div>
                  <div className="ex-row__acts">
                    <button type="button" className="inv-link" onClick={() => setRec({ id: row.id, name: row.name, minutes: String(row.minutes), rows: row.items.map((item, index) => ({ key: index + 1, ingredient_id: item.ingredient_id, amount: String(item.amount) })) })}>Change</button>
                    <button type="button" className="inv-link" onClick={() => setRemoving(removing === row.id ? "" : row.id)}>Remove</button>
                  </div>
                  {removing === row.id && (
                    <div className="inv-confirm ex-confirm" role="group" aria-label={`Remove ${row.name}?`}>
                      <p>Remove {row.name}? Your ingredients stay.</p>
                      <div className="inv-actions"><button type="button" className="inv-button" disabled={busy === row.id} onClick={() => remove("recipes", row.id, row.name)}>Yes, remove it</button><button type="button" className="inv-button inv-button--quiet" onClick={() => setRemoving("")}>Keep it</button></div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
