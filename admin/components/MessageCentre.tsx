"use client";

import BrandSelect from "@/components/BrandSelect";
import { isCustomerMessage, messageGuide } from "@/lib/messageGuide";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";

import ReusableTemplateEditor from "@/components/ReusableTemplateEditor";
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
const QUEUES: Record<Queue, string> = {
  all: "All", needs_reply: "Needs reply", waiting: "Waiting for customer", done: "Done",
};
const templateByReminder: Record<string, string> = {
  one_week: "reminder_one_week", two_weeks: "reminder_two_weeks", one_month: "reminder_one_month",
};
type Review = { occasion?: string; visualHtml?: string; recipient: string; subject: string; text: string; attempt_id: string; request: Record<string, string | null>; kind: "send" | "reply" };
type CentreTab = "inbox" | "delivery" | "suppressed";

function when(value: string) {
  return new Date(value).toLocaleString("en-ZA", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Johannesburg" });
}

function statusName(value: string) {
  return value.replaceAll("_", " ");
}

function ReadableBody({ text }: { text: string }) {
  return <div className="message-body">{text.split(/(?:\r?\n[ \t]*){2,}/).map((paragraph, i) =>
    <p key={i}>{paragraph}</p>)}</div>;
}

export default function MessageCentre({ logs, threads, messages, suppressions, customers, members, templates, savedTemplates, queues, historyIncomplete }: {
  logs: MessageLog[];
  threads: EmailThread[];
  messages: EmailMessage[];
  suppressions: EmailSuppression[];
  customers: Choice[];
  members: Choice[];
  templates: Choice[];
  savedTemplates: { id: string; templateName: string; revision: number }[];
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
  const [customerSearch, setCustomerSearch] = useState("");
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
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("thread");
    if (requested && threads.some((thread) => thread.id === requested)) void chooseThread(requested, false, "", true);
    // This reads the initial deep link once. Later selection is handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  const customerNeedle = customerSearch.trim().toLowerCase();
  const matchedCustomers = customers.filter((customer) => !customerNeedle || customer.label.toLowerCase().includes(customerNeedle));
  const customerOptions = recipient && !matchedCustomers.some((customer) => customer.id === recipient.id)
    ? [recipient, ...matchedCustomers] : matchedCustomers;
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
  }, [selectedGroup?.key, newestMessageId, tab, focusMessage]);

  async function chooseThread(threadId: string, openAll = false, messageId = "", readGroup = false) {
    if (submitLock.current || review) return;
    if (openAll) {
      setTab("inbox");
      setQueue("all");
      setQuery("");
    }
    setFocusMessage(messageId);
    setReplyTarget(null);
    setSelectedThreadId(threadId);
    setNotice("");
    const url = new URL(window.location.href);
    url.searchParams.set("thread", threadId);
    window.history.replaceState(window.history.state, "", url);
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
    setCustomerSearch("");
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
      }
      if (kind === "send") {
        setComposerOpen(false);
        if (result.thread_id) {
          setSelectedThreadId(result.thread_id);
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

  return (
    <>
      <div className="message-centre-tabs mt-6" aria-label="Message Centre views">
        <button type="button" aria-pressed={tab === "inbox"} className={tab === "inbox" ? "is-active" : ""} disabled={!!review} onClick={() => setTab("inbox")}>Inbox <span>{threads.reduce((total, thread) => total + (readThreads.has(thread.id) ? 0 : thread.unread_count), 0)}</span></button>
        <button type="button" aria-pressed={tab === "delivery"} className={tab === "delivery" ? "is-active" : ""} disabled={!!review} onClick={() => setTab("delivery")}>Delivery <span>{logs.length}</span></button>
        <button type="button" aria-pressed={tab === "suppressed"} className={tab === "suppressed" ? "is-active" : ""} disabled={!!review} onClick={() => setTab("suppressed")}>Suppressed <span>{suppressions.length}</span></button>
        <button type="button" className="message-compose-button" disabled={!!busy || !!review} onClick={() => composerOpen ? setComposerOpen(false) : beginCompose()}>{composerOpen ? "Close composer" : "New email"}</button>
      </div>

      {composerOpen && !review && (
        <form className="message-composer message-composer--reviewable surface-card" onSubmit={makePreview}>
          <div className="message-compose-wide"><p className="eyebrow">Manual email</p><h2>New email</h2><p>Write to a customer or start from a template. You’ll review it before sending.</p></div>
          <label><span>Find a customer by name or email</span><input type="search" value={customerSearch} disabled={!!busy} aria-describedby="message-customer-match" onChange={(event) => setCustomerSearch(event.target.value)} placeholder="Search customers" /></label>
          <label><span>Customer</span><BrandSelect label="Customer" name="customer_id" searchable={false} placeholder="Choose a customer" value={customerId} disabled={!!busy} onChange={(next) => { setCustomerId(next); setOccasion(""); }} options={customerOptions.map((customer) => ({ value: customer.id, label: customer.label }))} /></label>
          <p className="message-customer-match" id="message-customer-match" role="status">{customerNeedle
            ? (matchedCustomers.length ? `${matchedCustomers.length} matching ${matchedCustomers.length === 1 ? "customer" : "customers"}` : `No matching customers.${recipient ? " Your selection is still kept." : ""}`)
            : (customers.length ? "" : "No customers are available.")}</p>
          {customerId && (
            <>
              <label><span>Occasion (optional)</span><BrandSelect label="Occasion (optional)" name="circle_member_id" value={occasion} disabled={!!busy} onChange={setOccasion} options={[{ value: "", label: "No occasion" }, ...customerMembers.map((member) => ({ value: member.id, label: member.label }))]} /></label>
              <label><span>Template (optional)</span><BrandSelect label="Template (optional)" name="template_name" value={template} disabled={!!busy} onChange={setTemplate} options={[{ value: "", label: "Write my own email" }, ...templates.filter((item) => isCustomerMessage(item.id)).map((item) => ({ value: item.id, label: messageGuide(item.id).title, hint: messageGuide(item.id).when })), ...savedTemplates.map((item) => ({ value: `copy:${item.id}`, label: `${statusName(item.templateName)} (saved copy)` }))]} /></label>
              <label className="message-compose-wide"><span>{template ? "Subject (blank uses the template subject)" : "Subject"}</span><input id="message-compose-subject" name="subject" value={subject} disabled={!!busy} required={!template} maxLength={200} onChange={(event) => setSubject(event.target.value)} /></label>
              {!template && <label className="message-compose-wide"><span>Message</span><textarea id="message-compose-body" name="text" value={composeText} disabled={!!busy} required maxLength={10000} onChange={(event) => setComposeText(event.target.value)} /></label>}
              <button type="submit" disabled={!!busy || !recipientEmail}>{busy === "preview" ? "Loading preview…" : "Review email"}</button>
            </>
          )}
        </form>
      )}

      {!review && <ReusableTemplateEditor templates={templates} />}

      {review && (
        <section className="message-review surface-card" aria-labelledby="message-review-heading">
          <h2 id="message-review-heading" tabIndex={-1}>Review {review.kind === "reply" ? "reply" : "email"}</h2>
          <dl><dt>To</dt><dd>{review.recipient}</dd><dt>Subject</dt><dd>{review.subject}</dd>{review.occasion && <><dt>Occasion</dt><dd>{review.occasion}</dd></>}<dt>Message</dt><dd className="message-review-body"><ReadableBody text={review.text} /></dd></dl>
          {safePreview && <details className="message-visual-preview" open>
            <summary>Visual email preview</summary>
            <p>Links are disabled and external images are not loaded here.</p>
            <iframe sandbox="" title="Visual email preview" referrerPolicy="no-referrer" srcDoc={safePreview} />
          </details>}
          <div className="message-review-actions">
            {unknown ? <button type="button" onClick={() => {
              setReview(null);
              setUnknown(false);
              setComposerOpen(false);
              setTab("delivery");
              setQuery("");
              setDeliveryFilter("all");
            }}>Check Delivery</button> : <>
              <button type="button" disabled={!!busy} onClick={() => { setReview(null); setNotice("");
                requestAnimationFrame(() => document.getElementById(review.kind === "reply" ? "message-reply-box" : "message-compose-subject")?.focus()); }}>Back to edit</button>
              {review.kind === "send" && review.request.template_name && <button type="button" disabled={!!busy} onClick={() => {
                setSubject(review.subject);
                setComposeText(review.text);
                setTemplate("");
                setReview(null);
                setNotice("Edit this email as plain text, then review it again. The reusable template won’t change.");
                requestAnimationFrame(() => document.getElementById("message-compose-body")?.focus());
              }}>Edit this email as plain text</button>}
              <button type="button" disabled={!!busy} onClick={() => void confirmEmail()}>{busy === "send" ? "Sending…" : "Send email"}</button>
            </>}
          </div>
        </section>
      )}

      {notice && <p className="message-notice" role="status">{notice}</p>}

      {tab === "inbox" && (
        <div className="message-inbox surface-card mt-5">
          <aside className="message-thread-list">
            <label className="message-search"><span className="sr-only">Search conversations</span><input type="search" disabled={!!review} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search conversations" /></label>
            <nav className="message-filters message-queue" aria-label="Inbox status">
              {(Object.keys(QUEUES) as Queue[]).map((key) => <button key={key} type="button" aria-pressed={queue === key} className={queue === key ? "is-active" : ""} disabled={!!review} onClick={() => setQueue(key)}>{QUEUES[key]}</button>)}
            </nav>
            {historyIncomplete && <p className="message-thread-empty">Some older conversations or status updates may not be shown.</p>}
            <div>
              {visibleGroups.length === 0 ? <p className="message-thread-empty">No conversations in this view.</p> : visibleGroups.map((group) => (
                <section className="message-thread-group" key={group.key}>
                  <button type="button" className={`${selectedGroup?.key === group.key ? "is-active" : ""} ${group.unread ? "is-unread" : ""}`} disabled={!!review} aria-current={selectedGroup?.key === group.key ? "true" : undefined} onClick={() => void chooseThread(group.latest.id, false, "", true)}>
                    <span><strong>{group.name}</strong><time>{when(group.latest.last_message_at)}</time></span>
                    <b>{group.latest.subject}</b>
                    <small>{group.latest.last_message_preview || "No preview available"}</small>
                    {group.unread > 0 && <em aria-label={`${group.unread} unread`}>{group.unread}</em>}
                  </button>
                </section>
              ))}
            </div>
          </aside>

          <section className="message-conversation">
            {!selectedThread || !selectedGroup ? <p className="message-thread-empty">Choose a conversation.</p> : (
              <>
                <header>
                  <div><p className="eyebrow">{selectedGroup.queue ? QUEUES[selectedGroup.queue] : "Conversation"}</p><h2>{selectedGroup.name}</h2><p>{selectedGroup.latest.contact_email}</p></div>
                  <div>{selectedGroup.customerId && <Link href={`/customers/${selectedGroup.customerId}`}>Customer profile</Link>}<button type="button" disabled={!!busy || !!review} onClick={() => void changeStatus(selectedGroup.queue === "done" ? "open" : "close")}>{selectedGroup.queue === "done" ? "Reopen" : "Mark done"}</button></div>
                </header>
                <div className="message-bubbles" ref={bubblesRef}>
                  {selectedMessages.length === 0 ? <p className="message-thread-empty">No messages have been recorded in this conversation.</p> : selectedMessages.map((message) => (
                    <article key={message.id} id={`message-${message.id}`} tabIndex={-1} className={`message-bubble is-${message.direction}`}>
                      <div><strong>{message.direction === "inbound" ? message.from_address : "Hazel's Cake Lounge"}</strong><time>{when(message.created_at)}</time></div>
                      <p className="message-original-subject">Subject: {message.subject}</p>
                      {message.direction === "outbound" && message.source !== "manual" && <small className="message-automated-tag">{message.source === "automated" ? "Automated email" : "Sender source not recorded"}</small>}
                      <ReadableBody text={message.text_body || "No plain text content was supplied."} />
                      {message.attachments?.length > 0 && <ul>{message.attachments.map((attachment, index) => <li key={`${message.id}-${index}`}>{attachment.filename || "Attachment"} <small>{attachment.content_type || "file"}</small></li>)}</ul>}
                      <footer><span className={`message-delivery is-${message.status}`}>{describeDeliveryIssue(message.status, message.status_detail)?.label || statusName(message.status)}</span>{describeDeliveryIssue(message.status, message.status_detail) && <em>{describeDeliveryIssue(message.status, message.status_detail)?.detail}</em>}<button className="message-reply-target" type="button" disabled={!!busy || !!review} onClick={() => {
                        void chooseThread(message.thread_id);
                        setReplyTarget(message);
                        requestAnimationFrame(() => document.getElementById("message-reply-box")?.focus());
                      }}>Reply to this email</button></footer>
                    </article>
                  ))}
                </div>
                {!review && <form className="message-reply" onSubmit={previewReply}>
                  <label><span>Reply to: {selectedThread.subject} · {selectedThread.contact_email}</span><textarea id="message-reply-box" value={replyText} onChange={(event) => setReplyDrafts((current) => ({ ...current, [selectedThread.id]: event.target.value }))} maxLength={10000} required placeholder="Write a plain text reply..." /></label>
                  {replyTarget?.thread_id === selectedThread.id && <p className="message-selected-reply">Replying to the email from {when(replyTarget.created_at)}.</p>}
                  <div><small>{replyText.length.toLocaleString("en-ZA")} / 10,000</small><button type="submit" disabled={!!busy || !replyText.trim()}>Review reply</button></div>
                </form>}
              </>
            )}
          </section>
        </div>
      )}

      {tab === "delivery" && (
        <>
          <div className="message-toolbar mt-5">
            <input type="search" disabled={!!review} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search customer, address, occasion or error" />
            <div className="message-filters">
              {["all", "sent", "delivered", "failed", "bounced", "skipped"].map((value) => <button type="button" key={value} className={deliveryFilter === value ? "is-active" : ""} onClick={() => setDeliveryFilter(value)}>{value}</button>)}
            </div>
          </div>
          <div className="message-log surface-card mt-3">
            <div className="message-log__head"><span>Delivery</span><span>Customer</span><span>Message</span><span>Sent</span><span /></div>
            {visibleLogs.length === 0 ? <p className="message-log__empty">No messages match those filters.</p> : visibleLogs.map((log) => {
              const display = deliveryCustomer(log);
              return <article key={log.id} className={`message-log__row is-${log.status}`}>
                <span className="message-status">{describeDeliveryIssue(log.status, log.error_message)?.label || statusName(log.status)}</span>
                <span>{display.customerId ? <Link href={`/customers/${display.customerId}`}><strong>{display.label}</strong></Link> : <strong>{display.label}</strong>}<small>{display.recipient}</small></span>
                <span><strong>{statusName(log.reminder_type || "Email")}</strong><small>{log.member ? `${log.member.person_name}'s ${log.member.occasion_type}` : "General message"}</small>{describeDeliveryIssue(log.status, log.error_message) && <em>{describeDeliveryIssue(log.status, log.error_message)?.detail}</em>}</span>
                <time>{when(log.sent_at)}</time>
                <span>{log.email_thread_id && loadedThreadIds.has(log.email_thread_id) && <button type="button" onClick={() => void chooseThread(log.email_thread_id!, true)}>Open conversation</button>}{log.status === "failed" && log.customer_id && templates.some((item) => item.id === (templateByReminder[log.reminder_type || ""] || log.reminder_type)) && <button type="button" disabled={!!busy || !!review} onClick={() => beginCompose(log.customer_id!, log.circle_member_id ?? "", templateByReminder[log.reminder_type || ""] || log.reminder_type || "")}>Review resend</button>}</span>
              </article>;
            })}
          </div>
        </>
      )}

      {tab === "suppressed" && (
        <div className="message-suppressions surface-card mt-5">
          <div className="message-log__head"><span>Address</span><span>Reason</span><span>Detail</span><span>Updated</span></div>
          {suppressions.length === 0 ? <p className="message-log__empty">No addresses are suppressed.</p> : suppressions.map((entry) => {
            const alert = presentSuppression(entry, localMessages);
            return <article key={entry.email_address}>
              <span><strong>{entry.email_address}</strong></span>
              <span className="message-status">{alert.label}</span>
              <span><small>{alert.detail}</small>{alert.match && <button type="button" onClick={() => void chooseThread(alert.match!.threadId, true, alert.match!.messageId)}>Open matching message</button>}</span>
              <time>{when(entry.updated_at)}</time>
            </article>;
          })}
        </div>
      )}
    </>
  );
}
