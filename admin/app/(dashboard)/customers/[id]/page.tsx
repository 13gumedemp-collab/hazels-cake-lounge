import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import CustomerActions from "@/components/CustomerActions";
import PayForm from "@/components/PayForm";
import { readBook, realEmail, whatsappNumber } from "@/lib/customerBook";
import { findPerson, personRef } from "@/lib/customerMoney";
import { UUID } from "@/lib/invoiceStore";
import { formatRand, invoiceNumber } from "@/lib/invoices";
import { prettyDate } from "@/lib/occasions";
import { supabaseAdmin } from "@/lib/supabaseServer";

export const dynamic = "force-dynamic";

const STAGES: Record<string, string> = { enquiry: "New enquiry", quoted: "Quoted", deposit_paid: "Confirmed", baking: "Baking", ready: "Ready", completed: "Completed", cancelled: "Cancelled" };
const day = (stamp: string) => prettyDate(new Date(Date.parse(stamp) + 2 * 36e5));

// One page for every customer. Anything we do not know is left out, not shown empty.
export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id.replace(/^i-/, ""))) notFound();
  const sb = supabaseAdmin();
  const { people, owedInvoices } = await readBook(sb);

  const found = id.startsWith("i-") ? findPerson(people, id) : {};
  if (found.site) redirect(`/customers/${found.site}`);
  const person = found.person;
  if (id.startsWith("i-") && !person) notFound();

  const site = person ? null : await readWebsite(sb, id);
  if (!person && !site) notFound();
  const money = person ?? people.byWebsite.get(id);
  const { data: invoiceRows, error: invoiceError } = money?.invoice_ids.length
    ? await sb.from("invoices").select("id, sequence, issue_date, total_cents, amount_paid_cents").in("id", money.invoice_ids.slice(0, 100)).order("sequence", { ascending: false })
    : { data: [], error: null };
  if (invoiceError) throw new Error(invoiceError.message);
  const invoices = invoiceRows ?? [];

  const customer = site?.customer;
  const name = person?.name ?? customer.full_name;
  const phone = person?.phone ?? customer.whatsapp_number ?? "";
  const email = person?.email ?? realEmail(customer.email);
  const address = customer ? [customer.address_line_1, customer.address_line_2, customer.suburb, customer.city, customer.province, customer.postal_code].filter(Boolean).join(", ") : "";
  const facts = ([["Phone", phone], ["Email", email], ["Address", address], ["Birthday", customer?.own_birthday ? prettyDate(customer.own_birthday) : ""], ["Notes", customer?.notes ?? ""]] as [string, string][]).filter(([, value]) => value);
  const reminders = customer ? [customer.email_consent && !customer.email_unsubscribed && "email", customer.whatsapp_consent && "WhatsApp"].filter(Boolean).join(" and ") : "";

  return (
    <div className="admin-page max-w-3xl mx-auto cust">
      <Link href="/customers" className="inv-link inv-view__back">Customers</Link>
      <h1>{name}</h1>
      <CustomerActions key={`${name}|${phone}|${email}`} customer={{ ref: person ? personRef(person) : id, name, phone, email, website: !person, savedId: person?.saved_ids[0] ?? "", invoiceId: person?.invoice_ids[0] ?? "", whatsapp: whatsappNumber(phone) }} />

      {money && money.invoices > 0 && (
        <dl className="surface-card cust-money">
          <div><dt>Paid</dt><dd>{formatRand(money.paid_cents)}</dd></div>
          <div className={money.owed_cents > 0 ? "is-owing" : ""}><dt>Still owes</dt><dd>{formatRand(money.owed_cents)}</dd></div>
        </dl>
      )}
      {money && money.owed_cents > 0 && <div className="surface-card cust-pay"><PayForm invoices={owedInvoices(money.invoice_ids)} /></div>}

      {facts.length > 0 && (
        <dl className="surface-card cust-facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      )}

      {site && site.orders.length > 0 && (
        <section><h2>Orders</h2>
          <ul className="cust-list surface-card">
            {site.orders.map((order: any) => (
              <li key={order.id}><div>
                <span className="cust-what"><strong>{order.cake_description || order.cake_flavour || "Cake order"}</strong><small>{order.occasion_date ? `For ${prettyDate(order.occasion_date)}` : day(order.created_at)}</small></span>
                <span>{STAGES[order.status || "enquiry"] ?? order.status}{order.total_amount_zar != null ? ` · ${formatRand(Math.round(Number(order.total_amount_zar) * 100))}` : ""}</span>
              </div></li>
            ))}
          </ul>
        </section>
      )}

      {invoices.length > 0 && (
        <section><h2>Invoices</h2>
          <ul className="cust-list surface-card">
            {invoices.map((row) => {
              const owed = Number(row.total_cents) - Number(row.amount_paid_cents);
              return (
                <li key={row.id}><a href={`/invoices#invoice-${row.id}`}>
                  <span className="cust-what"><strong>{invoiceNumber(row.sequence)}</strong><small>{prettyDate(row.issue_date)} · {formatRand(Number(row.total_cents))}</small></span>
                  <span className={owed > 0 ? "is-owing" : ""}>{owed > 0 ? `Owes ${formatRand(owed)}` : "Paid"}</span>
                </a></li>
              );
            })}
          </ul>
        </section>
      )}

      {site && site.dates.length > 0 && (
        <section><h2>Saved dates</h2>
          <ul className="cust-list surface-card">
            {site.dates.map((date: any) => (
              <li key={date.id}><div>
                <span className="cust-what"><strong>{date.person_name}</strong><small>{[date.occasion_type, date.relationship_to_customer].filter(Boolean).join(" · ")}</small>{date.notes && <small>{date.notes}</small>}
                  {date.photos.length > 0 && <span className="cust-photos">{date.photos.map((photo: string, index: number) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <a key={photo} href={photo} target="_blank" rel="noreferrer"><img src={photo} alt={`Idea ${index + 1} for ${date.person_name}`} /></a>
                  ))}</span>}
                </span>
                <span>{prettyDate(date.occasion_date)}{date.recurring_yearly ? <small>Every year</small> : null}</span>
              </div></li>
            ))}
          </ul>
        </section>
      )}

      {site && (
        <details className="surface-card inv-card inv-more">
          <summary>Reminders and messages</summary>
          <p className="inv-hint">{reminders ? `Gets reminders by ${reminders}.` : "Has not agreed to reminders by email or WhatsApp."} Joined {day(customer.created_at)}.{site.lastSignIn ? ` Last signed in ${day(site.lastSignIn)}.` : ""}</p>
          {site.history.length > 0 && (
            <ul className="cust-list">
              {site.history.map((entry) => <li key={entry.key}><div><span className="cust-what"><strong>{entry.what}</strong><small>{entry.how}</small></span><span>{day(entry.at)}</span></div></li>)}
            </ul>
          )}
        </details>
      )}
    </div>
  );
}

