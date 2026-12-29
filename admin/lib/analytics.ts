// The numbers behind the analytics page. Days are South African days, whatever
// the phone, computer or server is set to. No names or contact details reach it.

export interface OrderFact {
  day: string; done: string; event: string; status: string; total: number | null; paid: number;
  customer: string; occasion: string; flavour: string; collect: string;
}
export interface CustomerFact { day: string; id: string; email: boolean; whatsapp: boolean; account: boolean }
export interface DateFact { day: string; occasion: string; yearly: boolean }
// first: paid when it was made. later: the rest, on the day it was marked as paid.
export interface InvoiceFact { day: string; status: string; total: number; paid: number; first: number; later: number; paidOn: string; due: string; forOrder?: boolean }
export interface SentFact { day: string; type: string; status: string; channel: string }
export interface MessageFact { day: string; inbound: boolean }
export interface ReviewFact { day: string; rating: number; qr: boolean }
export interface LoginFact { day: string }
export interface TaskFact { day: string; kind: "whatsapp" | "call" }
export interface Facts {
  today: string; orders: OrderFact[]; customers: CustomerFact[]; dates: DateFact[]; invoices: InvoiceFact[];
  sent: SentFact[]; messages: MessageFact[]; reviews: ReviewFact[]; logins: LoginFact[]; tasks: TaskFact[]; expenses: ExpenseFact[];
  people?: PersonFact[];
  profits?: ProfitFact[];
}
/** Paid and still owed on invoices, by customer name, as of today (amounts in cents). */
export interface PersonFact { name: string; invoices: number; paid: number; owed: number }
/** An order with a price and a cost (amounts in cents). */
export interface ProfitFact { name: string; day: string; price: number; cost: number; spent: boolean }
export interface ExpenseFact { day: string; cents: number; category: string }

const DAY = 864e5;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const utc = (key: string) => new Date(`${key}T00:00:00Z`);
const key = (date: Date) => date.toISOString().slice(0, 10);
export const isDay = (value: unknown): value is string => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
export const sastDay = (value: string | null | undefined) => (value ? key(new Date(Date.parse(value) + 2 * 3600e3)) : "");
export const shift = (day: string, days: number) => key(new Date(utc(day).getTime() + days * DAY));
export const daysBetween = (from: string, to: string) => Math.round((utc(to).getTime() - utc(from).getTime()) / DAY) + 1;
export const prettyDay = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;

/* ---- Periods ---- */
export type PeriodKey = "7d" | "30d" | "90d" | "month" | "lastmonth" | "12m" | "year" | "lastyear" | "all" | "custom";
export const PERIODS: { value: PeriodKey; label: string }[] = [
  { value: "7d", label: "Last 7 days" }, { value: "30d", label: "Last 30 days" }, { value: "90d", label: "Last 90 days" },
  { value: "month", label: "This month" }, { value: "lastmonth", label: "Last month" }, { value: "12m", label: "Last 12 months" },
  { value: "year", label: "This year" }, { value: "lastyear", label: "Last year" }, { value: "all", label: "All time" }, { value: "custom", label: "Choose dates" },
];
export interface Range { from: string; to: string }

export function firstDay(facts: Facts) {
  const days = [...facts.orders, ...facts.customers, ...facts.dates, ...facts.invoices, ...facts.sent, ...facts.messages, ...facts.reviews].map((row) => row.day).filter(Boolean);
  return days.reduce((first, day) => (day < first ? day : first), facts.today);
}
export function rangeFor(period: PeriodKey, today: string, first: string, custom: Range): Range {
  const year = Number(today.slice(0, 4)), month = Number(today.slice(5, 7)) - 1;
  const monthStart = (back: number) => key(new Date(Date.UTC(year, month - back, 1)));
  switch (period) {
    case "7d": return { from: shift(today, -6), to: today };
    case "30d": return { from: shift(today, -29), to: today };
    case "90d": return { from: shift(today, -89), to: today };
    case "month": return { from: monthStart(0), to: today };
    case "lastmonth": return { from: monthStart(1), to: shift(monthStart(0), -1) };
    case "12m": return { from: monthStart(11), to: today };
    case "year": return { from: `${year}-01-01`, to: today };
    case "lastyear": return { from: `${year - 1}-01-01`, to: `${year - 1}-12-31` };
    case "custom": return custom.from <= custom.to ? custom : { from: custom.to, to: custom.from };
    default: return { from: first, to: today };
  }
}
// The same number of days, straight before. Nothing to compare "all time" with.
export function previousRange(period: PeriodKey, range: Range): Range | null {
  if (period === "all") return null;
  if (period === "lastyear" || period === "year" || period === "12m") {
    const back = (day: string) => `${Number(day.slice(0, 4)) - 1}${day.slice(4) === "-02-29" ? "-02-28" : day.slice(4)}`;
    return { from: back(range.from), to: back(range.to) };
  }
  if (period === "lastmonth") {
    const start = utc(range.from);
    return { from: key(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1))), to: shift(range.from, -1) };
  }
  const length = daysBetween(range.from, range.to);
  return { from: shift(range.from, -length), to: shift(range.from, -1) };
}

