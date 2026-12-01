import test from "node:test";
import assert from "node:assert/strict";
import { cleanMoney, formatRand, invoiceNumber, invoiceTotals, parseInvoice, toCents } from "../lib/invoices.ts";

const valid = (changes = {}) => ({
  bill_to_name: "Fixture Customer", bill_to_email: "fixture@example.test", issue_date: "2026-11-30", due_date: "2026-12-07",
  items: [{ description: "Birthday cake", quantity: 1, unit_price: "850" }], ...changes,
});

test("amounts are read exactly and mistakes are refused, never turned into zero", () => {
  assert.equal(toCents("850"), 85000);
  assert.equal(toCents("850.5"), 85050);
  assert.equal(toCents("850,50"), 85050);
  assert.equal(toCents("R 1 250.00"), 125000);
  for (const bad of ["", "abc", "-5", "1.234", "1,250.00", "1e3", null, undefined, {}, NaN, "2000000"]) assert.equal(toCents(bad), null, String(bad));
});

test("letters and stray marks can never get into an amount", () => {
  for (const [typed, kept] of [["abc", ""], ["R850", "850"], ["8a5b0", "850"], ["850,5", "850.5"], ["850.999", "850.99"], ["R 1,250.00", "1250.00"], ["1 250", "1250"], ["-50", "50"], [".5", "0.5"], ["007", "7"], ["1.2.3", "1.23"], ["1e5", "15"]]) {
    assert.equal(cleanMoney(typed), kept, typed);
    assert.ok(kept === "" || toCents(kept) !== null, kept);
  }
});

test("money has no floating-point drift", () => {
  const items = [{ description: "a", quantity: 3, unit_price_cents: toCents("0.10") }, { description: "b", quantity: 1, unit_price_cents: toCents("0.20") }];
  assert.equal(invoiceTotals({ items, discount_cents: 0, amount_paid_cents: 0 }).total_cents, 50);
  assert.equal(formatRand(123456789), "R 1 234 567.89");
  assert.equal(formatRand(5), "R 0.05");
  assert.equal(formatRand(-42500), "-R 425.00");
});

test("discount, VAT and part payment are applied in order", () => {
  const items = [{ description: "Cake", quantity: 2, unit_price_cents: 50000 }];
  assert.deepEqual(invoiceTotals({ items, discount_cents: 10000, amount_paid_cents: 45000 }, 15), {
    subtotal_cents: 100000, discount_cents: 10000, vat_cents: 13500, total_cents: 103500, amount_paid_cents: 45000, balance_cents: 58500,
  });
  assert.equal(invoiceTotals({ items, discount_cents: 0, amount_paid_cents: 0 }).vat_cents, 0);
});

test("a valid invoice is accepted, with or without an order", () => {
  const result = parseInvoice(valid({ amount_paid: "425" }));
  assert.equal("error" in result, false);
  assert.equal(result.totals.balance_cents, 42500);
  assert.equal(result.value.order_id, null);
  assert.equal("error" in parseInvoice(valid({ order_id: "208eba72-f508-4019-a6ff-61df1bd7d44b" })), false);
});

test("problems are explained in plain words", () => {
  const says = (changes, pattern) => assert.match(parseInvoice(valid(changes)).error ?? "accepted", pattern);
  says({ bill_to_name: " " }, /who the invoice is for/);
  says({ bill_to_email: "nope" }, /email address/);
  says({ issue_date: "2026-02-30" }, /invoice date/);
  says({ due_date: "2026-11-01" }, /before the invoice date/);
  says({ items: [] }, /at least one item/);
  says({ items: Array.from({ length: 21 }, () => ({ description: "x", quantity: 1, unit_price: "1" })) }, /up to 20 items/);
  says({ items: [{ description: "", quantity: 1, unit_price: "1" }] }, /Item 1: describe/);
  says({ items: [{ description: "Cake", quantity: 1.5, unit_price: "1" }] }, /whole number/);
  says({ items: [{ description: "Cake", quantity: 1, unit_price: "abc" }] }, /for example 850/);
  says({ items: [{ description: "Cake", quantity: 1, unit_price: "0" }] }, /more than R 0.00/);
  says({ discount: "900" }, /discount cannot be more/);
  says({ amount_paid: "900" }, /paid cannot be more/);
  says({ order_id: "not-an-id" }, /order could not be found/);
  assert.match(parseInvoice(null).error, /who the invoice is for/);
});

test("invoice numbers are readable and keep counting past 9999", () => {
  assert.equal(invoiceNumber(1), "INV-0001");
  assert.equal(invoiceNumber(12345), "INV-12345");
});
