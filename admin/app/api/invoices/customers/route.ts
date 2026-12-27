import { NextRequest, NextResponse } from "next/server";
import { personKeys } from "@/lib/customerMoney";
import { CUSTOMER_PREFIX, MAX_SAVED_CUSTOMERS, parseCustomer, readCustomers, sameCustomer } from "@/lib/invoiceCustomers";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to save customers." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const parsed = parseCustomer(body);
  if ("error" in parsed) return NextResponse.json(parsed, { status: 400 });
  const sb = supabaseAdmin();
  const { data, error } = await sb.from("app_settings").select("key, value").like("key", `${CUSTOMER_PREFIX}%`);
  if (error) return NextResponse.json({ error: "The customer was not saved. Please try again." }, { status: 503 });
  const customers = readCustomers(data ?? []);
  const wanted = typeof body.id === "string" && UUID.test(body.id) ? customers.find((entry) => entry.id === body.id) : undefined;
  const existing = wanted ?? customers.find((entry) => sameCustomer(entry, parsed.value));
  if (!existing && customers.length >= MAX_SAVED_CUSTOMERS) return NextResponse.json({ error: "The saved customer list is full. Remove someone you no longer need first." }, { status: 400 });
  const id = existing?.id ?? crypto.randomUUID();
  // Invoices are matched by name and email, so earlier ones are remembered. Someone
  // edited from an old invoice, never saved before, brings that invoice's details along.
  const earlier = existing ? personKeys(existing.name, existing.email) : [];
  if (typeof body.invoice === "string" && UUID.test(body.invoice)) {
    const { data: billed, error: billedError } = await sb.from("invoices").select("bill_to_name, bill_to_email").eq("id", body.invoice).maybeSingle();
    if (billedError) return NextResponse.json({ error: "The customer was not saved. Please try again." }, { status: 503 });
    if (billed) earlier.push(...personKeys(billed.bill_to_name, billed.bill_to_email));
  }
  const now = personKeys(parsed.value.name, parsed.value.email);
  const was = [...new Set([...(existing?.was ?? []), ...earlier])].filter((key) => !now.includes(key)).slice(-20);
  const { error: saveError } = await sb.from("app_settings").upsert({ key: CUSTOMER_PREFIX + id, value: { ...parsed.value, ...(was.length ? { was } : {}) }, updated_at: new Date().toISOString() });
  return saveError
    ? NextResponse.json({ error: "The customer was not saved. Please try again." }, { status: 503 })
    : NextResponse.json({ id });
}
