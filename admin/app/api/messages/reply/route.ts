import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { COOKIE, verifySession } from "@/lib/auth";
import { normalizeInboxAddress, replySubject, reviewedEmail } from "@/lib/inboxEmail";
import { supabaseAdmin } from "@/lib/supabaseServer";

export async function POST(req: NextRequest) {
  if (!(await verifySession((await cookies()).get(COOKIE)?.value))) {
    return NextResponse.json({ error: "Your session expired. Sign in again before sending." }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const draft = reviewedEmail(body);
  const threadId = typeof body?.thread_id === "string" ? body.thread_id : "";
  if (!threadId || !draft) return NextResponse.json({ error: "Review the reply, then try sending it again." }, { status: 400 });

  const targetId = typeof body?.reply_target_id === "string" ? body.reply_target_id : null;
  const sb = supabaseAdmin();
  const [{ data: thread, error: threadError }, { data: latestInbound, error: referenceError }, target] = await Promise.all([
    sb.from("email_threads").select("id, customer_id, contact_email, contact_name, subject").eq("id", threadId).maybeSingle(),
    sb.from("email_messages")
      .select("internet_message_id, references_header")
      .eq("thread_id", threadId)
      .eq("direction", "inbound")
      .not("internet_message_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    targetId ? sb.from("email_messages").select("id, internet_message_id, references_header, in_reply_to")
      .eq("thread_id", threadId).eq("id", targetId).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ]);
  if (threadError || referenceError || target.error) return NextResponse.json({ error: "We couldn't load the conversation. Try again." }, { status: 503 });
  if (!thread) return NextResponse.json({ error: "This conversation is no longer available." }, { status: 404 });
  if (targetId && !target.data) return NextResponse.json({ error: "That email is no longer in this conversation. Choose a reply again." }, { status: 422 });
  if (draft.recipient !== normalizeInboxAddress(thread.contact_email) || draft.subject !== replySubject(thread.subject)) {
    return NextResponse.json({ error: "The recipient or subject has changed. Refresh the conversation and review the reply again." }, { status: 422 });
  }

  // Reply to the selected message when a valid original header is recorded;
  // otherwise stay within the same original provider thread.
  const anchor = target.data?.internet_message_id ? target.data : latestInbound;
  const inReplyTo = target.data?.internet_message_id || target.data?.in_reply_to || latestInbound?.internet_message_id || null;
  const references = Array.from(new Set([
    ...((anchor?.references_header as string[] | null) || []),
    inReplyTo || "",
  ].filter(Boolean))).slice(-30);
  const { data, error } = await sb.functions.invoke("send-email", {
    body: {
      customer_id: thread.customer_id,
      to_address: thread.contact_email,
      contact_name: thread.contact_name,
      thread_id: thread.id,
      subject: replySubject(thread.subject),
      text: draft.text,
      attempt_id: draft.attempt_id,
      source: "manual",
      essential: true,
      reminder_type: "conversation_reply",
      in_reply_to: inReplyTo,
      references,
    },
  });
  if (error || data?.delivery_unknown || !data) {
    return NextResponse.json({ status: "unknown", error: "We couldn’t confirm whether the reply was sent. Check Delivery before trying again." }, { status: 502 });
  }
  if (data.status === "skipped") {
    return NextResponse.json({ status: "skipped", error: "The reply was not sent because this address is blocked for delivery." });
  }
  if (data.status !== "sent") return NextResponse.json({ status: "failed", error: "The reply could not be sent. Check Delivery for details." }, { status: 422 });

  // The sender updates the queue from the recorded outbound message. Do not clear
  // unread here: a new inbound email could have arrived while the provider sent.
  return NextResponse.json(data);
}
