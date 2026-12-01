import { NextRequest, NextResponse } from "next/server";
import { hasAdminSession } from "@/lib/invoiceStore";
import { MAX_TEMPLATES, TEMPLATE_PREFIX, parseTemplate, readTemplates } from "@/lib/invoiceTemplates";
import { supabaseAdmin } from "@/lib/supabaseServer";

export async function POST(req: NextRequest) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to save templates." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const parsed = parseTemplate(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  const sb = supabaseAdmin();
  const { data, error } = await sb.from("app_settings").select("key, value").like("key", `${TEMPLATE_PREFIX}%`);
  if (error) return NextResponse.json({ error: "The template was not saved. Please try again." }, { status: 503 });
  const templates = readTemplates(data ?? []);
  const same = templates.find((template) => template.name.toLowerCase() === parsed.value.name.toLowerCase());
  if (same && body.replace !== true) {
    return NextResponse.json({ error: `You already have a template called “${same.name}”.`, name_taken: true }, { status: 409 });
  }
  if (!same && templates.length >= MAX_TEMPLATES) {
    return NextResponse.json({ error: `You can keep up to ${MAX_TEMPLATES} templates. Delete one you no longer use first.` }, { status: 400 });
  }
  const id = same?.id ?? crypto.randomUUID();
  const { error: saveError } = await sb.from("app_settings").upsert({ key: TEMPLATE_PREFIX + id, value: parsed.value, updated_at: new Date().toISOString() });
  return saveError
    ? NextResponse.json({ error: "The template was not saved. Please try again." }, { status: 503 })
    : NextResponse.json({ id, message: same ? `“${parsed.value.name}” was updated.` : `“${parsed.value.name}” was saved as a template.` });
}
