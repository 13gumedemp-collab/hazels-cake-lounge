export const normalizeInboxAddress = (address: string) => address.trim().toLowerCase();

function singleLine(value: unknown) {
  return typeof value === "string" && !/[\r\n\u0000]/.test(value) ? value.trim() : "";
}

export function reviewedEmail(value: unknown) {
  if (!value || typeof value !== "object") return null;
  const { recipient, subject, text, attempt_id } = value as Record<string, unknown>;
  const address = normalizeInboxAddress(singleLine(recipient));
  const title = singleLine(subject);
  const message = typeof text === "string" && !text.includes("\u0000") ? text.trim() : "";
  if (!/^[^\s@,;<>]+@[^\s@,;<>]+$/.test(address) || address.length > 320 || !title || title.length > 200 ||
      !message || message.length > 10000 || typeof attempt_id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attempt_id)) return null;
  return { recipient: address, subject: title, text: message, attempt_id };
}

export function replySubject(subject: string) {
  return (/^re:/i.test(subject) ? subject : `Re: ${subject}`).slice(0, 200);
}

type GroupableThread = { id: string; customer_id: string | null; contact_email: string };
type AddressBookEntry = { id: string; email?: string | null };
type ConversationQueue = "needs_reply" | "waiting" | "done";

// Never use a matching name, display text or a shared email address to merge
// verified accounts. A contact-only thread joins an existing customer only
// when the exact normalized address belongs to a single known identity.
export function groupInboxThreads<T extends GroupableThread>(threads: readonly T[], customers: readonly AddressBookEntry[]) {
  const known = new Map<string, Set<string>>();
  function register(email: string, id: string) {
    const normalized = normalizeInboxAddress(email);
    if (!normalized) return;
    const ids = known.get(normalized) ?? new Set<string>();
    ids.add(id);
    known.set(normalized, ids);
  }
  for (const customer of customers) if (customer.email) register(customer.email, customer.id);
  for (const thread of threads) if (thread.customer_id) register(thread.contact_email, thread.customer_id);

  const groups = new Map<string, { customerId: string | null; threads: T[] }>();
  for (const thread of threads) {
    const address = normalizeInboxAddress(thread.contact_email);
    const candidates = known.get(address);
    const customerId = thread.customer_id || (candidates?.size === 1 ? [...candidates][0] : null);
    // An ambiguous or unavailable address cannot establish identity, so those
    // unlinked threads stay separate rather than silently combining PII.
    const key = customerId ? `customer:${customerId}` : address && !candidates?.size ? `contact:${address}` : `thread:${thread.id}`;
    const group = groups.get(key) ?? { customerId, threads: [] };
    group.threads.push(thread);
    groups.set(key, group);
  }
  return groups;
}

export function inboxQueue(queues: readonly (ConversationQueue | undefined)[]): ConversationQueue | undefined {
  if (queues.includes("needs_reply")) return "needs_reply";
  if (queues.includes(undefined)) return undefined;
  if (queues.includes("waiting")) return "waiting";
  return queues.length ? "done" : undefined;
}

export function formatOccasionDate(value?: string | null) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value) return null;
  return date.toLocaleDateString("en-ZA", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

export function labelOccasion(person?: string | null, type?: string | null, date?: string | null) {
  const typed = type?.trim();
  return [
    person?.trim(),
    typed?.toLowerCase() === "other" ? "Other (details not provided)" : typed || "Occasion not recorded",
    formatOccasionDate(date) || "Date not recorded",
  ].filter(Boolean).join(" · ");
}
