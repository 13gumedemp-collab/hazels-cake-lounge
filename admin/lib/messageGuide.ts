// What each message is for, who receives it and when, in plain words. Taken from
// the code that sends them, so keep the two together when that code changes.
export interface MessageGuide {
  title: string;
  audience: "customer" | "hazel";
  group: string;
  when: string;
  how: string;
}

const REMINDERS = "Reminders to customers";
const ORDERS = "Order and account emails to customers";
const ALERTS = "Alerts to Hazel";
const CHECKED = "Checked every morning at 08:00 and sent once per celebration. Stops if reminder emails are paused above, or the customer opted out.";

export const MESSAGE_GUIDE: Record<string, MessageGuide> = {
  reminder_one_month: { title: "Reminder: one month before", audience: "customer", group: REMINDERS, when: "30 days before a date the customer saved.", how: CHECKED },
  reminder_two_weeks: { title: "Reminder: two weeks before", audience: "customer", group: REMINDERS, when: "14 days before a date the customer saved.", how: CHECKED },
  reminder_one_week: { title: "Reminder: one week before", audience: "customer", group: REMINDERS, when: "7 days before a date the customer saved.", how: CHECKED },
  birthday_surprise: { title: "Birthday wish", audience: "customer", group: REMINDERS, when: "On the customer's own birthday.", how: "Checked every morning at 08:00 and sent once a year. Only customers who shared their birthday get it, and it stops if reminder emails are paused or they opted out." },
  post_celebration: { title: "After the celebration", audience: "customer", group: REMINDERS, when: "2 days after the celebration, or 2 days after their order is Completed.", how: CHECKED },
  circle_followup: { title: "Follow-up after a first order", audience: "customer", group: REMINDERS, when: "30 days after a customer's first completed order.", how: "Sent once, and never again to the same customer. Stops if reminder emails are paused or they opted out." },
  yearly_summary: { title: "New year summary of saved dates", audience: "customer", group: REMINDERS, when: "On 1 January, to customers who saved yearly dates.", how: "Sent once a year. Stops if reminder emails are paused or they opted out." },
  enquiry_acknowledgement: { title: "Thank you for your enquiry", audience: "customer", group: ORDERS, when: "As soon as a customer sends an enquiry on the website.", how: "Sent automatically, once for each enquiry." },
  circle_member_added: { title: "Your date is saved", audience: "customer", group: ORDERS, when: "As soon as a customer saves a date in their Occasion Book.", how: "Sent automatically." },
  invoice: { title: "Order confirmed, with invoice", audience: "customer", group: ORDERS, when: "When staff move an order to Confirmed.", how: "Sent automatically with a PDF attached. It is separate from the Invoices page, which never emails anyone." },
  memory_card_delivery: { title: "Memory card", audience: "customer", group: ORDERS, when: "When staff move an order to Completed.", how: "Sent automatically with the memory card." },
  new_enquiry_alert: { title: "New enquiry", audience: "hazel", group: ALERTS, when: "As soon as an enquiry arrives.", how: "Sent automatically to Hazel's inbox. Customers never see it." },
  callback_request: { title: "Call or WhatsApp request", audience: "hazel", group: ALERTS, when: "As soon as someone asks to be called or messaged.", how: "Sent automatically to Hazel's inbox. Customers never see it." },
  hazel_followup_nudge: { title: "Enquiry still waiting", audience: "hazel", group: ALERTS, when: "When an enquiry has waited more than 24 hours.", how: "Checked every hour and sent once for each enquiry. Customers never see it." },
  new_account_alert: { title: "New customer account", audience: "hazel", group: ALERTS, when: "When someone creates an account on the website.", how: "Sent automatically to Hazel's inbox. Customers never see it." },
  delivery_test: { title: "Test email", audience: "hazel", group: ALERTS, when: "When someone presses Send test email on this page.", how: "Only goes to Hazel's inbox." },
};

export function messageGuide(name: string): MessageGuide {
  return MESSAGE_GUIDE[name] ?? {
    title: name.replaceAll("_", " ").replace(/^./, (letter) => letter.toUpperCase()), audience: "customer", group: "Other",
    when: "Not sent automatically.", how: "Staff can choose it when writing an email in Messages.",
  };
}

// The order of the guide above, so each group is listed once and together.
const ORDER = Object.keys(MESSAGE_GUIDE);
export function byGuide(a: { id: string }, b: { id: string }) {
  const place = (name: string) => (ORDER.includes(name) ? ORDER.indexOf(name) : ORDER.length);
  return place(a.id) - place(b.id) || a.id.localeCompare(b.id);
}

// Alerts meant for Hazel must not be offered when writing to a customer.
export function isCustomerMessage(name: string): boolean {
  return messageGuide(name).audience === "customer";
}
