import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { findAdminEmailTemplateCopy } from "@/lib/adminEmailTemplateCopies";
import { COOKIE, verifySession } from "@/lib/auth";
import { labelOccasion, normalizeInboxAddress, reviewedEmail } from "@/lib/inboxEmail";
import { supabaseAdmin } from "@/lib/supabaseServer";
import { DETAIL_LABELS, needsOccasion, occasionValues, personValues } from "@/lib/templateValues";

const TEMPLATE_FOR_REMINDER: Record<string, string> = {
  one_month: "reminder_one_month",
  two_weeks: "reminder_two_weeks",
  one_week: "reminder_one_week",
};

function pretty(value: string | null) {
  if (!value) return "Date to be confirmed";
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export async function POST(req: NextRequest) {
  if (!(await verifySession((await cookies()).get(COOKIE)?.value))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Review the email and try again." }, { status: 400 });
  const isReview = body.action === "preview";
  const isReviewedSend = body.action === "send";
  if (body.action != null && !isReview && !isReviewedSend) return NextResponse.json({ error: "Invalid email action." }, { status: 400 });
  const draft = isReviewedSend ? reviewedEmail(body) : null;
  if (isReviewedSend && !draft) return NextResponse.json({ error: "Check the recipient, subject and message, then review again." }, { status: 400 });
  const customerId = String(body.customer_id || "");
  const reminderType = String(body.reminder_type || body.template_name || "");
  const templateName = String(body.template_name || TEMPLATE_FOR_REMINDER[reminderType] || reminderType);
  const memberId = body.circle_member_id ? String(body.circle_member_id) : null;
  const savedId = body.saved_template_id || null;
  const savedRevision = body.saved_template_revision || null;
  if ((savedId || savedRevision) && ((!isReview && !draft) || typeof savedId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(savedId) ||
      typeof savedRevision !== "string" || !/^[1-9]\d{0,9}$/.test(savedRevision) || !templateName)) {
    return NextResponse.json({ error: "Choose a saved template again and review it before sending." }, { status: 400 });
  }
  if (!customerId || (!isReviewedSend && !templateName)) return NextResponse.json({ error: "Choose a customer and a message template." }, { status: 400 });
  if (isReviewedSend && templateName && (typeof body.preview_signature !== "string" || !/^[0-9a-f]{64}$/.test(body.preview_signature))) {
    return NextResponse.json({ error: "Preview this template again before sending." }, { status: 400 });
  }

  const sb = supabaseAdmin();
  const [{ data: customer, error: customerError }, { data: member, error: memberError }] = await Promise.all([
    sb.from("customers").select("id, full_name, first_name, last_name, email, whatsapp_number").eq("id", customerId).maybeSingle(),
    memberId
      ? sb.from("circle_members").select("id, person_name, occasion_type, occasion_date, relationship_to_customer").eq("id", memberId).eq("customer_id", customerId).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (customerError || memberError) return NextResponse.json({ error: "We couldn't load the customer or occasion. Try again." }, { status: 503 });
  if (!customer) return NextResponse.json({ error: "This customer could not be found." }, { status: 404 });
  if (memberId && !member) return NextResponse.json({ error: "Choose an occasion belonging to this customer." }, { status: 400 });
  if (draft && draft.recipient !== normalizeInboxAddress(customer.email ?? "")) {
    return NextResponse.json({ error: "The customer’s email address changed. Refresh the page and review the email again." }, { status: 422 });
  }

  let savedCopy;
  if (savedId) {
    try {
      savedCopy = await findAdminEmailTemplateCopy(sb, savedId);
    } catch {
      return NextResponse.json({ error: "The saved template could not be loaded. No email was sent." }, { status: 422 });
    }
    if (!savedCopy || savedCopy.template_name !== templateName || savedCopy.revision !== Number(savedRevision)) {
      return NextResponse.json({ error: "The saved template changed. Refresh the page and review it again before sending." }, { status: 422 });
    }
  }

  const known = occasionValues(member);
  const variables = {
    ...personValues(customer),
    ...(isReview || draft ? known : {
      person_name: known.person_name || "your special person", occasion_type: known.occasion_type || "occasion",
      occasion_date: pretty(member?.occasion_date || null), relationship: known.relationship,
    }),
  };
  const { data, error } = await sb.functions.invoke("send-email", {
    body: {
      customer_id: customerId,
      circle_member_id: memberId,
      template_name: templateName || undefined,
      reminder_type: templateName ? reminderType || templateName : "manual_email",
      source: "manual",
      ...(savedCopy ? { manual_template: { subject: savedCopy.subject, body: savedCopy.body } } : {}),
      ...(isReview ? { preview: true, subject: typeof body.subject === "string" ? body.subject : undefined } : {}),
      ...(draft ? {
        to_address: draft.recipient,
        subject: draft.subject,
        text: templateName ? undefined : draft.text,
        attempt_id: draft.attempt_id,
        preview_signature: templateName ? body.preview_signature : undefined,
      } : {}),
      dynamic_variables: variables,
    },
  });
  if (isReview) {
    if (data?.missing_fields?.length) {
      const fields = data.missing_fields as string[];
      const names = fields.map((field) => DETAIL_LABELS[field] ?? field.replaceAll("_", " ")).join(", ");
      const who = customer.first_name || customer.full_name || "this customer";
      const advice = `This template needs details that are missing for ${who}: ${names}. ${needsOccasion(fields) ? (member ? "Choose another occasion, or write your own email." : "Choose one of their saved occasions, or write your own email.") : "Add them to the customer, take them out of the template, or write your own email."}`;
      return NextResponse.json({ error: advice }, { status: 422 });
    }
    if (error || !data?.preview) return NextResponse.json({ error: "We couldn’t load that template. Choose another or write an email without a template." }, { status: 422 });
    return NextResponse.json({ ...data.preview, occasion: member ? labelOccasion(member.person_name, member.occasion_type, member.occasion_date) : "No occasion" });
  }
  if (draft && (error || data?.delivery_unknown || !data)) {
    return NextResponse.json({ status: "unknown", error: "We couldn’t confirm whether the email was sent. Check Delivery before trying again." }, { status: 502 });
  }
  if (error || !data || data.status === "failed") {
    const templateChanged = data?.error === "The template changed after review. Preview it again before sending.";
    return NextResponse.json({ status: "failed", error: templateChanged ? data.error : "The email could not be sent. Check Delivery for details." }, { status: 422 });
  }
  if (data.status === "skipped") return NextResponse.json({ status: "skipped", error: "The email wasn’t sent because the address is opted out or blocked for delivery." });
  return NextResponse.json(data);
}
