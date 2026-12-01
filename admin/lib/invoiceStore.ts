import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { COOKIE, verifySession } from "@/lib/auth";
import { NO_BANK, bankLines, parseBank, type BankDetails } from "@/lib/banks";

export const STANDARD_VAT_RATE = 15;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface InvoiceSettings {
  vat_registered: boolean;
  vat_number: string;
  bank: BankDetails;
}

export async function hasAdminSession() {
  return verifySession((await cookies()).get(COOKIE)?.value);
}

export function cleanInvoiceSettings(value: unknown): InvoiceSettings {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const clean = (entry: unknown, max: number) => (typeof entry === "string" ? entry.replace(/\r\n?/g, "\n").trim().slice(0, max) : "");
  const vat_number = clean(raw.vat_number, 20);
  const bank = parseBank(raw.bank);
  return { vat_registered: raw.vat_registered === true && Boolean(vat_number), vat_number, bank: "error" in bank ? NO_BANK : bank.value };
}

// Throws when settings cannot be read, so an invoice is never issued with the
// wrong VAT or missing payment details because of a passing database problem.
export async function readInvoiceContext(sb: SupabaseClient) {
  const { data, error } = await sb.from("app_settings").select("key, value").in("key", ["business", "invoice"]);
  if (error) throw new Error(error.message);
  const find = (key: string) => (data ?? []).find((row) => row.key === key)?.value as Record<string, unknown> | undefined;
  const business = find("business") ?? {};
  const settings = cleanInvoiceSettings(find("invoice"));
  const text = (key: string, fallback: string) => (typeof business[key] === "string" && business[key] ? String(business[key]) : fallback);
  return {
    settings,
    vatRate: settings.vat_registered ? STANDARD_VAT_RATE : 0,
    seller: {
      business_name: text("business_name", "Hazel's Cake Lounge"),
      business_email: text("business_email", ""),
      business_phone: text("business_phone", ""),
      vat_number: settings.vat_registered ? settings.vat_number : "",
      payment_details: bankLines(settings.bank),
    },
  };
}
