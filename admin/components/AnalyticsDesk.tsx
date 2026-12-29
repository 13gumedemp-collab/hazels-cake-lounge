"use client";
import { useEffect, useMemo, useState } from "react";
import { Bars, Change, Tile, whole } from "@/components/AnalyticsParts";
import BrandDate from "@/components/BrandDate";
import BrandSelect from "@/components/BrandSelect";
import LineChart from "@/components/LineChart";
import QrFigures from "@/components/QrFigures";
import WebsiteFigures from "@/components/WebsiteFigures";
import {
  PERIODS, STATUS_LABELS, WEEKDAYS, allowedGrains, bucketsFor, countBy, emailsOut, firstDay, grainFor, inRange, isDay, isProblem, prettyDay,
  previousRange, rangeFor, running, shift, summary, tally, typeName, weekdayOf, type Facts, type Grain, type PeriodKey, type Range,
} from "@/lib/analytics";
import { CATEGORIES } from "@/lib/costing";

const money = (value: number) => `R ${whole(value)}`;
const shortMoney = (value: number) => (value >= 1e6 ? `R ${+(value / 1e6).toFixed(1)}M` : value >= 1e4 ? `R ${+(value / 1e3).toFixed(1)}K` : `R ${whole(value)}`);
const percent = (value: number | null) => (value === null ? "None yet" : `${Math.round(value)}%`);
const GRAINS: Record<Grain, string> = { day: "Day", week: "Week", month: "Month" };
// Each part of Analytics is its own tab, so the page is never one long scroll.
const PARTS = [["orders", "Orders"], ["website", "Website"], ["qr", "QR codes"], ["money", "Money"], ["expenses", "Expenses"], ["customers", "Customers"], ["messages", "Messages"]] as const;
type Part = (typeof PARTS)[number][0];

