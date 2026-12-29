import assert from "node:assert/strict";
import test from "node:test";
import { sharePayment } from "../lib/invoicePayments.ts";
const a = { id: "a", number: "1", total_cents: 50000, paid_cents: 20000 }, b = { id: "b", number: "2", total_cents: 40000, paid_cents: 0 };
test("everything owed pays every invoice", () => assert.deepEqual(sharePayment([a, b], 70000), [{ id: "a", paid_cents: 50000 }, { id: "b", paid_cents: 40000 }]));
test("a part pays the first invoice first", () => {
  assert.deepEqual(sharePayment([a, b], 10000), [{ id: "a", paid_cents: 30000 }]);
  assert.deepEqual(sharePayment([a, b], 35000), [{ id: "a", paid_cents: 50000 }, { id: "b", paid_cents: 5000 }]);
});
test("nothing, too much or a broken amount is refused", () => { for (const bad of [0, -1, 70001, NaN, 1.5]) assert.equal(sharePayment([a, b], bad), null); });
