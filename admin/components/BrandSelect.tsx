"use client";
import { CSSProperties, KeyboardEvent, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface BrandOption {
  value: string;
  label: string;
  hint?: string;
  group?: string;
}

// The one dropdown used across the workspace, in place of the browser's own.
// On a small screen it opens as a sheet from the bottom, where a thumb can
// reach it. On a larger screen it opens under (or above) the field.
export default function BrandSelect({ label, value, options, onChange, placeholder = "Choose", disabled = false, searchable, name, field, invalid }: {
  label: string;
  value: string;
  options: BrandOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  name?: string;
  field?: string;
  invalid?: boolean;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState<{ sheet: boolean; style: CSSProperties } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typed = useRef({ text: "", at: 0 });
  // The list follows the keyboard only. Following the mouse as well pulled it
  // back to the item under the pointer while it was being scrolled.
  const follow = useRef(true);

  const canSearch = searchable ?? options.length > 8;
  const selected = options.find((option) => option.value === value);
  const shown = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return words.length
      ? options.filter((option) => { const text = `${option.label} ${option.hint ?? ""}`.toLowerCase(); return words.every((word) => text.includes(word)); })
      : options;
  }, [options, query]);
  const optionId = (index: number) => `${id}-option-${index}`;

  function show() {
    if (disabled) return;
    setQuery("");
    follow.current = true;
    setActive(Math.max(0, options.findIndex((option) => option.value === value)));
    setOpen(true);
  }
  function hide(refocus = true) {
    setOpen(false);
    setPlace(null);
    if (refocus) triggerRef.current?.focus({ preventScroll: true });
  }
  function choose(index: number) {
    const option = shown[index];
    if (!option) return;
    hide();
    onChange(option.value);
  }

  // Keep the panel on screen while the page scrolls, the phone turns, or the
  // on-screen keyboard opens.
  useLayoutEffect(() => {
    if (!open) return;
    const view = window.visualViewport;
    const measure = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const width = document.documentElement.clientWidth;
      const height = view?.height ?? window.innerHeight;
      const top = view?.offsetTop ?? 0;
      if (width < 640 || height < 480) {
        const hidden = Math.max(0, window.innerHeight - height - top);
        setPlace({ sheet: true, style: { bottom: hidden, maxHeight: Math.round(height * 0.82) } });
        return;
      }
      const rect = trigger.getBoundingClientRect();
      const below = top + height - rect.bottom - 16;
      const above = rect.top - top - 16;
      const up = below < 260 && above > below;
      const panelWidth = Math.min(Math.max(rect.width, 240), width - 24);
      setPlace({
        sheet: false,
        style: {
          left: Math.max(12, Math.min(rect.left, width - panelWidth - 12)),
          width: panelWidth,
          maxHeight: Math.max(160, Math.min(380, up ? above : below)),
          ...(up ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
        },
      });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    view?.addEventListener("resize", measure);
    view?.addEventListener("scroll", measure);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      view?.removeEventListener("resize", measure);
      view?.removeEventListener("scroll", measure);
    };
  }, [open]);

  // Put the keyboard in the right place. Touch screens keep the search box
  // unfocused so the on-screen keyboard does not cover the choices.
  const ready = place !== null;
  useEffect(() => {
    if (!open || !ready) return;
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    if (canSearch && mouse) searchRef.current?.focus({ preventScroll: true });
    else listRef.current?.focus({ preventScroll: true });
  }, [open, ready, canSearch]);

  useEffect(() => {
    if (open && follow.current) document.getElementById(optionId(active))?.scrollIntoView({ block: "nearest" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ready, active]);

  const sheet = Boolean(place?.sheet);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      if ([...(triggerRef.current?.labels ?? [])].some((item) => item.contains(target))) return;
      hide(false);
    };
    // Escape closes it wherever the keyboard focus happens to be.
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === "Escape") hide(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    const overflow = document.body.style.overflow;
    if (sheet) document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      document.body.style.overflow = overflow;
    };
  }, [open, sheet]);

  useEffect(() => { if (open && disabled) hide(false); }, [open, disabled]);

  function onPanelKey(event: KeyboardEvent) {
    const last = shown.length - 1;
    const inSearch = event.target === searchRef.current;
    follow.current = true;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); hide(); }
    else if (event.key === "Tab") { event.preventDefault(); hide(); }
    else if (event.key === "ArrowDown") { event.preventDefault(); setActive((index) => Math.min(last, index + 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive((index) => Math.max(0, index - 1)); }
    else if (event.key === "Home" && !inSearch) { event.preventDefault(); setActive(0); }
    else if (event.key === "End" && !inSearch) { event.preventDefault(); setActive(Math.max(0, last)); }
    else if (event.key === "Enter" || (event.key === " " && !inSearch)) { event.preventDefault(); choose(active); }
    else if (!inSearch && event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      typed.current = { text: now - typed.current.at > 700 ? event.key : typed.current.text + event.key, at: now };
      const found = shown.findIndex((option) => option.label.toLowerCase().startsWith(typed.current.text.toLowerCase()));
      if (found >= 0) setActive(found);
    }
  }

  return (
    <div className="bselect">
      {name && <input type="hidden" name={name} value={value} />}
      <button
        ref={triggerRef} type="button" role="combobox" className="bselect__trigger" disabled={disabled}
        data-field={field} aria-invalid={invalid || undefined}
        aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? listId : undefined}
        onClick={() => (open ? hide() : show())}
        onKeyDown={(event) => {
          // Keys pressed in the instant before the list takes focus still count.
          if (open) onPanelKey(event);
          else if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); show(); }
        }}
      >
        <span className={selected ? "bselect__value" : "bselect__value is-placeholder"}>{selected?.label ?? placeholder}</span>
        <svg className="bselect__caret" viewBox="0 0 14 8" width="14" height="8" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M1 1l6 6 6-6" /></svg>
      </button>
      {open && place && createPortal(
        <>
          {place.sheet && <div className="bselect__backdrop" aria-hidden="true" />}
          <div ref={panelRef} className={`bselect__panel ${place.sheet ? "bselect__panel--sheet" : ""}`} style={place.style} onKeyDown={onPanelKey}>
            {place.sheet && (
              <div className="bselect__head">
                <strong>{label}</strong>
                <button type="button" onClick={() => hide()}>Close</button>
              </div>
            )}
            {canSearch && (
              <input
                ref={searchRef} type="search" className="bselect__search" placeholder="Type to search" aria-label={`Search: ${label}`} autoComplete="off"
                aria-controls={listId} aria-activedescendant={shown.length ? optionId(active) : undefined}
                value={query} onChange={(event) => { follow.current = true; setQuery(event.target.value); setActive(0); }}
              />
            )}
            <ul ref={listRef} id={listId} role="listbox" aria-label={label} tabIndex={-1} className="bselect__list" aria-activedescendant={shown.length ? optionId(active) : undefined}>
              {shown.map((option, index) => (
                <li key={option.value} role="presentation">
                  {option.group && option.group !== shown[index - 1]?.group && <p className="bselect__group" aria-hidden="true">{option.group}</p>}
                  <div
                    id={optionId(index)} role="option" aria-selected={option.value === value} data-value={option.value}
                    className={`bselect__option ${index === active ? "is-active" : ""}`}
                    onPointerMove={(event) => { if (event.pointerType === "mouse" && index !== active) { follow.current = false; setActive(index); } }}
                    onClick={() => choose(index)}
                  >
                    <span className="bselect__text"><span>{option.label}</span>{option.hint && <small>{option.hint}</small>}</span>
                    {option.value === value && <span className="bselect__tick" aria-hidden="true">✓</span>}
                  </div>
                </li>
              ))}
              {shown.length === 0 && <li className="bselect__none" role="presentation">{options.length ? "Nothing matches that." : "Nothing to choose yet."}</li>}
            </ul>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}
