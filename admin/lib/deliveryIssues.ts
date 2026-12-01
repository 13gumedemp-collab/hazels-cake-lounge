type Description = { label: string; detail: string };

type Suppression = {
  email_address: string;
  reason: string;
  diagnostic_code?: string | null;
  provider_message_id?: string | null;
};

type Message = {
  id: string;
  thread_id: string;
  direction: string;
  to_addresses: readonly string[];
  provider_message_id?: string | null;
};

type SuppressionPresentation = Description & {
  match: { threadId: string; messageId: string } | null;
};

export function describeDeliveryIssue(reason: string, diagnostic?: string | null): Description | null {
  const code = diagnostic ?? "";
  if (reason === "failed" || reason === "skipped" || reason === "suppressed") {
    if (/address suppressed:\s*bounce\b/i.test(code)) {
      return { label: "Blocked after a previous bounce", detail: "This email was not sent because an earlier email to this address bounced. Check the address before sending again." };
    }
    if (/\bresend\s+401\b|\bapi key is invalid\b/i.test(code)) {
      return { label: "The email service rejected the sending setup", detail: "This email was not sent. Check the email service settings before trying again." };
    }
    if (/email opted out/i.test(code)) {
      return { label: "Recipient opted out", detail: "This email was not sent because the recipient opted out." };
    }
  }
  switch (reason) {
    case "bounce":
    case "bounced": {
      const detail = /\b[45]\.2\.2\b|mailbox (?:is )?full|quota exceeded/i.test(code)
        ? "The recipient’s mailbox is full. Wait or ask for another email address."
        : /\b5\.1\.1\b|no such (?:user|mailbox)|user unknown|recipient not found/i.test(code)
          ? "The recipient’s mail server couldn’t find this address. Check it before sending again."
          : "The recipient’s mail server returned the email without delivering it.";
      return { label: "Email bounced", detail };
    }
    case "complaint":
    case "complained":
      return { label: "Reported as spam", detail: "The email provider received a spam complaint. Do not retry delivery to this address." };
    case "provider_suppressed":
    case "suppressed":
      return { label: "Delivery blocked", detail: "The email provider has blocked further sends to this address." };
    case "delivery_delayed":
      return { label: "Delivery delayed", detail: "The email has not been delivered yet. Check again before resending." };
    case "failed":
      return { label: "Email not sent", detail: "The email could not be sent. Check the recipient address and sending settings before retrying." };
    case "manual":
      return { label: "Manually blocked", detail: "Further email to this address was blocked manually." };
    default:
      return null;
  }
}

export function presentSuppression(entry: Suppression, messages: readonly Message[]): SuppressionPresentation {
  const description = describeDeliveryIssue(entry.reason, entry.diagnostic_code)
    ?? { label: "Delivery blocked", detail: "Further email to this address is blocked." };
  if (entry.reason === "manual") return { ...description, match: null };

  // A shared provider account can send events from other apps. The suppression
  // row's customer association is based on the address alone and is not proof.
  const providerId = entry.provider_message_id;
  const recipient = entry.email_address.trim().toLowerCase();
  const candidates = providerId?.trim()
    ? messages.filter((message) => message.provider_message_id === providerId)
    : [];
  const candidate = candidates.length === 1 ? candidates[0] : null;
  if (candidate?.direction === "outbound" && candidate.id && candidate.thread_id && recipient
      && candidate.to_addresses.some((address) => address.trim().toLowerCase() === recipient)) {
    return { ...description, match: { threadId: candidate.thread_id, messageId: candidate.id } };
  }

  return {
    label: "Unmatched provider alert",
    detail: description.detail + " No matching Hazel email was found. This alert is not linked to a Hazel customer or order.",
    match: null,
  };
}

export function presentDeliveryCustomer(
  customer: { id: string; full_name: string | null; email: string | null } | null,
  sendRecipient?: string | null,
) {
  const recipient = sendRecipient?.trim() || null;
  const name = customer?.full_name?.trim() || "";
  // Some historical imports put the email address in full_name.
  const nameIsMailbox = /^[^\s@]+@[^\s@]+$/.test(name);
  return {
    customerId: customer?.id || null,
    label: !customer?.id ? "No customer linked" : name && !nameIsMailbox ? name : "Customer name not recorded",
    recipient: recipient || "Send-time recipient not recorded",
  };
}
