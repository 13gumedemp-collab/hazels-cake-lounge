import { NextRequest } from "next/server";
import { parseSettings } from "@/lib/costing";
import { only } from "@/lib/expenseStore";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Hazel's hourly rate, the share for gas and electricity, and the profit she wants.
export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const parsed = parseSettings(await req.json().catch(() => null));
  if ("error" in parsed) return only(parsed, 400);
  const { error } = await supabaseAdmin().from("app_settings").upsert({ key: "costing", value: parsed.value, updated_at: new Date().toISOString() });
  if (error) return only({ error: "Your numbers were not saved. Please try again." }, 503);
  return only({ settings: parsed.value });
}
