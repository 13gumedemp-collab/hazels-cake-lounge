import ExpensesDesk, { type MoneyIn, type OrderLite } from "@/components/ExpensesDesk";
import { readCosting, sastToday, toExpense, toQuote } from "@/lib/expenseStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const day = (value: unknown) => (typeof value === "string" ? value.slice(0, 10) : value ? new Date(value as string).toISOString().slice(0, 10) : "");
const sast = (stamp: string) => new Date(Date.parse(stamp) + 2 * 36e5).toISOString().slice(0, 10);

export default async function ExpensesPage() {
  const sb = supabaseAdmin();
  const [costing, expenses, orders, invoices] = await Promise.all([
    readCosting(sb).catch(() => null),
    sb.from("expenses").select("*").order("spent_on", { ascending: false }).order("created_at", { ascending: false }).limit(3000),
    sb.from("orders").select("id, status, created_at, occasion_date, total_amount_zar, amount_paid_zar, cake_flavour, customer:customers ( full_name ), member:circle_members ( occasion_type )").order("created_at", { ascending: false }).limit(1000),
    sb.from("invoices").select("order_id, status, issue_date, paid_on, amount_paid_cents, paid_before_cents").is("order_id", null).neq("status", "void").limit(3000),
  ]);
  const failed = !costing || expenses.error || orders.error || invoices.error;

  const orderList: OrderLite[] = (orders.data ?? []).map((row: any) => ({
    id: row.id, status: row.status ?? "", created: sast(row.created_at), date: day(row.occasion_date),
    name: row.customer?.full_name || "No customer", what: [row.cake_flavour, row.member?.occasion_type ? `${row.member.occasion_type} cake` : ""].map((part) => String(part ?? "").trim()).filter(Boolean).join(", ") || "Cake order",
    price_cents: row.total_amount_zar == null ? null : Math.round(Number(row.total_amount_zar) * 100), paid_cents: Math.round(Number(row.amount_paid_zar || 0) * 100),
  }));
  // Money in: paid towards orders (by the day the order came in), and invoices that are
  // not for an order (by the day they were paid), so nothing is counted twice.
  const income: MoneyIn[] = [
    ...orderList.filter((row) => row.status !== "cancelled" && row.paid_cents > 0).map((row) => ({ day: row.created, cents: row.paid_cents })),
    ...(invoices.data ?? []).flatMap((row: any) => {
      const paid = Number(row.amount_paid_cents) || 0, before = row.paid_before_cents == null ? (row.paid_on ? 0 : paid) : Number(row.paid_before_cents);
      return [{ day: day(row.issue_date), cents: before }, ...(row.paid_on ? [{ day: day(row.paid_on), cents: paid - before }] : [])].filter((entry) => entry.cents > 0);
    }),
  ];

  return (
    <div className="admin-page max-w-5xl mx-auto">
      <div className="page-heading flex items-end justify-between mb-6 flex-wrap gap-2">
        <div><p className="eyebrow">Money</p><h1>Expenses</h1></div>
      </div>
      {failed ? (
        <div role="alert" className="surface-card p-6"><p className="text-creamSoft">Expenses could not be loaded. Nothing has been changed. Please refresh the page, and tell Atlas if it keeps happening.</p></div>
      ) : (
        <ExpensesDesk
          expenses={(expenses.data ?? []).map(toExpense)} ingredients={costing.ingredients} quotes={costing.raw.map(toQuote)}
          settings={costing.settings} orders={orderList} income={income} today={sastToday()}
        />
      )}
    </div>
  );
}