/* ---- Points along the line ---- */
export type Grain = "day" | "week" | "month";
export interface Bucket { from: string; to: string; label: string; long: string }
export function grainFor(range: Range): Grain {
  const days = daysBetween(range.from, range.to);
  return days <= 31 ? "day" : days <= 190 ? "week" : "month";
}
export function allowedGrains(range: Range): Grain[] {
  const days = daysBetween(range.from, range.to);
  const list: Grain[] = [];
  if (days <= 120) list.push("day");
  if (days > 7 && days <= 800) list.push("week");
  if (days > 31 || list.length === 0) list.push("month");
  return list;
}
export function bucketsFor(range: Range, grain: Grain): Bucket[] {
  const out: Bucket[] = [];
  const years = range.from.slice(0, 4) !== range.to.slice(0, 4);
  let at = range.from;
  while (at <= range.to && out.length < 1200) {
    const date = utc(at);
    let end = at;
    if (grain === "week") end = shift(at, 6 - ((date.getUTCDay() + 6) % 7));
    if (grain === "month") end = key(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)));
    if (end > range.to) end = range.to;
    const short = `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
    out.push({
      from: at, to: end,
      label: grain === "month" ? `${MONTHS[date.getUTCMonth()]}${years ? ` ${String(date.getUTCFullYear()).slice(2)}` : ""}` : short,
      long: at === end ? prettyDay(at) : grain === "month" && at.endsWith("-01") && end === key(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0))) ? `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}` : `${short} to ${prettyDay(end)}`,
    });
    at = shift(end, 1);
  }
  return out;
}
// Adds each row to the point its day falls in. The points are in order, so a
// search by halves keeps a long history quick.
export function tally<T>(rows: T[], buckets: Bucket[], day: (row: T) => string, amount: (row: T) => number = () => 1) {
  const out = buckets.map(() => 0);
  if (!buckets.length) return out;
  for (const row of rows) {
    const at = day(row);
    if (!at || at < buckets[0].from || at > buckets[buckets.length - 1].to) continue;
    let low = 0, high = buckets.length - 1;
    while (low < high) { const mid = (low + high) >> 1; if (buckets[mid].to < at) low = mid + 1; else high = mid; }
    out[low] += amount(row);
  }
  return out;
}
// How many there were in total by the end of each point.
export function running<T>(rows: T[], buckets: Bucket[], day: (row: T) => string) {
  const before = buckets.length ? rows.filter((row) => day(row) && day(row) < buckets[0].from).length : 0;
  let total = before;
  return tally(rows, buckets, day).map((value) => (total += value));
}

/* ---- Totals for a period ---- */
export const CONFIRMED = ["deposit_paid", "baking", "ready", "completed"];
export const STATUS_LABELS: [string, string][] = [["enquiry", "Enquiry"], ["quoted", "Quoted"], ["deposit_paid", "Confirmed"], ["baking", "Baking"], ["ready", "Ready"], ["completed", "Completed"], ["cancelled", "Cancelled"]];
const PROBLEM = ["failed", "bounced", "complained", "suppressed"];
export const emailsOut = (rows: SentFact[]) => rows.filter((row) => row.channel === "email" && row.type !== "followup_nudge" && row.status !== "duplicate_skipped" && row.status !== "skipped");
export const isProblem = (row: SentFact) => PROBLEM.includes(row.status);
const within = (day: string, range: Range) => Boolean(day) && day >= range.from && day <= range.to;
export const inRange = <T extends { day: string }>(rows: T[], range: Range) => rows.filter((row) => within(row.day, range));

export function summary(facts: Facts, range: Range) {
  const orders = inRange(facts.orders, range);
  const real = orders.filter((row) => row.status !== "cancelled");
  const confirmed = orders.filter((row) => CONFIRMED.includes(row.status));
  const priced = real.filter((row) => row.total !== null);
  const value = priced.reduce((sum, row) => sum + (row.total ?? 0), 0);
  const paid = real.reduce((sum, row) => sum + row.paid, 0);
  const owed = priced.reduce((sum, row) => sum + Math.max(0, (row.total ?? 0) - row.paid), 0);
  const buyers = new Map<string, number>();
  for (const row of facts.orders) if (row.customer && row.day && row.day <= range.to && row.status !== "cancelled") buyers.set(row.customer, (buyers.get(row.customer) ?? 0) + 1);
  const active = new Set(real.map((row) => row.customer).filter(Boolean));
  const repeat = [...active].filter((id) => (buyers.get(id) ?? 0) > 1).length;
  const invoices = inRange(facts.invoices, range).filter((row) => row.status !== "void");
  const left = (row: InvoiceFact) => Math.max(0, row.total - row.paid);
  const done = invoices.filter((row) => left(row) === 0);
  const late = invoices.filter((row) => left(row) > 0 && row.due && row.due < facts.today);
  const waits = facts.invoices.filter((row) => row.status !== "void" && row.paid >= row.total && row.paidOn && within(row.paidOn, range)).map((row) => Math.max(0, daysBetween(row.day, row.paidOn) - 1));
  const came = facts.invoices.filter((row) => row.status !== "void").reduce((sum, row) => sum + (within(row.day, range) ? row.first : 0) + (within(row.paidOn, range) ? row.later : 0), 0) / 100;
  const emails = emailsOut(inRange(facts.sent, range));
  const bad = emails.filter(isProblem).length;
  const messages = inRange(facts.messages, range);
  const reviews = inRange(facts.reviews, range);
  const tasks = inRange(facts.tasks, range);
  return {
    orders: orders.length, confirmed: confirmed.length, completed: facts.orders.filter((row) => within(row.done, range)).length,
    cancelled: orders.length - real.length,
    conversion: orders.length ? (confirmed.length / orders.length) * 100 : null,
    value, paid, owed, average: priced.length ? value / priced.length : null,
    customers: inRange(facts.customers, range).length, customersTotal: facts.customers.filter((row) => row.day <= range.to).length,
    accounts: inRange(facts.customers, range).filter((row) => row.account).length,
    repeat: active.size ? (repeat / active.size) * 100 : null, buyers: active.size,
    dates: inRange(facts.dates, range).length, logins: inRange(facts.logins, range).length,
    invoices: invoices.length, invoiced: invoices.reduce((sum, row) => sum + row.total, 0) / 100, invoicedPaid: invoices.reduce((sum, row) => sum + row.paid, 0) / 100,
    invoicesDone: done.length, invoicesOpen: invoices.length - done.length, invoicesLate: late.length, invoicedOwed: invoices.reduce((sum, row) => sum + left(row), 0) / 100, invoicedLate: late.reduce((sum, row) => sum + left(row), 0) / 100,
    payments: came, daysToPay: waits.length ? waits.reduce((sum, days) => sum + days, 0) / waits.length : null,
    emails: emails.length, delivered: emails.length ? ((emails.length - bad) / emails.length) * 100 : null, problems: bad,
    received: messages.filter((row) => row.inbound).length, whatsapps: tasks.filter((row) => row.kind === "whatsapp").length, calls: tasks.filter((row) => row.kind === "call").length,
    reviews: reviews.length, rating: reviews.length ? reviews.reduce((sum, row) => sum + row.rating, 0) / reviews.length : null, qrReviews: reviews.filter((row) => row.qr).length,
  };
}

export function countBy(values: string[]) {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
}
export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const weekdayOf = (day: string) => WEEKDAYS[(utc(day).getUTCDay() + 6) % 7];

const TYPE_NAMES: Record<string, string> = {
  one_month: "Reminder, one month before", two_weeks: "Reminder, two weeks before", one_week: "Reminder, one week before", birthday_surprise: "Birthday wish",
  post_celebration: "After the celebration", circle_followup: "Occasion Book follow up", circle_member_added: "Date saved", yearly_summary: "Year ahead",
  enquiry_acknowledgement: "Enquiry received", conversation_reply: "Reply from Hazel", invoice: "Invoice", memory_card: "Memory card", followup_nudge: "Unanswered enquiry, to Hazel",
};
export const typeName = (type: string) => TYPE_NAMES[type] ?? (type ? type.replace(/_/g, " ").replace(/^./, (letter) => letter.toUpperCase()) : "Other");

/* ---- A clean scale: 0 up to a round number, in round steps ---- */
export function niceScale(max: number, whole = true): number[] {
  if (max <= 0) return whole ? [0, 1, 2] : [0, 0.5, 1];
  const rough = max / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  let step = [1, 2, 2.5, 5, 10].map((unit) => unit * power).find((unit) => unit >= rough) ?? 10 * power;
  if (whole) step = Math.max(1, Math.ceil(step));
  const ticks: number[] = [];
  for (let at = 0; at < max + step; at += step) { ticks.push(Number(at.toFixed(6))); if (at >= max) break; }
  return ticks.length > 1 ? ticks : [0, step];
}
