// What each detail in an email template becomes for one person. The preview in
// the Templates tab and the real email both use this, so they always agree.
import { formatOccasionDate } from "@/lib/inboxEmail";

export interface TemplatePerson { id: string; name: string; first_name: string; last_name: string; email: string; phone: string }
export interface TemplateOccasion { id: string; customer_id: string; label: string; person_name: string; occasion_type: string; occasion_date: string; relationship: string }
export interface TemplateBusiness { business_name: string; business_email: string; business_phone: string; enquiry_url: string }

export const TEMPLATE_DETAILS: { group: string; fields: { key: string; label: string }[] }[] = [
  { group: "Customer", fields: [{ key: "first_name", label: "First name" }, { key: "last_name", label: "Last name" }, { key: "customer_name", label: "Full name" }, { key: "customer_email", label: "Email" }, { key: "customer_phone", label: "Phone" }] },
  { group: "Occasion", fields: [{ key: "person_name", label: "Who it is for" }, { key: "occasion_type", label: "Occasion" }, { key: "occasion_date", label: "Date" }, { key: "relationship", label: "Relationship" }] },
  { group: "Business", fields: [{ key: "business_name", label: "Business name" }, { key: "business_email", label: "Business email" }, { key: "business_phone", label: "Business phone" }, { key: "enquiry_url", label: "Enquiry link" }] },
];
export const DETAIL_LABELS: Record<string, string> = Object.fromEntries(TEMPLATE_DETAILS.flatMap((group) => group.fields.map((field) => [field.key, field.label])));
const OCCASION_KEYS = TEMPLATE_DETAILS[1].fields.map((field) => field.key);
export const needsOccasion = (keys: string[]) => keys.some((key) => OCCASION_KEYS.includes(key));

const words = (value: string | null | undefined) => (value ?? "").trim().split(/\s+/).filter(Boolean);
export function personValues(customer: { full_name?: string | null; first_name?: string | null; last_name?: string | null; email?: string | null; whatsapp_number?: string | null }) {
  const parts = words(customer.full_name);
  return {
    first_name: customer.first_name?.trim() || parts[0] || "",
    last_name: customer.last_name?.trim() || parts.slice(1).join(" "),
    customer_name: parts.join(" "),
    customer_email: customer.email ?? "",
    customer_phone: customer.whatsapp_number ?? "",
  };
}
export function occasionValues(member: { person_name?: string | null; occasion_type?: string | null; occasion_date?: string | null; relationship_to_customer?: string | null } | null | undefined) {
  const type = member?.occasion_type?.trim() ?? "";
  return {
    person_name: member?.person_name?.trim() ?? "",
    occasion_type: /^other$/i.test(type) ? "" : type,
    occasion_date: formatOccasionDate(member?.occasion_date) ?? "",
    relationship: member?.relationship_to_customer?.trim() ?? "",
  };
}

// The details a text asks for, leaving out optional parts that will not be used.
export function detailsUsed(text: string, values: Record<string, string>) {
  const used = text.replace(/\{\{#if\s+(\w+)\s*\}\}([\s\S]*?)\{\{\/if\}\}/g, (_all, key: string, inner: string) => (values[key] ? inner : ""));
  return [...new Set([...used.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1]))];
}
// The text cut into plain pieces and details, ready to show.
export function templatePieces(text: string, values: Record<string, string>): { text: string; missing?: string }[] {
  const used = text.replace(/\{\{#if\s+(\w+)\s*\}\}([\s\S]*?)\{\{\/if\}\}/g, (_all, key: string, inner: string) => (values[key] ? inner : ""));
  return used.split(/(\{\{\s*\w+\s*\}\})/).filter(Boolean).map((piece) => {
    const key = /^\{\{\s*(\w+)\s*\}\}$/.exec(piece)?.[1];
    if (!key) return { text: piece };
    return values[key] ? { text: values[key] } : { text: DETAIL_LABELS[key] ?? key, missing: key };
  });
}
