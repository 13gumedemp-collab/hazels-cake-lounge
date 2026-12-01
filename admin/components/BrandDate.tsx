"use client";
import { CSSProperties, KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const pad = (value: number) => String(value).padStart(2, "0");
const toKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const fromKey = (key: string) => new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10)));
const isKey = (key?: string) => /^\d{4}-\d{2}-\d{2}$/.test(key ?? "");
const weekday = (key: string) => (fromKey(key).getDay() + 6) % 7;
const pretty = (key: string) => `${Number(key.slice(8, 10))} ${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
const addDays = (key: string, days: number) => { const date = fromKey(key); date.setDate(date.getDate() + days); return toKey(date); };
const addMonths = (key: string, months: number) => {
  const date = fromKey(key);
  const last = new Date(date.getFullYear(), date.getMonth() + months + 1, 0);
  return toKey(new Date(last.getFullYear(), last.getMonth(), Math.min(date.getDate(), last.getDate())));
};
// Dates follow South Africa, whatever the phone or computer is set to.
const today = () => new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);

const Chevron = ({ back }: { back?: boolean }) => <svg viewBox="0 0 8 14" width="8" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d={back ? "M7 1L1 7l6 6" : "M1 1l6 6-6 6"} /></svg>;

// The one calendar used across the workspace, in place of the browser's own. A
// sheet from the bottom on a phone, beside the field everywhere else.
export default function BrandDate({ label, value, onChange, min, max, field, invalid, describedBy, clearable = false }: {
  label: string; value: string; onChange: (value: string) => void; min?: string; max?: string; field?: string; invalid?: boolean; describedBy?: string; clearable?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [month, setMonth] = useState("2026-01");
  const [active, setActive] = useState("");
  const [place, setPlace] = useState<{ sheet: boolean; style: CSSProperties } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const off = (key: string) => Boolean((min && isKey(min) && key < min) || (max && isKey(max) && key > max));
  // The nearest day to this one that may be chosen.
  const near = (key: string) => (min && isKey(min) && key < min ? min : max && isKey(max) && key > max ? max : key);
  const year = Number(month.slice(0, 4)), index = Number(month.slice(5, 7)) - 1;
  const monthOff = (y: number, m: number) => off(near(toKey(new Date(y, m, 1)))) || toKey(new Date(y, m + 1, 0)) < (min && isKey(min) ? min : "0") || toKey(new Date(y, m, 1)) > (max && isKey(max) ? max : "9");

  function show() {
    const start = isKey(value) ? value : today();
    const from = near(start);
    setMonth(from.slice(0, 7)); setActive(from); setChoosing(false); setOpen(true);
  }
  function hide(refocus = true) {
    setOpen(false); setPlace(null);
    if (refocus) triggerRef.current?.focus({ preventScroll: true });
  }
  function choose(key: string) { hide(); onChange(key); }
  function step(months: number) {
    const next = toKey(new Date(year, index + months, 1));
    setMonth(next.slice(0, 7));
    setActive(near(next));
  }

  useLayoutEffect(() => {
    if (!open) return;
    const view = window.visualViewport;
    const measure = () => {
      const trigger = triggerRef.current, panel = panelRef.current;
      if (!trigger) return;
      const width = document.documentElement.clientWidth;
      const height = view?.height ?? window.innerHeight;
      const top = view?.offsetTop ?? 0;
      if (width < 640 || height < 480) { setPlace({ sheet: true, style: { bottom: Math.max(0, window.innerHeight - height - top) } }); return; }
      const rect = trigger.getBoundingClientRect();
      const tall = panel?.offsetHeight || 400, wide = 340;
      const below = top + height - rect.bottom - 14;
      const y = below >= tall || below >= rect.top - top - 14 ? rect.bottom + 6 : rect.top - tall - 6;
      setPlace({ sheet: false, style: { width: wide, left: Math.max(12, Math.min(rect.left, width - wide - 12)), top: Math.max(12, Math.min(y, height + top - tall - 12)) } });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    view?.addEventListener("resize", measure);
    return () => { window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure, true); view?.removeEventListener("resize", measure); };
  }, [open, choosing, month]);

  const ready = place !== null;
  useEffect(() => {
    if (!open || !ready || choosing) return;
    const inside = panelRef.current?.contains(document.activeElement);
    // Leave the keyboard on the month arrows while they are being pressed.
    if (inside && !document.activeElement?.classList.contains("bdate__day")) return;
    panelRef.current?.querySelector<HTMLElement>(`[data-day="${active}"]`)?.focus({ preventScroll: true });
  }, [open, ready, choosing, active]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) hide(false);
    };
    const escape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault(); event.stopPropagation(); hide();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape, true); };
  }, [open]);

  function onKey(event: KeyboardEvent) {
    if (event.key === "Tab") {
      const stops = [...(panelRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])].filter((item) => item.tabIndex >= 0);
      const at = stops.indexOf(document.activeElement as HTMLElement);
      event.preventDefault();
      stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus({ preventScroll: true });
      return;
    }
    if (choosing || !document.activeElement?.classList.contains("bdate__day")) return;
    const moves: Record<string, () => string> = {
      ArrowLeft: () => addDays(active, -1), ArrowRight: () => addDays(active, 1), ArrowUp: () => addDays(active, -7), ArrowDown: () => addDays(active, 7),
      Home: () => addDays(active, -weekday(active)), End: () => addDays(active, 6 - weekday(active)), PageUp: () => addMonths(active, -1), PageDown: () => addMonths(active, 1),
    };
    const move = moves[event.key];
    if (!move) return;
    event.preventDefault();
    const to = move();
    const next = near(to);
    setActive(next); setMonth(next.slice(0, 7));
  }

  const lead = weekday(`${month}-01`);
  const total = new Date(year, index + 1, 0).getDate();
  return (
    <div className="bselect">
      <button
        ref={triggerRef} type="button" className="bselect__trigger" data-field={field} aria-invalid={invalid || undefined} aria-describedby={describedBy}
        aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${isKey(value) ? pretty(value) : "Choose a date"}`}
        onClick={() => (open ? hide() : show())}
        onKeyDown={(event) => { if (!open && event.key === "ArrowDown") { event.preventDefault(); show(); } }}
      >
        <span className={isKey(value) ? "bselect__value" : "bselect__value is-placeholder"}>{isKey(value) ? pretty(value) : "Choose a date"}</span>
        <svg className="bdate__icon" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><rect x="2.5" y="4" width="15" height="13.5" rx="2" /><path d="M2.5 8.2h15M6.5 2v3.6M13.5 2v3.6" /></svg>
      </button>
      {open && createPortal(
        <>
          {place?.sheet && <div className="bselect__backdrop" aria-hidden="true" />}
          <div
            ref={panelRef} id={`${id}-panel`} role="dialog" aria-modal="true" aria-label={label} onKeyDown={onKey}
            className={`bselect__panel bdate ${place?.sheet ? "bselect__panel--sheet" : ""}`} style={place?.style ?? { visibility: "hidden", top: 0, left: 0, width: 340 }}
          >
            <div className="bdate__head">
              {!choosing && <button type="button" className="bdate__nav" aria-label="Previous month" disabled={monthOff(year, index - 1)} onClick={() => step(-1)}><Chevron back /></button>}
              <button type="button" className="bdate__title" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
                {choosing ? "Choose a month" : `${MONTHS[index]} ${year}`}
                <svg viewBox="0 0 14 8" width="11" height="7" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M1 1l6 6 6-6" /></svg>
              </button>
              {!choosing && <button type="button" className="bdate__nav" aria-label="Next month" disabled={monthOff(year, index + 1)} onClick={() => step(1)}><Chevron /></button>}
            </div>
            {choosing ? (
              <>
                <div className="bdate__head">
                  <button type="button" className="bdate__nav" aria-label="Previous year" disabled={off(`${year - 1}-12-31`)} onClick={() => setMonth(`${year - 1}-${pad(index + 1)}`)}><Chevron back /></button>
                  <strong>{year}</strong>
                  <button type="button" className="bdate__nav" aria-label="Next year" disabled={Boolean(max && isKey(max) && `${year + 1}-01-01` > max)} onClick={() => setMonth(`${year + 1}-${pad(index + 1)}`)}><Chevron /></button>
                </div>
                <div className="bdate__months">
                  {MONTHS.map((name, at) => (
                    <button key={name} type="button" aria-label={`${name} ${year}`} className={at === index ? "is-active" : ""} disabled={monthOff(year, at)} onClick={() => {
                      const first = `${year}-${pad(at + 1)}-01`;
                      setMonth(first.slice(0, 7)); setActive(near(first)); setChoosing(false);
                    }}>{name.slice(0, 3)}</button>
                  ))}
                </div>
              </>
            ) : (
              <div className="bdate__grid">
                {DAYS.map((day) => <span key={day} className="bdate__dow" aria-hidden="true">{day.slice(0, 3)}</span>)}
                {Array.from({ length: lead }, (_, at) => <span key={`gap-${at}`} />)}
                {Array.from({ length: total }, (_, at) => {
                  const key = `${month}-${pad(at + 1)}`;
                  return (
                    <button
                      key={key} type="button" data-day={key} tabIndex={key === active ? 0 : -1} disabled={off(key)} aria-label={`${DAYS[weekday(key)]}, ${pretty(key)}`}
                      aria-current={key === value ? "date" : undefined} className={`bdate__day ${key === today() ? "is-today" : ""} ${key === value ? "is-chosen" : ""}`} onClick={() => choose(key)}
                    >{at + 1}</button>
                  );
                })}
              </div>
            )}
            <div className="bdate__foot">
              {!choosing && !off(today()) && <button type="button" onClick={() => choose(today())}>Today</button>}
              {!choosing && clearable && isKey(value) && <button type="button" onClick={() => choose("")}>Clear</button>}
              <button type="button" onClick={() => (choosing ? setChoosing(false) : hide())}>{choosing ? "Back" : "Close"}</button>
            </div>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}
