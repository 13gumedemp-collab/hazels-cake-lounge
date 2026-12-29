"use client";
import { useEffect, useState } from "react";
import { Bars, Change, Tile, whole } from "@/components/AnalyticsParts";
import LineChart from "@/components/LineChart";
import { prettyDay, tally, type Bucket, type Range } from "@/lib/analytics";

interface Report {
  visitors: number; visits: number; views: number; seconds: number; one_page: number; returning: number; signed_in: number; left_out?: number; since: string | null;
  days: { day: string; visitors: number; visits: number; views: number; seconds: number }[];
  pages: { page: string; views: number; seconds: number; leaves: number; starts: number }[];
  sources: { name: string; visits: number }[]; devices: { name: string; visits: number }[];
  clicks: { target: string; clicks: number; visits: number }[]; hours: { hour: number; views: number }[];
}
const PAGES: Record<string, string> = {
  "/": "Home", "/menu": "Menu", "/work": "My Work", "/story": "My Story", "/occasion-book": "Occasion Book", "/save-date": "Save a date", "/reviews": "Community",
  "/contact": "Contact", "/account": "Account", "/privacy": "Privacy policy", "/terms": "Terms", "/messaging-terms": "Messaging terms", "/other": "Another page",
};
const page = (path: string) => PAGES[path] ?? path;
const percent = (part: number, all: number) => (all ? (part / all) * 100 : null);
const words = (value: number | null) => (value === null ? "None yet" : `${Math.round(value)}%`);
export function duration(seconds: number) {
  const total = Math.round(seconds);
  if (total < 60) return `${total} sec`;
  if (total < 3600) return `${Math.floor(total / 60)} min ${total % 60} sec`;
  return `${Math.floor(total / 3600)} h ${Math.floor((total % 3600) / 60)} min`;
}
const HOURS: [string, number, number][] = [["Before 6 in the morning", 0, 6], ["6 to 9 in the morning", 6, 9], ["9 to 12", 9, 12], ["12 to 3 in the afternoon", 12, 15], ["3 to 6", 15, 18], ["6 to 9 in the evening", 18, 21], ["After 9 in the evening", 21, 24]];
const DEVICES: Record<string, string> = { phone: "Phone", tablet: "Tablet", computer: "Computer" };
// The steps of an enquiry are shown on their own, so they are not repeated among the presses.
const STEPS = ["Enquiry form opened", "Enquiry sent"];