export default function AnalyticsDesk({ facts }: { facts: Facts }) {
  const first = useMemo(() => firstDay(facts), [facts]);
  const [period, setPeriod] = useState<PeriodKey>("12m");
  const [custom, setCustom] = useState<Range>({ from: shift(facts.today, -29), to: facts.today });
  const [grain, setGrain] = useState<Grain | "auto">("auto");
  const [occasion, setOccasion] = useState("");
  const [siteDays, setSiteDays] = useState<{ day: string; visitors: number; views: number }[]>([]);
  const [qrDays, setQrDays] = useState<{ day: string; scans: number }[]>([]);
  const [part, setPart] = useState<Part>("orders");

  // The choice is kept in the address, so a refresh or a saved link shows the same thing.
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const wanted = query.get("period");
    const from = query.get("from"), to = query.get("to"), by = query.get("by");
    if (PERIODS.some((entry) => entry.value === wanted)) setPeriod(wanted as PeriodKey);
    if (isDay(from) && isDay(to)) setCustom({ from, to });
    if (by === "day" || by === "week" || by === "month") setGrain(by);
    const shown = query.get("part");
    if (PARTS.some(([id]) => id === shown)) setPart(shown as Part);
  }, []);
  function remember(next: { period?: PeriodKey; custom?: Range; grain?: Grain | "auto"; part?: Part }) {
    const use = { period, custom, grain, part, ...next };
    const query = new URLSearchParams();
    query.set("period", use.period);
    if (use.period === "custom") { query.set("from", use.custom.from); query.set("to", use.custom.to); }
    if (use.grain !== "auto") query.set("by", use.grain);
    if (use.part !== "orders") query.set("part", use.part);
    window.history.replaceState(null, "", `${window.location.pathname}?${query}`);
    if (next.period) setPeriod(next.period);
    if (next.custom) setCustom(next.custom);
    if (next.grain) setGrain(next.grain);
    if (next.part) setPart(next.part);
  }
  // Arrow keys move between the tabs, as in any set of tabs.
  function tabKey(event: React.KeyboardEvent<HTMLButtonElement>) {
    const at = PARTS.findIndex(([id]) => id === part);
    const to = event.key === "ArrowRight" ? (at + 1) % PARTS.length : event.key === "ArrowLeft" ? (at - 1 + PARTS.length) % PARTS.length : event.key === "Home" ? 0 : event.key === "End" ? PARTS.length - 1 : -1;
    if (to < 0) return;
    event.preventDefault();
    remember({ part: PARTS[to][0] });
    document.getElementById(`an-tab-${PARTS[to][0]}`)?.focus();
  }

  const occasions = useMemo(() => countBy([...facts.orders, ...facts.dates].map((row) => row.occasion).filter(Boolean)).map((row) => row.label), [facts]);
  const scoped = useMemo(() => (occasion ? { ...facts, orders: facts.orders.filter((row) => row.occasion === occasion), dates: facts.dates.filter((row) => row.occasion === occasion) } : facts), [facts, occasion]);

  const range = rangeFor(period, facts.today, first, custom);
  // Nothing was recorded before the first day, so there is nothing fair to compare with.
  const earlier = previousRange(period, range);
  const before = earlier && earlier.from >= first ? earlier : null;
  const grains = allowedGrains(range);
  const auto = grainFor(range);
  const using: Grain = grain !== "auto" && grains.includes(grain) ? grain : grains.includes(auto) ? auto : grains[0];
  const buckets = useMemo(() => bucketsFor({ from: range.from, to: range.to }, using), [range.from, range.to, using]);
  const now = useMemo(() => summary(scoped, { from: range.from, to: range.to }), [scoped, range.from, range.to]);
  const then = useMemo(() => (before ? summary(scoped, { from: before.from, to: before.to }) : null), [scoped, before?.from, before?.to]); // eslint-disable-line react-hooks/exhaustive-deps

  const orders = inRange(scoped.orders, range);
  const kept = scoped.orders.filter((row) => row.status !== "cancelled");
  const emails = emailsOut(scoped.sent);
  const billed = facts.invoices.filter((row) => row.status !== "void");
  const atOnce = tally(billed, buckets, (row) => row.day, (row) => row.first / 100), after = tally(billed, buckets, (row) => row.paidOn, (row) => row.later / 100);
  const received = atOnce.map((value, index) => value + after[index]);
  // Expenses: what was spent, the money that came in, and what is left. Money in is
  // paid towards orders placed in the period, plus invoices that are not for an order,
  // so a payment is never counted twice.
  const spending = facts.expenses ?? [];
  const paidOrders = facts.orders.filter((row) => row.status !== "cancelled" && row.paid > 0);
  const outside = billed.filter((row) => !row.forOrder);
  const inside = (day: string, span: { from: string; to: string }) => Boolean(day) && day >= span.from && day <= span.to;
  const moneyIn = (span: { from: string; to: string }) => paidOrders.filter((row) => inside(row.day, span)).reduce((sum, row) => sum + row.paid, 0)
    + outside.reduce((sum, row) => sum + (inside(row.day, span) ? row.first : 0) + (inside(row.paidOn, span) ? row.later : 0), 0) / 100;
  const spentIn = (span: { from: string; to: string }) => spending.filter((row) => inside(row.day, span)).reduce((sum, row) => sum + row.cents, 0) / 100;
  const spentNow = spentIn(range), inNow = moneyIn(range), spentThen = before ? spentIn(before) : null, inThen = before ? moneyIn(before) : null;
  const spentBy = CATEGORIES.map((entry) => ({ label: entry.label, value: spending.filter((row) => row.category === entry.value && inside(row.day, range)).reduce((sum, row) => sum + row.cents, 0) / 100 })).filter((row) => row.value > 0).sort((a, b) => b.value - a.value);
  const inOrders = tally(paidOrders, buckets, (row) => row.day, (row) => row.paid);
  const inFirst = tally(outside, buckets, (row) => row.day, (row) => row.first / 100), inLater = tally(outside, buckets, (row) => row.paidOn, (row) => row.later / 100);
  const inLine = inOrders.map((value, index) => value + inFirst[index] + inLater[index]);
  const spentLine = tally(spending, buckets, (row) => row.day, (row) => row.cents / 100);
  const upcoming = scoped.orders.filter((row) => row.event >= facts.today && row.status !== "cancelled" && row.status !== "completed");
  const status = (...wanted: string[]) => scoped.orders.filter((row) => wanted.includes(row.status)).length;
  const collect = countBy(orders.map((row) => (/deliver/i.test(row.collect) ? "Delivery" : /collect/i.test(row.collect) ? "Collection" : "Not chosen yet")));
  const days = WEEKDAYS.map((label) => ({ label, value: orders.filter((row) => row.event && weekdayOf(row.event) === label).length }));
  const against = before ? `${prettyDay(before.from)} to ${prettyDay(before.to)}` : "";
  const people = facts.customers.length;
  const emailOn = facts.customers.filter((row) => row.email).length, whatsappOn = facts.customers.filter((row) => row.whatsapp).length;

  function downloadFigures() {
    const line = (cells: (string | number)[]) => cells.map((cell) => (/[",\n]/.test(String(cell)) ? `"${String(cell).replace(/"/g, '""')}"` : cell)).join(",");
    const columns: [string, number[]][] = [
      ["Orders placed", tally(scoped.orders, buckets, (row) => row.day)], ["Cakes completed", tally(scoped.orders, buckets, (row) => row.done)],
      ["Order value (R)", tally(kept, buckets, (row) => row.day, (row) => row.total ?? 0)], ["Paid (R)", tally(kept, buckets, (row) => row.day, (row) => row.paid)],
      ["Invoiced (R)", tally(billed, buckets, (row) => row.day, (row) => row.total / 100)], ["Invoice payments (R)", received],
      ["New customers", tally(facts.customers, buckets, (row) => row.day)], ["Dates saved", tally(scoped.dates, buckets, (row) => row.day)],
      ["Emails sent", tally(emails, buckets, (row) => row.day)], ["Emails not delivered", tally(emails.filter(isProblem), buckets, (row) => row.day)],
      ["Messages received", tally(facts.messages.filter((row) => row.inbound), buckets, (row) => row.day)], ["Reviews", tally(facts.reviews, buckets, (row) => row.day)],
      ["Website visitors", tally(siteDays, buckets, (row) => row.day, (row) => row.visitors)], ["Website pages opened", tally(siteDays, buckets, (row) => row.day, (row) => row.views)],
      ["QR code scans", tally(qrDays, buckets, (row) => row.day, (row) => row.scans)],
      ["Expenses (R)", spentLine],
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

      <div className="an-jump" role="tablist" aria-label="Parts of Analytics">{PARTS.map(([id, label]) => (
        <button key={id} id={`an-tab-${id}`} type="button" role="tab" aria-selected={part === id} aria-controls={`an-part-${id}`} tabIndex={part === id ? 0 : -1} onClick={() => remember({ part: id })} onKeyDown={tabKey}>{label}</button>
      ))}</div>

      <section id="an-part-orders" role="tabpanel" aria-labelledby="an-tab-orders" className="an-part" hidden={part !== "orders"}>
        <h2 className="sr-only" id="an-orders">Orders</h2>
      <div className="an-tiles">
        <Tile label="New orders" value={whole(status("enquiry"))} note="Waiting for you, as of today" />
        <Tile label="Busy with" value={whole(status("deposit_paid", "baking", "ready"))} note="Confirmed, baking or ready, as of today" />
        <Tile label="Coming up" value={whole(upcoming.length)} note="Cakes with a date still to come, as of today" />
        <Tile label="Orders placed" value={whole(now.orders)} change={<Change now={now.orders} before={then?.orders} />} note={now.orders ? `${whole(now.confirmed)} confirmed, finished ones included` : undefined} />
        <Tile label="Cakes completed" value={whole(now.completed)} change={<Change now={now.completed} before={then?.completed} />} />
        <Tile label="Cancelled" value={whole(now.cancelled)} change={<Change now={now.cancelled} before={then?.cancelled} lessIsBetter />} />
      </div>
      <LineChart title="Orders over time" buckets={buckets} series={[{ name: "Orders placed", slot: 1, values: tally(scoped.orders, buckets, (row) => row.day) }, { name: "Cakes completed", slot: 2, values: tally(scoped.orders, buckets, (row) => row.done) }]} format={whole} />
      <div className="an-flow">
        <Bars title="Where orders are now" note="Orders placed in this period" rows={STATUS_LABELS.map(([status, label]) => ({ label, value: orders.filter((row) => row.status === status).length })).filter((row) => row.value || row.label !== "Cancelled")} none="No orders in this period." />
        <Bars title="Popular occasions" note="Orders placed in this period" rows={countBy(orders.map((row) => row.occasion || "Not given")).slice(0, 10)} none="No orders in this period." />
        <Bars title="Popular flavours" note="Orders placed in this period" rows={countBy(orders.map((row) => row.flavour).filter(Boolean)).slice(0, 10)} none="No flavours recorded in this period." />
        <Bars title="Busiest days" note="The day of the week cakes are needed" rows={days} none="No dates agreed in this period." />
        <Bars title="Delivery or collection" rows={collect} none="No orders in this period." />
      </div>

      </section>

      <section id="an-part-website" role="tabpanel" aria-labelledby="an-tab-website" className="an-part" hidden={part !== "website"}>
        <h2 className="sr-only" id="an-website">Website</h2>
      <WebsiteFigures range={range} before={before} buckets={buckets} onDays={setSiteDays} />

      </section>

      <section id="an-part-qr" role="tabpanel" aria-labelledby="an-tab-qr" className="an-part" hidden={part !== "qr"}>
        <h2 className="sr-only" id="an-qr">QR codes</h2>
      <QrFigures range={range} before={before} buckets={buckets} onDays={setQrDays} />

      </section>

      <section id="an-part-money" role="tabpanel" aria-labelledby="an-tab-money" className="an-part" hidden={part !== "money"}>
        <h2 className="sr-only" id="an-money">Money</h2>
      <div className="an-tiles">
        <Tile label="Order value" value={money(now.value)} change={<Change now={now.value} before={then?.value} />} note="Orders placed in this period" />
        <Tile label="Paid" value={money(now.paid)} change={<Change now={now.paid} before={then?.paid} />} note="Towards those orders" />
        <Tile label="Still to be paid" value={money(now.owed)} change={<Change now={now.owed} before={then?.owed} lessIsBetter />} note="On those orders" />
        <Tile label="Average order" value={now.average === null ? "None yet" : money(now.average)} change={<Change now={now.average} before={then?.average} />} />
      </div>
      <h3 className="an-sub">Invoices</h3>
      <div className="an-tiles">
        <Tile label="Invoices made" value={whole(now.invoices)} change={<Change now={now.invoices} before={then?.invoices} />} note="Void invoices left out" />
        <Tile label="Invoiced" value={money(now.invoiced)} change={<Change now={now.invoiced} before={then?.invoiced} />} />
        <Tile label="Payments received" value={money(now.payments)} change={<Change now={now.payments} before={then?.payments} />} note="On any invoice, by the day it was paid" />
        <Tile label="Paid invoices" value={`${whole(now.invoicesDone)} of ${whole(now.invoices)}`} note="Made in this period" />
        <Tile label="Still to be paid" value={money(now.invoicedOwed)} change={<Change now={now.invoicedOwed} before={then?.invoicedOwed} lessIsBetter />} note={now.invoicesLate ? `${money(now.invoicedLate)} overdue on ${whole(now.invoicesLate)} ${now.invoicesLate === 1 ? "invoice" : "invoices"}` : "Nothing overdue"} />
        <Tile label="Days until paid" value={now.daysToPay === null ? "None yet" : whole(now.daysToPay)} change={<Change now={now.daysToPay} before={then?.daysToPay} lessIsBetter />} note="On average, from the invoice date" />
      </div>
      <div className="an-grid">
        <LineChart title="Order value over time" note="By the day the order was placed" buckets={buckets} series={[{ name: "Order value", slot: 1, values: tally(kept, buckets, (row) => row.day, (row) => row.total ?? 0) }, { name: "Paid", slot: 2, values: tally(kept, buckets, (row) => row.day, (row) => row.paid) }]} format={money} axis={shortMoney} />
        <LineChart title="Invoices over time" note="Invoiced by invoice date, paid by the day it was paid" buckets={buckets} series={[{ name: "Invoiced", slot: 1, values: tally(billed, buckets, (row) => row.day, (row) => row.total / 100) }, { name: "Paid", slot: 2, values: received }]} format={money} axis={shortMoney} />
      </div>
      <div className="an-flow">
        <Bars title="Invoices made" note="By what has been paid" rows={now.invoices ? [{ label: "Paid", value: now.invoicesDone }, { label: "Not paid yet", value: now.invoicesOpen - now.invoicesLate }, { label: "Overdue", value: now.invoicesLate }] : []} none="No invoices in this period." />
        <Bars title="Invoice amounts" note="Paid and still to be paid" rows={now.invoices ? [{ label: "Paid", value: now.invoicedPaid }, { label: "Not paid yet", value: now.invoicedOwed - now.invoicedLate }, { label: "Overdue", value: now.invoicedLate }] : []} format={money} none="No invoices in this period." />
      </div>

      </section>

      <section id="an-part-expenses" role="tabpanel" aria-labelledby="an-tab-expenses" className="an-part" hidden={part !== "expenses"}>
        <h2 className="sr-only" id="an-expenses">Expenses</h2>
      <div className="an-tiles">
        <Tile label="Spent" value={money(spentNow)} change={<Change now={spentNow} before={spentThen} lessIsBetter />} />
        <Tile label="Money in" value={money(inNow)} change={<Change now={inNow} before={inThen} />} note="Paid towards orders and invoices" />
        <Tile label="What is left" value={money(inNow - spentNow)} change={<Change now={inNow - spentNow} before={inThen === null || spentThen === null ? null : inThen - spentThen} />} note="Money in, less what was spent" />
        <Tile label="Biggest cost" value={spentBy[0] ? money(spentBy[0].value) : "None yet"} note={spentBy[0]?.label} />
      </div>
      <LineChart title="Money in and spent" buckets={buckets} series={[{ name: "Money in", slot: 1, values: inLine }, { name: "Spent", slot: 2, values: spentLine }]} format={money} axis={shortMoney} />
      <div className="an-flow">
        <Bars title="What the money was spent on" rows={spentBy} format={money} none="No expenses in this period. Add them on the Expenses page." />
        <section className="surface-card an-card">
          <header className="an-card__head"><div><h3>Profit by order</h3><p>Latest orders with a price and a cost</p></div></header>
          {(facts.profits ?? []).length === 0 ? <p className="an-hint">None yet. Work out a price under Expenses, or mark a spend for an order.</p> : (
            <ul className="an-bars">
              {(facts.profits ?? []).slice(0, 8).map((row, index) => (
                <li key={`${row.name}-${index}`}>
                  <p><span>{row.name}<small> · {prettyDay(row.day)}</small></span><strong className={row.price - row.cost < 0 ? "is-low" : ""}>{money((row.price - row.cost) / 100)}<small>price {money(row.price / 100)} · {row.spent ? "spent" : "cost"} {money(row.cost / 100)}</small></strong></p>
                  <i aria-hidden="true">{row.price > 0 && row.price - row.cost > 0 && <b style={{ width: `${Math.min(100, ((row.price - row.cost) / row.price) * 100)}%` }} />}</i>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <p className="an-hint">Add what you spend on the Expenses page. Money in is what was paid towards orders placed in this period, plus invoices that are not for an order, so nothing is counted twice.</p>
      </section>

      <section id="an-part-customers" role="tabpanel" aria-labelledby="an-tab-customers" className="an-part" hidden={part !== "customers"}>
        <h2 className="sr-only" id="an-customers">Customers</h2>
      <div className="an-tiles">
        <Tile label="New customers" value={whole(now.customers)} change={<Change now={now.customers} before={then?.customers} />} />
        <Tile label="All customers" value={whole(now.customersTotal)} note={`By ${prettyDay(range.to)}`} />
        <Tile label="Customers who ordered before" value={percent(now.repeat)} change={<Change now={now.repeat} before={then?.repeat} points />} note={`Of ${whole(now.buyers)} who ordered in this period`} />
        <Tile label="Dates saved" value={whole(now.dates)} change={<Change now={now.dates} before={then?.dates} />} note="In the Occasion Book" />
        <Tile label="Account visits" value={whole(now.logins)} change={<Change now={now.logins} before={then?.logins} />} note="One for each customer, each day" />
        <Tile label="Reviews" value={whole(now.reviews)} change={<Change now={now.reviews} before={then?.reviews} />} note={now.rating === null ? "No ratings in this period" : `${now.rating.toFixed(1)} out of 5. ${whole(now.qrReviews)} from the review code`} />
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
        <section className="surface-card an-card">
          <header className="an-card__head"><div><h3>Paid and still owed</h3><p>Invoices by customer, as of today</p></div></header>
          {(facts.people ?? []).length === 0 ? <p className="an-hint">No invoices yet.</p> : (
            <ul className="an-bars">
              {(facts.people ?? []).slice(0, 8).map((row, index) => (
                <li key={`${row.name}-${index}`}>
                  <p><span>{row.name}</span><strong>{money(row.paid / 100)} paid<small>{row.owed > 0 ? `${money(row.owed / 100)} still owed` : "Nothing owed"}</small></strong></p>
                  <i aria-hidden="true">{row.paid > 0 && <b style={{ width: `${(row.paid / (row.paid + row.owed)) * 100}%` }} />}</i>
                </li>
              ))}
            </ul>
          )}
          {(facts.people ?? []).length > 8 && <p className="an-hint">Showing the 8 who owe the most. See everyone under Customers.</p>}
        </section>
      </div>

      </section>

      <section id="an-part-messages" role="tabpanel" aria-labelledby="an-tab-messages" className="an-part" hidden={part !== "messages"}>
        <h2 className="sr-only" id="an-messages">Messages</h2>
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

      </section>

      <div className="an-foot">
        <button type="button" className="inv-button inv-button--quiet" onClick={downloadFigures}>Download these figures</button>
        <p className="an-hint">Opens in Excel or Google Sheets. No customer names or contact details are in it.</p>
      </div>
    </div>
  );
}
