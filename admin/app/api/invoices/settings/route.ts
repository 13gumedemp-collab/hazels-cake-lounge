import { NextRequest, NextResponse } from "next/server";
import { parseBank } from "@/lib/banks";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to change invoice details." }, { status: 401 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Please reload the page and try again." }, { status: 400 });
  const bank = parseBank(body.bank);
  if ("error" in bank) return NextResponse.json(bank, { status: 400 });
  const vat_number = String(body.vat_number ?? "").replace(/\s/g, "");
  if (body.vat_registered === true && !/^\d{10}$/.test(vat_number)) {
    return NextResponse.json({ error: "Enter the 10-digit VAT number, or turn VAT off.", field: "vat_number" }, { status: 400 });
  }
  const value = { vat_registered: body.vat_registered === true, vat_number, bank: bank.value };
  const { error } = await supabaseAdmin().from("app_settings").upsert({ key: "invoice", value, updated_at: new Date().toISOString() });
  return error
    ? NextResponse.json({ error: "The details were not saved. Please try again." }, { status: 503 })
    : NextResponse.json({ message: "Saved. New invoices will use these details." });
}
