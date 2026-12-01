"use client";
import { InputHTMLAttributes, useEffect, useRef } from "react";
import { cleanMoney, toCents } from "@/lib/invoices";

// An amount in rand. Letters cannot be typed, and the R is always showing.
export function MoneyInput({ value, onChange, ...rest }: { value: string; onChange: (value: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <span className="inv-money">
      <span className="inv-money__sign" aria-hidden="true">R</span>
      <input
        {...rest} inputMode="decimal" autoComplete="off" placeholder="0.00" value={value}
        onChange={(event) => onChange(cleanMoney(event.target.value))}
        onBlur={() => { const cents = toCents(value); if (cents !== null) onChange((cents / 100).toFixed(2)); }}
      />
    </span>
  );
}

// A whole number with up and down buttons. Holding a button keeps counting.
export function QuantityInput({ value, onChange, name, max = 1000, ...rest }: { value: string; onChange: (value: string) => void; name: string; max?: number } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "max" | "name">) {
  const latest = useRef(value);
  latest.current = value;
  const timer = useRef<number | null>(null);
  const stop = () => { if (timer.current !== null) { window.clearTimeout(timer.current); timer.current = null; } };
  useEffect(() => stop, []);
  const count = Number(value) || 0;
  const step = (by: number) => {
    const next = Math.min(max, Math.max(1, (Number(latest.current) || 0) + by));
    latest.current = String(next);
    onChange(latest.current);
  };
  const hold = (by: number) => {
    stop();
    step(by);
    const again = (wait: number) => { timer.current = window.setTimeout(() => { step(by); again(Math.max(60, wait * 0.8)); }, wait); };
    timer.current = window.setTimeout(() => again(180), 420);
  };
  const button = (by: number, label: string, off: boolean) => (
    <button
      type="button" aria-label={label} disabled={off}
      onPointerDown={(event) => { if (event.button === 0) hold(by); }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onContextMenu={(event) => event.preventDefault()}
      // A keyboard or screen reader press arrives as a click with no pointer.
      onClick={(event) => { if (event.detail === 0) step(by); }}
    >
      <svg viewBox="0 0 14 8" width="14" height="8" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={by > 0 ? "M1 7l6-6 6 6" : "M1 1l6 6 6-6"} /></svg>
    </button>
  );
  return (
    <span className="inv-qty">
      <input
        {...rest} inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").replace(/^0+/, "").slice(0, 4))}
        onBlur={() => onChange(String(Math.min(max, Math.max(1, Number(value) || 1))))}
        onKeyDown={(event) => { if (event.key === "ArrowUp" || event.key === "ArrowDown") { event.preventDefault(); step(event.key === "ArrowUp" ? 1 : -1); } }}
      />
      {button(1, `More: ${name}`, count >= max)}
      {button(-1, `Fewer: ${name}`, count <= 1)}
    </span>
  );
}
