import test from "node:test";
import assert from "node:assert/strict";
import { parseTemplate, readTemplates } from "../lib/invoiceTemplates.ts";
import { PRICE_GROUPS } from "../lib/priceGuide.ts";
import { toCents } from "../lib/invoices.ts";

const valid = (changes = {}) => ({ name: " Birthday  set ", items: [{ description: "Cake", quantity: "1", unit_price: "R 850" }], discount: "50", notes: "Thanks", ...changes });

test("a template keeps items, discount and note but never customer details", () => {
  const { value } = parseTemplate(valid({ bill_to_name: "Someone", bill_to_email: "a@b.test", amount_paid: "425" }));
  assert.deepEqual(value, { name: "Birthday set", items: [{ description: "Cake", quantity: 1, unit_price: "850.00" }], discount: "50.00", notes: "Thanks" });
});

test("a price may be left empty, but a wrong one is refused", () => {
  assert.equal(parseTemplate(valid({ items: [{ description: "Cake", quantity: 1, unit_price: "" }] })).value.items[0].unit_price, "");
  const says = (changes, pattern) => assert.match(parseTemplate(valid(changes)).error ?? "accepted", pattern);
  says({ name: " " }, /Give the template a name/);
  says({ name: "x".repeat(61) }, /under 60/);
  says({ items: [] }, /at least one item/);
  says({ items: Array.from({ length: 21 }, () => ({ description: "x", quantity: 1 })) }, /up to 20/);
  says({ items: [{ description: "Cake", quantity: 1, unit_price: "lots" }] }, /leave it empty/);
  says({ items: [{ description: "Cake", quantity: 0 }] }, /whole number/);
  says({ discount: "x" }, /discount/);
  assert.match(parseTemplate(null).error, /name/);
});

test("unreadable saved rows and other settings are ignored; the rest are sorted", () => {
  const list = readTemplates([
    { key: "business", value: {} }, { key: "invoice_template:b", value: valid({ name: "B" }) },
    { key: "invoice_template:bad", value: { name: "" } }, { key: "invoice_template:a", value: valid({ name: "A" }) },
  ]);
  assert.deepEqual(list.map((item) => [item.id, item.name]), [["a", "A"], ["b", "B"]]);
});

test("every price on the price guide is a real amount", () => {
  for (const group of PRICE_GROUPS) for (const entry of group.items) assert.ok(toCents(entry.price) > 0, entry.item);
});
