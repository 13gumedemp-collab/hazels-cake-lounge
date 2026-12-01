"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PhotoViewer from "@/components/PhotoViewer";

export interface OrderCard {
  id: string;
  status: string;
  payment_status: string;
  total_amount_zar: number | null;
  amount_paid_zar: number | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string | null;
  celebration: string;
  occasion_date: string | null;
  days_until: number | null;
  cake_description: string | null;
  number_of_people: string | null;
  colours_and_themes: string | null;
  photos: string[];
  created_at: string;
}

const STAGES: { key: string; label: string }[] = [
  { key: "enquiry", label: "New enquiries" },
  { key: "quoted", label: "Quoted" },
  { key: "deposit_paid", label: "Confirmed" },
  { key: "baking", label: "Baking" },
  { key: "ready", label: "Ready" },
  { key: "completed", label: "Completed" },
];
function countdown(days: number | null) {
  if (days == null) return null;
  if (days < 0) return { text: `${Math.abs(days)}d overdue`, tone: "text-rose" };
  if (days === 0) return { text: "Today", tone: "text-goldBright" };
  if (days === 1) return { text: "Tomorrow", tone: "text-goldBright" };
  return { text: `in ${days} days`, tone: days <= 7 ? "text-goldBright" : "text-creamSoft" };
}

