import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { COOKIE, verifySession } from "@/lib/auth";
import { hashAdminPassword, verifyAdminPassword } from "@/lib/adminPassword";
import { CONFIRM_EMAIL, codeMatches, fingerprint, isExpired, maskedEmail, readPending, startPasswordChange } from "@/lib/passwordChange";
import { supabaseAdmin } from "@/lib/supabaseServer";

const PENDING_KEY = "admin_password_pending";

// Counted in the database, so many tries at once cannot slip past the limit.
async function allow(scope: string, key: string, limit: number, seconds: number) {
  const { data, error } = await supabaseAdmin().rpc("consume_request_rate_limit", { p_scope: scope, p_fingerprint: fingerprint(`${scope}:${key}`), p_limit: limit, p_window_seconds: seconds });
  const row = Array.isArray(data) ? data[0] : data;
  if (error || !row) return NextResponse.json({ error: "The password was not changed. Please try again." }, { status: 503 });
  return row.allowed === true ? null : NextResponse.json({ error: "Too many tries. Please wait a while, then start again." }, { status: 429 });
}

export async function POST(req: NextRequest) {
  if (!(await verifySession((await cookies()).get(COOKIE)?.value))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const sb = supabaseAdmin();

  if (action === "business" || action === "reminders") {
    const value = body.value && typeof body.value === "object" ? body.value : null;
    if (!value) return NextResponse.json({ error: "Settings value required" }, { status: 400 });
    const { error } = await sb.from("app_settings").upsert({ key: action, value, updated_at: new Date().toISOString() });
    return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ message: "Settings saved." });
  }

  if (action === "template") {
    const value = body.value || {};
    const templateName = String(value.template_name || "");
    const subject = String(value.subject || "");
    const templateBody = String(value.body || "");
    if (!templateName || !subject || !templateBody) return NextResponse.json({ error: "Template, subject and body are required" }, { status: 400 });
    const { error } = await sb.from("message_templates").update({ subject, body: templateBody }).eq("template_name", templateName);
    return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ message: "Template saved." });
  }

  if (action === "password") {
    const current = String(body.current_password || "");
    const next = String(body.new_password || "");
    if (next.length < 12 || next.length > 1024) return NextResponse.json({ error: "Use at least 12 characters." }, { status: 400 });
    const limit = await allow("admin_password_start", "shared", 6, 60 * 60);
    if (limit) return limit;
    if (!(await verifyAdminPassword(current))) return NextResponse.json({ error: "The current password is not correct." }, { status: 400 });
    // Nothing changes yet: the new password waits until the emailed code is used.
    const { pending, code } = startPasswordChange(hashAdminPassword(next));
    const { error } = await sb.from("app_settings").upsert({ key: PENDING_KEY, value: pending, updated_at: new Date().toISOString() });
    if (error) return NextResponse.json({ error: "The password was not changed. Please try again." }, { status: 503 });
    const { data, error: sendError } = await sb.functions.invoke("send-test-email", { body: { scenario: "admin_password_code", code } });
    if (sendError || data?.status !== "sent" || data?.scenario !== "admin_password_code") {
      await sb.from("app_settings").delete().eq("key", PENDING_KEY);
      return NextResponse.json({ error: "The code could not be emailed, so the password was not changed. Please try again later." }, { status: 502 });
    }
    return NextResponse.json({ message: "Code sent. Check Hazel's inbox.", sent_to: maskedEmail(CONFIRM_EMAIL) });
  }

  if (action === "password_confirm") {
    const { data, error } = await sb.from("app_settings").select("value").eq("key", PENDING_KEY).maybeSingle();
    if (error) return NextResponse.json({ error: "The password was not changed. Please try again." }, { status: 503 });
    const pending = readPending(data?.value);
    if (!pending || isExpired(pending)) {
      return NextResponse.json({ error: "That code has expired. The password was not changed. Please start again.", start_again: true }, { status: 400 });
    }
    const limit = await allow("admin_password_code", pending.id, 5, 15 * 60);
    if (limit) return limit;
    if (!codeMatches(pending, String(body.code || ""))) return NextResponse.json({ error: "That code is not right. Check the newest email and try again." }, { status: 400 });
    const { error: saveError } = await sb.from("app_settings").upsert({ key: "admin_auth", value: { password_hash: pending.password_hash }, updated_at: new Date().toISOString() });
    if (saveError) return NextResponse.json({ error: "The password was not changed. Please try again." }, { status: 503 });
    await sb.from("app_settings").delete().eq("key", PENDING_KEY);
    return NextResponse.json({ message: "Admin password changed. Use the new one next time you sign in." });
  }

  if (action === "test_email") {
    const { data, error } = await sb.functions.invoke("send-test-email", { body: { source: "admin" } });
    if (error) return NextResponse.json({ error: error.message }, { status: 502 });
    if (data?.status === "failed") return NextResponse.json({ error: data.error || "Delivery test failed" }, { status: 502 });
    return NextResponse.json({ message: "Test email sent to the protected business inbox." });
  }

  return NextResponse.json({ error: "Unknown settings action" }, { status: 400 });
}
