export type BadgeKey = "occasions" | "orders" | "whatsapp" | null;

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  badge: BadgeKey;
}

export const NAV: NavItem[] = [
  { href: "/", label: "Overview", icon: "home", badge: null },
  { href: "/occasions", label: "Occasions", icon: "calendar", badge: "occasions" },
  { href: "/orders", label: "Orders", icon: "kanban", badge: "orders" },
  { href: "/invoices", label: "Invoices", icon: "invoice", badge: null },
  { href: "/customers", label: "Customers", icon: "people", badge: null },
  { href: "/community", label: "Community", icon: "star", badge: null },
  { href: "/whatsapp", label: "WhatsApp", icon: "whatsapp", badge: "whatsapp" },
  { href: "/calls", label: "Phone calls", icon: "phone", badge: null },
  { href: "/messages", label: "Messages", icon: "mail", badge: null },
  { href: "/reminders", label: "Reminders", icon: "bell", badge: null },
  { href: "/analytics", label: "Analytics", icon: "chart", badge: null },
  { href: "/expenses", label: "Expenses", icon: "wallet", badge: null },
  { href: "/pricing", label: "Price Guide", icon: "tag", badge: null },
  { href: "/settings", label: "Settings", icon: "gear", badge: null },
];
