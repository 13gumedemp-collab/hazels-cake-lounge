// Mirror the customer-facing inputs supplied by the manual composer. Never
// expose internal-only placeholders (e.g. admin dashboard links) in copies.
export const reusableTemplateFields = [
  "first_name", "last_name", "customer_name", "customer_email", "customer_phone",
  "person_name", "occasion_type", "occasion_date", "relationship",
  "business_name", "business_email", "business_phone", "enquiry_url",
] as const;
const supported = new Set<string>(reusableTemplateFields);
const token = /\{\{(#if\s+\w+\s*|\/if|\s*\w+\s*)\}\}|\{\{|\}\}/g;

function checkTokens(text: string) {
  let conditional = false;
  for (const [, raw] of text.matchAll(token)) {
    const expression = raw?.trim();
    if (!expression) return "Check the placeholders. Use double braces, for example {{first_name}}.";
    if (expression === "/if") {
      if (!conditional) return "A closing {{/if}} has no matching opening condition.";
      conditional = false;
    } else {
      const field = expression.replace(/^#if\s+/, "");
      if (!supported.has(field)) {
        return field !== expression
          ? `“${field}” can’t be filled in for emails written here. Remove the {{#if ${field}}} … {{/if}} section before saving.`
          : `“${field}” can’t be filled in for emails written here. Remove {{${field}}} or use one of the listed placeholders.`;
      }
      if (field !== expression) {
        if (conditional) return "Use one condition at a time, without nesting conditions.";
        conditional = true;
      }
    }
  }
  return conditional ? "Close the condition with {{/if}}." : null;
}

export function validateReusableTemplate(subject: unknown, body: unknown) {
  if (typeof subject !== "string" || typeof body !== "string") return { error: "Enter a subject and email body." } as const;
  if (/[\u0000-\u001f\u007f]/u.test(subject)) return { error: "The subject must be on one line." } as const;
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(body)) return { error: "The email body contains an unsupported character." } as const;
  const cleanSubject = subject.trim();
  const cleanBody = body.replace(/\r\n?/g, "\n");
  if (!cleanSubject || !cleanBody.trim()) return { error: "Enter a subject and email body." } as const;
  if (cleanSubject.length > 200 || cleanBody.length > 10000) return { error: "Use up to 200 characters in the subject and 10,000 in the email body." } as const;
  const message = checkTokens(cleanSubject) || checkTokens(cleanBody);
  return message ? { error: message } as const : { subject: cleanSubject, body: cleanBody };
}

// A protected HTML original is only a starting point. Import readable text,
// line breaks and safe link destinations; staff content is never stored as HTML.
// Automatic emails can include sections that depend on enquiry details (for
// example {{#if occasion_book_opted_in}}). Those details are not available to
// a manually written email, so a staff copy starts without those sections
// instead of failing to save.
const conditionalSection = /\{\{#if\s+(\w+)\s*\}\}[\s\S]*?\{\{\/if\}\}/g;
export function withoutAutomaticOnlySections(value: string) {
  return value.replace(conditionalSection, (section, field: string) => (supported.has(field) ? section : ""));
}

export function originalTemplateAsText(rawValue: string) {
  const value = withoutAutomaticOnlySections(rawValue);
  if (!/<\/?[a-z][^>]*>/i.test(value)) return value;
  return value.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<a\b[^>]*\bhref=(?:"([^"]*)"|'([^']*)')[^>]*>([\s\S]*?)<\/a>/gi,
      (_all, double, single, label) => {
        const url = double ?? single ?? "";
        return /^(?:https:\/\/[^\s<>]+|\{\{\s*enquiry_url\s*\}\})$/i.test(url) ? `${label} (${url})` : label;
      })
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(?:p|div|li|h[1-6])>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39);/g, (_match, name) => ({
      amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", "#39": "'",
    })[name as "amp"])
    .replace(/\n{3,}/g, "\n\n").trim();
}
