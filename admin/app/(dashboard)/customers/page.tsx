import CustomerWall, { CustomerSummary } from "@/components/CustomerWall";
import { invoicePeople, type BilledRow } from "@/lib/customerMoney";
import { CUSTOMER_PREFIX, readCustomers } from "@/lib/invoiceCustomers";
import { supabaseAdmin } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const sb = supabaseAdmin();
  const [{ data }, savedRows, billed] = await Promise.all([sb
    .from("customers")
    .select(`
      id, full_name, email, whatsapp_number, city, province, email_consent, whatsapp_consent, created_at,
      circle_members ( id ),
      orders ( id, status, cake_flavour )
    `)
    .order("created_at", { ascending: false }),
    // Saved invoice customers and invoices: if either cannot be read, the wall still shows.
    sb.from("app_settings").select("key, value").like("key", `${CUSTOMER_PREFIX}%`).then(({ data: rows }) => rows || [], () => []),
    sb.from("invoices").select("bill_to_name, bill_to_email, bill_to_phone, total_cents, amount_paid_cents, status").neq("status", "void").limit(5000).then(({ data: rows }) => (rows || []) as BilledRow[], () => [] as BilledRow[]),
  ]);
  const { byWebsite, others } = invoicePeople((data || []) as any[], readCustomers(savedRows as any[]), billed);

  const customers: CustomerSummary[] = (data || []).map((row: any) => {
    const orders = row.orders || [];
    const flavours = orders.map((order: any) => order.cake_flavour).filter(Boolean) as string[];
    const favourite = flavours.reduce<Record<string, number>>((counts, flavour) => {
      counts[flavour] = (counts[flavour] || 0) + 1;
      return counts;
    }, {});
    const favouriteFlavour = Object.entries(favourite).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

    return {
      id: row.id,
      full_name: row.full_name,
      email: row.email,
      whatsapp_number: row.whatsapp_number,
      city: row.city,
      province: row.province,
      email_consent: row.email_consent,
      whatsapp_consent: row.whatsapp_consent,
      created_at: row.created_at,
      circle_count: row.circle_members?.length || 0,
      order_count: orders.length,
      active_order_count: orders.filter((order: any) => order.status !== "completed").length,
      favourite_flavour: favouriteFlavour,
      kind: "website",
      phone: row.whatsapp_number || "",
      ...(byWebsite.get(row.id) || { invoices: 0, paid_cents: 0, owed_cents: 0 }),
    };
  });
  for (const person of others) {
    customers.push({
      id: person.key, full_name: person.name, email: person.email, whatsapp_number: null, city: null, province: null,
      email_consent: false, whatsapp_consent: false, created_at: "", circle_count: 0, order_count: 0, active_order_count: 0,
      favourite_flavour: null, kind: "invoice", phone: person.phone, invoices: person.invoices, paid_cents: person.paid_cents, owed_cents: person.owed_cents,
    });
  }

  return (
    <div className="admin-page max-w-7xl mx-auto">
      <div className="page-heading">
        <p className="eyebrow">Relationships</p>
        <h1>Customer Wall</h1>
        <p className="text-creamSoft mt-2">Every customer, the people they celebrate and the cakes you have made together.</p>
      </div>
      <CustomerWall customers={customers} />
    </div>
  );
}
