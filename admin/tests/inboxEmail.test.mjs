import { test } from "node:test";
import assert from "node:assert/strict";
import { groupInboxThreads, inboxQueue, replySubject, reviewedEmail } from "../lib/inboxEmail.ts";

const thread = (id, customer_id, contact_email) => ({ id, customer_id, contact_email });

test("one customer history includes distinct original threads and case-normalized unique contacts", () => {
  const threads = [
    thread("invoice", "chirag", "current@example.test"),
    thread("order", "chirag", "historical@example.test"),
    thread("imported", null, " CURRENT@example.test "),
    thread("anonymous-one", null, "anonymous@example.test"),
    thread("anonymous-two", null, "ANONYMOUS@example.test"),
  ];
  const groups = groupInboxThreads(threads, [{ id: "chirag", email: "current@example.test" }]);
  assert.deepEqual(groups.get("customer:chirag").threads.map(t => t.id), ["invoice", "order", "imported"]);
  assert.deepEqual(groups.get("contact:anonymous@example.test").threads.map(t => t.id), ["anonymous-one", "anonymous-two"]);
});

test("verified distinct customers sharing one address and ambiguous unlinked history never merge", () => {
  const groups = groupInboxThreads([
    thread("t1", "first", "same@example.test"), thread("t2", "second", "same@example.test"),
    thread("unlinked-a", null, "same@example.test"), thread("unlinked-b", null, "SAME@example.test"),
    thread("empty-a", null, " "), thread("empty-b", null, ""),
  ], []);
  assert.deepEqual([...groups.keys()], ["customer:first", "customer:second", "thread:unlinked-a", "thread:unlinked-b", "thread:empty-a", "thread:empty-b"]);
});

test("queue precedence never marks a known failure Done or Waiting just because other underlying threads are", () => {
  assert.equal(inboxQueue(["done", "waiting", "needs_reply"]), "needs_reply");
  assert.equal(inboxQueue(["done", "waiting"]), "waiting");
  assert.equal(inboxQueue(["done", "done"]), "done");
  assert.equal(inboxQueue(["done", undefined]), undefined);
});

test("review validation rejects extra mailbox, multiline subject, missing and oversize body, or malformed attempt", () => {
  const draft = {
    recipient: " CUSTOMER@example.test ", subject: " A cake update ", text: " A new note\nTwo lines ",
    attempt_id: "00000000-0000-4000-8000-000000000001",
  };
  assert.deepEqual(reviewedEmail(draft), { ...draft, recipient: "customer@example.test", subject: "A cake update", text: "A new note\nTwo lines" });
  for (const change of [
    { recipient: "customer@example.test,other@example.test" }, { recipient: "Customer <customer@example.test>" },
    { subject: "First\nBcc: unexpected@example.test" }, { text: " " }, { text: "a".repeat(10001) }, { attempt_id: "invalid" },
  ]) assert.equal(reviewedEmail({ ...draft, ...change }), null);
  assert.equal(replySubject("Bluey cake"), "Re: Bluey cake");
  assert.equal(replySubject("RE: Existing subject"), "RE: Existing subject");
  assert.equal(replySubject("A".repeat(200)).length, 200);
});
