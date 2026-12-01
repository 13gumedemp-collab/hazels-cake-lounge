import test from "node:test";
import assert from "node:assert/strict";
import { BANKS, NO_BANK, bankLines, parseBank } from "../lib/banks.ts";
import { parseCustomer, readCustomers, sameCustomer } from "../lib/invoiceCustomers.ts";

const bank = (changes = {}) => ({ bank: "Standard Bank", account_holder: "Fixture Holder", account_number: "000 000 000", branch_code: "051001", account_type: "Savings", ...changes });

test("bank details are tidied, checked and written in a fixed order", () => {
  const { value } = parseBank(bank());
  assert.equal(value.account_number, "000000000");
  assert.equal(bankLines(value), "Standard Bank\nAccount holder: Fixture Holder\nAccount number: 000000000\nBranch code: 051001\nAccount type: Savings");
  const says = (changes, field) => assert.equal(parseBank(bank(changes)).field, field);
  says({ bank: "" }, "bank");
  says({ account_holder: "" }, "account_holder");
  says({ account_number: "12ab" }, "account_number");
  says({ branch_code: "123" }, "branch_code");
  says({ account_type: "Gold" }, "account_type");
  assert.deepEqual(parseBank({ bank: "", account_holder: "", account_number: "", branch_code: "051001" }).value, NO_BANK);
  assert.equal(bankLines(NO_BANK), "");
});

test("every bank has one six-digit branch code, and no bank is listed twice", () => {
  for (const entry of BANKS) assert.match(entry.branch_code, /^\d{6}$/, entry.name);
  assert.equal(new Set(BANKS.map((entry) => entry.name)).size, BANKS.length);
  assert.equal(new Set(BANKS.map((entry) => entry.branch_code)).size, BANKS.length);
});

test("saved customers are checked, and the same person is not saved twice", () => {
  assert.deepEqual(parseCustomer({ name: " Fixture  Person ", phone: "000", email: "A@Example.test", own_birthday: "x" }).value, { name: "Fixture Person", phone: "000", email: "a@example.test" });
  assert.equal(parseCustomer({ name: "" }).field, "bill_to_name");
  assert.equal(parseCustomer({ name: "x", email: "nope" }).field, "bill_to_email");
  assert.ok(sameCustomer({ name: "A", phone: "", email: "a@b.test" }, { name: "Other", phone: "", email: "a@b.test" }));
  assert.ok(sameCustomer({ name: "Ann", phone: "082 123 4567", email: "" }, { name: "ann", phone: "+27821234567", email: "" }));
  assert.ok(!sameCustomer({ name: "Ann", phone: "0821234567", email: "" }, { name: "Ann", phone: "0829999999", email: "" }));
  assert.deepEqual(readCustomers([{ key: "invoice_customer:1", value: { name: "B" } }, { key: "invoice_template:1", value: { name: "T" } }, { key: "invoice", value: {} }]).map((entry) => entry.id), ["1"]);
});
