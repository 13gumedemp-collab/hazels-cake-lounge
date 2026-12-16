"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BrandDate from "@/components/BrandDate";
import BrandSelect, { type BrandOption } from "@/components/BrandSelect";
import { MoneyInput } from "@/components/InvoiceFields";
import { CATEGORIES, SPEND_KINDS, categoryLabel, quoteSums, type Category, type CostingSettings, type Expense, type Ingredient, type Quote } from "@/lib/costing";
import { formatRand } from "@/lib/invoices";

export interface OrderLite { id: string; status: string; created: string; date: string; name: string; what: string; price_cents: number | null; paid_cents: number }
export interface MoneyIn { day: string; cents: number }
type Tab = "spent" | "price";
const TABS: { value: Tab; label: string }[] = [{ value: "spent", label: "Spent" }, { value: "price", label: "Price a cake" }];
// One plain sentence under the tabs, so it is always clear what each one is for.
const LEADS: Record<Tab, string> = {
  spent: "Money you spent on the business. Add each slip here.",
  price: "Work out what to charge, before you send the quote.",
};

const rand = (cents: number) => formatRand(Math.round(cents));
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
const prettyDay = (value: string) => { const [y, m, d] = value.split("-").map(Number); return `${d} ${MONTHS[m - 1].slice(0, 3)} ${y}`; };
const cleanNumber = (value: string) => value.replace(",", ".").replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1").slice(0, 6);
const money = (cents: number) => (cents ? (cents / 100).toFixed(2) : "");
const toCents = (value: string) => { const amount = Number(value); return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) : 0; };
// Orders still waiting for a price: not finished and not cancelled.
const open = (row: OrderLite) => !["completed", "cancelled"].includes(row.status);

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

