import type { SupabaseClient } from "@supabase/supabase-js";

export type AdminEmailTemplateCopy = {
  id: string;
  template_name: string;
  subject: string;
  body: string;
  revision: number;
  updated_at: string;
};

const TABLE = "admin_email_template_copies";
const FIELDS = "id,template_name,subject,body,revision,updated_at";

export async function listAdminEmailTemplateCopies(sb: SupabaseClient) {
  const { data, error } = await sb.from(TABLE).select(FIELDS).order("template_name");
  if (error) throw new Error("Saved templates are unavailable right now.");
  return (data ?? []) as AdminEmailTemplateCopy[];
}

export async function findAdminEmailTemplateCopy(sb: SupabaseClient, id: string) {
  const { data, error } = await sb.from(TABLE).select(FIELDS).eq("id", id).maybeSingle();
  if (error) throw new Error("This saved template could not be loaded.");
  return data as AdminEmailTemplateCopy | null;
}

export async function templateEditorSource(sb: SupabaseClient, name: string) {
  const { data, error } = await sb.from("message_templates").select("subject,body")
    .eq("template_name", name).eq("channel", "email").maybeSingle();
  if (error) throw new Error("The original template could not be loaded.");
  return data as { subject: string | null; body: string | null } | null;
}

export async function findCopyByName(sb: SupabaseClient, name: string) {
  const { data, error } = await sb.from(TABLE).select(FIELDS).eq("template_name", name).maybeSingle();
  if (error) throw new Error("The saved template could not be loaded.");
  return data as AdminEmailTemplateCopy | null;
}

export async function saveAdminEmailTemplateCopy(sb: SupabaseClient, change: {
  template_name: string; subject: string; body: string; revision: number;
}) {
  const content = { subject: change.subject, body: change.body };
  // UPDATE uses compare-and-swap in one statement. First save races are
  // rejected by the unique name; no upsert that could overwrite another edit.
  const { data, error } = change.revision === 0
    ? await sb.from(TABLE).insert({ template_name: change.template_name, ...content }).select(FIELDS).single()
    : await sb.from(TABLE).update({ ...content, revision: change.revision + 1, updated_at: new Date().toISOString() })
      .eq("template_name", change.template_name).eq("revision", change.revision).select(FIELDS).maybeSingle();
  if (error?.code === "23505") return null;
  if (error) throw new Error("The template could not be saved.");
  return data as AdminEmailTemplateCopy | null;
}
