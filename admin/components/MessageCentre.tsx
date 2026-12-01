"use client";

import BrandSelect from "@/components/BrandSelect";
import { byGuide, isCustomerMessage, messageGuide } from "@/lib/messageGuide";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import TemplatesDesk from "@/components/TemplatesDesk";
import { typeName } from "@/lib/analytics";
import type { TemplateBusiness, TemplateOccasion, TemplatePerson } from "@/lib/templateValues";
import { describeDeliveryIssue, presentDeliveryCustomer, presentSuppression } from "@/lib/deliveryIssues";
import { isolatedInboxPreview } from "@/lib/inboxPreview";
import { groupInboxThreads, inboxQueue, normalizeInboxAddress, replySubject } from "@/lib/inboxEmail";

export interface MessageLog {
  id: string;
  customer_id: string | null;
  circle_member_id: string | null;
  reminder_type: string | null;
  status: string;
  error_message: string | null;
  sent_at: string;
  resend_email_id: string | null;
  email_thread_id: string | null;
  customer: { id: string; full_name: string; email: string } | null;
  member: { id: string; person_name: string; occasion_type: string } | null;
}

export interface EmailThread {
  id: string;
  customer_id: string | null;
  contact_email: string;
  contact_name: string | null;
  subject: string;
  status: "open" | "closed";
  unread_count: number;
  last_message_at: string;
  last_message_preview: string | null;
  customer: { id: string; full_name: string; email: string } | null;
}

export interface EmailMessage {
  id: string;
  provider_message_id?: string | null;
  source?: "manual" | "automated" | null;
  thread_id: string;
  direction: "inbound" | "outbound";
  from_address: string;
  to_addresses: string[];
  subject: string;
  text_body: string;
  attachments: { id?: string; filename?: string; content_type?: string }[];
  status: string;
  status_detail: string | null;
  created_at: string;
  sent_at: string | null;
  delivered_at: string | null;
  bounced_at: string | null;
}

export interface EmailSuppression {
  email_address: string;
  provider_message_id?: string | null;
  reason: string;
  diagnostic_code: string | null;
  updated_at: string;
}

interface Choice { id: string; label: string; name?: string; email?: string; customer_id?: string; subject?: string | null }
type Queue = "all" | "needs_reply" | "waiting" | "done";
// Short names for the one line of tabs, full ones where there is room.
const QUEUES: Record<Queue, string> = { all: "All", needs_reply: "Needs reply", waiting: "Waiting", done: "Done" };
const QUEUE_NAMES: Record<Queue, string> = { all: "All", needs_reply: "Needs a reply", waiting: "Waiting for customer", done: "Done" };
const DELIVERY: Record<string, string> = { all: "All", sent: "Sent", delivered: "Delivered", failed: "Not sent", bounced: "Bounced", skipped: "Skipped" };
const PAGE = 40;
const templateByReminder: Record<string, string> = {
  one_week: "reminder_one_week", two_weeks: "reminder_two_weeks", one_month: "reminder_one_month",
};
type Review = { occasion?: string; visualHtml?: string; recipient: string; subject: string; text: string; attempt_id: string; request: Record<string, string | null>; kind: "send" | "reply" };
type CentreTab = "inbox" | "templates" | "delivery" | "suppressed";

function when(value: string) {
  return new Date(value).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Johannesburg" });
}

// Today's emails show the time, older ones the day.
function shortWhen(value: string) {
  const day = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
  const date = new Date(value), now = new Date();
  if (day(date) === day(now)) return date.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Johannesburg" });
  return date.toLocaleDateString("en-ZA", { day: "numeric", month: "short", ...(day(date).slice(0, 4) === day(now).slice(0, 4) ? {} : { year: "numeric" }), timeZone: "Africa/Johannesburg" });
}

function statusName(value: string) {
  return value.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase());
}

function ReadableBody({ text }: { text: string }) {
  // The stored copy is made from the designed email, which leaves a space at the
  // start of some lines. It is tidied here and never changes what was sent.
  return <div className="mc-body">{text.trim().split(/(?:\r?\n[ \t]*){2,}/).map((paragraph, i) =>
    <p key={i}>{paragraph.split(/\r?\n/).map((line) => line.replace(/[ \t\u00a0]+/g, " ").trim()).join("\n")}</p>)}</div>;
}

