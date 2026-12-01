"use client";
import { KeyboardEvent, PointerEvent, useEffect, useId, useRef, useState } from "react";
import { niceScale, type Bucket } from "@/lib/analytics";

export interface Series { name: string; values: number[]; slot: 1 | 2 }

// A line graph with a readout that follows the mouse, finger or arrow keys, and
// a table with the same numbers for anyone who would rather read them.
export default function LineChart({ title, note, buckets, series, format = String, axis = format, whole = true, total }: {
  title: string; note?: string; buckets: Bucket[]; series: Series[]; format?: (value: number) => string; axis?: (value: number) => string; whole?: boolean; total?: (values: number[]) => string;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const watch = new ResizeObserver(() => setWidth(element.clientWidth));
    watch.observe(element);
    setWidth(element.clientWidth);
    // The line draws itself when it comes into view, not before.
    const view = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) { setSeen(true); view.disconnect(); } }, { threshold: 0.25 });
    view.observe(element);
    return () => { watch.disconnect(); view.disconnect(); };
  }, [table]);
  useEffect(() => { setAt(null); }, [buckets.length, buckets[0]?.from]);

  const height = 232, top = 14, bottom = 30;
  const max = Math.max(0, ...series.flatMap((line) => line.values));
  const ticks = niceScale(max, whole);
  const peak = ticks[ticks.length - 1];
  const left = Math.max(30, Math.max(...ticks.map((tick) => axis(tick).length)) * 7.4 + 12);
  const right = 16;
  const inner = Math.max(10, width - left - right);
  const count = buckets.length;
  const x = (index: number) => left + (count === 1 ? inner / 2 : (index / (count - 1)) * inner);
  const y = (value: number) => top + (1 - value / peak) * (height - top - bottom);
  const path = (values: number[]) => values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join("");
  // As many dates along the bottom as fit without touching, always the first and last.
  const room = Math.max(1, Math.floor(inner / 80));
  const every = Math.max(1, Math.ceil((count - 1) / room));
  const shown = buckets.map((_, index) => index).filter((index) => index === count - 1 || (index % every === 0 && (count - 1 - index) * (inner / Math.max(1, count - 1)) >= 80));
  const empty = max === 0;
  // A new set of numbers draws again from the start.
  const draw = series.map((line) => line.values.join()).join("|") + buckets[0]?.from;

  function nearest(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const spot = ((event.clientX - rect.left - left) / inner) * (count - 1);
    setAt(count === 1 ? 0 : Math.max(0, Math.min(count - 1, Math.round(spot))));
  }
  function keys(event: KeyboardEvent) {
    const from = at ?? count - 1;
    const to = event.key === "ArrowLeft" ? from - 1 : event.key === "ArrowRight" ? from + 1 : event.key === "Home" ? 0 : event.key === "End" ? count - 1 : null;
    if (event.key === "Escape") { setAt(null); return; }
    if (to === null) return;
    event.preventDefault();
    setAt(Math.max(0, Math.min(count - 1, to)));
  }
  const tip = at === null ? 0 : x(at);
  const spoken = `${title}. ${series.map((line) => `${line.name}: ${total ? total(line.values) : format(line.values.reduce((sum, value) => sum + value, 0))}`).join(", ")}, from ${buckets[0]?.long ?? ""} to ${buckets[count - 1]?.long ?? ""}.`;

  return (
    <section className="surface-card an-card" aria-labelledby={`${id}-title`}>
      <header className="an-card__head">
        <div><h3 id={`${id}-title`}>{title}</h3>{note && <p>{note}</p>}</div>
        <button type="button" className="an-link" aria-pressed={table} onClick={() => setTable(!table)}>{table ? "Show graph" : "Show table"}</button>
      </header>
      {series.length > 1 && <ul className="an-legend">{series.map((line) => <li key={line.name}><i className={`an-key an-key--${line.slot}`} aria-hidden="true" />{line.name}</li>)}</ul>}
      {table ? (
        <div className="an-table" tabIndex={0} role="group" aria-label={`${title}, table`}>
          <table>
            <thead><tr><th scope="col">When</th>{series.map((line) => <th key={line.name} scope="col">{line.name}</th>)}</tr></thead>
            <tbody>{buckets.map((bucket, index) => <tr key={bucket.from}><th scope="row">{bucket.long}</th>{series.map((line) => <td key={line.name}>{format(line.values[index])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className={`an-plot ${seen ? "is-in" : ""}`}>
          {width > 0 && (
            <svg
              width={width} height={height} role="img" aria-label={spoken} tabIndex={0} onPointerMove={nearest} onPointerDown={nearest}
              onPointerLeave={(event) => { if (event.pointerType === "mouse") setAt(null); }} onKeyDown={keys} onBlur={() => setAt(null)}
            >
              {ticks.map((tick) => (
                <g key={tick}>
                  <line className={tick === 0 ? "an-base" : "an-rule"} x1={left} x2={width - right} y1={y(tick)} y2={y(tick)} />
                  <text className="an-tick" x={left - 8} y={y(tick) + 4} textAnchor="end">{axis(tick)}</text>
                </g>
              ))}
              {shown.map((index) => <text key={index} className="an-tick" x={x(index)} y={height - 8} textAnchor={count === 1 ? "middle" : index === 0 ? "start" : index === count - 1 ? "end" : "middle"}>{buckets[index].label}</text>)}
              {at !== null && <line className="an-cross" x1={tip} x2={tip} y1={top} y2={height - bottom} />}
              {series.length === 1 && count > 1 && !empty && <path key={`area-${draw}`} className={`an-area an-area--${series[0].slot}`} d={`${path(series[0].values)}L${x(count - 1)} ${y(0)}L${x(0)} ${y(0)}Z`} />}
              {count > 1 && series.map((line) => <path key={`${line.name}-${draw}`} pathLength={1} className={`an-line an-line--${line.slot}`} d={path(line.values)} />)}
              {series.map((line) => {
                const index = at ?? count - 1;
                const spot = { transform: `translate(${x(index).toFixed(1)}px, ${y(line.values[index] ?? 0).toFixed(1)}px)` };
                return (
                  <g key={`${line.name}-${draw}`} className="an-point" style={spot}>
                    {at === null && !empty && <circle className={`an-pulse an-dot--${line.slot}`} r={4.5} />}
                    <circle className={`an-dot an-dot--${line.slot}`} r={at === null ? 4.5 : 5.5} />
                  </g>
                );
              })}
            </svg>
          )}
          {empty && <p className="an-none">Nothing in this period.</p>}
          {at !== null && buckets[at] && (
            <div className="an-tip" role="status" style={{ maxWidth: Math.max(120, Math.max(tip, width - tip) - 12), ...(tip > width / 2 ? { right: width - tip + 12 } : { left: tip + 12 }) }}>
              <p>{buckets[at].long}</p>
              {series.map((line) => <div key={line.name}><i className={`an-key an-key--${line.slot}`} aria-hidden="true" /><strong>{format(line.values[at])}</strong><span>{line.name}</span></div>)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
