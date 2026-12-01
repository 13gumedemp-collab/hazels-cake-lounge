"use client";
import { useEffect, useRef, useState } from "react";

// Grouped by hand, so the server and every browser write it the same way.
export const whole = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");

interface Row { label: string; value: number }
export function Bars({ title, note, rows, format = whole, none, share = true }: { title: string; note?: string; rows: Row[]; format?: (value: number) => string; none: string; share?: boolean }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  const all = rows.reduce((sum, row) => sum + row.value, 0);
  return (
    <section className="surface-card an-card">
      <header className="an-card__head"><div><h3>{title}</h3>{note && <p>{note}</p>}</div></header>
      {all === 0 ? <p className="an-hint">{none}</p> : (
        <ul className="an-bars">
          {rows.map((row) => (
            <li key={row.label} title={`${row.label}: ${format(row.value)}${share ? ` (${Math.round((row.value / all) * 100)}%)` : ""}`}>
              <p><span>{row.label}</span><strong>{format(row.value)}{share && <small>{Math.round((row.value / all) * 100)}%</small>}</strong></p>
              <i aria-hidden="true">{row.value > 0 && <b style={{ width: `${(row.value / max) * 100}%` }} />}</i>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// The change against the period before. Money owed and bounced emails are the
// other way round: less is better.
export function Change({ now, before, lessIsBetter, points }: { now: number | null; before: number | null | undefined; lessIsBetter?: boolean; points?: boolean }) {
  if (before === undefined || before === null || now === null) return null;
  const by = points ? now - before : before === 0 ? (now === 0 ? 0 : null) : ((now - before) / before) * 100;
  const amount = by === null ? "Up from none" : Math.round(by) === 0 ? "No change" : `${by > 0 ? "Up" : "Down"} ${Math.abs(Math.round(by))}${points ? " points" : "%"}`;
  const up = by === null || Math.round(by) > 0, flat = by !== null && Math.round(by) === 0;
  return <em className={flat ? "" : up !== Boolean(lessIsBetter) ? "is-good" : "is-bad"}>{flat ? "" : up ? "▲ " : "▼ "}{amount}</em>;
}
// Counts from the last number to the new one. The words around it stay put.
function Counting({ text }: { text: string }) {
  const found = /[\d\u00a0]*\d(?:\.\d)?/.exec(text)?.[0] ?? "";
  const to = Number(found.replace(/\u00a0/g, ""));
  const [shown, setShown] = useState(to);
  const from = useRef(0);
  useEffect(() => {
    if (!found || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(to); from.current = to; return; }
    const start = from.current, began = performance.now();
    let frame = 0;
    const tick = (time: number) => {
      const part = Math.min(1, (time - began) / 800);
      const value = start + (to - start) * (1 - (1 - part) ** 3);
      from.current = value;
      setShown(part === 1 ? to : value);
      if (part < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [found, to]);
  if (!found) return <>{text}</>;
  const now = shown === to ? found : whole(shown);
  return <><span aria-hidden="true">{text.replace(found, now)}</span><span className="sr-only">{text}</span></>;
}

export function Tile({ label, value, change, note }: { label: string; value: string; change?: React.ReactNode; note?: string }) {
  return <article className="surface-card an-tile"><h3>{label}</h3><strong><Counting text={value} /></strong>{change}{note && <small>{note}</small>}</article>;
}
