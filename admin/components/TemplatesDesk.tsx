"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import BrandSelect from "@/components/BrandSelect";
import { byGuide, isCustomerMessage, messageGuide } from "@/lib/messageGuide";
import {
  DETAIL_LABELS, TEMPLATE_DETAILS, detailsUsed, needsOccasion, occasionValues, templatePieces,
  type TemplateBusiness, type TemplateOccasion, type TemplatePerson,
} from "@/lib/templateValues";

type Draft = { template_name: string; subject: string; body: string; revision: number };
type Field = "subject" | "body";

// One place to open, change and check email templates. Nothing is sent here.
export default function TemplatesDesk({ templates, savedNames, people, occasions, business, onDirty }: {
  templates: { id: string }[]; savedNames: string[]; people: TemplatePerson[]; occasions: TemplateOccasion[]; business: TemplateBusiness; onDirty: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState("");
  const [waiting, setWaiting] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const [stale, setStale] = useState(false);
  const [personId, setPersonId] = useState("");
  const [occasionId, setOccasionId] = useState("");
  const working = useRef(false);
  const last = useRef<Field>("body");
  const boxes = { subject: useRef<HTMLInputElement>(null), body: useRef<HTMLTextAreaElement>(null) };
  const dirty = Boolean(draft && (subject !== draft.subject || body !== draft.body));

  const person = people.find((entry) => entry.id === personId);
  const theirs = occasions.filter((entry) => entry.customer_id === personId);
  const occasion = theirs.find((entry) => entry.id === occasionId);
  const values: Record<string, string> = useMemo(() => ({
    ...business,
    ...(person ? { first_name: person.first_name, last_name: person.last_name, customer_name: person.name, customer_email: person.email, customer_phone: person.phone } : {}),
    ...occasionValues(occasion ? { ...occasion, relationship_to_customer: occasion.relationship } : null),
  }), [business, person, occasion]);
  const used = detailsUsed(`${subject}\n${body}`, values);
  const missing = person ? used.filter((key) => !values[key]) : [];

  function apply(next: Draft) {
    setDraft(next); setSubject(next.subject); setBody(next.body); setStale(false); onDirty(false);
  }
  function change(field: Field, value: string) {
    if (field === "subject") setSubject(value); else setBody(value);
    setNote(""); setProblem("");
    onDirty(Boolean(draft && ((field === "subject" ? value : subject) !== draft.subject || (field === "body" ? value : body) !== draft.body)));
  }

  async function load(name: string) {
    if (working.current) return;
    working.current = true;
    setBusy("load"); setProblem(""); setNote(""); setWaiting("");
    try {
      const response = await fetch(`/api/messages/templates?name=${encodeURIComponent(name)}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.draft) throw new Error(data.error || "The template could not be opened.");
      setChoice(name); apply(data.draft);
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "The template could not be opened. Try again.");
    } finally { working.current = false; setBusy(""); }
  }
  async function save() {
    if (!draft || stale || working.current) return;
    working.current = true;
    setBusy("save"); setProblem(""); setNote("");
    try {
      const response = await fetch("/api/messages/templates", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ template_name: draft.template_name, revision: draft.revision, subject, body }),
      });
      const data = await response.json();
      if (response.status === 409) setStale(true);
      if (!response.ok || !data.draft) throw new Error(data.error || "The template could not be saved.");
      apply(data.draft);
      setNote("Saved. You can choose it when you write a new email.");
      router.refresh();
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "The template could not be saved. Your text is still here.");
    } finally { working.current = false; setBusy(""); }
  }

  // Puts the detail where the cursor was, in whichever box was used last.
  function insert(key: string) {
    const field = last.current;
    const box = boxes[field].current;
    const current = field === "subject" ? subject : body;
    const from = box?.selectionStart ?? current.length, to = box?.selectionEnd ?? from;
    const piece = `{{${key}}}`;
    change(field, current.slice(0, from) + piece + current.slice(to));
    requestAnimationFrame(() => { box?.focus(); box?.setSelectionRange(from + piece.length, from + piece.length); });
  }

  const pieces = (text: string) => templatePieces(text, values).map((piece, index) => (piece.missing
    ? <mark key={index} className={person ? "mc-gap" : "mc-gap mc-gap--plain"}>{person ? `${piece.text} missing` : piece.text}</mark>
    : <span key={index}>{piece.text}</span>));

  return (
    <div className="mc-templates">
      <div className="mc-field mc-templates__pick"><span>Template</span>
        <BrandSelect label="Template" placeholder="Choose a template" value={choice} disabled={Boolean(busy)} onChange={(next) => { if (dirty && next !== choice) setWaiting(next); else void load(next); }}
          options={templates.filter((item) => isCustomerMessage(item.id)).sort(byGuide).map((item) => ({ value: item.id, label: messageGuide(item.id).title, hint: savedNames.includes(item.id) ? "You have changed this one" : undefined, group: messageGuide(item.id).group }))} />
      </div>
      {waiting && (
        <div role="group" aria-label="Discard your changes?" className="mc-ask">
          <p>You have changes that are not saved.</p>
          <div className="inv-actions">
            <button type="button" className="inv-button" onClick={() => setWaiting("")}>Keep editing</button>
            <button type="button" className="inv-button inv-button--quiet" onClick={() => void load(waiting)}>Discard them</button>
          </div>
        </div>
      )}
      {problem && <p role="alert" className="inv-problem">{problem} {stale && <button type="button" className="mc-link" onClick={() => void load(choice)}>Load the latest</button>}</p>}

      {draft && (
        <div className="mc-templates__grid">
          <form className="mc-templates__edit" onSubmit={(event) => { event.preventDefault(); void save(); }}>
            <label className="mc-field"><span>Subject</span>
              <input ref={boxes.subject} required maxLength={200} value={subject} disabled={busy === "save"} onFocus={() => { last.current = "subject"; }} onChange={(event) => change("subject", event.target.value)} />
            </label>
            <label className="mc-field"><span>Message</span>
              <textarea ref={boxes.body} required maxLength={10000} rows={14} value={body} disabled={busy === "save"} onFocus={() => { last.current = "body"; }} onChange={(event) => change("body", event.target.value)} />
            </label>
            <div className="mc-details" aria-label="Details you can add">
              <p>Click a detail to add it</p>
              {TEMPLATE_DETAILS.map((group) => (
                <div key={group.group}>
                  <span>{group.group}</span>
                  <ul>
                    {group.fields.map((field) => {
                      const gone = Boolean(person) && !values[field.key];
                      return (
                        <li key={field.key}>
                          <button type="button" className={gone ? "is-missing" : ""} disabled={busy === "save"} title={person ? `${field.label}: ${values[field.key] || "missing"}` : field.label}
                            aria-label={`Add ${field.label}${gone ? ", missing for this person" : ""}`} onMouseDown={(event) => event.preventDefault()} onClick={() => insert(field.key)}>
                            {field.label}{gone && <small>missing</small>}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mc-foot">
              <button type="submit" className="inv-button" disabled={Boolean(busy) || stale || (!dirty && draft.revision > 0)}>{busy === "save" ? "Saving..." : "Save template"}</button>
              {dirty && <button type="button" className="inv-button inv-button--quiet" onClick={() => apply(draft)}>Undo changes</button>}
              <p role="status" className="mc-soft">{note || (dirty ? "Not saved yet" : "")}</p>
            </div>
          </form>

          <section className="mc-templates__view" aria-label="Check it for a person">
            <div className="mc-field"><span>See it for a person</span>
              <BrandSelect label="See it for a person" searchable placeholder="Choose a customer" value={personId} onChange={(next) => { setPersonId(next); setOccasionId(occasions.find((entry) => entry.customer_id === next)?.id ?? ""); }}
                options={[{ value: "", label: "No one" }, ...people.map((entry) => ({ value: entry.id, label: entry.name || entry.email, hint: entry.email }))]} />
            </div>
            {theirs.length > 1 && (
              <div className="mc-field"><span>Occasion</span>
                <BrandSelect label="Occasion" value={occasionId} onChange={setOccasionId} options={[{ value: "", label: "No occasion" }, ...theirs.map((entry) => ({ value: entry.id, label: entry.label }))]} />
              </div>
            )}
            {person && (
              <p className={missing.length ? "mc-check is-missing" : "mc-check"} role="status">
                {missing.length
                  ? `Missing for ${person.first_name || person.email}: ${missing.map((key) => DETAIL_LABELS[key] ?? key).join(", ")}.${needsOccasion(missing) && !theirs.length ? " They have no saved occasion." : ""}`
                  : `Everything in this email is saved for ${person.first_name || person.email}.`}
              </p>
            )}
            <div className="mc-sample">
              <p className="mc-sample__subject">{pieces(subject)}</p>
              <div className="mc-sample__body">{pieces(body)}</div>
            </div>
          </section>
        </div>
      )}
      <p className="mc-soft">{draft ? "This is your own version for emails you write. Automatic emails stay as they are." : busy === "load" ? "Opening..." : "Open a template to change its words. Nothing is sent from here."}</p>
    </div>
  );
}