async function readWebsite(sb: ReturnType<typeof supabaseAdmin>, id: string) {
  const [customer, circle, orders, sent, whatsapp, calls, logins] = await Promise.all([
    sb.from("customers").select("*").eq("id", id).maybeSingle(),
    sb.from("circle_members").select("*").eq("customer_id", id).order("occasion_date"),
    sb.from("orders").select("id, status, occasion_date, created_at, cake_description, cake_flavour, total_amount_zar").eq("customer_id", id).order("created_at", { ascending: false }),
    sb.from("reminder_log").select("id, reminder_type, channel, status, sent_at").eq("customer_id", id).order("sent_at", { ascending: false }).limit(20),
    sb.from("whatsapp_reminders_due").select("id, reminder_type, status, created_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(20),
    sb.from("phone_call_reminders_due").select("id, reminder_type, status, created_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(20),
    sb.from("customer_login_activity").select("created_at").eq("customer_id", id).order("created_at", { ascending: false }).limit(1),
  ]);
  const error = customer.error || circle.error || orders.error;
  if (error) throw new Error(error.message);
  if (!customer.data) return null;
  const dates = await Promise.all((circle.data ?? []).map(async (member: any) => ({
    ...member,
    photos: (await Promise.all((member.photo_paths ?? []).map(async (path: string) => (await sb.storage.from("inspiration-photos").createSignedUrl(path, 3600)).data?.signedUrl))).filter(Boolean) as string[],
  })));
  const words = (value: unknown) => { const text = String(value || "Message").replaceAll("_", " "); return text.charAt(0).toUpperCase() + text.slice(1); };
  const history = [
    ...(sent.data ?? []).map((row: any) => ({ key: `s${row.id}`, what: words(row.reminder_type), how: `${words(row.channel || "email")} · ${row.status}`, at: row.sent_at })),
    ...(whatsapp.data ?? []).map((row: any) => ({ key: `w${row.id}`, what: words(row.reminder_type), how: `WhatsApp to send · ${row.status}`, at: row.created_at })),
    ...(calls.data ?? []).map((row: any) => ({ key: `c${row.id}`, what: words(row.reminder_type), how: `Phone call · ${row.status}`, at: row.created_at })),
  ].filter((row) => row.at).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 20);
  return { customer: customer.data as any, dates, orders: orders.data ?? [], history, lastSignIn: logins.data?.[0]?.created_at as string | undefined };
}
