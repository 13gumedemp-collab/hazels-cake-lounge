import Link from "next/link";
import CallsPage from "../calls/page";
import WhatsAppPage from "../whatsapp/page";
import EmailReminders from "./EmailReminders";

export const dynamic = "force-dynamic";

// One place for every reminder: WhatsApp messages to send, email reminders and
// phone calls. Each tab shows the page that used to have its own menu item.
const TABS = [
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "calls", label: "Calls" },
] as const;

export default async function RemindersPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams;
  const shown = TABS.find((entry) => entry.value === tab)?.value ?? "whatsapp";
  return (
    <div className="admin-page max-w-6xl mx-auto rem">
      <div className="page-heading"><h1>Reminders</h1></div>
      <nav className="inv-tabs rem-tabs" aria-label="Reminders">
        {TABS.map((entry) => (
          <Link key={entry.value} href={entry.value === "whatsapp" ? "/reminders" : `/reminders?tab=${entry.value}`} aria-current={shown === entry.value ? "page" : undefined}>{entry.label}</Link>
        ))}
      </nav>
      <div className="rem-body">
        {shown === "whatsapp" && <WhatsAppPage />}
        {shown === "email" && <EmailReminders />}
        {shown === "calls" && <CallsPage />}
      </div>
    </div>
  );
}
