import { NextRequest, NextResponse } from "next/server";
import { UUID, hasAdminSession } from "@/lib/invoiceStore";
import { TEMPLATE_PREFIX } from "@/lib/invoiceTemplates";
import { supabaseAdmin } from "@/lib/supabaseServer";

// Only ever removes the one template row named; other settings have other keys.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await hasAdminSession())) return NextResponse.json({ error: "Please sign in again to delete templates." }, { status: 401 });
  const { id } = await params;
  if (!UUID.test(id)) return NextResponse.json({ error: "Template not found." }, { status: 404 });
  const { error } = await supabaseAdmin().from("app_settings").delete().eq("key", TEMPLATE_PREFIX + id.toLowerCase());
  return error
    ? NextResponse.json({ error: "The template was not deleted. Please try again." }, { status: 503 })
    : NextResponse.json({ message: "Template deleted." });
}
