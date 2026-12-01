"use client";

import BrandSelect from "@/components/BrandSelect";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { reusableTemplateFields } from "@/lib/reusableTemplateContent";

type Choice = { id: string; label: string };
type Draft = { template_name: string; subject: string; body: string; revision: number };
const fieldClass = "w-full min-w-0 rounded-lg border border-gold/30 bg-ink2 px-3 py-2 text-base text-cream focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold";

export default function ReusableTemplateEditor({ templates }: { templates: Choice[] }) {
  const router = useRouter();
  const [choice, setChoice] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [stale, setStale] = useState(false);
  const inFlight = useRef(false);
  const dirty = Boolean(draft && (subject !== draft.subject || body !== draft.body));

  function apply(data: Draft) {
    setDraft(data);
    setSubject(data.subject);
    setBody(data.body);
    setStale(false);
  }

  async function load(name: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    setConfirmDiscard(false);
    try {
      const response = await fetch(`/api/messages/templates?name=${encodeURIComponent(name)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.draft) throw new Error(data.error || "The template could not be loaded.");
      apply(data.draft);
      setStatus(data.draft.revision ? "Saved copy loaded." : "Original loaded as a new copy.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn't load this template. Try again.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || stale || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const response = await fetch("/api/messages/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_name: draft.template_name, revision: draft.revision, subject, body }),
      });
      const data = await response.json();
      if (response.status === 409) setStale(true);
      if (!response.ok || !data.draft) throw new Error(data.error || "The template could not be saved.");
      apply(data.draft);
      setStatus("Saved for future emails. No email was sent. To use it, choose the saved copy under Send a template.");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Couldn't save your template. Your text is still here.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <details className="min-w-0 rounded-xl border border-gold/20 bg-ink3 p-4">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold text-gold">Edit reusable templates</summary>
      <p className="mb-3 text-sm text-creamSoft">Save a staff-only copy for future emails. Saving does not send anything or change the automatic emails.</p>
      <label className="block min-w-0">
        <span className="mb-1 block text-sm text-creamSoft">Template to edit</span>
        <BrandSelect label="Template to edit" placeholder="Choose a template" value={choice} disabled={busy} onChange={(next) => {
          setChoice(next);
          setConfirmDiscard(false);
        }} options={templates.map((item) => ({ value: item.id, label: item.label }))} />
      </label>
      <button type="button" className="btn-secondary my-3 min-h-11" disabled={busy || !choice}
        onClick={() => dirty ? setConfirmDiscard(true) : void load(choice)}>
        {busy ? "Please wait…" : stale && choice === draft?.template_name ? "Load latest version" : "Load template"}
      </button>
      {confirmDiscard && (
        <div role="group" aria-label="Discard unsaved template changes?" className="mb-3 space-y-2">
          <p className="text-sm text-creamSoft">Loading a template will replace the unsaved text in this editor. Copy anything you want to keep first.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary min-h-11" onClick={() => setConfirmDiscard(false)}>Keep editing</button>
            <button type="button" className="btn-secondary min-h-11" onClick={() => void load(choice)}>Discard edits and load</button>
          </div>
        </div>
      )}
      {draft && (
        <form className="template-editor min-w-0 space-y-3" onSubmit={save}>
          <p className="break-words text-sm text-creamSoft">
            Editing {templates.find((item) => item.id === draft.template_name)?.label ?? draft.template_name}
            {draft.revision > 0 ? ` · Saved version ${draft.revision}` : " · New staff copy"}
          </p>
          <label className="block"><span className="mb-1 block text-sm text-creamSoft">Reusable subject</span>
            <input required maxLength={200} value={subject} disabled={busy} onChange={(event) => setSubject(event.target.value)} className={fieldClass} />
          </label>
          <label className="block"><span className="mb-1 block text-sm text-creamSoft">Reusable email body</span>
            <textarea required maxLength={10000} rows={8} wrap="soft" value={body} disabled={busy}
              onChange={(event) => setBody(event.target.value)} className={`${fieldClass} break-words`} />
          </label>
          <details>
            <summary className="min-h-11 cursor-pointer py-2 text-sm text-gold">Supported placeholders</summary>
            <p className="text-sm text-creamSoft">Keep the braces. The preview fills these in for the selected customer and occasion.</p>
            <ul className="mt-2 flex flex-wrap gap-2 text-xs text-creamSoft">
              {reusableTemplateFields.map((field) => <li className="break-all rounded border border-gold/20 px-2 py-1" key={field}>{`{{${field}}}`}</li>)}
            </ul>
          </details>
          <button type="submit" className="btn-primary min-h-11" disabled={busy || stale || confirmDiscard || (!dirty && draft.revision > 0)}>Save template</button>
        </form>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-cream">{error}</p>}
      <p role="status" className="mt-3 text-sm text-creamSoft">{status}</p>
    </details>
  );
}
