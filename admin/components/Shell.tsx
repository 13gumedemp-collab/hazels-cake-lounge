"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NAV } from "@/lib/nav";
import Icon from "./Icon";
import NotificationBell from "./NotificationBell";

// What Hazel uses most comes first; everything else waits under More.
const pick = (hrefs: string[]) => hrefs.flatMap((href) => NAV.filter((item) => item.href === href));
const MAIN = pick(["/invoices", "/expenses"]);
const EVERYDAY = pick(["/", "/orders", "/customers", "/reminders"]);
const MORE = pick(["/messages", "/occasions", "/community", "/analytics", "/pricing", "/settings"]);
const PHONE = pick(["/invoices", "/expenses", "/orders", "/customers"]);

export default function Shell({ counts, children }: { counts: Record<string, number>; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  // The sidebar is a slim strip that opens over the page while the mouse is on it (or
  // the keyboard is in it). The button in the top bar keeps it open.
  const [collapsed, setCollapsed] = useState(true);
  const [over, setOver] = useState(false);
  const wait = useRef<number | undefined>(undefined);
  const peek = (open: boolean) => { window.clearTimeout(wait.current); wait.current = window.setTimeout(() => setOver(open), open ? 90 : 180); };
  const slim = collapsed && !over;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  // Read the stored width once, before enabling transitions, so the sidebar
  // never animates on first paint or on page navigation.
  useEffect(() => {
    setCollapsed(localStorage.getItem("hcl_sidebar_open") !== "1");
    const id = requestAnimationFrame(() => setReady(true));
    return () => { cancelAnimationFrame(id); window.clearTimeout(wait.current); };
  }, []);
  useEffect(() => {
    if (ready) localStorage.setItem("hcl_sidebar_open", collapsed ? "0" : "1");
  }, [collapsed, ready]);
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // Transitions only fire for deliberate user toggles, never on mount/nav.
  const widthTx = ready ? "transition-[width] duration-300 ease-cinematic" : "";
  const padTx = ready ? "transition-[padding] duration-300 ease-cinematic" : "";

  const active = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  const badge = (key: string | null) => (key && counts[key] ? counts[key] : 0);
  const currentPage = NAV.find((item) => active(item.href))?.label || "Home";
  const inMore = MORE.some((item) => active(item.href));
  const moreBadge = MORE.some((item) => badge(item.badge) > 0);
  // The page you are on is never hidden: More opens when you are on one of its pages.
  useEffect(() => { if (inMore) setMoreOpen(true); }, [inMore]);

  async function logout() {
    await fetch("/api/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  const SidebarInner = (
    <>
      <div className={`px-5 py-6 ${slim ? "lg:px-0 lg:justify-center" : ""}`}>
      <div className={`sidebar-wordmark ${slim ? "sidebar-wordmark--compact" : ""}`}>
        {/* Closed, the rail shows the round logo, the brand's one mark. */}
        {slim ? <img className="sidebar-wordmark__logo" src="/icon-192.png" alt="Hazel's Cake Lounge" width={38} height={38} /> : <><strong>Hazel&apos;s</strong><em>Cake Lounge</em></>}
        </div>
      </div>

      <nav className="flex-1 px-3 overflow-y-auto">
        {[MAIN, EVERYDAY].map((items, index) => (
          <div key={index} className={index ? "sidebar-split space-y-1" : "space-y-1"}>
              {items.map((item) => {
                const on = active(item.href);
                const n = badge(item.badge);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={slim ? item.label : undefined}
                    className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors duration-200 ${
                      on ? "bg-gold/10 text-gold" : "text-creamSoft hover:text-cream hover:bg-white/[0.04]"
                    } ${slim ? "lg:justify-center" : ""} ${index === 0 ? "sidebar-main" : ""}`}
                  >
                    <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-r bg-gold transition-[height,opacity] duration-300 ease-cinematic ${on ? "h-6 opacity-100" : "h-0 opacity-0"}`} />
                    <Icon name={item.icon} className="w-5 h-5 shrink-0" />
                    <span className={`flex-1 whitespace-nowrap transition-all duration-300 ${slim ? "lg:opacity-0 lg:w-0 lg:overflow-hidden" : "opacity-100"}`}>{item.label}</span>
                    {n > 0 && (
                      <span className={`min-w-[20px] h-5 px-1.5 rounded-full bg-gold/20 text-gold text-[11px] grid place-items-center ${slim ? "lg:absolute lg:top-1 lg:right-1 lg:min-w-0 lg:w-2 lg:h-2 lg:p-0" : ""}`}>
                        <span className={slim ? "lg:hidden" : ""}>{n}</span>
                      </span>
                    )}
                  </Link>
                );
              })}
          </div>
        ))}
        <div className="sidebar-split">
          <button
            type="button"
            onClick={() => setMoreOpen((open) => !open)}
            aria-expanded={moreOpen}
            title={slim ? "More" : undefined}
            className={`group relative w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-creamSoft hover:text-cream hover:bg-white/[0.04] transition-colors duration-200 ${slim ? "lg:justify-center" : ""}`}
          >
            <Icon name="more" className="w-5 h-5 shrink-0" />
            <span className={`flex-1 text-left whitespace-nowrap transition-all duration-300 ${slim ? "lg:opacity-0 lg:w-0 lg:overflow-hidden" : "opacity-100"}`}>More</span>
            <span aria-hidden="true" className={`sidebar-chevron ${moreOpen ? "is-open" : ""} ${slim ? "lg:hidden" : ""}`} />
            {moreBadge && !moreOpen && <span className="absolute top-2 left-7 w-2 h-2 rounded-full bg-gold" aria-label="Something new under More" />}
          </button>
          {moreOpen && (
            <div className="space-y-1 mt-1">
              {MORE.map((item) => {
                const on = active(item.href);
                const n = badge(item.badge);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={slim ? item.label : undefined}
                    className={`group relative flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors duration-200 ${
                      on ? "bg-gold/10 text-gold" : "text-creamSoft hover:text-cream hover:bg-white/[0.04]"
                    } ${slim ? "lg:justify-center" : ""}`}
                  >
                    <span className={`absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-r bg-gold transition-[height,opacity] duration-300 ease-cinematic ${on ? "h-6 opacity-100" : "h-0 opacity-0"}`} />
                    <Icon name={item.icon} className="w-5 h-5 shrink-0" />
                    <span className={`flex-1 whitespace-nowrap transition-all duration-300 ${slim ? "lg:opacity-0 lg:w-0 lg:overflow-hidden" : "opacity-100"}`}>{item.label}</span>
                    {n > 0 && (
                      <span className={`min-w-[20px] h-5 px-1.5 rounded-full bg-gold/20 text-gold text-[11px] grid place-items-center ${slim ? "lg:absolute lg:top-1 lg:right-1 lg:min-w-0 lg:w-2 lg:h-2 lg:p-0" : ""}`}>
                        <span className={slim ? "lg:hidden" : ""}>{n}</span>
                      </span>
                    )}
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      <button
        onClick={logout}
        title={slim ? "Log out" : undefined}
        className={`m-3 flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-muted hover:text-cream hover:bg-white/[0.04] transition ${slim ? "lg:justify-center" : ""}`}
      >
        <Icon name="logout" className="w-5 h-5 shrink-0" />
        <span className={`whitespace-nowrap transition-all duration-300 ${slim ? "lg:opacity-0 lg:w-0 lg:overflow-hidden" : ""}`}>Log out</span>
      </button>
    </>
  );

  return (
    <div className={`admin-app min-h-screen ${padTx} ${collapsed ? "lg:pl-[88px]" : "lg:pl-[280px]"}`}>
      {/* Desktop sidebar */}
      <aside
        onPointerEnter={(event) => { if (event.pointerType === "mouse") peek(true); }}
        onPointerLeave={() => peek(false)}
        onFocus={(event) => { if (event.target.matches(":focus-visible")) peek(true); }}
        onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget) && !event.currentTarget.matches(":hover")) peek(false); }}
        className={`admin-sidebar hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col overflow-hidden ${widthTx} ${slim ? "w-[88px]" : "w-[280px]"}`}>
        {SidebarInner}
      </aside>

      {/* Mobile drawer */}
      <div className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-300 ${mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}>
        <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
        <aside className={`admin-sidebar absolute inset-y-0 left-0 w-[min(88vw,320px)] flex flex-col transition-transform duration-300 ease-cinematic ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
          {SidebarInner}
        </aside>
      </div>

      {/* Top bar */}
      <header className="admin-topbar sticky top-0 z-30 flex items-center justify-between px-4 lg:px-8 h-[68px] lg:h-[76px] backdrop-blur">
        <div className="flex items-center gap-3">
          <button onClick={() => setMobileOpen(true)} className="lg:hidden min-w-11 min-h-11 grid place-items-center -ml-2 text-gold" aria-label="Open menu">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
          </button>
          <button onClick={() => setCollapsed((c) => !c)} className="hidden lg:grid place-items-center p-2 -ml-2 text-gold hover:text-goldBright transition" aria-label={collapsed ? "Keep the menu open" : "Let the menu close"} aria-pressed={!collapsed}>
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></svg>
          </button>
          <div className="hidden md:block border-l border-white/10 pl-3">
            <p className="text-[10px] uppercase tracking-[0.22em] text-muted">Workspace</p>
            <p className="text-sm font-medium text-cream">{currentPage}</p>
          </div>
        </div>
        <NotificationBell />
      </header>

      <main className="admin-main px-4 sm:px-5 lg:px-8 py-5 sm:py-6 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-10">{children}</main>

      {/* Mobile bottom nav */}
      <nav className="admin-bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 backdrop-blur">
        {PHONE.map((item) => (
          <Link key={item.href} href={item.href}
            className={`relative flex flex-col items-center gap-0.5 min-w-0 py-2.5 text-[10px] sm:text-[11px] ${active(item.href) ? "text-gold" : "text-muted"}`}>
            <Icon name={item.icon} className="w-5 h-5" />
            <span className="max-w-full px-1">{item.label}</span>
            {badge(item.badge) > 0 && <span className="absolute top-1 right-1/4 w-1.5 h-1.5 rounded-full bg-gold" />}
          </Link>
        ))}
        <button type="button" onClick={() => setMobileOpen(true)} aria-label="More pages"
          className={`relative flex flex-col items-center gap-0.5 min-w-0 py-2.5 text-[10px] sm:text-[11px] ${!PHONE.some((item) => active(item.href)) ? "text-gold" : "text-muted"}`}>
          <Icon name="more" className="w-5 h-5" />
          <span className="max-w-full px-1">More</span>
          {moreBadge && <span className="absolute top-1 right-1/4 w-1.5 h-1.5 rounded-full bg-gold" />}
        </button>
      </nav>
    </div>
  );
}
