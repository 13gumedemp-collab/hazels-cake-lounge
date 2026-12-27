import InvoiceDesk, { type InvoiceCustomer, type InvoiceOrder, type InvoiceRow } from "@/components/InvoiceDesk";
import { invoiceNumber } from "@/lib/invoices";
import { UUID, readInvoiceContext } from "@/lib/invoiceStore";
import { readCustomers } from "@/lib/invoiceCustomers";
import { readTemplates } from "@/lib/invoiceTemplates";
import { supabaseAdmin } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const ORDER_FIELDS = "id, customer_id, occasion_date, total_amount_zar, amount_paid_zar, delivery_address, customer:customers ( full_name, email, whatsapp_number ), member:circle_members ( occasion_type )";

function toOrder(row: any): InvoiceOrder {
  return {
    id: row.id, customer_id: row.customer_id ?? "", customer_name: row.customer?.full_name ?? "", customer_email: row.customer?.email ?? "", customer_phone: row.customer?.whatsapp_number ?? "",
    delivery_address: row.delivery_address ?? "", occasion_date: row.occasion_date, title: row.member?.occasion_type ? `${row.member.occasion_type} cake` : "Cake order",
    total: row.total_amount_zar == null ? "" : Number(row.total_amount_zar).toFixed(2),
    paid: Number(row.amount_paid_zar || 0) > 0 ? Number(row.amount_paid_zar).toFixed(2) : "",
  };
}

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ order?: string | string[]; quote?: string | string[]; customer?: string | string[] }> }) {
  const { order, quote, customer } = await searchParams;
  const startOrderId = typeof order === "string" && UUID.test(order) ? order : "";
  // From Expenses, Price a cake: the cake and the price worked out for it.
  const quoteId = typeof quote === "string" && UUID.test(quote) ? quote : "";
  const sb = supabaseAdmin();
  const [invoiceResult, orderResult, customerResult, templateResult, startResult, context] = await Promise.all([
    sb.from("invoices").select("id, sequence, status, bill_to_name, issue_date, due_date, total_cents, amount_paid_cents, paid_on").order("sequence", { ascending: false }).limit(200),
    sb.from("orders").select(ORDER_FIELDS).order("created_at", { ascending: false }).limit(200),
    sb.from("customers").select("id, full_name, email, whatsapp_number").order("full_name").limit(1000),
    sb.from("app_settings").select("key, value").like("key", "invoice_%"),
    startOrderId ? sb.from("orders").select(ORDER_FIELDS).eq("id", startOrderId).limit(1) : Promise.resolve({ data: [], error: null }),
    readInvoiceContext(sb).catch(() => null),
  ]);
  const quoted = quoteId ? await sb.from("cake_costs").select("name, suggested_cents").eq("id", quoteId).maybeSingle().then(({ data }) => data, () => null) : null;
  const startQuote = quoted && Number(quoted.suggested_cents) > 0 ? { description: String(quoted.name || "Cake").slice(0, 200), price: (Number(quoted.suggested_cents) / 100).toFixed(2) } : null;

  const invoices: InvoiceRow[] = (invoiceResult.data ?? []).map((row: any) => ({
    id: row.id, number: invoiceNumber(row.sequence), status: row.status, bill_to_name: row.bill_to_name, issue_date: row.issue_date,
    total_cents: row.total_cents, balance_cents: row.total_cents - row.amount_paid_cents, due_date: row.due_date ?? "", paid_on: row.paid_on ?? "",
  }));
  const orders = (orderResult.data ?? []).map(toOrder);
  // An older order opened from the board may be outside the latest 200.
  for (const row of (startResult.data ?? []) as any[]) if (!orders.some((entry) => entry.id === row.id)) orders.unshift(toOrder(row));
  const customers: InvoiceCustomer[] = (customerResult.data ?? []).filter((row) => row.full_name).map((row) => ({
    id: row.id, name: row.full_name, email: row.email ?? "", phone: row.whatsapp_number ?? "",
  }));
  // From a customer's page: their details are filled in. Someone only ever invoiced
  // is "i-" and their saved entry, or one of their invoices.
  const savedCustomers = readCustomers(templateResult.data ?? []);
  const wanted = typeof customer === "string" && UUID.test(customer.replace(/^i-/, "")) ? customer : "";
  let startCustomer: { pick: string; name: string; email: string; phone: string } | null = null;
  if (wanted.startsWith("i-")) {
    const kept = savedCustomers.find((entry) => entry.id === wanted.slice(2));
    if (kept) startCustomer = { pick: `saved:${kept.id}`, name: kept.name, email: kept.email, phone: kept.phone };
    else {
      const { data: billed } = await sb.from("invoices").select("bill_to_name, bill_to_email, bill_to_phone").eq("id", wanted.slice(2)).maybeSingle();
      if (billed) startCustomer = { pick: "order", name: billed.bill_to_name ?? "", email: billed.bill_to_email ?? "", phone: billed.bill_to_phone ?? "" };
    }
  } else if (wanted) {
    const person = customers.find((entry) => entry.id === wanted);
    if (person) startCustomer = { pick: `site:${person.id}`, name: person.name, email: person.email, phone: person.phone };
  }
  const failed = invoiceResult.error || orderResult.error || customerResult.error || templateResult.error || startResult.error;

  return (
    <div className="admin-page max-w-6xl mx-auto">
      <div className="page-heading flex items-end justify-between mb-6 flex-wrap gap-2">
        <div>
          <p className="eyebrow">Billing</p><h1>Invoices</h1>
        </div>
      </div>
      {failed || !context ? (
        <div role="alert" className="surface-card p-6"><p className="text-creamSoft">Invoices could not be loaded. Nothing has been changed. Please refresh the page, and tell Atlas if it keeps happening.</p></div>
      ) : (
        <InvoiceDesk startCustomer={startCustomer} startQuote={startQuote} invoices={invoices} orders={orders} customers={customers} savedCustomers={savedCustomers} templates={readTemplates(templateResult.data ?? [])} settings={context.settings} seller={context.seller} vatRate={context.vatRate} startOrderId={startOrderId} />
      )}
    </div>
  );
}
