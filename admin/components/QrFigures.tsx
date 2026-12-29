"use client";
import { useEffect, useState } from "react";
import { Bars, Change, Tile, whole } from "@/components/AnalyticsParts";
import BrandSelect from "@/components/BrandSelect";
import LineChart from "@/components/LineChart";
import { duration } from "@/components/WebsiteFigures";
import { prettyDay, tally, type Bucket, type Range } from "@/lib/analytics";

interface Code {
  source: string; scans: number; people: number; views: number; seconds: number; phones: number; returning: number; since: string | null;
  actions: Record<string, number>;
}
interface Report { codes: Code[]; days: { day: string; source: string; scans: number }[]; pages: { source: string; page: string; views: number }[] }

// The two printed codes, by the name the website counts them under.
const CODES: Record<string, { name: string; address: string; leads: string; use: string }> = {
  "Flyer review code": { name: "Review code", address: "hazelscakelounge.co.za/review", leads: "the review form", use: "for after a cake is delivered" },
  "QR code": { name: "Website code", address: "hazelscakelounge.co.za/cakes", leads: "the home page", use: "for marketing" },
};
const ACTIONS: [string, string][] = [["Enquiry form opened", "Opened the enquiry form"], ["Enquiry sent", "Sent an enquiry"], ["Review sent", "Sent a review"], ["Date saved", "Saved a date"], ["Call or WhatsApp requested", "Asked for a call or WhatsApp"]];
const PAGES: Record<string, string> = {
  "/": "Home", "/menu": "Menu", "/work": "My Work", "/story": "My Story", "/occasion-book": "Occasion Book", "/save-date": "Save a date", "/reviews": "Community and reviews",
  "/contact": "Contact", "/account": "Account", "/privacy": "Privacy policy", "/terms": "Terms", "/messaging-terms": "Messaging terms", "/other": "Another page",
};
const nameOf = (source: string) => CODES[source]?.name ?? source;

// One code, or all of them added together.
function pick(report: Report | null | undefined, code: string): Code | null {
  if (!report) return null;
  const chosen = report.codes.filter((entry) => !code || entry.source === code);
  if (!chosen.length) return null;
  const actions: Record<string, number> = {};
  for (const entry of chosen) for (const [name, count] of Object.entries(entry.actions)) actions[name] = (actions[name] ?? 0) + count;
  const add = (key: "scans" | "people" | "views" | "seconds" | "phones" | "returning") => chosen.reduce((sum, entry) => sum + entry[key], 0);
  const since = chosen.map((entry) => entry.since).filter((day): day is string => Boolean(day)).sort()[0] ?? null;
  return { source: code || "all", scans: add("scans"), people: add("people"), views: add("views"), seconds: add("seconds"), phones: add("phones"), returning: add("returning"), since, actions };
}
const share = (part: number, all: number) => (all ? (part / all) * 100 : null);
const percent = (value: number | null) => (value === null ? "None yet" : `${Math.round(value)}%`);

