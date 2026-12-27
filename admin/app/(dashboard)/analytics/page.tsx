import type { SupabaseClient } from "@supabase/supabase-js";
import AnalyticsDesk from "@/components/AnalyticsDesk";
import { sastDay, type Facts } from "@/lib/analytics";
import { invoicePeople } from "@/lib/customerMoney";
import { CUSTOMER_PREFIX, readCustomers } from "@/lib/invoiceCustomers";
import { supabaseAdmin } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

// The database answers with 1 000 rows at most, so a longer history is read in
// parts. Only dates, amounts and types are read, plus customer names for the
// list of what each customer has paid and still owes (no contact details).
async function readAll(sb: SupabaseClient, table: string, columns: string, order: string) {
  const rows: any[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await sb.from(table).select(columns).order(order, { ascending: true }).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) break;
  }
  return rows;
}

async function readFacts(): Promise<Facts> {
  const sb = supabaseAdmin();
  const [orders, customers, dates, invoices, sent, messages, reviews, logins, whatsapps, calls, expenses] = await Promise.all([
    readAll(sb, "orders", "id, customer_id, cake_flavour, status, created_at, completed_at, occasion_date, delivery_or_collection, total_amount_zar, amount_paid_zar, member:circle_members ( occasion_type )", "id"),
    readAll(sb, "customers", "id, created_at, email_consent, whatsapp_consent, auth_user_id", "id"),
    readAll(sb, "circle_members", "id, created_at, occasion_type, recurring_yearly", "id"),
    readAll(sb, "invoices", "id, order_id, issue_date, due_date, status, total_cents, amount_paid_cents, paid_before_cents, paid_on", "id"),
    readAll(sb, "reminder_log", "id, sent_at, reminder_type, status, channel", "id"),
    readAll(sb, "email_messages", "id, created_at, direction", "id"),
    readAll(sb, "community_reviews", "id, created_at, rating, source, status", "id"),
    readAll(sb, "customer_login_activity", "customer_id, login_date", "login_date"),
    readAll(sb, "whatsapp_reminders_due", "id, completed_at", "id"),
    readAll(sb, "phone_call_reminders_due", "id, completed_at", "id"),
    // Expenses are new: if they cannot be read, the rest of Analytics still shows.
    readAll(sb, "expenses", "id, spent_on, amount_cents, category", "id").catch(() => []),
  ]);
  // Who has paid and who still owes. If names cannot be read, the rest still shows.
  const people = await Promise.all([
    readAll(sb, "customers", "id, full_name, email", "id"),
    readAll(sb, "invoices", "id, bill_to_name, bill_to_email, bill_to_phone, total_cents, amount_paid_cents, status", "id"),
    sb.from("app_settings").select("key, value").like("key", `${CUSTOMER_PREFIX}%`),
  ]).then(([named, billed, saved]) => {
    const { byWebsite, others } = invoicePeople(named, readCustomers(saved.data ?? []), billed);
    const nameOf = new Map(named.map((row) => [row.id, String(row.full_name ?? "")]));
    return [...[...byWebsite].map(([id, money]) => ({ name: nameOf.get(id) || "Customer", ...money })), ...others]
      .filter((row) => row.invoices > 0)
      .map((row) => ({ name: row.name, invoices: row.invoices, paid: row.paid_cents, owed: row.owed_cents }))
      .sort((a, b) => b.owed - a.owed || b.paid - a.paid || a.name.localeCompare(b.name));
  }).catch(() => []);
  // Profit by order: the price, less what was spent on that order. Where no spends are
  // marked for it, the cost worked out under Price a cake is used instead (never both).
  const profits = await Promise.all([
    readAll(sb, "cake_costs", "id, order_id, cost_cents, updated_at", "id"),
    readAll(sb, "expenses", "id, order_id, amount_cents", "id"),
    readAll(sb, "customers", "id, full_name", "id"),
  ]).then(([quotes, spends, named]) => {
    const worked = new Map<string, number>();
    for (const row of [...quotes].sort((a, b) => String(a.updated_at).localeCompare(String(b.updated_at)))) if (row.order_id) worked.set(row.order_id, Number(row.cost_cents) || 0);
    const spent = new Map<string, number>();
    for (const row of spends) if (row.order_id) spent.set(row.order_id, (spent.get(row.order_id) || 0) + (Number(row.amount_cents) || 0));
    const nameOf = new Map(named.map((row) => [row.id, String(row.full_name ?? "")]));
    return orders.filter((row) => row.status !== "cancelled" && row.total_amount_zar != null && (spent.has(row.id) || worked.has(row.id)))
      .map((row) => ({ name: nameOf.get(row.customer_id) || "Order", day: sastDay(row.created_at), price: Math.round(Number(row.total_amount_zar) * 100), cost: spent.get(row.id) ?? worked.get(row.id) ?? 0, spent: spent.has(row.id) }))
      .sort((a, b) => b.day.localeCompare(a.day)).slice(0, 12);
  }).catch(() => []);
  const flavour = (value: string | null) => (value ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  return {
    today: sastDay(new Date().toISOString()),
    people,
    profits,
    orders: orders.map((row) => ({
      day: sastDay(row.created_at), done: sastDay(row.completed_at), event: row.occasion_date ?? "", status: row.status || "enquiry",
      total: row.total_amount_zar == null ? null : Number(row.total_amount_zar), paid: Number(row.amount_paid_zar || 0), customer: row.customer_id ?? "",
      occasion: row.member?.occasion_type ?? "", flavour: flavour(row.cake_flavour), collect: row.delivery_or_collection ?? "",
    })),
    customers: customers.map((row) => ({ day: sastDay(row.created_at), id: row.id, email: Boolean(row.email_consent), whatsapp: Boolean(row.whatsapp_consent), account: Boolean(row.auth_user_id) })),
    dates: dates.map((row) => ({ day: sastDay(row.created_at), occasion: row.occasion_type ?? "", yearly: Boolean(row.recurring_yearly) })),
    invoices: invoices.map((row) => {
      const paid = Number(row.amount_paid_cents || 0), first = row.paid_before_cents == null ? paid : Number(row.paid_before_cents);
      return { day: row.issue_date ?? "", status: row.status, total: Number(row.total_cents || 0), paid, first, later: paid - first, paidOn: row.paid_on ?? "", due: row.due_date ?? "", forOrder: Boolean(row.order_id) };
    }),
    sent: sent.map((row) => ({ day: sastDay(row.sent_at), type: row.reminder_type ?? "", status: row.status ?? "", channel: row.channel ?? "" })),
    messages: messages.map((row) => ({ day: sastDay(row.created_at), inbound: row.direction === "inbound" })),
    reviews: reviews.filter((row) => row.status !== "rejected").map((row) => ({ day: sastDay(row.created_at), rating: Number(row.rating), qr: row.source === "pamphlet_qr" })),
    logins: logins.map((row) => ({ day: row.login_date ?? "" })),
    expenses: expenses.map((row) => ({ day: String(row.spent_on ?? "").slice(0, 10), cents: Number(row.amount_cents || 0), category: row.category ?? "other" })),
    tasks: [...whatsapps.map((row) => ({ day: sastDay(row.completed_at), kind: "whatsapp" as const })), ...calls.map((row) => ({ day: sastDay(row.completed_at), kind: "call" as const }))],
  };
}

export default async function AnalyticsPage() {
  const facts = await readFacts().catch((cause) => {
    console.error("analytics:", cause instanceof Error ? cause.message : "unknown");
    return null;
  });
  return (
    <div className="admin-page max-w-[1400px] mx-auto">
      <div className="page-heading"><p className="eyebrow">Business view</p><h1>Analytics</h1></div>
      {facts
        ? <AnalyticsDesk facts={facts} />
        : <div role="alert" className="surface-card p-6 mt-6"><p className="text-creamSoft">The figures could not be loaded. Nothing has been changed. Please refresh the page, and tell Atlas if it keeps happening.</p></div>}
    </div>
  );
}
