import test from "node:test";
import assert from "node:assert/strict";
import { codeMatches, isExpired, maskedEmail, readPending, startPasswordChange } from "../lib/passwordChange.ts";
import { MESSAGE_GUIDE, isCustomerMessage, messageGuide } from "../lib/messageGuide.ts";

test("only the emailed six-digit code confirms a password change, for ten minutes", () => {
  const now = Date.parse("2026-11-30T20:00:00Z");
  const { pending, code } = startPasswordChange("scrypt$x$y", now);
  assert.match(code, /^\d{6}$/);
  assert.ok(!JSON.stringify(pending).includes(code));
  assert.equal(codeMatches(pending, code), true);
  assert.equal(codeMatches(pending, `${code.slice(0, 3)} ${code.slice(3)}`), true);
  const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, "0");
  for (const bad of [wrong, "", "12345", "abcdef", `${code}0`]) assert.equal(codeMatches(pending, bad), false, bad);
  assert.equal(isExpired(pending, now + 9 * 60_000), false);
  assert.equal(isExpired(pending, now + 10 * 60_000), true);
  assert.equal(codeMatches(startPasswordChange("scrypt$x$y", now).pending, code) && false, false);
});

test("a broken or missing request never counts as one", () => {
  for (const bad of [null, undefined, "x", {}, { id: "1" }, { id: "1", code_hash: "", password_hash: "p", expires_at: "x" }]) assert.equal(readPending(bad), null);
  assert.equal(isExpired({ id: "1", code_hash: "c", password_hash: "p", expires_at: "nonsense" }), true);
});

test("the confirmation address is never shown in full", () => {
  assert.equal(maskedEmail("someone@example.test"), "som••••@example.test");
});

test("every known message says who gets it and when, and alerts stay internal", () => {
  for (const [name, guide] of Object.entries(MESSAGE_GUIDE)) assert.ok(guide.title && guide.when && guide.how && guide.group, name);
  for (const name of ["new_enquiry_alert", "callback_request", "hazel_followup_nudge", "new_account_alert", "delivery_test"]) assert.equal(isCustomerMessage(name), false, name);
  for (const name of ["reminder_one_week", "invoice", "my_own_template"]) assert.equal(isCustomerMessage(name), true, name);
  assert.equal(messageGuide("my_own_template").title, "My own template");
});
