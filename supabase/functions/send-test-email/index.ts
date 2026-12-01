import { adminClient, corsHeaders, json, requireServiceRole } from "../_shared/client.ts";
import { sendToAddress } from "../_shared/email.ts";

const RESEND_API = "https://api.resend.com/emails";
const DELIVERY_SCENARIOS = new Set(["delivered", "bounced", "complained", "suppressed"]);

async function senderWebhookAccess() {
  const key = Deno.env.get("RESEND_API_KEY") ?? "";
  if (!key) return { status: "failed", error: "RESEND_API_KEY is not configured" };
  const result = await fetch("https://api.resend.com/webhooks", {
    headers: { Authorization: `Bearer ${key}` },
  });
  return { status: result.ok ? "available" : "unavailable", http_status: result.status };
}

async function sendDeliveryScenario(scenario: string, outbound = false) {
  const keyName = outbound ? "RESEND_API_KEY" : "RESEND_INBOUND_API_KEY";
  const key = Deno.env.get(keyName) ?? "";
  if (!key) return { status: "failed", error: `${keyName} is not configured` };
  const fromName = Deno.env.get("RESEND_FROM_NAME") ?? "Hazel's Cake Lounge";
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") ?? "";
  if (outbound && !fromEmail) return { status: "failed", error: "RESEND_FROM_EMAIL is not configured" };
  const label = `hcl-${Date.now()}`;
  const to = scenario === "suppressed" ? "suppressed@resend.dev" : `${scenario}+${label}@resend.dev`;
  const result = await fetch(RESEND_API, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: outbound ? `${fromName} <${fromEmail}>` : "Hazel's Cake Lounge Test <onboarding@resend.dev>",
      to: [to],
      subject: `HCL ${scenario} webhook test`,
      text: "Safe Resend delivery event test for the Hazel's Cake Lounge Command Centre.",
    }),
  });
  const raw = await result.text();
  if (!result.ok) return { status: "failed", error: `Resend ${result.status}: ${raw}` };
  const providerId = (JSON.parse(raw || "{}") as { id?: string }).id ?? null;
  return { status: "sent", scenario, to, message_id: providerId };
}

// The admin password code. The recipient is fixed here on purpose: it is never
// taken from the request or from editable settings.
async function sendPasswordCode(code: string) {
  const key = Deno.env.get("RESEND_API_KEY") ?? "";
  const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") ?? "hello@hazelscakelounge.co.za";
  if (!key) return { status: "failed", error: "Email is not configured" };
  const result = await fetch(RESEND_API, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `${Deno.env.get("RESEND_FROM_NAME") ?? "Hazel's Cake Lounge"} <${fromEmail}>`,
      to: ["hazelscakelounge@gmail.com"],
      subject: "Your admin password code",
      text: `Someone asked to change the admin password for Hazel's Cake Lounge.\n\nCode: ${code}\n\nIt works for 10 minutes. If this was not you, do not share the code. The password stays the same.`,
    }),
  });
  return result.ok ? { status: "sent", scenario: "admin_password_code" } : { status: "failed", error: `Email provider answered ${result.status}` };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const authError = requireServiceRole(req);
  if (authError) return authError;
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const body = await req.json().catch(() => ({})) as { scenario?: string; code?: string };
  const scenario = String(body.scenario ?? "").trim().toLowerCase();
  if (scenario === "admin_password_code") {
    if (!/^\d{6}$/.test(String(body.code ?? ""))) return json({ status: "failed", error: "Code required" }, 400);
    const sent = await sendPasswordCode(String(body.code));
    return json(sent, sent.status === "failed" ? 502 : 200);
  }
  if (scenario === "sender_access") return json(await senderWebhookAccess());
  if (DELIVERY_SCENARIOS.has(scenario)) {
    const result = await sendDeliveryScenario(scenario);
    return json(result, result.status === "failed" ? 502 : 200);
  }
  const outboundScenario = scenario.startsWith("outbound_") ? scenario.slice("outbound_".length) : "";
  if (DELIVERY_SCENARIOS.has(outboundScenario)) {
    const result = await sendDeliveryScenario(outboundScenario, true);
    return json(result, result.status === "failed" ? 502 : 200);
  }
  const to = Deno.env.get("BUSINESS_EMAIL");
  if (!to) return json({ status: "failed", error: "BUSINESS_EMAIL is not configured" }, 500);
  const sentAt = new Date().toLocaleString("en-ZA", { timeZone: "Africa/Johannesburg", dateStyle: "long", timeStyle: "short" });
  const result = await sendToAddress(to, "delivery_test", { sent_at: sentAt }, adminClient());
  return json(result, result.status === "failed" ? 502 : 200);
});
