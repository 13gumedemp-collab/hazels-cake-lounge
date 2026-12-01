import { NextRequest, NextResponse } from "next/server";
import { isDay } from "@/lib/analytics";
import { hasAdminSession } from "@/lib/invoiceStore";
import { supabaseAdmin } from "@/lib/supabaseServer";

const only = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

// Anonymous website totals for a period, and for the period before it.
export async function GET(req: NextRequest) {
  if (!(await hasAdminSession())) return only({ error: "Please sign in again." }, 401);
  const value = (name: string) => req.nextUrl.searchParams.get(name);
  const from = value("from"), to = value("to"), from2 = value("from2"), to2 = value("to2");
  if (!isDay(from) || !isDay(to) || from > to) return only({ error: "Choose the dates again." }, 400);
  const compare = isDay(from2) && isDay(to2) && from2 <= to2;
  const sb = supabaseAdmin();
  const [now, then] = await Promise.all([
    sb.rpc("site_report", { p_from: from, p_to: to }),
    compare ? sb.rpc("site_report", { p_from: from2, p_to: to2 }) : Promise.resolve({ data: null, error: null }),
  ]);
  if (now.error || then.error || !now.data) {
    console.error("website report:", now.error?.message ?? then.error?.message ?? "nothing returned");
    return only({ error: "The website figures could not be loaded." }, 503);
  }
  return only({ now: now.data, then: then.data });
}
