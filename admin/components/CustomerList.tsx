"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface CustomerRow {
  ref: string; // the address of their page
  name: string;
  search: string; // email and phone, only used to find them
  fact: string;
  owes: string; // "Owes R 400", or empty
  cake: string; // "Cake due 12 January", or empty
}

type Filter = "all" | "owes" | "cake";
const FILTERS: [Filter, string][] = [["all", "All"], ["owes", "Owes money"], ["cake", "Cake coming up"]];

export default function CustomerList({ customers }: { customers: CustomerRow[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return customers.filter((row) => (!needle || `${row.name} ${row.search}`.toLowerCase().includes(needle))
      && (filter === "all" || Boolean(filter === "owes" ? row.owes : row.cake)));
  }, [customers, filter, query]);
  const none = query.trim() ? "Nobody found. Try another name or number."
    : filter === "owes" ? "Nobody owes you money." : filter === "cake" ? "No cakes coming up." : "No customers yet. They appear here when you save their first invoice, or when they sign up on the website.";

  return (
    <div className="cust">
      <label className="customer-search">
        <span className="sr-only">Search customers</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or number" />
      </label>
      <div className="inv-tabs" role="group" aria-label="Show">
        {FILTERS.map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}
      </div>
      {visible.length === 0 ? <p className="inv-hint" role="status">{none}</p> : (
        <ul className="cust-list surface-card">
          {visible.map((row) => (
            <li key={row.ref}>
              <Link href={`/customers/${row.ref}`}>
                <strong>{row.name}</strong>
                <span className={row.owes && filter !== "cake" ? "is-owing" : ""}>{filter === "cake" ? row.cake : row.owes || row.cake || row.fact}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