export default function OrderBoard({ orders }: { orders: OrderCard[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [optimistic, setOptimistic] = useState<Record<string, string>>({});
  const [payFor, setPayFor] = useState<{ id: string; status: string } | null>(null);
  const [payTotal, setPayTotal] = useState("");
  const [payPaid, setPayPaid] = useState("");
  const [notice, setNotice] = useState<Record<string, string>>({});
  const [viewer, setViewer] = useState<{ photos: string[]; index: number } | null>(null);

  const statusOf = (o: OrderCard) => optimistic[o.id] || o.status || "enquiry";

  async function move(id: string, new_status: string) {
    setMenuFor(null);
    const current = orders.find((o) => o.id === id);
    if (current && statusOf(current) === new_status) return;
    setOptimistic((m) => ({ ...m, [id]: new_status }));
    setBusy(id);
    try {
      const r = await fetch("/api/orders/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: id, new_status }),
      });
      if (r.ok) { setNotice((m) => ({ ...m, [id]: "" })); router.refresh(); }
      else {
        const result = await r.json().catch(() => ({}));
        setOptimistic((m) => { const n = { ...m }; delete n[id]; return n; });
        setNotice((m) => ({ ...m, [id]: result.error || "That stage change was not saved. Please try again." }));
      }
    } catch {
      setOptimistic((m) => { const n = { ...m }; delete n[id]; return n; });
      setNotice((m) => ({ ...m, [id]: "That stage change was not saved. Check your connection and try again." }));
    } finally {
      setBusy(null);
    }
  }

  function openPayment(o: OrderCard, payment_status: string) {
    setPayFor({ id: o.id, status: payment_status });
    setPayTotal(o.total_amount_zar != null ? String(o.total_amount_zar) : "");
    setPayPaid(o.amount_paid_zar != null ? String(o.amount_paid_zar) : "");
    setNotice((m) => ({ ...m, [o.id]: "" }));
  }

  async function savePayment() {
    if (!payFor) return;
    const { id, status } = payFor;
    setBusy(id);
    try {
      const r = await fetch("/api/orders/payment", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: id, payment_status: status, total_amount_zar: payTotal.trim() || null, amount_paid_zar: payPaid.trim() || null }),
      });
      if (r.ok) {
        setPayFor(null);
        setNotice((m) => ({ ...m, [id]: "Payment saved." }));
        router.refresh();
      } else {
        const result = await r.json().catch(() => ({}));
        setNotice((m) => ({ ...m, [id]: result.error || "The payment update could not be saved." }));
      }
    } catch {
      setNotice((m) => ({ ...m, [id]: "The payment update could not be saved. Check your connection and try again." }));
    } finally { setBusy(null); }
  }

  const byStage = (k: string) => orders.filter((o) => statusOf(o) === k);

  return (
    <div className="order-board flex gap-4 overflow-x-auto pb-4 -mx-1 px-1">
      {STAGES.map((stage) => {
        const cards = byStage(stage.key);
        const isOver = overStage === stage.key;
        return (
          <div
            key={stage.key}
            className="shrink-0 w-[300px]"
            onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverStage(stage.key); } }}
            onDragLeave={() => setOverStage((s) => (s === stage.key ? null : s))}
            onDrop={(e) => {
              e.preventDefault();
              if (dragId) move(dragId, stage.key);
              setDragId(null); setOverStage(null);
            }}
          >
            <div className="flex items-center justify-between mb-3 px-1">
              <h2 className="font-serif text-cream text-lg">{stage.label}</h2>
              <span className="text-xs text-muted bg-ink3 rounded-full px-2 py-0.5">{cards.length}</span>
            </div>
            <div className={`space-y-3 min-h-[120px] rounded-2xl transition-colors duration-200 ${isOver ? "ring-1 ring-gold/60 bg-gold/[0.04]" : ""}`}>
              {cards.length === 0 && (
                <div className={`rounded-xl border border-dashed p-4 text-center text-xs transition-colors ${isOver ? "border-gold/60 text-gold" : "border-line/60 text-muted"}`}>
                  {isOver ? "Drop to move here" : "Nothing here yet."}
                </div>
              )}
              {cards.map((o) => {
                const cd = countdown(o.days_until);
                const isOpen = open === o.id;
                const dragging = dragId === o.id;
                return (
                  <article
                    key={o.id}
                    draggable
                    onDragStart={(e) => { setDragId(o.id); e.dataTransfer.effectAllowed = "move"; }}
                    onDragEnd={() => { setDragId(null); setOverStage(null); }}
                    className={`group rounded-xl border bg-ink2 overflow-visible transition-all duration-300 ease-cinematic cursor-grab active:cursor-grabbing ${
                      dragging ? "opacity-40 border-gold" : "border-line hover:border-gold/60"
                    } ${busy === o.id ? "animate-pulse" : ""}`}
                  >
                    <button onClick={() => setOpen(isOpen ? null : o.id)} className="w-full text-left p-4">
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-serif text-cream leading-tight">{o.customer_name}</p>
                        {cd && <span className={`text-[11px] whitespace-nowrap ${cd.tone}`}>{cd.text}</span>}
                      </div>
                      <p className="text-sm text-gold mt-1">{o.celebration}</p>
                      <p className="text-[11px] text-creamSoft mt-1">Payment: {o.payment_status.replaceAll("_", " ")}</p>
                      {o.occasion_date && <p className="text-[11px] text-muted mt-1">{o.occasion_date}</p>}
                      {o.photos.length > 0 && (
                        <div className="flex gap-1.5 mt-3">
                          {o.photos.slice(0, 4).map((p, i) => (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img key={i} src={p} alt="" className="w-10 h-10 rounded object-cover border border-line" />
                          ))}
                        </div>
                      )}
                    </button>

                    <div className="grid transition-all duration-500 ease-cinematic" style={{ gridTemplateRows: isOpen ? "1fr" : "0fr" }}>
                      <div className="overflow-hidden">
                        <div className="px-4 pb-4 space-y-2 text-sm border-t border-line/50 pt-3">
                          <a href={`mailto:${o.customer_email}`} className="block text-creamSoft hover:text-gold break-all">{o.customer_email}</a>
                          {o.customer_phone && (
                            <a href={`https://wa.me/${o.customer_phone.replace(/[^\d]/g, "")}`} target="_blank" rel="noreferrer" className="block text-creamSoft hover:text-gold">{o.customer_phone}</a>
                          )}
                          {o.number_of_people && <p className="text-creamSoft"><span className="text-muted">Serves:</span> {o.number_of_people}</p>}
                          {o.cake_description && <p className="text-creamSoft whitespace-pre-line"><span className="text-muted">Notes:</span> {o.cake_description}</p>}
                          {o.colours_and_themes && <p className="text-creamSoft"><span className="text-muted">Theme:</span> {o.colours_and_themes}</p>}
                          {(o.total_amount_zar != null || o.amount_paid_zar != null) && <p className="text-creamSoft"><span className="text-muted">Payment:</span> R {Number(o.amount_paid_zar || 0).toFixed(2)} paid{o.total_amount_zar != null ? ` of R ${Number(o.total_amount_zar).toFixed(2)}` : ""}</p>}
                          {o.photos.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {o.photos.map((p, i) => (
                                // eslint-disable-next-line @next/next/no-img-element
                                <button key={i} type="button" aria-label={`View photo ${i + 1} of ${o.photos.length}`} onClick={() => setViewer({ photos: o.photos, index: i })} className="p-0 border-0 bg-transparent cursor-zoom-in"><img src={p} alt="" className="w-16 h-16 rounded object-cover border border-line hover:border-gold" /></button>
                              ))}
                            </div>
                          )}

                          {isOpen && <Link href={`/invoices?order=${o.id}`} className="inline-flex min-h-11 items-center rounded-full border border-gold px-4 text-sm text-gold">Create invoice</Link>}

                          {/* Cinematic stage selector (chips) */}
                          {isOpen && (
                            <div className="pt-2">
                              <label className="text-[11px] text-muted block mb-2">Payment status</label>
                              <div className="flex flex-wrap gap-1.5 mb-3">
                                {[['unpaid','Unpaid'],['deposit_paid','Deposit paid'],['paid_in_full','Paid in full']].map(([key,label]) => <button key={key} onClick={() => openPayment(o,key)} className={`px-2.5 py-1.5 rounded-full text-[11px] border ${o.payment_status === key ? "bg-gold text-ink border-gold" : "border-line text-creamSoft"}`}>{label}</button>)}
                              </div>
                              {payFor?.id === o.id && (
                                <div role="group" aria-label="Update payment" className="mb-3 space-y-2 rounded-lg border border-line p-3">
                                  <p className="text-xs text-creamSoft">Mark as {({ unpaid: "Unpaid", deposit_paid: "Deposit paid", paid_in_full: "Paid in full" } as Record<string, string>)[payFor.status]}. Amounts are in rand; leave a box empty to keep it as it is.</p>
                                  <label className="block text-[11px] text-muted">Order total (R)
                                    <input inputMode="decimal" value={payTotal} onChange={(e) => setPayTotal(e.target.value)} className="mt-1 w-full rounded border border-line bg-transparent px-2 py-1.5 text-sm text-cream" />
                                  </label>
                                  <label className="block text-[11px] text-muted">Amount paid so far (R)
                                    <input inputMode="decimal" value={payPaid} onChange={(e) => setPayPaid(e.target.value)} className="mt-1 w-full rounded border border-line bg-transparent px-2 py-1.5 text-sm text-cream" />
                                  </label>
                                  <div className="flex gap-2">
                                    <button type="button" disabled={busy === o.id} onClick={savePayment} className="px-3 py-1.5 rounded-full text-[11px] bg-gold text-ink border border-gold">Save payment</button>
                                    <button type="button" onClick={() => setPayFor(null)} className="px-3 py-1.5 rounded-full text-[11px] border border-line text-creamSoft">Cancel</button>
                                  </div>
                                </div>
                              )}
                              {notice[o.id] && <p role="status" className="mb-3 text-xs text-creamSoft">{notice[o.id]}</p>}
                              <label className="text-[11px] text-muted block mb-2">Move to, or drag the card</label>
                              <div className="flex flex-wrap gap-1.5">
                                {STAGES.map((s, i) => {
                                  const on = statusOf(o) === s.key;
                                  return (
                                    <button
                                      key={s.key}
                                      disabled={busy === o.id}
                                      onClick={() => move(o.id, s.key)}
                                      style={{ animationDelay: `${i * 40}ms` }}
                                      className={`omenu__item inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] border transition-colors duration-200 ${
                                        on ? "bg-gold text-ink border-gold" : "border-line text-creamSoft hover:border-gold/60 hover:text-cream"
                                      }`}
                                    >
                                      <span className={`w-1.5 h-1.5 rounded-full ${on ? "bg-ink" : "bg-creamSoft/40"}`} />
                                      {s.label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        );
      })}
      <PhotoViewer photos={viewer?.photos ?? []} index={viewer ? viewer.index : null} onIndex={(index) => setViewer((v) => (v ? { ...v, index } : v))} onClose={() => setViewer(null)} label="Order photo" />
    </div>
  );
}
