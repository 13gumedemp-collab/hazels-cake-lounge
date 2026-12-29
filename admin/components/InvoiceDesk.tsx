"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BrandDate from "@/components/BrandDate";
import BrandSelect, { type BrandOption } from "@/components/BrandSelect";
import { MoneyInput, QuantityInput } from "@/components/InvoiceFields";
import InvoicePreview from "@/components/InvoicePreview";
import InvoiceSetup from "@/components/InvoiceSetup";
import type { SavedCustomer } from "@/lib/invoiceCustomers";
import { MAX_ITEMS, formatRand, invoiceNumber, invoiceTotals, parseInvoice, prettyInvoiceDate, toCents, type InvoiceInput, type InvoiceTotals } from "@/lib/invoices";
import type { InvoiceSeller } from "@/lib/invoicePdf";
import type { InvoiceSettings } from "@/lib/invoiceStore";
import type { InvoiceTemplate } from "@/lib/invoiceTemplates";
import { PRICE_GROUPS } from "@/lib/priceGuide";
import { saveFile } from "@/lib/saveFile";

export interface InvoiceRow {
  id: string; number: string; status: "issued" | "void"; bill_to_name: string; issue_date: string; total_cents: number; balance_cents: number; due_date: string; paid_on: string;
}
// A saved invoice as the preview shows it.
interface SavedView { number: string; status: "issued" | "void"; seller: InvoiceSeller; vat_rate: number; value: InvoiceInput; totals: InvoiceTotals }
export interface InvoiceOrder {
  id: string; customer_id: string; customer_name: string; customer_email: string; customer_phone: string; delivery_address: string;
  occasion_date: string | null; title: string; total: string; paid: string;
}
export interface InvoiceCustomer { id: string; name: string; email: string; phone: string }
interface ItemDraft { key: number; description: string; quantity: string; unit_price: string }
type View = "new" | "preview" | "saved" | "setup";

const PRICE_OPTIONS: BrandOption[] = PRICE_GROUPS.flatMap((group) => group.items.map((entry) => ({
  value: `${entry.item}|${entry.size}`, label: `${entry.item}, ${entry.size}`, hint: formatRand(toCents(entry.price) ?? 0), group: group.title,
})));
type Show = "all" | "unpaid" | "paid" | "void";
const numberOf = (row: { number: string }) => Number(row.number.replace(/\D/g, "")) || 0;
// Keeps an invoice number or an amount on one line.
const Num = ({ children }: { children: React.ReactNode }) => <span className="inv-nowrap">{children}</span>;
const SHOW: { value: Show; label: string }[] = [{ value: "all", label: "All invoices" }, { value: "unpaid", label: "Not paid" }, { value: "paid", label: "Paid" }, { value: "void", label: "Void" }];
const TABS: { view: View; label: string }[] = [{ view: "new", label: "New invoice" }, { view: "saved", label: "Saved invoices" }, { view: "setup", label: "Set-up" }];
const NEW_CUSTOMER = "new";

// Dates follow South Africa, whatever the phone or computer is set to.
function dayFromNow(days: number) {
  return new Date(Date.now() + (2 + days * 24) * 3600 * 1000).toISOString().slice(0, 10);
}
function blankForm() {
  return { order_id: "", bill_to_name: "", bill_to_email: "", bill_to_phone: "", bill_to_address: "", issue_date: dayFromNow(0), due_date: "", discount: "", amount_paid: "", notes: "" };
}
function blankItem(key: number): ItemDraft { return { key, description: "", quantity: "1", unit_price: "" }; }
function isBlank(item: ItemDraft) { return !item.description.trim() && !item.unit_price.trim(); }
const blankTemplate = { open: false, name: "", note: "", taken: false, failed: false };

const downloadInvoice = (id: string, number: string) => saveFile(`/api/invoices/${id}/pdf`, `${number}.pdf`);

