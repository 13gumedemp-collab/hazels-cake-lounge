import { NextRequest, NextResponse } from "next/server";
import { realEmail } from "@/lib/customerBook";
import { personKeys } from "@/lib/customerMoney";
import { CUSTOMER_PREFIX, parseCustomer, readCustomers } from "@/lib/invoiceCustomers";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

const only = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const same = (a: unknown, b: unknown) => String(a ?? "").replace(/\s+/g, " ").trim().toLowerCase() === String(b ?? "").replace(/\s+/g, " ").trim().toLowerCase();

// Corrects a website customer's name or phone number. Their email (what they sign
// in with) and what they agreed to receive are never changed here.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again to edit customers." }, 401);
  const { id } = await params;
  if (!UUID.test(id)) return only({ error: "Customer not found." }, 404);
  const body = await req.json().catch(() => null);
  const parsed = parseCustomer({ name: body?.name, phone: body?.phone });
  if ("error" in parsed) return only(parsed, 400);
  const { name, phone } = parsed.value;
  const failed = () => only({ error: "The changes were not saved. Please try again." }, 503);
  const sb = supabaseAdmin();
  const { data: people, error } = await sb.from("customers").select("id, full_name, email").limit(1000);
  if (error) return failed();
  const person = people?.find((row) => row.id === id);
  if (!person) return only({ error: "Customer not found." }, 404);

  // Invoices without an email are matched by name. Before a new name is saved, the old
  // one is remembered, so the invoices made under it stay with this customer.
  if (!same(person.full_name, name) && people!.filter((row) => same(row.full_name, person.full_name)).length === 1) {
    const { data: rows, error: savedError } = await sb.from("app_settings").select("key, value").like("key", `${CUSTOMER_PREFIX}%`);
    if (savedError) return failed();
    const email = realEmail(person.email);
    const kept = readCustomers(rows ?? []).find((entry) => (entry.email ? same(entry.email, email) : same(entry.name, person.full_name)));
    const now = personKeys(name, email);
    const was = [...new Set([...(kept?.was ?? []), ...personKeys(kept?.name, kept?.email), ...personKeys(person.full_name, "")])].filter((key) => !now.includes(key)).slice(-20);
    const { error: aliasError } = await sb.from("app_settings").upsert({ key: CUSTOMER_PREFIX + (kept?.id ?? crypto.randomUUID()), value: { name, phone, email, was }, updated_at: new Date().toISOString() });
    if (aliasError) return failed();
  }
  const space = name.indexOf(" ");
  const { error: saveError } = await sb.from("customers").update({
    full_name: name, first_name: space < 0 ? name : name.slice(0, space), last_name: space < 0 ? null : name.slice(space + 1), whatsapp_number: phone || null,
  }).eq("id", id);
  return saveError ? failed() : only({ id });
}