export default function ExpensesDesk(props: { expenses: Expense[]; ingredients: Ingredient[]; quotes: Quote[]; settings: CostingSettings; orders: OrderLite[]; income: MoneyIn[]; today: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("spent");
  const [startOrder, setStartOrder] = useState("");
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    if (query.get("tab") === "price") setTab("price");
    const order = query.get("order");
    if (order && props.orders.some((row) => row.id === order)) { setTab("price"); setStartOrder(order); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (next: Tab) => {
    setTab(next);
    window.history.replaceState(null, "", `${window.location.pathname}${next === "price" ? "?tab=price" : ""}`);
    window.scrollTo({ top: 0 });
  };
  return (
    <div className="ex">
      <div role="tablist" aria-label="Expenses" className="inv-tabs ex-tabs">
        {TABS.map((entry) => <button key={entry.value} type="button" role="tab" id={`ex-tab-${entry.value}`} aria-selected={tab === entry.value} aria-controls="ex-panel" onClick={() => go(entry.value)}>{entry.label}</button>)}
      </div>
      <p className="ex-lead">{LEADS[tab]}</p>
      <div id="ex-panel" role="tabpanel" aria-labelledby={`ex-tab-${tab}`} className="ex-panel">
        {tab === "spent"
          ? <Spent expenses={props.expenses} orders={props.orders} income={props.income} today={props.today} refresh={() => router.refresh()} />
          : <PriceCake key={startOrder || "price"} ingredients={props.ingredients} quotes={props.quotes} settings={props.settings} orders={props.orders} startOrder={startOrder} refresh={() => router.refresh()} />}
      </div>
    </div>
  );
}

const orderOptions = (orders: OrderLite[], none: string): BrandOption[] => [
  { value: "", label: none },
  ...orders.slice(0, 150).map((row) => ({ value: row.id, label: row.name, hint: [row.what, row.date && prettyDay(row.date)].filter(Boolean).join(" · ") })),
];

// ---------------------------------------------------------------- Spent
function Spent({ expenses: start, orders, income, today, refresh }: { expenses: Expense[]; orders: OrderLite[]; income: MoneyIn[]; today: string; refresh: () => void }) {
  const blank = { amount: "", category: "" as Category | "", spent_on: today, order_id: "" };
  const [expenses, setExpenses] = useState(start);
  useEffect(() => setExpenses(start), [start]);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(blank);
  const [pickDay, setPickDay] = useState(false);
  const [slip, setSlip] = useState<File | null>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [removing, setRemoving] = useState("");
  const [shown, setShown] = useState(60);
  const fileInput = useRef<HTMLInputElement>(null);
  const month = today.slice(0, 7);
  const spent = expenses.filter((row) => row.spent_on.startsWith(month)).reduce((sum, row) => sum + row.amount_cents, 0);
  const came = income.filter((row) => row.day.startsWith(month)).reduce((sum, row) => sum + row.cents, 0);
  const orderById = new Map(orders.map((row) => [row.id, row]));
  const set = (key: keyof typeof blank, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const close = () => { setAdding(false); setForm(blank); setSlip(null); setPickDay(false); if (fileInput.current) fileInput.current.value = ""; };

  async function save() {
    if (busy) return;
    setBusy("save"); setNote(null);
    const data = new FormData();
    for (const [key, value] of Object.entries(form)) if (value) data.set(key, value);
    if (slip) data.set("receipt", await shrink(slip));
    const result = await send("/api/expenses", { method: "POST", body: data });
    setBusy("");
    if (!result.ok) { setNote({ text: result.data.error || "The spend was not saved. Please try again.", bad: true }); return; }
    setExpenses((rows) => [result.data.expense, ...rows].sort((a, b) => b.spent_on.localeCompare(a.spent_on)));
    close();
    setNote({ text: `${rand(result.data.expense.amount_cents)} saved.` });
    refresh();
  }
  async function remove(row: Expense) {
    setBusy(row.id);
    const result = await send(`/api/expenses/${row.id}`, { method: "DELETE" });
    setBusy(""); setRemoving("");
    if (!result.ok && result.data.error !== "This expense was already removed.") { setNote({ text: result.data.error || "It was not removed.", bad: true }); return; }
    setExpenses((rows) => rows.filter((entry) => entry.id !== row.id)); setNote({ text: "Removed." }); refresh();
  }
  // One file: a total for each month, then every spend.
  function summary() {
    const keys = new Set([...expenses.map((row) => row.spent_on.slice(0, 7)), ...income.map((row) => row.day.slice(0, 7)), month]);
    const months = [...keys].filter((key) => key <= month).sort().slice(-24);
    download(`hazels-expenses-${today}.csv`, [
      ["Month", "Money in (R)", "Spent (R)", "Left (R)", ...CATEGORIES.map((entry) => `${entry.label} (R)`)],
      ...months.map((key) => {
        const rows = expenses.filter((row) => row.spent_on.startsWith(key));
        const inn = income.filter((row) => row.day.startsWith(key)).reduce((sum, row) => sum + row.cents, 0) / 100, out = rows.reduce((sum, row) => sum + row.amount_cents, 0) / 100;
        return [monthName(key), inn.toFixed(2), out.toFixed(2), (inn - out).toFixed(2), ...CATEGORIES.map((entry) => (rows.filter((row) => row.category === entry.value).reduce((sum, row) => sum + row.amount_cents, 0) / 100).toFixed(2))];
      }),
      [],
      ["Date", "What for", "Order", "Note", "Amount (R)", "Slip"],
      ...expenses.map((row) => [row.spent_on, categoryLabel(row.category), row.order_id ? orderById.get(row.order_id)?.name ?? "" : "", row.note, (row.amount_cents / 100).toFixed(2), row.receipt ? "Yes" : "No"]),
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
        <div>
          <p>Spent this month</p><strong>{rand(spent)}</strong>
          <small className={came - spent < 0 ? "is-low" : ""}>{rand(came - spent)} left after spending</small>
        </div>
        {!adding && <button type="button" className="inv-button" onClick={() => { setAdding(true); setNote(null); }}>Add a spend</button>}
      </section>
      {note && <p role="status" className={note.bad ? "inv-problem" : "inv-note"}>{note.text}</p>}
      {adding && (
        <form className="surface-card inv-card ex-form" aria-label="Add a spend" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <div className="inv-field"><span>How much?</span><MoneyInput aria-label="How much" value={form.amount} onChange={(value) => set("amount", value)} /></div>
          <fieldset className="ex-chips"><legend>What was it for?</legend>
            {SPEND_KINDS.map((entry) => (
              <label key={entry.value} className={form.category === entry.value ? "is-on" : ""}><input type="radio" name="category" value={entry.value} checked={form.category === entry.value} onChange={() => set("category", entry.value)} />{entry.label}</label>
            ))}
          </fieldset>
          <div className="inv-field"><span>For an order? (optional)</span><BrandSelect label="For an order" searchable={orders.length > 6} value={form.order_id} onChange={(value) => set("order_id", value)} options={orderOptions(orders.filter((row) => row.status !== "cancelled"), "Not for an order")} /></div>
          <div className="ex-slip">
            <input ref={fileInput} type="file" accept="image/*,application/pdf" hidden onChange={(event) => setSlip(event.target.files?.[0] ?? null)} />
            {slip ? <p>Slip added <button type="button" className="inv-link" onClick={() => { setSlip(null); if (fileInput.current) fileInput.current.value = ""; }}>Remove</button></p>
              : <button type="button" className="inv-button inv-button--quiet" onClick={() => fileInput.current?.click()}>Add a photo of the slip</button>}
          </div>
          {pickDay
            ? <div className="inv-field"><span>Day</span><BrandDate label="Day" value={form.spent_on} max={today} onChange={(value) => set("spent_on", value)} /></div>
            : <p className="inv-hint">Saved for today. <button type="button" className="inv-link ex-inline" onClick={() => setPickDay(true)}>Change the day</button></p>}
          <div className="inv-actions">
            <button type="submit" className="inv-button" disabled={busy === "save"}>{busy === "save" ? "Saving..." : "Save"}</button>
            <button type="button" className="inv-button inv-button--quiet" onClick={() => { close(); setNote(null); }}>Cancel</button>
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
                  <p><strong>{categoryLabel(row.category)}</strong></p>
                  <p className="inv-hint">{[prettyDay(row.spent_on), row.order_id && orderById.get(row.order_id)?.name, row.note].filter(Boolean).join(" · ")}</p>
                </div>
                <strong className="ex-row__amount">{rand(row.amount_cents)}</strong>
                <div className="ex-row__acts">
                  {row.receipt && <a className="inv-link" href={`/api/expenses/${row.id}/receipt`} target="_blank" rel="noopener">Slip</a>}
                  <button type="button" className="inv-link" onClick={() => setRemoving(removing === row.id ? "" : row.id)}>Remove</button>
                </div>
                {removing === row.id && (
                  <div className="inv-confirm ex-confirm" role="group" aria-label="Remove this spend?">
                    <p>Remove this {rand(row.amount_cents)} spend{row.receipt ? " and its slip" : ""}? This cannot be undone.</p>
                    <div className="inv-actions"><button type="button" className="inv-button" disabled={busy === row.id} onClick={() => remove(row)}>Yes, remove it</button><button type="button" className="inv-button inv-button--quiet" onClick={() => setRemoving("")}>Keep it</button></div>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
      {expenses.length > shown && <button type="button" className="inv-button inv-button--quiet ex-more" onClick={() => setShown(shown + 60)}>Show more</button>}
      {expenses.length > 0 && <p className="ex-downloads"><button type="button" className="inv-link ex-inline" onClick={summary}>Download</button> <span className="inv-hint">for Excel or Google Sheets</span></p>}
    </>
  );
}

// ---------------------------------------------------------------- Price a cake
type Line = { key: number; pick: string; name: string; cost: string };
const NEW = "new";
const toLines = (quote: Quote): Line[] => quote.lines.map((line, index) => ({ key: index + 1, pick: line.ingredient_id ?? NEW, name: line.name, cost: money(line.cost_cents) }));

function PriceCake({ ingredients: startIngredients, quotes: startQuotes, settings: startSettings, orders, startOrder, refresh }: {
  ingredients: Ingredient[]; quotes: Quote[]; settings: CostingSettings; orders: OrderLite[]; startOrder: string; refresh: () => void;
}) {
  const [ingredients, setIngredients] = useState(startIngredients);
  const [quotes, setQuotes] = useState(startQuotes);
  const [settings, setSettings] = useState(startSettings);
  const [id, setId] = useState("");
  const [orderId, setOrderId] = useState("");
  const [name, setName] = useState("");
  const [lines, setLines] = useState<Line[]>([{ key: 1, pick: "", name: "", cost: "" }]);
  const [nextKey, setNextKey] = useState(2);
  const [extras, setExtras] = useState("");
  const [hours, setHours] = useState("");
  const [from, setFrom] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  const [mine, setMine] = useState({ hourly: money(startSettings.hourly_cents), margin: String(startSettings.margin_percent) });
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => { if (startOrder) chooseOrder(startOrder); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const byId = new Map(ingredients.map((row) => [row.id, row]));
  const waiting = orders.filter(open);
  const order = orders.find((row) => row.id === orderId);
  const sums = quoteSums(lines.map((line) => ({ cost_cents: toCents(line.cost) })), toCents(extras), Number(hours) || 0, settings);
  const options: BrandOption[] = [{ value: NEW, label: "+ New ingredient" }, ...ingredients.map((row) => ({ value: row.id, label: row.name, hint: `Last time ${rand(row.pack_price_cents)}` }))];

  function fill(quote: Quote | null) {
    if (!quote) { setLines([{ key: nextKey, pick: "", name: "", cost: "" }]); setNextKey(nextKey + 1); setExtras(""); setHours(""); return; }
    const rows = toLines(quote).map((line, index) => ({ ...line, key: nextKey + index, cost: line.pick !== NEW && byId.get(line.pick) ? money(byId.get(line.pick)!.pack_price_cents) : line.cost }));
    setLines(rows.length ? rows : [{ key: nextKey, pick: "", name: "", cost: "" }]); setNextKey(nextKey + rows.length + 1);
    setExtras(money(quote.extras_cents)); setHours(quote.hours ? String(quote.hours) : "");
  }
  // Choosing the enquiry fills in what they asked for, and starts from the last
  // similar cake (with today's remembered ingredient costs), to check and change.
  function chooseOrder(value: string) {
    setOrderId(value); setNote(null); setId(""); setFrom("");
    const chosen = orders.find((row) => row.id === value);
    if (!chosen) return;
    const already = quotes.find((quote) => quote.order_id === value);
    if (already) { open_(already); return; }
    setName(chosen.what);
    const similar = quotes.find((quote) => quote.name.toLowerCase() === chosen.what.toLowerCase()) ?? null;
    fill(similar);
    if (similar) setFrom(`Started from your last ${similar.name} (${prettyDay(similar.updated_at.slice(0, 10))}). Ingredient costs are the latest you used. Check today's prices.`);
  }
  function open_(quote: Quote) {
    setId(quote.id); setOrderId(quote.order_id ?? ""); setName(quote.name); setFrom(""); setNote(null);
    const rows = toLines(quote).map((line, index) => ({ ...line, key: nextKey + index }));
    setLines(rows.length ? rows : [{ key: nextKey, pick: "", name: "", cost: "" }]); setNextKey(nextKey + rows.length + 1);
    setExtras(money(quote.extras_cents)); setHours(quote.hours ? String(quote.hours) : "");
    top.current?.scrollIntoView({ block: "start" });
  }
  function fresh() {
    setId(""); setOrderId(""); setName(""); setFrom(""); setNote(null); fill(null);
  }
  const setLine = (key: number, change: Partial<Line>) => setLines((rows) => rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  function pickIngredient(key: number, value: string) {
    const known = byId.get(value);
    setLine(key, known ? { pick: value, name: known.name, cost: money(known.pack_price_cents) } : { pick: value, name: "", cost: "" });
    if (!known) window.setTimeout(() => document.querySelector<HTMLInputElement>(`[data-line="${key}"]`)?.focus(), 0);
  }

  async function save(quote: boolean) {
    if (busy) return;
    setBusy(quote ? "quote" : "save"); setNote(null);
    const result = await send("/api/cake-costs", json("POST", {
      id: id || undefined, name, order_id: orderId || null, extras, hours,
      lines: lines.filter((line) => line.pick).map((line) => ({ ingredient_id: line.pick === NEW ? null : line.pick, name: line.name, cost: line.cost })),
    }));
    if (!result.ok) { setBusy(""); setNote({ text: result.data.error || "The price was not saved. Please try again.", bad: true }); return; }
    const saved: Quote = result.data.quote;
    setIngredients(result.data.ingredients); setId(saved.id);
    setQuotes((rows) => [saved, ...rows.filter((row) => row.id !== saved.id)]);
    if (quote && saved.order_id) { window.location.href = `/invoices?order=${saved.order_id}&quote=${saved.id}`; return; }
    setBusy(""); setNote({ text: `Saved. The price to quote is ${rand(saved.suggested_cents)}.` }); refresh();
  }
  async function saveMine() {
    setBusy("mine"); setNote(null);
    const result = await send("/api/costing-settings", json("POST", { hourly: mine.hourly, overhead_percent: settings.overhead_percent, margin_percent: mine.margin }));
    setBusy("");
    if (!result.ok) { setNote({ text: result.data.error || "Your numbers were not saved.", bad: true }); return; }
    setSettings(result.data.settings); setNote({ text: "Your numbers are saved." }); refresh();
  }
  const nameOf = (quote: Quote) => (quote.order_id ? orders.find((row) => row.id === quote.order_id)?.name : "") || "";

  return (
    <>
      <div ref={top} />
      <section className="surface-card inv-card ex-form" aria-label="Price a cake">
        <div className="inv-field"><span>For which enquiry?</span><BrandSelect label="For which enquiry" searchable={waiting.length > 6} value={orderId} onChange={chooseOrder} options={orderOptions(order && !open(order) ? [order, ...waiting] : waiting, "Not for an enquiry yet")} /></div>
        <label className="inv-field"><span>What cake is it?</span><input value={name} maxLength={100} placeholder="For example, Chocolate cake, 8 inch" onChange={(event) => setName(event.target.value)} /></label>
        {from && <p className="inv-note">{from}</p>}

        <div className="ex-block">
          <h3>Ingredients</h3>
          <ul className="ex-parts">
            {lines.map((line, index) => (
              <li key={line.key} className="ex-part">
                <div className="inv-field">
                  <span>Ingredient {index + 1}</span>
                  <BrandSelect label={`Ingredient ${index + 1}`} placeholder="Search or add one" searchable value={line.pick} options={options} onChange={(value) => pickIngredient(line.key, value)} />
                  {line.pick === NEW && <input data-line={line.key} aria-label={`Name of ingredient ${index + 1}`} value={line.name} maxLength={80} placeholder="Name, for example Cake flour" onChange={(event) => setLine(line.key, { name: event.target.value })} />}
                </div>
                <div className="inv-field ex-part__amount"><span>Cost for this cake</span><MoneyInput aria-label={`Cost of ingredient ${index + 1}`} value={line.cost} onChange={(value) => setLine(line.key, { cost: value })} /></div>
                {line.pick && line.pick !== NEW && byId.get(line.pick) && toCents(line.cost) !== byId.get(line.pick)!.pack_price_cents && (
                  <p className="inv-hint ex-part__was">Was {rand(byId.get(line.pick)!.pack_price_cents)} last time</p>
                )}
                {lines.length > 1 && <button type="button" className="inv-link ex-part__remove" onClick={() => setLines((rows) => rows.filter((row) => row.key !== line.key))}>Remove</button>}
              </li>
            ))}
          </ul>
          <div><button type="button" className="inv-button inv-button--quiet" disabled={lines.length >= 30} onClick={() => { setLines((rows) => [...rows, { key: nextKey, pick: "", name: "", cost: "" }]); setNextKey(nextKey + 1); }}>+ Add an ingredient</button></div>
        </div>

        <div className="inv-grid inv-grid--two">
          <div className="inv-field"><span>Boxes and decor</span><MoneyInput aria-label="Boxes and decor" value={extras} onChange={setExtras} /></div>
          <label className="inv-field"><span>Hours of work</span><input inputMode="decimal" value={hours} placeholder="For example 2.5" onChange={(event) => setHours(cleanNumber(event.target.value))} /><small className="inv-hint">At {rand(settings.hourly_cents)} an hour</small></label>
        </div>

        <div className="ex-result" aria-live="polite">
          <p className="ex-result__cost"><span>It costs you</span><strong>{rand(sums.costCents)}</strong></p>
          <p className="ex-result__price"><span>Price to quote</span><strong>{rand(sums.suggestedCents)}</strong></p>
          <p className="inv-hint">Ingredients {rand(sums.ingredientsCents)} · boxes and decor {rand(sums.extrasCents)} · your time {rand(sums.timeCents)} · plus {settings.margin_percent}% profit</p>
        </div>
        {note && <p role="status" className={note.bad ? "inv-problem" : "inv-note"}>{note.text}</p>}
        <div className="inv-actions">
          {orderId
            ? <button type="button" className="inv-button" disabled={Boolean(busy)} onClick={() => save(true)}>{busy === "quote" ? "Saving..." : "Save and make the quote"}</button>
            : <button type="button" className="inv-button" disabled={Boolean(busy)} onClick={() => save(false)}>{busy === "save" ? "Saving..." : "Save"}</button>}
          {(id || name || orderId) && <button type="button" className="inv-button inv-button--quiet" onClick={fresh}>Start a new one</button>}
        </div>
      </section>

      <details className="surface-card ex-mine">
        <summary>Your time is {rand(settings.hourly_cents)} an hour and you add {settings.margin_percent}% profit.</summary>
        <div className="inv-grid inv-grid--two">
          <label className="inv-field"><span>An hour of your time</span><MoneyInput aria-label="An hour of your time" value={mine.hourly} onChange={(value) => setMine((current) => ({ ...current, hourly: value }))} /></label>
          <label className="inv-field"><span>Profit you add (%)</span><input inputMode="numeric" value={mine.margin} onChange={(event) => setMine((current) => ({ ...current, margin: event.target.value.replace(/\D/g, "").slice(0, 3) }))} /></label>
        </div>
        <div><button type="button" className="inv-button inv-button--quiet" disabled={busy === "mine"} onClick={saveMine}>{busy === "mine" ? "Saving..." : "Save my numbers"}</button></div>
      </details>

      {quotes.length > 0 && (
        <section className="ex-month" aria-label="Recent prices">
          <h3><span>Recent prices</span></h3>
          <ul className="ex-rows">
            {quotes.slice(0, 6).map((quote) => (
              <li key={quote.id} className="surface-card ex-row">
                <div className="ex-row__main">
                  <p><strong>{quote.name}</strong></p>
                  <p className="inv-hint">{[nameOf(quote), prettyDay(quote.updated_at.slice(0, 10)), `costs ${rand(quote.cost_cents)}`].filter(Boolean).join(" · ")}</p>
                </div>
                <strong className="ex-row__amount">{rand(quote.suggested_cents)}</strong>
                <div className="ex-row__acts"><button type="button" className="inv-link" onClick={() => open_(quote)}>Open</button></div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