export default function WebsiteFigures({ range, before, buckets, onDays }: { range: Range; before: Range | null; buckets: Bucket[]; onDays: (days: Report["days"]) => void }) {
  const [data, setData] = useState<{ now: Report; then: Report | null } | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stop = new AbortController();
    const query = new URLSearchParams({ from: range.from, to: range.to, ...(before ? { from2: before.from, to2: before.to } : {}) });
    setLoading(true);
    fetch(`/api/analytics/website?${query}`, { cache: "no-store", signal: stop.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setData(result); setProblem(""); onDays(result.now.days);
      })
      .catch((cause) => { if (cause?.name !== "AbortError") setProblem(cause instanceof Error && cause.message ? cause.message : "The website figures could not be loaded."); })
      .finally(() => { if (!stop.signal.aborted) setLoading(false); });
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to, before?.from, before?.to]);

  if (problem && !data) return <p role="alert" className="inv-problem">{problem}</p>;
  if (!data) return <p className="an-hint" role="status">Loading the website figures...</p>;
  const { now } = data;
  // Only compare with days on which visits were already being counted.
  const then = before && now.since && before.from >= now.since ? data.then : null;
  const of = (report: Report | null | undefined, target: string) => report?.clicks.find((entry) => entry.target === target)?.visits ?? 0;
  const average = (report: Report) => (report.visits ? report.seconds / report.visits : null);
  const sent = of(now, "Enquiry sent"), opened = of(now, "Enquiry form opened");
  const presses = now.clicks.filter((entry) => !STEPS.includes(entry.target));
  const none = "No visits in this period.";
  return (
    <div className={loading ? "an-website is-loading" : "an-website"}>
      <div className="an-tiles">
        <Tile label="Visitors" value={whole(now.visitors)} change={<Change now={now.visitors} before={then?.visitors} />} note="Counted once a day, so the same person on two days is two" />
        <Tile label="Visits" value={whole(now.visits)} change={<Change now={now.visits} before={then?.visits} />} />
        <Tile label="Pages opened" value={whole(now.views)} change={<Change now={now.views} before={then?.views} />} note={now.visits ? `${(now.views / now.visits).toFixed(1)} in each visit` : undefined} />
        <Tile label="Time in each visit" value={average(now) === null ? "None yet" : duration(average(now) as number)} change={<Change now={average(now)} before={then ? average(then) : null} />} />
        <Tile label="Left after one page" value={words(percent(now.one_page, now.visits))} change={<Change now={percent(now.one_page, now.visits)} before={then ? percent(then.one_page, then.visits) : null} points lessIsBetter />} />
        <Tile label="Visits that sent an enquiry" value={words(percent(sent, now.visits))} change={<Change now={percent(sent, now.visits)} before={then ? percent(of(then, "Enquiry sent"), then.visits) : null} points />} note={`${whole(sent)} sent`} />
      </div>
      <LineChart title="Visits over time" buckets={buckets} series={[{ name: "Visitors", slot: 1, values: tally(now.days, buckets, (row) => row.day, (row) => row.visitors) }, { name: "Pages opened", slot: 2, values: tally(now.days, buckets, (row) => row.day, (row) => row.views) }]} format={whole} />
      <div className="an-flow">
        <Bars title="Where the time goes" note="All the time spent on each page" rows={[...now.pages].sort((a, b) => b.seconds - a.seconds).filter((row) => row.seconds).map((row) => ({ label: page(row.page), value: row.seconds }))} format={duration} none={none} />
        <Bars title="Time on a page" note="On average, each time it is opened" rows={now.pages.filter((row) => row.seconds).map((row) => ({ label: page(row.page), value: row.seconds / row.views })).sort((a, b) => b.value - a.value)} format={duration} share={false} none={none} />
        <Bars title="Most opened pages" rows={now.pages.map((row) => ({ label: page(row.page), value: row.views }))} none={none} />
        <Bars title="What people press" rows={presses.slice(0, 15).map((row) => ({ label: row.target, value: row.clicks }))} none="Nothing pressed in this period." />
        <Bars title="From visit to enquiry" note="How many visits reached each step" rows={now.visits ? [{ label: "Visited the website", value: now.visits }, { label: "Opened the enquiry form", value: opened }, { label: "Sent an enquiry", value: sent }] : []} share={false} none={none} />
        <Bars title="Where they come from" note="Not known: typed in, saved, or opened from WhatsApp or an email" rows={now.sources.map((row) => ({ label: row.name === "Direct" ? "Not known" : row.name, value: row.visits }))} none={none} />
        <Bars title="Where they leave" note="The last page of each visit" rows={now.pages.filter((row) => row.leaves).map((row) => ({ label: page(row.page), value: row.leaves })).sort((a, b) => b.value - a.value)} none={none} />
        <Bars title="Phone or computer" rows={now.devices.map((row) => ({ label: DEVICES[row.name] ?? row.name, value: row.visits }))} none={none} />
        <Bars title="New or coming back" rows={now.visits ? [{ label: "New", value: now.visits - now.returning }, { label: "Coming back", value: now.returning }] : []} none={none} />
        <Bars title="Time of day" note="South African time" rows={now.views ? HOURS.map(([label, from, to]) => ({ label, value: now.hours.filter((row) => row.hour >= from && row.hour < to).reduce((sum, row) => sum + row.views, 0) })) : []} none={none} />
      </div>
      <p className="an-hint">
        {now.since ? `Counting started on ${prettyDay(now.since)}. ` : "Counting starts with the first visit. "}Visitors are anonymous, so no names are shown. {whole(now.signed_in)} of these visits were from people signed in to an account.{now.left_out ? ` ${whole(now.left_out)} empty visits, mostly robots, are left out.` : ""}
        {" "}To leave out your own visits, open <a href="https://www.hazelscakelounge.co.za/?count=off" target="_blank" rel="noopener">this link</a> once on each of your devices.
      </p>
    </div>
  );
}