export default function MessageCentre({ logs, threads, messages, suppressions, customers, members, templates, savedTemplates, people, occasions, business, queues, historyIncomplete }: {
  logs: MessageLog[];
  threads: EmailThread[];
  messages: EmailMessage[];
  suppressions: EmailSuppression[];
  customers: Choice[];
  members: Choice[];
  templates: Choice[];
  savedTemplates: { id: string; templateName: string; revision: number }[];
  people: TemplatePerson[];
  occasions: TemplateOccasion[];
  business: TemplateBusiness;
  queues: Record<string, Exclude<Queue, "all">>;
  historyIncomplete: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<CentreTab>("inbox");
  const [queue, setQueue] = useState<Queue>("all");
  const [query, setQuery] = useState("");
  const [deliveryFilter, setDeliveryFilter] = useState("all");
  const [selectedThreadId, setSelectedThreadId] = useState(threads[0]?.id || "");
  const [readThreads, setReadThreads] = useState<Set<string>>(new Set());
  const [composerOpen, setComposerOpen] = useState(false);
  const [customerId, setCustomerId] = useState("");
  const [template, setTemplate] = useState("");
  const [occasion, setOccasion] = useState("");
  const [subject, setSubject] = useState("");
  const [composeText, setComposeText] = useState("");
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [review, setReview] = useState<Review | null>(null);
  const [safePreview, setSafePreview] = useState("");
  const [unknown, setUnknown] = useState(false);
  const [focusMessage, setFocusMessage] = useState("");
  const [replyTarget, setReplyTarget] = useState<EmailMessage | null>(null);
  const submitLock = useRef(false);
  const bubblesRef = useRef<HTMLDivElement>(null);
  const [replyOpen, setReplyOpen] = useState(false);
  const [toggled, setToggled] = useState<Set<string>>(new Set());
  const [showing, setShowing] = useState(false);
  const [listSize, setListSize] = useState(PAGE);
  const [logSize, setLogSize] = useState(PAGE);
  const [templateDirty, setTemplateDirty] = useState(false);
  const [earlier, setEarlier] = useState(false);
  const [leaving, setLeaving] = useState<CentreTab | null>(null);
  const pushed = useRef(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("thread");
    if (requested && threads.some((thread) => thread.id === requested)) void chooseThread(requested, false, "", true);
    // This reads the initial deep link once. Later selection is handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On a phone the list and the conversation are two screens, and the phone's own
  // back button goes from one to the other.
  useEffect(() => {
    const back = () => { pushed.current = false; setShowing(new URLSearchParams(window.location.search).has("thread")); };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  function backToList() {
    if (pushed.current) { window.history.back(); return; }
    const url = new URL(window.location.href);
    url.searchParams.delete("thread");
    window.history.replaceState(window.history.state, "", url);
    setShowing(false);
  }
  function openTab(next: CentreTab) {
    if (tab === "templates" && templateDirty && next !== "templates") { setLeaving(next); return; }
    setLeaving(null); setTab(next); setNotice(""); setQuery("");
  }

  const queueFor = (thread: EmailThread) => queues[thread.id] ?? (thread.status === "closed" ? "done" : undefined);
  const needle = query.trim().toLowerCase();
  const groups = [...groupInboxThreads(threads, customers)].map(([key, group]) => {
    const latest = group.threads[0];
    const customer = group.threads.find((thread) => thread.customer?.id === group.customerId)?.customer;
    const directoryEntry = customers.find((entry) => entry.id === group.customerId);
    return {
      ...group, key, latest, name: customer?.full_name || directoryEntry?.name || latest.contact_name || latest.contact_email,
      queue: inboxQueue(group.threads.map(queueFor)),
      unread: group.threads.reduce((total, thread) => total + (readThreads.has(thread.id) ? 0 : thread.unread_count), 0),
    };
  });
  const visibleGroups = groups.filter((group) => (queue === "all" || group.queue === queue) && (!needle ||
    [group.name, ...group.threads.flatMap((thread) => [thread.contact_name, thread.contact_email, thread.subject, thread.last_message_preview])]
      .some((value) => String(value || "").toLowerCase().includes(needle))));
  const selectedGroup = visibleGroups.find((group) => group.threads.some((thread) => thread.id === selectedThreadId))
    || visibleGroups[0] || null;
  const selectedThread = selectedGroup?.threads.find((thread) => thread.id === selectedThreadId) || selectedGroup?.latest || null;
  const replyText = selectedThread ? replyDrafts[selectedThread.id] || "" : "";
  const selectedGroupThreads = new Map(selectedGroup?.threads.map((thread) => [thread.id, thread]));
  const selectedMessages = messages.filter((message) => selectedGroupThreads.has(message.thread_id));
  const customerMembers = members.filter((member) => member.customer_id === customerId);
  const recipient = customers.find((customer) => customer.id === customerId);
  const recipientEmail = normalizeInboxAddress(recipient?.email || "");
  const loadedThreadIds = new Set(threads.map((thread) => thread.id));
  const localMessages = messages.filter((message) => loadedThreadIds.has(message.thread_id));
  const outboundByProviderId = new Map(messages.filter((message) => message.direction === "outbound" && message.provider_message_id)
    .map((message) => [message.provider_message_id, message]));
  const threadById = new Map(threads.map((item) => [item.id, item]));
  function deliveryCustomer(log: MessageLog) {
    const source = outboundByProviderId.get(log.resend_email_id);
    const recipient = source?.to_addresses?.length === 1 ? source.to_addresses[0]
      : log.email_thread_id ? threadById.get(log.email_thread_id)?.contact_email : null;
    return presentDeliveryCustomer(log.customer, recipient);
  }
  const visibleLogs = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return logs.filter((log) => {
      const statusMatches = deliveryFilter === "all" || log.status === deliveryFilter;
      const queryMatches = !needle || [log.customer?.full_name, log.customer?.email, log.member?.person_name, log.reminder_type, log.error_message]
        .some((value) => String(value || "").toLowerCase().includes(needle));
      return statusMatches && queryMatches;
    });
  }, [deliveryFilter, logs, query]);

  useEffect(() => {
    if (!focusMessage || tab !== "inbox") return;
    document.getElementById(`message-${focusMessage}`)?.focus();
  }, [focusMessage, tab, selectedThread?.id]);

  // Open a conversation at its newest email, with the top of that email in view.
  const newestMessageId = selectedMessages[selectedMessages.length - 1]?.id;
  useEffect(() => {
    const box = bubblesRef.current;
    const newest = box?.lastElementChild as HTMLElement | null | undefined;
    if (!box || !newest || focusMessage) return;
    box.scrollTop = newest.offsetTop - (box.firstElementChild as HTMLElement).offsetTop;
  }, [selectedGroup?.key, newestMessageId, tab, focusMessage, showing, review]);

  async function chooseThread(threadId: string, openAll = false, messageId = "", readGroup = false) {
    if (submitLock.current || review) return;
    if (openAll) {
      setTab("inbox");
      setQueue("all");
      setQuery("");
    }
    setFocusMessage(messageId);
    setReplyTarget(null);
    setReplyOpen(false);
    setToggled(new Set());
    setEarlier(false);
    setSelectedThreadId(threadId);
    setNotice("");
    const url = new URL(window.location.href);
    url.searchParams.set("thread", threadId);
    if (!showing && window.matchMedia("(max-width: 899px)").matches && !window.location.search.includes("thread=")) {
      window.history.pushState(window.history.state, "", url);
      pushed.current = true;
    } else window.history.replaceState(window.history.state, "", url);
    setShowing(true);
    const group = groups.find((item) => item.threads.some((thread) => thread.id === threadId));
    const toRead = (readGroup ? group?.threads || [] : threads.filter((thread) => thread.id === threadId))
      .filter((thread) => thread.unread_count > 0 && !readThreads.has(thread.id));
    const results = await Promise.all(toRead.map(async (thread) => {
      const response = await fetch("/api/messages/thread", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thread_id: thread.id, action: "read", last_message_at: thread.last_message_at }),
      }).catch(() => null);
      return response?.ok ? thread.id : null;
    }));
    if (results.some(Boolean)) setReadThreads((current) => new Set([...current, ...results.filter((id): id is string => !!id)]));
  }

  function beginCompose(id = "", member = "", selectedTemplate = "") {
    setComposerOpen(true);
    setCustomerId(id);
    setOccasion(member);
    setTemplate(selectedTemplate);
    setSubject("");
    setComposeText("");
    setNotice("");
  }

  async function makePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!recipientEmail || submitLock.current) return;
    const saved = savedTemplates.find((item) => `copy:${item.id}` === template);
    if (template.startsWith("copy:") && !saved) {
      setNotice("The saved template is no longer available. Choose another template.");
      return;
    }
    const request = {
      customer_id: customerId, circle_member_id: occasion || null, template_name: saved?.templateName || template || null,
      saved_template_id: saved?.id || null, saved_template_revision: saved ? String(saved.revision) : null,
    };
    let draft = { recipient: recipientEmail, subject: subject.trim(), text: composeText.trim() };
    let signature: string | null = null;
    let visualHtml: string | undefined;
    let reviewedOccasion = customerMembers.find((member) => member.id === occasion)?.label || "No occasion";
    if (template) {
      submitLock.current = true;
      setBusy("preview");
      setNotice("");
      try {
        const response = await fetch("/api/messages/send", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...request, action: "preview", subject: draft.subject }),
        });
        const result = await response.json();
        if (!response.ok || !result.signature) {
          setNotice(result.error || "The template could not be previewed.");
          return;
        }
        draft = { recipient: result.recipient, subject: result.subject, text: result.text };
        signature = result.signature;
        visualHtml = typeof result.html === "string" ? result.html : undefined;
        reviewedOccasion = result.occasion || reviewedOccasion;
      } catch {
        setNotice("The preview couldn’t be loaded. No email was sent.");
        return;
      } finally {
        setBusy(null);
        submitLock.current = false;
      }
    }
    if (!draft.subject || !draft.text || draft.text.length > 10000) {
      setNotice("Enter a subject and a message of no more than 10,000 characters.");
      return;
    }
    setNotice("");
    setReview({ ...draft, occasion: reviewedOccasion, visualHtml, attempt_id: crypto.randomUUID(), request: { ...request, action: "send", preview_signature: signature }, kind: "send" });
  }

  function previewReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedThread || !replyText.trim() || submitLock.current) return;
    setNotice("");
    setReview({
      recipient: selectedThread.contact_email, subject: replySubject(selectedThread.subject), text: replyText.trim(),
      attempt_id: crypto.randomUUID(), request: { thread_id: selectedThread.id, reply_target_id: replyTarget?.thread_id === selectedThread.id ? replyTarget.id : null }, kind: "reply",
    });
  }

  useEffect(() => {
    if (review) document.getElementById("message-review-heading")?.focus();
    setSafePreview(review?.visualHtml ? isolatedInboxPreview(document, review.visualHtml) : "");
  }, [review]);

  async function confirmEmail() {
    if (!review || submitLock.current || unknown) return;
    submitLock.current = true;
    setBusy("send");
    setNotice("");
    try {
      const { recipient, subject, text, attempt_id, request, kind } = review;
      const response = await fetch(`/api/messages/${kind}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...request, recipient, subject, text, attempt_id }),
      });
      const result = await response.json().catch(() => null);
      if (!result || result.status === "unknown" || response.status >= 500) {
        setUnknown(true);
        setNotice(result?.error || "We couldn’t confirm whether the email was sent. Check Delivery before trying again.");
        router.refresh();
        return;
      }
      if (!response.ok || result.status !== "sent") {
        setNotice(result.error || "The email was not sent.");
        router.refresh();
        return;
      }
      setReview(null);
      if (kind === "reply" && request.thread_id) {
        setReplyDrafts((current) => ({ ...current, [request.thread_id as string]: "" }));
        setReplyTarget(null);
        setReplyOpen(false);
      }
      if (kind === "send") {
        setComposerOpen(false);
        if (result.thread_id) {
          setSelectedThreadId(result.thread_id);
          setShowing(true);
          setQueue("all");
          setQuery("");
          setTab("inbox");
          const url = new URL(window.location.href);
          url.searchParams.set("thread", result.thread_id);
          window.history.replaceState(window.history.state, "", url);
        }
      }
      setNotice("Email accepted for delivery. Check Delivery for its latest status.");
      router.refresh();
    } catch {
      setUnknown(true);
      setNotice("We couldn’t confirm whether the email was sent. Check Delivery before trying again.");
      router.refresh();
    } finally {
      submitLock.current = false;
      setBusy(null);
    }
  }

  async function changeStatus(action: "open" | "close") {
    if (!selectedThread || !selectedGroup || submitLock.current) return;
    submitLock.current = true;
    setBusy(action);
    // Closing applies to the shown customer history. Reopening uses the
    // selected original email thread as the active follow-up target.
    const targets = action === "close" ? selectedGroup.threads.filter((thread) => thread.status === "open") : [selectedThread];
    try {
      const responses = await Promise.all(targets.map((thread) => fetch("/api/messages/thread", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ thread_id: thread.id, last_message_at: thread.last_message_at, action }),
      }).catch(() => null)));
      setNotice(responses.every((response) => response?.ok)
        ? (action === "close" ? "Conversation marked done." : "Conversation reopened.")
        : "Some email threads changed or couldn’t be updated. Refresh and try again.");
      router.refresh();
    } finally {
      submitLock.current = false;
      setBusy(null);
    }
  }

  const unread = threads.reduce((total, thread) => total + (readThreads.has(thread.id) ? 0 : thread.unread_count), 0);
  const waiting = groups.filter((group) => group.queue === "needs_reply").length;
  const writing = composerOpen || Boolean(review);
  const isOpen = (id: string) => (id === newestMessageId || id === focusMessage) !== toggled.has(id);
  // The last few emails are enough to start with; the rest are one press away.
  const skip = earlier || selectedMessages.findIndex((message) => message.id === focusMessage) >= 0 ? 0 : Math.max(0, selectedMessages.length - 3);
  const toggle = (id: string) => setToggled((current) => { const next = new Set(current); if (!next.delete(id)) next.add(id); return next; });
  function startReply(target: EmailMessage | null) {
    if (target && target.thread_id !== selectedThread?.id) setSelectedThreadId(target.thread_id);
    setReplyTarget(target);
    setReplyOpen(true);
    requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById("message-reply-box")?.focus()));
  }

  return (
    <div className={`mc ${tab === "inbox" && !writing ? "mc--inbox" : ""} ${showing ? "is-reading" : ""}`}>
      <div className="mc-bar">
      <h1>Messages</h1>
      {!writing && (
        <nav className="mc-tabs" aria-label="Messages">
          {([["inbox", "Inbox"], ["templates", "Templates"], ["delivery", "Delivery"], ["suppressed", "Blocked"]] as [CentreTab, string][]).map(([key, label]) => (
            <button key={key} type="button" aria-current={tab === key ? "page" : undefined} className={tab === key ? "is-active" : ""} onClick={() => openTab(key)}>
              {label}{key === "inbox" && unread > 0 && <span aria-label={`${unread} unread`}>{unread}</span>}
            </button>
          ))}
        </nav>
      )}
      {!writing && <button type="button" className="inv-button" disabled={!!busy} onClick={() => beginCompose()}>New email</button>}
      </div>
      {leaving && (
        <div role="group" aria-label="Leave without saving?" className="mc-ask">
          <p>Your template changes are not saved.</p>
          <div className="inv-actions">
            <button type="button" className="inv-button" onClick={() => setLeaving(null)}>Keep editing</button>
            <button type="button" className="inv-button inv-button--quiet" onClick={() => { setTemplateDirty(false); setTab(leaving); setLeaving(null); }}>Leave without saving</button>
          </div>
        </div>
      )}
      {notice && <p className="message-notice" role="status">{notice}</p>}

      {composerOpen && !review && (
        <form className="surface-card mc-write" onSubmit={makePreview}>
          <div className="mc-write__head"><h2>New email</h2><button type="button" className="mc-x" aria-label="Close new email" disabled={!!busy} onClick={() => { setComposerOpen(false); setNotice(""); }}>×</button></div>
          <div className="mc-field"><span>Customer</span><BrandSelect label="Customer" name="customer_id" searchable placeholder="Choose a customer" value={customerId} disabled={!!busy} onChange={(next) => { setCustomerId(next); setOccasion(""); }} options={customers.map((customer) => ({ value: customer.id, label: customer.name || customer.email || customer.label, hint: customer.email }))} /></div>
          {customerId && (
            <>
              <div className="mc-field"><span>Template</span><BrandSelect label="Template" name="template_name" value={template} disabled={!!busy} onChange={setTemplate} options={[
                { value: "", label: "Write my own" },
                ...savedTemplates.map((item) => ({ value: `copy:${item.id}`, label: messageGuide(item.templateName).title, hint: "Your version", group: "Your templates" })),
                ...templates.filter((item) => isCustomerMessage(item.id)).sort(byGuide).map((item) => ({ value: item.id, label: messageGuide(item.id).title, hint: messageGuide(item.id).when, group: messageGuide(item.id).group })),
              ]} /></div>
              {customerMembers.length > 0 && <div className="mc-field"><span>Occasion (optional)</span><BrandSelect label="Occasion (optional)" name="circle_member_id" value={occasion} disabled={!!busy} onChange={setOccasion} options={[{ value: "", label: "No occasion" }, ...customerMembers.map((member) => ({ value: member.id, label: member.label }))]} /></div>}
              <label className="mc-field"><span>{template ? "Subject (leave empty to use the template's)" : "Subject"}</span><input id="message-compose-subject" name="subject" value={subject} disabled={!!busy} required={!template} maxLength={200} onChange={(event) => setSubject(event.target.value)} /></label>
              {!template && <label className="mc-field"><span>Message</span><textarea id="message-compose-body" name="text" rows={9} value={composeText} disabled={!!busy} required maxLength={10000} onChange={(event) => setComposeText(event.target.value)} /></label>}
            </>
          )}
          <div className="mc-foot">
            <button type="submit" className="inv-button" disabled={!!busy || !recipientEmail}>{busy === "preview" ? "Loading..." : "Review email"}</button>
            <button type="button" className="inv-button inv-button--quiet" disabled={!!busy} onClick={() => { setComposerOpen(false); setNotice(""); }}>Cancel</button>
          </div>
        </form>
      )}

      {review && (
        <section className="surface-card mc-write" aria-labelledby="message-review-heading">
          <div className="mc-write__head"><h2 id="message-review-heading" tabIndex={-1}>Check the {review.kind === "reply" ? "reply" : "email"}</h2></div>
          <dl className="mc-facts"><div><dt>To</dt><dd>{review.recipient}</dd></div><div><dt>Subject</dt><dd>{review.subject}</dd></div>{review.occasion && review.occasion !== "No occasion" && <div><dt>Occasion</dt><dd>{review.occasion}</dd></div>}</dl>
          {safePreview
            ? <iframe className="mc-frame" sandbox="" title="How the email looks" referrerPolicy="no-referrer" srcDoc={safePreview} />
            : <div className="mc-sample"><ReadableBody text={review.text} /></div>}
          <div className="mc-foot">
            {unknown ? <button type="button" className="inv-button" onClick={() => {
              setReview(null);
              setUnknown(false);
              setComposerOpen(false);
              setTab("delivery");
              setQuery("");
              setDeliveryFilter("all");
            }}>Check Delivery</button> : <>
              <button type="button" className="inv-button" disabled={!!busy} onClick={() => void confirmEmail()}>{busy === "send" ? "Sending..." : "Send email"}</button>
              <button type="button" className="inv-button inv-button--quiet" disabled={!!busy} onClick={() => { setReview(null); setNotice("");
                requestAnimationFrame(() => document.getElementById(review.kind === "reply" ? "message-reply-box" : "message-compose-subject")?.focus()); }}>Back to edit</button>
              {review.kind === "send" && review.request.template_name && <button type="button" className="inv-button inv-button--quiet" disabled={!!busy} onClick={() => {
                setSubject(review.subject);
                setComposeText(review.text);
                setTemplate("");
                setReview(null);
                setNotice("Change the words for this one email, then check it again. The template stays the same.");
                requestAnimationFrame(() => document.getElementById("message-compose-body")?.focus());
              }}>Change the words</button>}
            </>}
          </div>
        </section>
      )}

      {tab === "inbox" && !writing && (
        <div className="surface-card mc-inbox">
          <aside className="mc-list" aria-label="Conversations">
            <label className="mc-search"><span className="sr-only">Search conversations</span><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setListSize(PAGE); }} placeholder="Search" /></label>
            <nav className="mc-queue" aria-label="Show">
              {(Object.keys(QUEUES) as Queue[]).map((key) => <button key={key} type="button" aria-pressed={queue === key} title={QUEUE_NAMES[key]} className={queue === key ? "is-active" : ""} onClick={() => { setQueue(key); setListSize(PAGE); }}>{QUEUES[key]}{key === "needs_reply" && waiting > 0 && <span>{waiting}</span>}</button>)}
            </nav>
            <div className="mc-rows">
              {historyIncomplete && <p className="mc-none">Some older conversations may not be shown.</p>}
              {visibleGroups.length === 0 ? <p className="mc-none">Nothing here.</p> : visibleGroups.slice(0, listSize).map((group) => (
                <button key={group.key} type="button" className={`mc-row ${selectedGroup?.key === group.key ? "is-active" : ""} ${group.unread ? "is-unread" : ""}`} aria-current={selectedGroup?.key === group.key ? "true" : undefined} onClick={() => void chooseThread(group.latest.id, false, "", true)}>
                  <span><strong>{group.name}</strong><time>{shortWhen(group.latest.last_message_at)}</time></span>
                  <small>{group.latest.subject}</small>
                  {group.unread > 0 && <em><span className="sr-only">{group.unread} unread</span></em>}
                </button>
              ))}
              {visibleGroups.length > listSize && <button type="button" className="mc-link mc-more" onClick={() => setListSize(listSize + PAGE)}>Show more</button>}
            </div>
          </aside>

          <section className="mc-talk" aria-label="Conversation">
            {!selectedThread || !selectedGroup ? <p className="mc-none">Choose a conversation.</p> : (
              <>
                <header className="mc-talk__head">
                  <button type="button" className="mc-back" onClick={backToList}><svg viewBox="0 0 8 14" width="8" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M7 1L1 7l6 6" /></svg>Inbox</button>
                  <div className="mc-talk__who"><h2>{selectedGroup.name}</h2><p>{[selectedGroup.latest.contact_email, selectedGroup.queue && QUEUE_NAMES[selectedGroup.queue]].filter(Boolean).join(" · ")}</p></div>
                  <div className="mc-talk__acts">
                    {!replyOpen && <button type="button" className="inv-button mc-reply-open" onClick={() => startReply(null)}>{replyText.trim() ? "Continue reply" : "Reply"}</button>}
                    {selectedGroup.customerId && <Link href={`/customers/${selectedGroup.customerId}`}>Profile</Link>}
                    <button type="button" disabled={!!busy} onClick={() => void changeStatus(selectedGroup.queue === "done" ? "open" : "close")}>{selectedGroup.queue === "done" ? "Reopen" : "Mark done"}</button>
                  </div>
                </header>
                <div className="mc-mails" ref={bubblesRef}>
                  {skip > 0 && <button type="button" className="mc-link mc-earlier" onClick={() => setEarlier(true)}>Show {skip} earlier {skip === 1 ? "email" : "emails"}</button>}
                  {selectedMessages.length === 0 ? <p className="mc-none">No messages yet.</p> : selectedMessages.slice(skip).map((message) => {
                    const open = isOpen(message.id), issue = describeDeliveryIssue(message.status, message.status_detail), mine = message.direction === "outbound";
                    return (
                      <article key={message.id} id={`message-${message.id}`} tabIndex={-1} className={`mc-mail ${open ? "is-open" : ""}`}>
                        <button type="button" className="mc-mail__head" aria-expanded={open} onClick={() => toggle(message.id)}>
                          <strong>{mine ? "Hazel" : selectedGroup.name}</strong>
                          <span>{message.subject}</span>
                          <time>{open ? when(message.created_at) : shortWhen(message.created_at)}</time>
                        </button>
                        {open && (
                          <div className="mc-mail__body">
                            <ReadableBody text={message.text_body || "This email has no text."} />
                            {message.attachments?.length > 0 && <ul className="mc-files">{message.attachments.map((attachment, index) => <li key={`${message.id}-${index}`}>{attachment.filename || "Attachment"}</li>)}</ul>}
                            {(mine || issue) && <p className={issue ? "mc-state is-bad" : "mc-state"}>{issue ? `${issue.label}. ${issue.detail}` : `${statusName(message.status)}${message.source === "automated" ? ", sent automatically" : ""}`}</p>}
                            {message.id !== newestMessageId && <button type="button" className="mc-link" onClick={() => startReply(message)}>Reply to this email</button>}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
                {replyOpen ? (
                  <form className="mc-reply" onSubmit={previewReply}>
                    <div className="mc-write__head"><p>{replySubject(selectedThread.subject)}</p><button type="button" className="mc-x" aria-label="Close reply" onClick={() => { setReplyOpen(false); setReplyTarget(null); }}>×</button></div>
                    <label><span className="sr-only">Your reply to {selectedGroup.name}</span><textarea id="message-reply-box" rows={6} value={replyText} onChange={(event) => setReplyDrafts((current) => ({ ...current, [selectedThread.id]: event.target.value }))} maxLength={10000} required placeholder="Write your reply" /></label>
                    <div className="mc-foot">
                      <button type="submit" className="inv-button" disabled={!!busy || !replyText.trim()}>Review reply</button>
                      <button type="button" className="inv-button inv-button--quiet" onClick={() => { setReplyOpen(false); setReplyTarget(null); }}>Cancel</button>
                      {replyText.length > 9000 && <p className="mc-soft">{replyText.length} of 10000</p>}
                    </div>
                  </form>
                ) : (
                  <div className="mc-replybar"><button type="button" className="inv-button mc-reply-open" onClick={() => startReply(null)}>{replyText.trim() ? "Continue reply" : "Reply"}</button></div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {tab === "templates" && !writing && <TemplatesDesk templates={templates} savedNames={savedTemplates.map((item) => item.templateName)} people={people} occasions={occasions} business={business} onDirty={setTemplateDirty} />}

      {tab === "delivery" && !writing && (
        <>
          <div className="mc-tools">
            <label><span className="sr-only">Search delivery</span><input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setLogSize(PAGE); }} placeholder="Search" /></label>
            <BrandSelect label="Show" searchable={false} value={deliveryFilter} onChange={(next) => { setDeliveryFilter(next); setLogSize(PAGE); }} options={Object.entries(DELIVERY).map(([value, label]) => ({ value, label }))} />
          </div>
          <ul className="surface-card mc-log">
            {visibleLogs.length === 0 ? <li className="mc-none">Nothing here.</li> : visibleLogs.slice(0, logSize).map((log) => {
              const display = deliveryCustomer(log), issue = describeDeliveryIssue(log.status, log.error_message);
              return (
                <li key={log.id}>
                  <div>
                    <p>{display.customerId ? <Link href={`/customers/${display.customerId}`}>{display.label}</Link> : <strong>{display.label}</strong>}<time>{shortWhen(log.sent_at)}</time></p>
                    <p className="mc-soft">{typeName(log.reminder_type || "")}{log.member ? `, ${log.member.person_name}'s ${log.member.occasion_type}` : ""}</p>
                    <p className={issue ? "mc-state is-bad" : "mc-state"}>{issue ? `${issue.label}. ${issue.detail}` : statusName(log.status)}</p>
                  </div>
                  <div className="mc-log__acts">
                    {log.email_thread_id && loadedThreadIds.has(log.email_thread_id) && <button type="button" className="mc-link" onClick={() => void chooseThread(log.email_thread_id!, true)}>Open</button>}
                    {log.status === "failed" && log.customer_id && templates.some((item) => item.id === (templateByReminder[log.reminder_type || ""] || log.reminder_type)) && <button type="button" className="mc-link" disabled={!!busy} onClick={() => beginCompose(log.customer_id!, log.circle_member_id ?? "", templateByReminder[log.reminder_type || ""] || log.reminder_type || "")}>Send again</button>}
                  </div>
                </li>
              );
            })}
          </ul>
          {visibleLogs.length > logSize && <button type="button" className="mc-link mc-more" onClick={() => setLogSize(logSize + PAGE)}>Show more</button>}
        </>
      )}

      {tab === "suppressed" && !writing && (
        <ul className="surface-card mc-log">
          {suppressions.length === 0 ? <li className="mc-none">No blocked addresses. An address is blocked here when its emails keep bouncing.</li> : suppressions.map((entry) => {
            const alert = presentSuppression(entry, localMessages);
            return (
              <li key={entry.email_address}>
                <div><p><strong>{entry.email_address}</strong><time>{shortWhen(entry.updated_at)}</time></p><p className="mc-state is-bad">{alert.label}. {alert.detail}</p></div>
                <div className="mc-log__acts">{alert.match && <button type="button" className="mc-link" onClick={() => void chooseThread(alert.match!.threadId, true, alert.match!.messageId)}>Open</button>}</div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
