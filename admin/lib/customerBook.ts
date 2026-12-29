// Everyone Hazel deals with: website customers and the people she only invoices.
import type { SupabaseClient } from "@supabase/supabase-js";
import { invoicePeople, type BilledRow } from "@/lib/customerMoney";
import { CUSTOMER_PREFIX, readCustomers } from "@/lib/invoiceCustomers";
import type { OwedInvoice } from "@/lib/invoicePayments";
import { invoiceNumber } from "@/lib/invoices";

const CLOSED = ["completed", "cancelled"];
export interface BookOrder { id: string; status: string | null; occasion_date: string | null; created_at: string }

/** The next cake that is not finished yet, from today on. */
export const nextCake = <T extends BookOrder>(orders: T[], today: string): T | null =>
  orders.filter((order) => !CLOSED.includes(order.status ?? "") && order.occasion_date && order.occasion_date >= today)
    .sort((a, b) => a.occasion_date!.localeCompare(b.occasion_date!))[0] ?? null;

/** Accounts made without an email get a stand-in address, which is not worth showing. */
export const realEmail = (email: string | null | undefined) => (email && !email.startsWith("no-email+") ? email : "");

/** South African numbers are often saved as 082..., WhatsApp needs 2782... */
export function whatsappNumber(phone: string | null | undefined): string {
  const digits = String(phone ?? "").replace(/\D/g, "").replace(/^00/, "");
  const full = digits.length === 10 && digits.startsWith("0") ? `27${digits.slice(1)}` : digits;
  return full.length >= 10 && full.length <= 15 && !full.startsWith("0") ? full : "";
}

export async function readBook(sb: SupabaseClient) {
  const [customers, saved, invoices] = await Promise.all([
    sb.from("customers").select("id, full_name, email, whatsapp_number, orders ( id, status, occasion_date, created_at )").order("full_name").limit(1000),
    sb.from("app_settings").select("key, value").like("key", `${CUSTOMER_PREFIX}%`),
    sb.from("invoices").select("id, sequence, issue_date, bill_to_name, bill_to_email, bill_to_phone, total_cents, amount_paid_cents, status").neq("status", "void").order("issue_date", { ascending: false }).limit(1000),
  ]);
  const error = customers.error || saved.error || invoices.error;
  if (error) throw new Error(error.message);
  const website = (customers.data ?? []) as { id: string; full_name: string; email: string; whatsapp_number: string | null; orders: BookOrder[] }[];
  const rows = (invoices.data ?? []) as (BilledRow & { id: string; sequence: number })[];
  // What is not paid yet on these invoices, oldest first.
  const owedInvoices = (ids: string[]): OwedInvoice[] => rows.filter((row) => ids.includes(row.id) && Number(row.total_cents) > Number(row.amount_paid_cents))
    .sort((a, b) => a.sequence - b.sequence)
    .map((row) => ({ id: row.id, number: invoiceNumber(row.sequence), total_cents: Number(row.total_cents), paid_cents: Number(row.amount_paid_cents) }));
  return { website, people: invoicePeople(website, readCustomers(saved.data ?? []), rows), owedInvoices };
}
