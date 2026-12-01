"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import BrandDate from "@/components/BrandDate";
import BrandSelect from "@/components/BrandSelect";
import LineChart from "@/components/LineChart";
import {
  PERIODS, STATUS_LABELS, WEEKDAYS, allowedGrains, bucketsFor, countBy, emailsOut, firstDay, grainFor, inRange, isDay, isProblem, prettyDay,
  previousRange, rangeFor, running, shift, summary, tally, typeName, weekdayOf, type Facts, type Grain, type PeriodKey, type Range,
} from "@/lib/analytics";

// Grouped by hand, so the server and every browser write it the same way.
const whole = (value: number) => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
const money = (value: number) => `R ${whole(value)}`;
const shortMoney = (value: number) => (value >= 1e6 ? `R ${+(value / 1e6).toFixed(1)}M` : value >= 1e4 ? `R ${+(value / 1e3).toFixed(1)}K` : `R ${whole(value)}`);
const percent = (value: number | null) => (value === null ? "None yet" : `${Math.round(value)}%`);
const GRAINS: Record<Grain, string> = { day: "Day", week: "Week", month: "Month" };

interface Row { label: string; value: number }
function Bars({ title, note, rows, format = whole, none }: { title: string; note?: string; rows: Row[]; format?: (value: number) => string; none: string }) {
  const max = Math.max(1, ...rows.map((row) => row.value));
  const all = rows.reduce((sum, row) => sum + row.value, 0);
  return (
    <section className="surface-card an-card">
      <header className="an-card__head"><div><h3>{title}</h3>{note && <p>{note}</p>}</div></header>
      {all === 0 ? <p className="an-hint">{none}</p> : (
        <ul className="an-bars">
          {rows.map((row) => (
            <li key={row.label} title={`${row.label}: ${format(row.value)} (${Math.round((row.value / all) * 100)}%)`}>
              <p><span>{row.label}</span><strong>{format(row.value)}<small>{Math.round((row.value / all) * 100)}%</small></strong></p>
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
function Change({ now, before, lessIsBetter, points }: { now: number | null; before: number | null | undefined; lessIsBetter?: boolean; points?: boolean }) {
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

function Tile({ label, value, change, note }: { label: string; value: string; change?: React.ReactNode; note?: string }) {
  return <article className="surface-card an-tile"><h3>{label}</h3><strong><Counting text={value} /></strong>{change}{note && <small>{note}</small>}</article>;
}

export default function AnalyticsDesk({ facts }: { facts: Facts }) {
  const first = useMemo(() => firstDay(facts), [facts]);
  const [period, setPeriod] = useState<PeriodKey>("12m");
  const [custom, setCustom] = useState<Range>({ from: shift(facts.today, -29), to: facts.today });
  const [grain, setGrain] = useState<Grain | "auto">("auto");
  const [occasion, setOccasion] = useState("");

  // The choice is kept in the address, so a refresh or a saved link shows the same thing.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const wanted = query.get("period");
    const from = query.get("from"), to = query.get("to"), by = query.get("by");
    if (PERIODS.some((entry) => entry.value === wanted)) setPeriod(wanted as PeriodKey);
    if (isDay(from) && isDay(to)) setCustom({ from, to });
    if (by === "day" || by === "week" || by === "month") setGrain(by);
  }, []);
  function remember(next: { period?: PeriodKey; custom?: Range; grain?: Grain | "auto" }) {
    const use = { period, custom, grain, ...next };
    const query = new URLSearchParams();
    query.set("period", use.period);
    if (use.period === "custom") { query.set("from", use.custom.from); query.set("to", use.custom.to); }
    if (use.grain !== "auto") query.set("by", use.grain);
    window.history.replaceState(null, "", `${window.location.pathname}?${query}`);
    if (next.period) setPeriod(next.period);
    if (next.custom) setCustom(next.custom);
    if (next.grain) setGrain(next.grain);
  }

  const occasions = useMemo(() => countBy([...facts.orders, ...facts.dates].map((row) => row.occasion).filter(Boolean)).map((row) => row.label), [facts]);
  const scoped = useMemo(() => (occasion ? { ...facts, orders: facts.orders.filter((row) => row.occasion === occasion), dates: facts.dates.filter((row) => row.occasion === occasion) } : facts), [facts, occasion]);

  const range = rangeFor(period, facts.today, first, custom);
  const before = previousRange(period, range);
  const grains = allowedGrains(range);
  const auto = grainFor(range);
  const using: Grain = grain !== "auto" && grains.includes(grain) ? grain : grains.includes(auto) ? auto : grains[0];
  const buckets = useMemo(() => bucketsFor({ from: range.from, to: range.to }, using), [range.from, range.to, using]);
  const now = useMemo(() => summary(scoped, { from: range.from, to: range.to }), [scoped, range.from, range.to]);
  const then = useMemo(() => (before ? summary(scoped, { from: before.from, to: before.to }) : null), [scoped, before?.from, before?.to]); // eslint-disable-line react-hooks/exhaustive-deps

  const orders = inRange(scoped.orders, range);
  const kept = scoped.orders.filter((row) => row.status !== "cancelled");
  const emails = emailsOut(scoped.sent);
  const upcoming = scoped.orders.filter((row) => row.event >= facts.today && row.status !== "cancelled" && row.status !== "completed");
  const collect = countBy(orders.map((row) => (/deliver/i.test(row.collect) ? "Delivery" : /collect/i.test(row.collect) ? "Collection" : "Not chosen yet")));
  const days = WEEKDAYS.map((label) => ({ label, value: orders.filter((row) => row.event && weekdayOf(row.event) === label).length }));
  const against = before ? `${prettyDay(before.from)} to ${prettyDay(before.to)}` : "";
  const people = facts.customers.length;
  const emailOn = facts.customers.filter((row) => row.email).length, whatsappOn = facts.customers.filter((row) => row.whatsapp).length;

  function downloadFigures() {
    const line = (cells: (string | number)[]) => cells.map((cell) => (/[",\n]/.test(String(cell)) ? `"${String(cell).replace(/"/g, '""')}"` : cell)).join(",");
    const columns: [string, number[]][] = [
      ["New orders", tally(scoped.orders, buckets, (row) => row.day)], ["Cakes completed", tally(scoped.orders, buckets, (row) => row.done)],
      ["Order value (R)", tally(kept, buckets, (row) => row.day, (row) => row.total ?? 0)], ["Paid (R)", tally(kept, buckets, (row) => row.day, (row) => row.paid)],
      ["Invoiced (R)", tally(facts.invoices.filter((row) => row.status !== "void"), buckets, (row) => row.day, (row) => row.total / 100)],
      ["New customers", tally(facts.customers, buckets, (row) => row.day)], ["Dates saved", tally(scoped.dates, buckets, (row) => row.day)],
      ["Emails sent", tally(emails, buckets, (row) => row.day)], ["Emails not delivered", tally(emails.filter(isProblem), buckets, (row) => row.day)],
      ["Messages received", tally(facts.messages.filter((row) => row.inbound), buckets, (row) => row.day)], ["Reviews", tally(facts.reviews, buckets, (row) => row.day)],
    ];
    const text = [line(["From", "To", ...columns.map(([name]) => name)]), ...buckets.map((bucket, index) => line([bucket.from, bucket.to, ...columns.map(([, values]) => +values[index].toFixed(2))]))].join("\r\n");
    const url = URL.createObjectURL(new Blob([`﻿${text}`], { type: "application/octet-stream" }));
    const link = document.createElement("a");
    link.href = url; link.download = `hazels-figures-${range.from}-to-${range.to}.csv`;
    document.body.append(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return (
    <div className="an">
      <div className="an-filters" role="group" aria-label="Choose what to show">
        <div className="inv-field"><span>Period</span><BrandSelect label="Period" searchable={false} value={period} options={PERIODS} onChange={(value) => remember({ period: value as PeriodKey })} /></div>
        {period === "custom" && (
          <>
            <div className="inv-field"><span>From</span><BrandDate label="From" value={custom.from} onChange={(from) => remember({ custom: { from, to: from > custom.to ? from : custom.to } })} /></div>
            <div className="inv-field"><span>To</span><BrandDate label="To" min={custom.from} value={custom.to} onChange={(to) => remember({ custom: { ...custom, to } })} /></div>
          </>
        )}
        <div className="inv-field"><span>Show by</span><BrandSelect label="Show by" searchable={false} value={grain !== "auto" && grains.includes(grain) ? grain : "auto"} options={[{ value: "auto", label: `Automatic (${GRAINS[grains.includes(auto) ? auto : grains[0]].toLowerCase()})` }, ...grains.map((entry) => ({ value: entry, label: GRAINS[entry] }))]} onChange={(value) => remember({ grain: value as Grain | "auto" })} /></div>
        {occasions.length > 1 && <div className="inv-field"><span>Occasion</span><BrandSelect label="Occasion" value={occasion} options={[{ value: "", label: "All occasions" }, ...occasions.map((entry) => ({ value: entry, label: entry }))]} onChange={setOccasion} /></div>}
      </div>
      <p className="an-hint" role="status">{prettyDay(range.from)} to {prettyDay(range.to)}{against ? `, compared with ${against}` : ""}{occasion ? `. Orders and saved dates: ${occasion} only.` : ""}</p>

      <h2 className="an-title">Orders</h2>
      <div className="an-tiles">
        <Tile label="New orders" value={whole(now.orders)} change={<Change now={now.orders} before={then?.orders} />} />
        <Tile label="Confirmed" value={whole(now.confirmed)} change={<Change now={now.confirmed} before={then?.confirmed} />} />
        <Tile label="Enquiries that became orders" value={percent(now.conversion)} change={<Change now={now.conversion} before={then?.conversion} points />} />
        <Tile label="Cakes completed" value={whole(now.completed)} change={<Change now={now.completed} before={then?.completed} />} />
        <Tile label="Cancelled" value={whole(now.cancelled)} change={<Change now={now.cancelled} before={then?.cancelled} lessIsBetter />} />
        <Tile label="Coming up" value={whole(upcoming.length)} note="Cakes with a date still to come, as of today" />
      </div>
      <LineChart title="Orders over time" buckets={buckets} series={[{ name: "New orders", slot: 1, values: tally(scoped.orders, buckets, (row) => row.day) }, { name: "Cakes completed", slot: 2, values: tally(scoped.orders, buckets, (row) => row.done) }]} format={whole} />
      <div className="an-flow">
        <Bars title="Where orders are now" note="Orders placed in this period" rows={STATUS_LABELS.map(([status, label]) => ({ label, value: orders.filter((row) => row.status === status).length })).filter((row) => row.value || row.label !== "Cancelled")} none="No orders in this period." />
        <Bars title="Popular occasions" note="Orders placed in this period" rows={countBy(orders.map((row) => row.occasion || "Not given")).slice(0, 10)} none="No orders in this period." />
        <Bars title="Popular flavours" note="Orders placed in this period" rows={countBy(orders.map((row) => row.flavour).filter(Boolean)).slice(0, 10)} none="No flavours recorded in this period." />
        <Bars title="Busiest days" note="The day of the week cakes are needed" rows={days} none="No dates agreed in this period." />
        <Bars title="Delivery or collection" rows={collect} none="No orders in this period." />
      </div>

      <h2 className="an-title">Money</h2>
      <div className="an-tiles">
        <Tile label="Order value" value={money(now.value)} change={<Change now={now.value} before={then?.value} />} note="Orders placed in this period" />
        <Tile label="Paid" value={money(now.paid)} change={<Change now={now.paid} before={then?.paid} />} note="Towards those orders" />
        <Tile label="Still to be paid" value={money(now.owed)} change={<Change now={now.owed} before={then?.owed} lessIsBetter />} note="On those orders" />
        <Tile label="Average order" value={now.average === null ? "None yet" : money(now.average)} change={<Change now={now.average} before={then?.average} />} />
        <Tile label="Invoices" value={whole(now.invoices)} change={<Change now={now.invoices} before={then?.invoices} />} note="Void invoices left out" />
        <Tile label="Invoiced" value={money(now.invoiced)} change={<Change now={now.invoiced} before={then?.invoiced} />} note={`${money(now.invoicedPaid)} marked as paid`} />
      </div>
      <div className="an-grid">
        <LineChart title="Order value over time" note="By the day the order was placed" buckets={buckets} series={[{ name: "Order value", slot: 1, values: tally(kept, buckets, (row) => row.day, (row) => row.total ?? 0) }, { name: "Paid", slot: 2, values: tally(kept, buckets, (row) => row.day, (row) => row.paid) }]} format={money} axis={shortMoney} />
        <LineChart title="Invoices over time" note="By invoice date" buckets={buckets} series={[{ name: "Invoiced", slot: 1, values: tally(facts.invoices.filter((row) => row.status !== "void"), buckets, (row) => row.day, (row) => row.total / 100) }]} format={money} axis={shortMoney} />
      </div>

      <h2 className="an-title">Customers</h2>
      <div className="an-tiles">
        <Tile label="New customers" value={whole(now.customers)} change={<Change now={now.customers} before={then?.customers} />} />
        <Tile label="All customers" value={whole(now.customersTotal)} note={`By ${prettyDay(range.to)}`} />
        <Tile label="Customers who ordered before" value={percent(now.repeat)} change={<Change now={now.repeat} before={then?.repeat} points />} note={`Of ${whole(now.buyers)} who ordered in this period`} />
        <Tile label="Dates saved" value={whole(now.dates)} change={<Change now={now.dates} before={then?.dates} />} note="In the Occasion Book" />
        <Tile label="Account visits" value={whole(now.logins)} change={<Change now={now.logins} before={then?.logins} />} note="One for each customer, each day" />
        <Tile label="Reviews" value={whole(now.reviews)} change={<Change now={now.reviews} before={then?.reviews} />} note={now.rating === null ? "No ratings in this period" : `${now.rating.toFixed(1)} out of 5. ${whole(now.qrReviews)} from the QR code`} />
      </div>
      <div className="an-grid">
        <LineChart title="All customers" note="How many there were by each date" buckets={buckets} series={[{ name: "Customers", slot: 1, values: running(facts.customers, buckets, (row) => row.day) }]} format={whole} total={(values) => whole(values[values.length - 1] ?? 0)} />
        <LineChart title="New customers and saved dates" buckets={buckets} series={[{ name: "New customers", slot: 1, values: tally(facts.customers, buckets, (row) => row.day) }, { name: "Dates saved", slot: 2, values: tally(scoped.dates, buckets, (row) => row.day) }]} format={whole} />
      </div>
      <div className="an-flow">
        <Bars title="Occasions saved" note="Dates saved in this period" rows={countBy(inRange(scoped.dates, range).map((row) => row.occasion || "Not given")).slice(0, 10)} none="No dates saved in this period." />
        <section className="surface-card an-card">
          <header className="an-card__head"><div><h3>Reminders allowed</h3><p>All customers, as of today</p></div></header>
          <ul className="an-bars">
            {[["Email", emailOn], ["WhatsApp", whatsappOn]].map(([label, value]) => (
              <li key={label}>
                <p><span>{label}</span><strong>{whole(Number(value))} of {whole(people)}<small>{people ? Math.round((Number(value) / people) * 100) : 0}%</small></strong></p>
                <i aria-hidden="true">{Number(value) > 0 && <b style={{ width: `${(Number(value) / people) * 100}%` }} />}</i>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <h2 className="an-title">Messages</h2>
      <div className="an-tiles">
        <Tile label="Emails sent" value={whole(now.emails)} change={<Change now={now.emails} before={then?.emails} />} />
        <Tile label="Delivered" value={percent(now.delivered)} change={<Change now={now.delivered} before={then?.delivered} points />} />
        <Tile label="Not delivered" value={whole(now.problems)} change={<Change now={now.problems} before={then?.problems} lessIsBetter />} />
        <Tile label="Messages received" value={whole(now.received)} change={<Change now={now.received} before={then?.received} />} />
        <Tile label="WhatsApp reminders" value={whole(now.whatsapps)} change={<Change now={now.whatsapps} before={then?.whatsapps} />} note="Marked as sent" />
        <Tile label="Phone calls" value={whole(now.calls)} change={<Change now={now.calls} before={then?.calls} />} note="Marked as done" />
      </div>
      <div className="an-grid">
        <LineChart title="Emails over time" buckets={buckets} series={[{ name: "Sent", slot: 1, values: tally(emails, buckets, (row) => row.day) }, { name: "Not delivered", slot: 2, values: tally(emails.filter(isProblem), buckets, (row) => row.day) }]} format={whole} />
        <LineChart title="Inbox over time" buckets={buckets} series={[{ name: "Received", slot: 1, values: tally(facts.messages.filter((row) => row.inbound), buckets, (row) => row.day) }, { name: "Sent", slot: 2, values: tally(facts.messages.filter((row) => !row.inbound), buckets, (row) => row.day) }]} format={whole} />
      </div>
      <div className="an-flow">
        <Bars title="What was sent" note="Emails sent in this period" rows={countBy(emailsOut(inRange(facts.sent, range)).map((row) => typeName(row.type))).slice(0, 12)} none="No emails sent in this period." />
      </div>

      <div className="an-foot">
        <button type="button" className="inv-button inv-button--quiet" onClick={downloadFigures}>Download these figures</button>
        <p className="an-hint">Opens in Excel or Google Sheets. No customer names or contact details are in it.</p>
      </div>
    </div>
  );
}