export default function QrFigures({ range, before, buckets, onDays }: { range: Range; before: Range | null; buckets: Bucket[]; onDays: (days: Report["days"]) => void }) {
  const [data, setData] = useState<{ now: Report; then: Report | null } | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(true);
  const [code, setCode] = useState("");

  useEffect(() => {
    const stop = new AbortController();
    const query = new URLSearchParams({ from: range.from, to: range.to, ...(before ? { from2: before.from, to2: before.to } : {}) });
    setLoading(true);
    fetch(`/api/analytics/qr?${query}`, { cache: "no-store", signal: stop.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setData(result); setProblem(""); onDays(result.now.days);
      })
      .catch((cause) => { if (cause?.name !== "AbortError") setProblem(cause instanceof Error && cause.message ? cause.message : "The QR code figures could not be loaded."); })
      .finally(() => { if (!stop.signal.aborted) setLoading(false); });
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to, before?.from, before?.to]);

  if (problem && !data) return <p role="alert" className="inv-problem">{problem}</p>;
  if (!data) return <p className="an-hint" role="status">Loading the QR code figures...</p>;
  const now = pick(data.now, code) as Code, earlier = pick(data.then, code);
  // Only compare with days on which scans were already being counted.
  const then = before && now.since && before.from >= now.since ? earlier : null;
  const did = (entry: Code | null, name: string) => entry?.actions[name] ?? 0;
  const average = (entry: Code | null) => (entry && entry.scans ? entry.seconds / entry.scans : null);
  const days = data.now.days.filter((row) => !code || row.source === code);
  const pages = data.now.pages.filter((row) => !code || row.source === code);
  const byPage = Object.entries(pages.reduce<Record<string, number>>((all, row) => ({ ...all, [row.page]: (all[row.page] ?? 0) + row.views }), {}))
    .map(([path, views]) => ({ label: PAGES[path] ?? path, value: views })).sort((a, b) => b.value - a.value);
  const none = "No scans in this period.";
  const which = code ? nameOf(code) : "all the codes";
  return (
    <div className={loading ? "an-website is-loading" : "an-website"}>
      <div className="an-filters" role="group" aria-label="Choose a QR code">
        <div className="inv-field"><span>Code</span><BrandSelect label="Code" searchable={false} value={code} options={[{ value: "", label: "All codes" }, ...data.now.codes.map((entry) => ({ value: entry.source, label: nameOf(entry.source) }))]} onChange={setCode} /></div>
      </div>
      <div className="an-tiles">
        <Tile label="Scans" value={whole(now.scans)} change={<Change now={now.scans} before={then?.scans} />} note="Each visit that began with a scan" />
        <Tile label="People" value={whole(now.people)} change={<Change now={now.people} before={then?.people} />} note="Each phone counted once a day" />
        <Tile label="Sent an enquiry" value={whole(did(now, "Enquiry sent"))} change={<Change now={did(now, "Enquiry sent")} before={then ? did(then, "Enquiry sent") : null} />} note={now.scans ? `${percent(share(did(now, "Enquiry sent"), now.scans))} of scans` : undefined} />
        <Tile label="Sent a review" value={whole(did(now, "Review sent"))} change={<Change now={did(now, "Review sent")} before={then ? did(then, "Review sent") : null} />} note={now.scans ? `${percent(share(did(now, "Review sent"), now.scans))} of scans` : undefined} />
        <Tile label="Time in each visit" value={average(now) === null ? "None yet" : duration(average(now) as number)} change={<Change now={average(now)} before={then ? average(then) : null} />} />
        <Tile label="On a phone" value={percent(share(now.phones, now.scans))} note={now.scans ? `${whole(now.returning)} had visited before` : undefined} />
      </div>
      <LineChart title={code ? `Scans of the ${nameOf(code).toLowerCase()}` : "Scans over time"} buckets={buckets} series={[{ name: "Scans", slot: 1, values: tally(days, buckets, (row) => row.day, (row) => row.scans) }]} format={whole} />
      <section className="surface-card an-card">
        <header className="an-card__head"><div><h3>Each code</h3><p>In this period</p></div></header>
        <div className="an-table">
          <table>
            <thead><tr><th scope="col">Code</th><th scope="col">Scans</th><th scope="col">People</th><th scope="col">Enquiries</th><th scope="col">Reviews</th><th scope="col">Time in each visit</th></tr></thead>
            <tbody>
              {data.now.codes.map((entry) => (
                <tr key={entry.source}>
                  <th scope="row"><span className="an-code">{nameOf(entry.source)}<small>{CODES[entry.source] ? `${CODES[entry.source].address}. Opens ${CODES[entry.source].leads}, ${CODES[entry.source].use}.` : ""}</small></span></th>
                  <td>{whole(entry.scans)}</td><td>{whole(entry.people)}</td><td>{whole(did(entry, "Enquiry sent"))}</td><td>{whole(did(entry, "Review sent"))}</td>
                  <td>{entry.scans ? duration(entry.seconds / entry.scans) : "None yet"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="an-flow">
        <Bars title="What they did next" note={`After scanning ${which}`} rows={now.scans ? ACTIONS.map(([key, label]) => ({ label, value: did(now, key) })) : []} share={false} none={now.scans ? "No enquiries, reviews or saved dates after a scan yet." : none} />
        <Bars title="Pages they opened" note={`After scanning ${which}`} rows={byPage} none={none} />
        {!code && <Bars title="Scans by code" rows={data.now.codes.map((entry) => ({ label: nameOf(entry.source), value: entry.scans }))} none={none} />}
      </div>
      <p className="an-hint">
        {now.since ? `First scan on ${prettyDay(now.since)}. ` : "Nothing has been scanned yet. "}Scans are anonymous, so no names are shown. Your own phone is left out if it has opened <a href="https://www.hazelscakelounge.co.za/?count=off" target="_blank" rel="noopener">this link</a> once.
      </p>
    </div>
  );
}