export default function InvoiceDesk({ invoices, orders, customers, savedCustomers, templates, settings, seller: sellerNow, vatRate: vatNow, startOrderId, startQuote = null, startCustomer = null }: {
  invoices: InvoiceRow[]; orders: InvoiceOrder[]; customers: InvoiceCustomer[]; savedCustomers: SavedCustomer[]; templates: InvoiceTemplate[];
  settings: InvoiceSettings; seller: InvoiceSeller; vatRate: number; startOrderId: string; startQuote?: { description: string; price: string } | null;
  startCustomer?: { pick: string; name: string; email: string; phone: string } | null;
}) {
  const router = useRouter();
  const customerFor = (order: InvoiceOrder) => (customers.some((entry) => entry.id === order.customer_id) ? `site:${order.customer_id}` : order.customer_name ? "order" : "");
  const orderForm = (order: InvoiceOrder) => ({
    ...blankForm(), order_id: order.id, bill_to_name: order.customer_name, bill_to_email: order.customer_email, bill_to_phone: order.customer_phone,
    bill_to_address: order.delivery_address, due_date: order.occasion_date && order.occasion_date >= dayFromNow(0) ? order.occasion_date : "", amount_paid: order.paid,
  });
  const startOrder = orders.find((order) => order.id === startOrderId);
  const [view, setView] = useState<View>("new");
  const [form, setForm] = useState(() => (startOrder ? orderForm(startOrder) : startCustomer ? { ...blankForm(), bill_to_name: startCustomer.name, bill_to_email: startCustomer.email, bill_to_phone: startCustomer.phone } : blankForm()));
  const [items, setItems] = useState<ItemDraft[]>(() => [startQuote ? { key: 1, description: startQuote.description, quantity: "1", unit_price: startQuote.price } : startOrder ? { key: 1, description: startOrder.title, quantity: "1", unit_price: startOrder.total } : blankItem(1)]);
  const [customer, setCustomer] = useState(startOrder ? customerFor(startOrder) : startCustomer?.pick ?? "");
  const [editCustomer, setEditCustomer] = useState(false);
  const [nextKey, setNextKey] = useState(2);
  // The new invoice is three short pages: who it is for, what they bought, payment.
  const [step, setStep] = useState(1);
  const [pickDate, setPickDate] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [requestId, setRequestId] = useState("");
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState<{ text: string; field?: string } | null>(null);
  const [formNote, setFormNote] = useState(startOrderId && !startOrder ? "That order could not be found, so this invoice starts empty." : startQuote ? "The price you worked out is filled in. Check each page, then preview it." : "");
  const [saved, setSaved] = useState<{ id: string; number: string; already?: boolean; warnings: string[] } | null>(null);
  // What was just done here, shown at once while the list is read again.
  const [added, setAdded] = useState<InvoiceRow[]>([]);
  const [voided, setVoided] = useState<string[]>([]);
  const [payments, setPayments] = useState<Record<string, Partial<InvoiceRow>>>({});
  const [paying, setPaying] = useState("");
  const [paidDay, setPaidDay] = useState("");
  const [paidSum, setPaidSum] = useState("");
  // A saved invoice being changed: it keeps its number, business details and VAT rate.
  const [editing, setEditing] = useState<{ id: string; data: SavedView } | null>(null);
  const seller = editing?.data.seller ?? sellerNow, vatRate = editing?.data.vat_rate ?? vatNow;
  const [show, setShow] = useState<Show>("all");
  const [search, setSearch] = useState("");
  const [voiding, setVoiding] = useState("");
  const [deleting, setDeleting] = useState("");
  // Deleted invoices and the new numbers of those after them, until the list is fetched again.
  const [shifted, setShifted] = useState<{ base: InvoiceRow[]; removed: string[]; numbers: Record<string, string> }>({ base: [], removed: [], numbers: {} });
  const [listNote, setListNote] = useState("");
  // The invoice open in the preview, and its details (read each time it opens).
  const [viewing, setViewing] = useState("");
  const [viewData, setViewData] = useState<{ id: string; data?: SavedView; error?: string } | null>(null);
  const [viewRound, setViewRound] = useState(0);
  const pushedView = useRef(false);
  const [template, setTemplate] = useState(blankTemplate);
  const heading = useRef<HTMLHeadingElement>(null);

  // Back on the phone moves preview > form, or between tabs, and never loses
  // what was typed.
  useEffect(() => {
    const read = (): View => { const hash = window.location.hash.slice(1); return hash === "preview" || hash === "saved" || hash === "setup" ? hash : hash.startsWith("invoice-") ? "saved" : "new"; };
    const stepOf = (hash: string) => (hash === "step-3" ? 3 : hash === "step-2" ? 2 : 1);
    const first = read();
    // A link straight to one invoice, for example from a customer's page.
    const linked = window.location.hash.startsWith("#invoice-") ? window.location.hash.slice("#invoice-".length) : "";
    if (linked) setViewing(linked);
    window.history.replaceState(null, "", window.location.pathname + (linked ? `#invoice-${linked}` : first === "saved" || first === "setup" ? `#${first}` : ""));
    if (first === "saved" || first === "setup") setView(first);
    const back = () => {
      const hash = window.location.hash.slice(1);
      if (!hash.startsWith("invoice-")) pushedView.current = false;
      setViewing(hash.startsWith("invoice-") ? hash.slice("invoice-".length) : "");
      if (read() === "new") setStep(stepOf(hash));
      setView(read());
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  // Opening the list, or coming back to it, reads it again, so invoices made on
  // another phone or computer are there too.
  useEffect(() => {
    if (view !== "saved") return;
    router.refresh();
    const back = () => { if (document.visibilityState === "visible") router.refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [view, router]);
  function go(next: View, replace = false) {
    if (next === view && !replace) { if (viewing) closeInvoice(); return; }
    setViewing(""); pushedView.current = false;
    window.history[replace ? "replaceState" : "pushState"](null, "", window.location.pathname + (next === "new" ? "" : `#${next}`));
    if (next === "new") setStep(1);
    setView(next);
    window.scrollTo({ top: 0 });
    window.setTimeout(() => heading.current?.focus({ preventScroll: true }), 0);
  }

  useEffect(() => {
    if (!viewing) return;
    let live = true;
    fetch(`/api/invoices/${viewing}/view`, { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({}));
        if (live) setViewData(response.ok ? { id: viewing, data } : { id: viewing, error: data.error || "The invoice could not be opened. Please try again." });
      })
      .catch(() => { if (live) setViewData({ id: viewing, error: "The invoice could not be opened. Check your connection and try again." }); });
    return () => { live = false; };
  }, [viewing, viewRound]);
  function openInvoice(id: string) {
    setPaying(""); setVoiding(""); setDeleting(""); setListNote(""); setViewData(null);
    window.history.pushState(null, "", `${window.location.pathname}#invoice-${id}`);
    pushedView.current = true;
    setViewing(id);
    window.scrollTo({ top: 0 });
    window.setTimeout(() => heading.current?.focus({ preventScroll: true }), 0);
  }
  function closeInvoice() {
    setPaying(""); setVoiding(""); setDeleting("");
    if (pushedView.current) { pushedView.current = false; window.history.back(); return; }
    window.history.replaceState(null, "", `${window.location.pathname}#saved`);
    setViewing("");
  }

  const set = (name: keyof ReturnType<typeof blankForm>, value: string) => { setForm((current) => ({ ...current, [name]: value })); setProblem(null); };
  const setItem = (key: number, name: "description" | "quantity" | "unit_price", value: string) => {
    setItems((list) => list.map((item) => (item.key === key ? { ...item, [name]: value } : item)));
    setProblem(null);
  };
  const dirty = Boolean(customer || form.order_id || form.bill_to_name.trim() || items.some((item) => !isBlank(item)));

  function addItems(added: Omit<ItemDraft, "key">[]) {
    const kept = items.filter((item) => !isBlank(item));
    const room = added.slice(0, MAX_ITEMS - kept.length);
    setItems([...kept, ...room.map((item, index) => ({ ...item, key: nextKey + index }))]);
    setNextKey(nextKey + room.length);
    setProblem(null);
    setFormNote(room.length < added.length ? `An invoice can have up to ${MAX_ITEMS} items, so some were left out.` : "");
  }
  function clearForm() {
    setEditing(null);
    setForm(blankForm()); setItems([blankItem(nextKey)]); setNextKey(nextKey + 1); setCustomer(""); setEditCustomer(false); setStep(1);
    setRequestId(""); setPickDate(false); setMoreOpen(false); setProblem(null); setFormNote(""); setTemplate(blankTemplate);
  }
  function chooseOrder(id: string) {
    const order = orders.find((entry) => entry.id === id);
    setProblem(null); setFormNote("");
    if (!order) { set("order_id", ""); return; }
    setForm((current) => ({ ...orderForm(order), issue_date: current.issue_date, notes: current.notes, discount: current.discount }));
    setItems([{ key: nextKey, description: order.title, quantity: "1", unit_price: order.total }]);
    setNextKey(nextKey + 1);
    setCustomer(customerFor(order)); setEditCustomer(false); setPickDate(false);
  }
  function chooseCustomer(value: string) {
    const [kind, id] = value.split(":");
    const person = kind === "site" ? customers.find((entry) => entry.id === id) : kind === "saved" ? savedCustomers.find((entry) => entry.id === id) : undefined;
    setCustomer(value); setEditCustomer(false); setProblem(null);
    setForm((current) => ({ ...current, bill_to_name: person?.name ?? "", bill_to_email: person?.email ?? "", bill_to_phone: person?.phone ?? "", bill_to_address: "" }));
    if (value === NEW_CUSTOMER) window.setTimeout(() => document.querySelector<HTMLElement>('[data-field="bill_to_name"]')?.focus(), 0);
  }
  function applyTemplate(id: string) {
    const chosen = templates.find((entry) => entry.id === id);
    if (!chosen) return;
    addItems(chosen.items.map((item) => ({ description: item.description, quantity: String(item.quantity), unit_price: item.unit_price })));
    setForm((current) => ({ ...current, discount: current.discount || chosen.discount, notes: current.notes || chosen.notes }));
    setFormNote(`“${chosen.name}” was added.${chosen.items.some((item) => !item.unit_price) ? " Fill in the missing prices." : ""}`);
  }
  async function copyInvoice(row: InvoiceRow) {
    setBusy(`copy-${row.id}`); setListNote("");
    try {
      const response = await fetch(`/api/invoices/${row.id}`);
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setListNote(data.error || "The invoice could not be copied. Please try again."); return; }
      const money = (cents: number) => (cents ? (cents / 100).toFixed(2) : "");
      const same = (entry: { name: string; email: string }) => entry.name === data.bill_to_name && entry.email === data.bill_to_email;
      const site = customers.find(same), kept = savedCustomers.find(same);
      clearForm();
      setForm({
        ...blankForm(), order_id: data.order_id ?? "", bill_to_name: data.bill_to_name, bill_to_email: data.bill_to_email, bill_to_phone: data.bill_to_phone,
        bill_to_address: data.bill_to_address, discount: money(data.discount_cents), amount_paid: money(data.amount_paid_cents), notes: data.notes,
      });
      setCustomer(site ? `site:${site.id}` : kept ? `saved:${kept.id}` : "order");
      setItems(data.items.map((item: { description: string; quantity: number; unit_price_cents: number }, index: number) => ({
        key: nextKey + 1 + index, description: item.description, quantity: String(item.quantity), unit_price: (item.unit_price_cents / 100).toFixed(2),
      })));
      setNextKey(nextKey + 1 + data.items.length);
      setSaved(null);
      setFormNote(`Copied from ${row.number}. Change what you need, then preview it.`);
      go("new");
    } catch { setListNote("The invoice could not be copied. Check your connection and try again."); }
    finally { setBusy(""); }
  }

  async function editInvoice(row: InvoiceRow) {
    setBusy(`edit-${row.id}`); setListNote("");
    try {
      const response = await fetch(`/api/invoices/${row.id}/view`, { cache: "no-store" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) { setListNote(data.error || "The invoice could not be opened. Please try again."); return; }
      const { value } = data as SavedView;
      const money = (cents: number) => (cents ? (cents / 100).toFixed(2) : "");
      const same = (entry: { name: string; email: string }) => entry.name === value.bill_to_name && entry.email === value.bill_to_email;
      const site = customers.find(same), kept = savedCustomers.find(same);
      clearForm();
      setEditing({ id: row.id, data });
      setForm({
        ...blankForm(), order_id: value.order_id ?? "", bill_to_name: value.bill_to_name, bill_to_email: value.bill_to_email, bill_to_phone: value.bill_to_phone, bill_to_address: value.bill_to_address,
        issue_date: value.issue_date, due_date: value.due_date ?? "", discount: money(value.discount_cents), amount_paid: money(value.amount_paid_cents), notes: value.notes,
      });
      setCustomer(site ? `site:${site.id}` : kept ? `saved:${kept.id}` : "order");
      setItems(value.items.map((item, index) => ({ key: nextKey + 1 + index, description: item.description, quantity: String(item.quantity), unit_price: (item.unit_price_cents / 100).toFixed(2) })));
      setNextKey(nextKey + 1 + value.items.length);
      setSaved(null);
      setFormNote(`You are editing ${row.number}. Change what you need, then save it.`);
      go("new");
    } catch { setListNote("The invoice could not be opened. Check your connection and try again."); }
    finally { setBusy(""); }
  }
  function stopEditing() { clearForm(); go("saved"); }

  const raw = { ...form, items: items.map(({ description, quantity, unit_price }) => ({ description, quantity, unit_price })) };
  const parsed = parseInvoice(raw, vatRate);
  const running = invoiceTotals({
    items: items.map((item) => ({ description: "", quantity: Number(item.quantity) || 0, unit_price_cents: toCents(item.unit_price) ?? 0 })),
    discount_cents: toCents(form.discount) ?? 0, amount_paid_cents: toCents(form.amount_paid) ?? 0,
  }, vatRate);

  // Which page each field is on, so a problem opens the right page.
  const pageOf = (field?: string) => (!field ? 3 : ["bill_to_name", "bill_to_email", "bill_to_phone"].includes(field) ? 1 : field === "items" || field.startsWith("item-") ? 2 : 3);
  function showStep(next: number) {
    window.history.pushState(null, "", `${window.location.pathname}${next > 1 ? `#step-${next}` : ""}`);
    setStep(next); setProblem(null);
    window.scrollTo({ top: 0 });
    window.setTimeout(() => heading.current?.focus({ preventScroll: true }), 0);
  }
  function stepBack() {
    setProblem(null);
    if (window.location.hash === `#step-${step}`) { window.history.back(); return; }
    window.history.replaceState(null, "", `${window.location.pathname}${step - 1 > 1 ? `#step-${step - 1}` : ""}`);
    setStep(step - 1); window.scrollTo({ top: 0 });
  }
  function nextStep() {
    if (step === 1 && !form.bill_to_name.trim()) {
      setProblem({ text: customer ? "Enter the customer's name." : "Choose a customer, or add a new one.", field: "bill_to_name" });
      window.setTimeout(() => document.querySelector<HTMLElement>('[data-field="bill_to_name"]')?.focus(), 0);
      return;
    }
    if ("error" in parsed && pageOf(parsed.field) === step) {
      const field = parsed.field;
      if (field && ["bill_to_email", "bill_to_phone"].includes(field)) setEditCustomer(true);
      setProblem({ text: parsed.error, field });
      window.setTimeout(() => document.querySelector<HTMLElement>(`[data-field="${field}"]`)?.focus(), 0);
      return;
    }
    showStep(step + 1);
  }

  function openPreview(event: FormEvent) {
    event.preventDefault();
    if (step < 3) { nextStep(); return; }
    if ("error" in parsed) {
      const field = parsed.field;
      if (pageOf(field) !== step) { window.history.replaceState(null, "", `${window.location.pathname}${pageOf(field) > 1 ? `#step-${pageOf(field)}` : ""}`); setStep(pageOf(field)); }
      setProblem({ text: field === "bill_to_name" && !customer ? "Choose a customer, or add a new one." : parsed.error, field });
      if (field && ["bill_to_address", "issue_date", "discount", "notes"].includes(field)) setMoreOpen(true);
      if (field && ["bill_to_email", "bill_to_phone"].includes(field)) setEditCustomer(true);
      if (field === "due_date") setPickDate(true);
      window.setTimeout(() => {
        const target = document.querySelector<HTMLElement>(`[data-field="${field}"]`);
        target?.focus({ preventScroll: true });
        target?.scrollIntoView({ block: "center" });
      }, 0);
      return;
    }
    setProblem(null);
    go("preview");
  }

  // Only once the invoice is saved and downloaded: new people are added to the
  // saved customers, and saved people whose details were edited are updated.
  async function rememberCustomer(): Promise<string> {
    const savedId = customer.startsWith("saved:") ? customer.slice(6) : "";
    if (!(customer === NEW_CUSTOMER || (savedId && editCustomer))) return "";
    try {
      const response = await fetch("/api/invoices/customers", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: savedId || undefined, name: form.bill_to_name, phone: form.bill_to_phone, email: form.bill_to_email }),
      });
      if (response.ok) return "";
      const result = await response.json().catch(() => ({}));
      return result.error || "The customer's details were not saved for next time.";
    } catch { return "The customer's details were not saved for next time."; }
  }

  async function saveChanges() {
    if (busy || !editing || "error" in parsed) return;
    const { id, data } = editing, { value, totals } = parsed;
    const number = list.find((row) => row.id === id)?.number ?? data.number;
    setBusy("save"); setProblem(null);
    try {
      const response = await fetch(`/api/invoices/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...raw, opened: { total_cents: data.totals.total_cents, amount_paid_cents: data.totals.amount_paid_cents } }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setProblem({ text: result.error || "The invoice was not changed. Please try again." }); return; }
      setPayments((all) => ({ ...all, [id]: {
        bill_to_name: value.bill_to_name, issue_date: value.issue_date, due_date: value.due_date ?? "", total_cents: totals.total_cents, balance_cents: totals.balance_cents, paid_on: result.paid_on ?? "",
      } }));
      clearForm(); setSearch(""); setShow("all");
      go("saved", true);
      openInvoice(id);
      setListNote([`${number} is updated. If the customer already has it, download it and send it again.`, await rememberCustomer()].filter(Boolean).join(" "));
      router.refresh();
    } catch { setProblem({ text: "The changes may not have been saved. Check your connection and try again." }); }
    finally { setBusy(""); }
  }

  async function save() {
    if (busy || "error" in parsed) return;
    setBusy("save"); setProblem(null);
    // Kept until it succeeds, so trying again after a lost connection cannot make two.
    const id = requestId || crypto.randomUUID();
    setRequestId(id);
    try {
      const response = await fetch("/api/invoices", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...raw, request_id: id, preview: { total_cents: parsed.totals.total_cents, seller } }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setProblem({ text: result.error || "The invoice was not saved. Please try again." });
        if (result.details_changed) router.refresh();
        return;
      }
      if (!result.already_created) {
        const { value, totals } = parsed;
        setAdded((list) => [{
          id: result.id, number: result.number, status: "issued", bill_to_name: value.bill_to_name, issue_date: value.issue_date,
          total_cents: totals.total_cents, balance_cents: totals.balance_cents, due_date: value.due_date ?? "", paid_on: totals.balance_cents ? "" : value.issue_date,
        }, ...list]);
      }
      setSaved({ id: result.id, number: result.number, already: result.already_created, warnings: [] });
      clearForm();
      setListNote(""); setSearch("");
      go("saved", true);
      const downloaded = await downloadInvoice(result.id, result.number);
      const kept = await rememberCustomer();
      const warnings = [downloaded, kept].filter(Boolean);
      setSaved((current) => (current && current.id === result.id ? { ...current, warnings } : current));
      router.refresh();
    } catch {
      setProblem({ text: "The invoice may not have been saved. Check your connection, then press Save and download again. It will not be made twice." });
    } finally { setBusy(""); }
  }

  async function saveTemplate(replace = false) {
    setBusy("template"); setTemplate((current) => ({ ...current, note: "", failed: false }));
    try {
      const response = await fetch("/api/invoices/templates", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: template.name, items: raw.items, discount: form.discount, notes: form.notes, replace }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) { setTemplate({ ...blankTemplate, note: result.message }); router.refresh(); }
      else setTemplate((current) => ({ ...current, note: result.error || "The template was not saved. Please try again.", taken: Boolean(result.name_taken), failed: true }));
    } catch { setTemplate((current) => ({ ...current, note: "The template was not saved. Check your connection and try again.", taken: false, failed: true })); }
    finally { setBusy(""); }
  }
  async function voidInvoice(row: InvoiceRow) {
    setBusy(row.id); setListNote("");
    try {
      const response = await fetch(`/api/invoices/${row.id}/void`, { method: "POST" });
      const result = await response.json().catch(() => ({}));
      setListNote(response.ok ? `${row.number} is now void. Use Copy to make a corrected one.` : result.error || "The invoice was not changed.");
      if (response.ok) { setVoiding(""); setVoided((list) => [...list, row.id]); setViewRound((round) => round + 1); router.refresh(); }
    } catch { setListNote("The invoice was not changed. Check your connection and try again."); }
    finally { setBusy(""); }
  }

  async function deleteInvoice(row: InvoiceRow, later: InvoiceRow[]) {
    setBusy(`delete-${row.id}`); setListNote("");
    try {
      const response = await fetch(`/api/invoices/${row.id}`, { method: "DELETE" });
      const result = await response.json().catch(() => ({}));
      if (!response.ok && response.status !== 404) { setListNote(result.error || "The invoice was not deleted."); return; }
      // Every invoice after it moves up one number, straight away.
      const moved = Object.fromEntries(later.map((entry) => [entry.id, invoiceNumber(numberOf(entry) - 1)]));
      setShifted((current) => {
        const same = current.base === invoices;
        return { base: invoices, removed: [...(same ? current.removed : []), row.id], numbers: { ...(same ? current.numbers : {}), ...moved } };
      });
      setAdded((rows) => rows.filter((entry) => entry.id !== row.id).map((entry) => (moved[entry.id] ? { ...entry, number: moved[entry.id] } : entry)));
      if (saved?.id === row.id) setSaved(null);
      setDeleting("");
      if (viewing === row.id) closeInvoice();
      setListNote(response.ok ? `${row.number} is deleted.${later.length ? ` The invoices after it moved up one number.` : ""}` : "This invoice was already deleted.");
      router.refresh();
    } catch { setListNote("The invoice was not deleted. Check your connection and try again."); }
    finally { setBusy(""); }
  }

  async function savePayment(row: InvoiceRow) {
    setBusy(`paid-${row.id}`); setListNote("");
    try {
      const response = await fetch(`/api/invoices/${row.id}/paid`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: paidSum, on: paidDay }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setListNote(result.error || "The invoice was not changed."); return; }
      setPayments((all) => ({ ...all, [row.id]: { ...all[row.id], balance_cents: row.total_cents - result.amount_paid_cents, paid_on: result.paid_on ?? "" } }));
      setPaying("");
      setViewRound((round) => round + 1);
      const left = row.total_cents - result.amount_paid_cents;
      setListNote(left ? `Saved. ${formatRand(left)} is still owed on ${row.number}.` : `${row.number} is paid in full.`);
      router.refresh();
    } catch { setListNote("The invoice was not changed. Check your connection and try again."); }
    finally { setBusy(""); }
  }

  const order = orders.find((entry) => entry.id === form.order_id);
  const dueChoices: BrandOption[] = [
    { value: "", label: "No due date" }, { value: dayFromNow(0), label: "Today" },
    { value: dayFromNow(7), label: "In 7 days", hint: prettyInvoiceDate(dayFromNow(7)) }, { value: dayFromNow(14), label: "In 14 days", hint: prettyInvoiceDate(dayFromNow(14)) },
    ...(order?.occasion_date && order.occasion_date > dayFromNow(0) ? [{ value: order.occasion_date, label: "On the order date", hint: prettyInvoiceDate(order.occasion_date) }] : []),
  ].filter((option, index, all) => all.findIndex((other) => other.value === option.value) === index);
  const dueListed = dueChoices.some((option) => option.value === form.due_date);
  const bad = (field: string) => ({ "data-field": field, "aria-invalid": problem?.field === field || undefined, "aria-describedby": problem?.field === field ? "invoice-problem" : undefined });
  const problemLine = problem && <p id="invoice-problem" role="alert" className="inv-problem">{problem.text}</p>;
  const typing = customer === NEW_CUSTOMER || editCustomer;
  const term = search.trim().toLowerCase();
  const local = shifted.base === invoices ? shifted : { removed: [] as string[], numbers: {} as Record<string, string> };
  const list = [...added.filter((row) => !invoices.some((entry) => entry.id === row.id)), ...invoices]
    .filter((row) => !local.removed.includes(row.id))
    .map((row) => ({ ...row, ...(local.numbers[row.id] ? { number: local.numbers[row.id] } : {}), ...(payments[row.id] ?? {}), ...(voided.includes(row.id) ? { status: "void" as const } : {}) }));
  const after = (row: InvoiceRow) => list.filter((entry) => numberOf(entry) > numberOf(row)).sort((a, b) => numberOf(a) - numberOf(b));
  const kind = (row: InvoiceRow): Show => (row.status === "void" ? "void" : row.balance_cents ? "unpaid" : "paid");
  const shown = list.filter((row) => (show === "all" || kind(row) === show) && (!term || `${row.number} ${row.bill_to_name}`.toLowerCase().includes(term)));
  const owing = list.filter((row) => kind(row) === "unpaid");
  const late = owing.filter((row) => row.due_date && row.due_date < dayFromNow(0));
  const sum = (rows: InvoiceRow[]) => formatRand(rows.reduce((total, row) => total + row.balance_cents, 0));
  const many = (rows: InvoiceRow[]) => `${rows.length} ${rows.length === 1 ? "invoice" : "invoices"}`;
  const state = (row: InvoiceRow) => (row.status === "void" ? "Void"
    : row.balance_cents === 0 ? (row.paid_on ? `Paid on ${prettyInvoiceDate(row.paid_on)}` : "Paid")
      : `${formatRand(row.balance_cents)} ${row.due_date && row.due_date < dayFromNow(0) ? `overdue since ${prettyInvoiceDate(row.due_date)}` : "to be paid"}`);

  if (view === "preview" && !("error" in parsed)) {
    return (
      <div className="inv">
        <h2 ref={heading} tabIndex={-1} className="inv-title">Check the invoice</h2>
        <InvoicePreview seller={seller} value={parsed.value} totals={parsed.totals} vatRate={vatRate} number={editing ? list.find((row) => row.id === editing.id)?.number ?? editing.data.number : undefined} />
        {!seller.payment_details && <p className="inv-note">No bank details yet. Add them under Set-up so customers know how to pay.</p>}
        {editing ? null : template.open ? (
          <form className="surface-card inv-card" onSubmit={(event) => { event.preventDefault(); void saveTemplate(); }}>
            <label className="inv-field"><span>Template name</span><input value={template.name} maxLength={60} placeholder="For example: Birthday cake with topper" onChange={(event) => setTemplate((current) => ({ ...current, name: event.target.value, taken: false, note: "" }))} /></label>
            <p className="inv-hint">Saves the items and prices, not the customer.</p>
            <div className="inv-actions">
              {template.taken
                ? <button type="button" className="inv-button" disabled={busy === "template"} onClick={() => saveTemplate(true)}>Replace it</button>
                : <button type="submit" className="inv-button" disabled={busy === "template"}>{busy === "template" ? "Saving..." : "Save template"}</button>}
              <button type="button" className="inv-button inv-button--quiet" onClick={() => setTemplate(blankTemplate)}>Cancel</button>
            </div>
          </form>
        ) : <div><button type="button" className="inv-button inv-button--quiet" onClick={() => setTemplate({ ...blankTemplate, open: true })}>Save as a template</button></div>}
        {template.note && <p role={template.failed ? "alert" : "status"} className={template.failed ? "inv-problem" : "inv-note"}>{template.note}{template.taken ? " Replace it, or type another name." : ""}</p>}
        <div className="inv-bar">
          {problemLine}
          <div className="inv-bar__row">
            <button type="button" className="inv-button inv-button--quiet" disabled={busy === "save"} onClick={() => window.history.back()}>Back and edit</button>
            <button type="button" className="inv-button" disabled={busy === "save"} onClick={editing ? saveChanges : save}>{busy === "save" ? "Saving..." : editing ? "Save changes" : "Save and download"}</button>
          </div>
        </div>
      </div>
    );
  }
  const tab = view === "preview" ? "new" : view;

  return (
    <div className="inv">
      <div role="tablist" aria-label="Invoices" className="inv-tabs">
        {TABS.map((entry) => (
          <button key={entry.view} type="button" role="tab" id={`inv-tab-${entry.view}`} aria-selected={tab === entry.view} aria-controls="inv-panel" onClick={() => go(entry.view)}>{entry.view === "new" && editing ? "Edit invoice" : entry.label}</button>
        ))}
      </div>
      <div role="tabpanel" id="inv-panel" aria-labelledby={`inv-tab-${tab}`} className="inv">
        {tab === "setup" && <><h2 ref={heading} tabIndex={-1} className="sr-only">Set-up</h2><InvoiceSetup settings={settings} templates={templates} customers={savedCustomers} onUseTemplate={(id) => { applyTemplate(id); go("new"); }} /></>}

        {tab === "saved" && viewing && (() => {
          const row = list.find((entry) => entry.id === viewing);
          if (!row) return (
            <section className="inv-view">
              <div><button type="button" className="inv-link inv-view__back" onClick={closeInvoice}>All invoices</button></div>
              <p className="inv-hint">This invoice is no longer here.</p>
            </section>
          );
          const open = viewData?.id === row.id ? viewData : null;
          return (
            <section className="inv-view" aria-labelledby="inv-view-title">
              <div><button type="button" className="inv-link inv-view__back" onClick={closeInvoice}>All invoices</button></div>
              <header className="inv-view__head">
                <h2 id="inv-view-title" ref={heading} tabIndex={-1}><strong>{row.number}</strong> {row.bill_to_name}</h2>
                <p className={`inv-state is-${kind(row)} ${late.some((entry) => entry.id === row.id) ? "is-late" : ""}`}>{state(row)}</p>
              </header>
              {listNote && <p role="status" className="inv-note">{listNote}</p>}
              <div className="inv-actions inv-view__main">
                {row.status === "issued" && <button type="button" className={`inv-button ${kind(row) === "paid" ? "inv-button--quiet" : ""}`} aria-expanded={paying === row.id} onClick={() => { const paid = row.total_cents - row.balance_cents; setPaidSum(paid ? (paid / 100).toFixed(2) : ""); setPaidDay(dayFromNow(0)); setVoiding(""); setDeleting(""); setPaying(paying === row.id ? "" : row.id); }}>Update payment</button>}
                {row.status === "issued" && <button type="button" className="inv-button inv-button--quiet" disabled={busy === `edit-${row.id}`} onClick={() => editInvoice(row)}>{busy === `edit-${row.id}` ? "Opening..." : "Edit"}</button>}
                <button type="button" className={`inv-button ${kind(row) === "paid" ? "" : "inv-button--quiet"}`} disabled={busy === `pdf-${row.id}`} onClick={async () => { setBusy(`pdf-${row.id}`); setListNote(await downloadInvoice(row.id, row.number)); setBusy(""); }}>{busy === `pdf-${row.id}` ? "Downloading..." : "Download"}</button>
              </div>
              {paying === row.id && (
                <div role="group" aria-label={`Payment on ${row.number}`} className="inv-confirm">
                  <div className="inv-field"><span>How much have they paid so far?</span><MoneyInput aria-label="Paid so far" value={paidSum} onChange={setPaidSum} /></div>
                  <div className="inv-actions">
                    <button type="button" className="inv-button inv-button--quiet" onClick={() => setPaidSum((Math.round(row.total_cents / 2) / 100).toFixed(2))}>Half</button>
                    <button type="button" className="inv-button inv-button--quiet" onClick={() => setPaidSum((row.total_cents / 100).toFixed(2))}>All of it</button>
                  </div>
                  <p aria-live="polite">{(toCents(paidSum) ?? 0) > row.total_cents ? `That is more than the invoice total of ${formatRand(row.total_cents)}.` : <>Still owed: <strong>{formatRand(row.total_cents - (toCents(paidSum) ?? 0))}</strong></>}</p>
                  <div className="inv-field"><span>Paid on</span><BrandDate label="Paid on" value={paidDay} max={dayFromNow(0)} onChange={setPaidDay} /></div>
                  <div className="inv-actions">
                    <button type="button" className="inv-button" disabled={busy === `paid-${row.id}` || !paidDay || (toCents(paidSum) ?? 0) > row.total_cents} onClick={() => savePayment(row)}>{busy === `paid-${row.id}` ? "Saving..." : "Save payment"}</button>
                    <button type="button" className="inv-button inv-button--quiet" onClick={() => setPaying("")}>Cancel</button>
                  </div>
                </div>
              )}
              {open?.data ? <InvoicePreview seller={open.data.seller} value={open.data.value} totals={open.data.totals} vatRate={open.data.vat_rate} number={row.number} status={row.status} />
                : open?.error ? <p role="alert" className="inv-problem">{open.error}</p>
                  : <p className="inv-hint" role="status">Opening the invoice...</p>}
              <section className="inv-view__more" aria-label="Other options">
                <p className="inv-hint">Other options</p>
                <div className="inv-view__links">
                  <button type="button" className="inv-link" disabled={busy === `copy-${row.id}`} onClick={() => copyInvoice(row)}>Make a copy</button>
                  {row.status === "issued" && <button type="button" className="inv-link" onClick={() => { setPaying(""); setDeleting(""); setVoiding(voiding === row.id ? "" : row.id); }}>Void</button>}
                  <button type="button" className="inv-link inv-link--bad" onClick={() => { setPaying(""); setVoiding(""); setDeleting(deleting === row.id ? "" : row.id); }}>Delete</button>
                </div>
                {voiding === row.id && (
                  <div role="group" aria-label={`Void ${row.number}?`} className="inv-confirm">
                    <p>Void {row.number}? It stays in the list, marked Void. This cannot be undone.</p>
                    <div className="inv-actions">
                      <button type="button" className="inv-button" disabled={busy === row.id} onClick={() => voidInvoice(row)}>Yes, void it</button>
                      <button type="button" className="inv-button inv-button--quiet" onClick={() => setVoiding("")}>Keep it</button>
                    </div>
                  </div>
                )}
                {deleting === row.id && (() => {
                  const later = after(row), paidSoFar = row.status === "issued" ? row.total_cents - row.balance_cents : 0;
                  return (
                    <div role="group" aria-label={`Delete ${row.number}?`} className="inv-confirm">
                      <p>
                        Delete <Num>{row.number}</Num>? It is removed for good and no longer counts in Analytics{paidSoFar > 0 ? <>, nor does the <Num>{formatRand(paidSoFar)}</Num> paid on it</> : ""}.
                        {later.length === 1 && <> <Num>{later[0].number}</Num> becomes <Num>{row.number}</Num>. Copies already downloaded keep their old number.</>}
                        {later.length > 1 && <> <Num>{later[0].number}</Num> to <Num>{later[later.length - 1].number}</Num> become <Num>{row.number}</Num> to <Num>{invoiceNumber(numberOf(later[later.length - 1]) - 1)}</Num>. Copies already downloaded keep their old number.</>}
                        {" "}This cannot be undone.
                      </p>
                      <div className="inv-actions">
                        <button type="button" className="inv-button" disabled={busy === `delete-${row.id}`} onClick={() => deleteInvoice(row, later)}>{busy === `delete-${row.id}` ? "Deleting..." : "Yes, delete it"}</button>
                        <button type="button" className="inv-button inv-button--quiet" onClick={() => setDeleting("")}>Keep it</button>
                      </div>
                    </div>
                  );
                })()}
              </section>
            </section>
          );
        })()}

        {tab === "saved" && !viewing && (
          <>
            <h2 ref={heading} tabIndex={-1} className="sr-only">Saved invoices</h2>
            {saved && (
              <section className="inv-note inv-saved" role="status">
                <p>{saved.already ? `${saved.number} was already saved by your earlier try. If you changed anything after that, open it and press Edit.` : saved.warnings.length ? `${saved.number} is saved.` : `${saved.number} is saved. Your download has started.`}</p>
                {saved.warnings.map((warning) => <p key={warning} className="inv-problem">{warning}</p>)}
              </section>
            )}
            <p className="inv-hint">{owing.length ? `${sum(owing)} still to be paid on ${many(owing)}.${late.length ? ` ${sum(late)} of that is overdue.` : ""}` : list.length ? "Every invoice is paid." : ""}</p>
            <div className="inv-find">
            <label className="inv-field"><span className="sr-only">Find by number or customer</span><input type="search" placeholder="Find by number or customer" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <BrandSelect label="Show" searchable={false} value={show} options={SHOW} onChange={(value) => setShow(value as Show)} />
            </div>
            {listNote && <p role="status" className="inv-note">{listNote}</p>}
            {shown.length === 0 ? <p className="inv-hint">{list.length ? "No invoices to show here." : "No invoices yet. The first one you save will appear here."}</p> : (
              <ul className="inv-list">
                {shown.map((row) => (
                  <li key={row.id}>
                    <button type="button" className={`surface-card inv-row inv-row--open ${row.status === "void" ? "is-void" : ""}`} onClick={() => openInvoice(row.id)}>
                      <span className="inv-row__main">
                        <span className="inv-row__line"><strong>{row.number}</strong> {row.bill_to_name}</span>
                        <span className="inv-row__line inv-hint">{prettyInvoiceDate(row.issue_date)} · {formatRand(row.total_cents)}</span>
                        <span className={`inv-row__line inv-state is-${kind(row)} ${late.some((entry) => entry.id === row.id) ? "is-late" : ""}`}>{state(row)}</span>
                      </span>
                      <span className="inv-row__go" aria-hidden="true">View</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}

        {tab === "new" && (
          <form className="inv" onSubmit={openPreview} aria-label={editing ? "Edit the invoice" : "Create an invoice"} noValidate>
            <h2 ref={heading} tabIndex={-1} className="sr-only">{editing ? "Edit invoice" : "New invoice"}</h2>
            {formNote && <p role="status" className="inv-note">{formNote}</p>}
            <p className="inv-progress" aria-live="polite">Step {step} of 3</p>
            {step === 1 && <section className="surface-card inv-card">
              <h3>Who is it for?</h3>
              <div className="inv-grid inv-grid--two">
                <div className="inv-field"><span>Customer</span>
                  <BrandSelect label="Customer" placeholder="Choose a customer" searchable field={typing ? undefined : "bill_to_name"} invalid={problem?.field === "bill_to_name" && !typing} value={customer} onChange={chooseCustomer} options={[
                    { value: NEW_CUSTOMER, label: "+ New customer" },
                    ...(customer === "order" ? [{ value: "order", label: form.bill_to_name, hint: form.bill_to_email || form.bill_to_phone }] : []),
                    ...savedCustomers.map((entry) => ({ value: `saved:${entry.id}`, label: entry.name, hint: [entry.phone, entry.email].filter(Boolean).join(" · "), group: "Saved customers" })),
                    ...customers.map((entry) => ({ value: `site:${entry.id}`, label: entry.name, hint: [entry.phone, entry.email].filter(Boolean).join(" · "), group: "Website customers" })),
                  ]} />
                </div>
                <div className="inv-field"><span>From an order (optional)</span>
                  <BrandSelect label="Order" searchable={orders.length > 6} value={form.order_id} onChange={chooseOrder} options={[
                    { value: "", label: "No order, start from scratch" },
                    ...orders.map((entry) => ({ value: entry.id, label: entry.customer_name || "No customer", hint: [entry.title, entry.occasion_date && prettyInvoiceDate(entry.occasion_date), entry.total && `R ${entry.total}`].filter(Boolean).join(" · ") })),
                  ]} />
                </div>
              </div>
              {typing && (
                <>
                  <div className="inv-grid inv-grid--three">
                    <label className="inv-field"><span>Name</span><input {...bad("bill_to_name")} value={form.bill_to_name} onChange={(event) => set("bill_to_name", event.target.value)} maxLength={120} autoComplete="off" /></label>
                    <label className="inv-field"><span>Phone (optional)</span><input {...bad("bill_to_phone")} type="tel" maxLength={40} value={form.bill_to_phone} onChange={(event) => set("bill_to_phone", event.target.value)} autoComplete="off" /></label>
                    <label className="inv-field"><span>Email (optional)</span><input {...bad("bill_to_email")} type="email" inputMode="email" autoCapitalize="none" maxLength={200} value={form.bill_to_email} onChange={(event) => set("bill_to_email", event.target.value)} autoComplete="off" /></label>
                  </div>
                  <p className="inv-hint">{customer === NEW_CUSTOMER ? "They are added to your saved customers when you save the invoice." : customer.startsWith("saved:") ? "Their saved details are updated when you save the invoice." : "This changes the invoice only, not their website account."}</p>
                </>
              )}
              {customer && !typing && (
                <div className="inv-person"><p>{[form.bill_to_phone, form.bill_to_email].filter(Boolean).join(" · ") || "No phone or email saved."}</p><button type="button" className="inv-link" onClick={() => setEditCustomer(true)}>Edit</button></div>
              )}
            </section>}

            {step === 2 && <section className="surface-card inv-card">
              <h3>What did they buy?</h3>
              <div className="inv-grid inv-grid--two">
                <div className="inv-field"><span>Add from the price list</span><BrandSelect label="Add from the price list" placeholder="Choose an item" searchable value="" options={PRICE_OPTIONS} disabled={items.length >= MAX_ITEMS && !items.some(isBlank)} onChange={(value) => {
                  const entry = PRICE_GROUPS.flatMap((group) => group.items).find((item) => `${item.item}|${item.size}` === value);
                  if (entry) addItems([{ description: `${entry.item}, ${entry.size}`, quantity: "1", unit_price: ((toCents(entry.price) ?? 0) / 100).toFixed(2) }]);
                }} /></div>
                <div className="inv-field"><span>Use a template</span><BrandSelect label="Use a template" placeholder={templates.length ? "Choose a template" : "None saved yet"} disabled={!templates.length} value="" onChange={applyTemplate} options={templates.map((entry) => ({ value: entry.id, label: entry.name, hint: entry.items.map((item) => item.description).join(", ").slice(0, 80) }))} /></div>
              </div>
              <ul className="inv-items" data-field="items" tabIndex={-1}>
                {items.map((item, index) => (
                  <li key={item.key} className="inv-item">
                    <label className="inv-field inv-item__what"><span>Item {index + 1}</span><input {...bad(`item-${index}-description`)} value={item.description} onChange={(event) => setItem(item.key, "description", event.target.value)} maxLength={200} autoComplete="off" /></label>
                    <div className="inv-field"><span id={`qty-${item.key}`}>Quantity</span><QuantityInput {...bad(`item-${index}-quantity`)} aria-labelledby={`qty-${item.key}`} name={`item ${index + 1}`} value={item.quantity} onChange={(value) => setItem(item.key, "quantity", value)} /></div>
                    <label className="inv-field"><span>Price each</span><MoneyInput {...bad(`item-${index}-unit_price`)} value={item.unit_price} onChange={(value) => setItem(item.key, "unit_price", value)} /></label>
                    <div className="inv-item__end">
                      <strong>{formatRand((Number(item.quantity) || 0) * (toCents(item.unit_price) ?? 0))}</strong>
                      {items.length > 1 && <button type="button" className="inv-link" aria-label={`Remove item ${index + 1}`} onClick={() => { setItems((list) => list.filter((entry) => entry.key !== item.key)); setProblem(null); }}>Remove</button>}
                    </div>
                  </li>
                ))}
              </ul>
              <div><button type="button" className="inv-button inv-button--quiet" disabled={items.length >= MAX_ITEMS} onClick={() => { setItems((list) => [...list, blankItem(nextKey)]); setNextKey(nextKey + 1); }}>+ Add another item</button></div>
            </section>}

            {step === 3 && <section className="surface-card inv-card">
              <h3>Payment</h3>
              <div className="inv-grid inv-grid--two">
                <label className="inv-field"><span>{editing ? "Paid so far" : "Deposit"}</span><MoneyInput {...bad("amount_paid")} value={form.amount_paid} onChange={(value) => set("amount_paid", value)} /></label>
                <div className="inv-field"><span>Payment due</span>
                  <BrandSelect label="Payment due" searchable={false} value={pickDate || !dueListed ? "pick" : form.due_date} options={[...dueChoices, { value: "pick", label: "Pick a date" }]} onChange={(value) => { setPickDate(value === "pick"); if (value !== "pick") set("due_date", value); }} />
                  {(pickDate || !dueListed) && <BrandDate label="Payment due date" field="due_date" invalid={problem?.field === "due_date"} describedBy={problem?.field === "due_date" ? "invoice-problem" : undefined} min={form.issue_date} value={form.due_date} onChange={(value) => set("due_date", value)} clearable />}
                </div>
              </div>
              <details className="inv-more" open={moreOpen} onToggle={(event) => setMoreOpen(event.currentTarget.open)}>
                <summary>More options</summary>
                <div className="inv-grid">
                  <div className="inv-grid inv-grid--two">
                    <label className="inv-field"><span>Discount</span><MoneyInput {...bad("discount")} value={form.discount} onChange={(value) => set("discount", value)} /></label>
                    <div className="inv-field"><span>Invoice date</span><BrandDate label="Invoice date" field="issue_date" invalid={problem?.field === "issue_date"} describedBy={problem?.field === "issue_date" ? "invoice-problem" : undefined} value={form.issue_date} onChange={(value) => set("issue_date", value)} /></div>
                  </div>
                  <label className="inv-field"><span>Customer address</span><input {...bad("bill_to_address")} maxLength={300} value={form.bill_to_address} onChange={(event) => set("bill_to_address", event.target.value)} autoComplete="off" /></label>
                  <label className="inv-field"><span>Note on the invoice</span><textarea {...bad("notes")} rows={3} maxLength={600} value={form.notes} onChange={(event) => set("notes", event.target.value)} /></label>
                </div>
              </details>
            </section>}

            <div className="inv-bar">
              {problemLine}
              <div className="inv-bar__row">
                {step > 1 ? (
                  <dl aria-label="Invoice totals">
                    <div><dt>Total{vatRate ? ` with ${vatRate}% VAT` : ""}</dt><dd>{formatRand(running.total_cents)}</dd></div>
                    {step === 3 && <div><dt>Balance due</dt><dd>{formatRand(running.balance_cents)}</dd></div>}
                  </dl>
                ) : <span />}
                {step > 1
                  ? <button type="button" className="inv-button inv-button--quiet" onClick={stepBack}>Back</button>
                  : editing ? <button type="button" className="inv-button inv-button--quiet inv-bar__clear" onClick={stopEditing}>Stop editing</button>
                  : dirty ? <button type="button" className="inv-button inv-button--quiet inv-bar__clear" onClick={clearForm}>Start again</button> : null}
                <button type="submit" className="inv-button">{step < 3 ? "Next" : "Preview invoice"}</button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
