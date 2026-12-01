import test from "node:test";
import assert from "node:assert/strict";
import { describeDeliveryIssue, presentSuppression } from "../lib/deliveryIssues.ts";

const suppression = {
  email_address: "cake@example.test",
  reason: "bounce",
  diagnostic_code: "550 5.1.1 user unknown",
  provider_message_id: "provider-hazel-1",
};
const outbound = {
  id: "hazel-email-1",
  thread_id: "hazel-thread-1",
  direction: "outbound",
  provider_message_id: suppression.provider_message_id,
  to_addresses: [" CAKE@example.test "],
};

test("a real outbound provider ID and recipient expose the exact affected email", () => {
  assert.deepEqual(presentSuppression(suppression, [outbound]), {
    label: "Email bounced",
    detail: "The recipient’s mail server couldn’t find this address. Check it before sending again.",
    match: { threadId: "hazel-thread-1", messageId: "hazel-email-1" },
  });
});

test("a TechnoMart-like event sharing a provider and recipient stays unlinked", () => {
  const result = presentSuppression({
    ...suppression,
    provider_message_id: "provider-technomart-1",
    customer: { id: "derived-by-address-only", full_name: "Hazel customer" },
  }, [outbound]);
  assert.equal(result.label, "Unmatched provider alert");
  assert.equal(result.match, null);
  assert.match(result.detail, /No matching Hazel email was found/);
  assert.doesNotMatch(JSON.stringify(result), /derived-by-address-only|hazel-thread-1/);
});

test("no ID, wrong recipient, inbound match, empty recipient, or duplicate ID stays unlinked", () => {
  const accidentalMatches = [
    [{ ...suppression, provider_message_id: null }, [outbound]],
    [suppression, [{ ...outbound, to_addresses: ["other@example.test"] }]],
    [suppression, [{ ...outbound, direction: "inbound" }]],
    [{ ...suppression, email_address: " " }, [{ ...outbound, to_addresses: [" "] }]],
    [suppression, [outbound, { ...outbound, id: "duplicate" }]],
  ];
  for (const [entry, messages] of accidentalMatches) assert.equal(presentSuppression(entry, messages).match, null);
});

test("manual suppression is not labelled a provider alert or linked", () => {
  assert.equal(presentSuppression({ ...suppression, reason: "manual" }, [outbound]).label, "Manually blocked");
  assert.equal(presentSuppression({ ...suppression, reason: "manual" }, [outbound]).match, null);
});

test("delivery reasons avoid exposing raw diagnostics or replacing successful statuses", () => {
  assert.match(describeDeliveryIssue("bounced", "452 4.2.2 secret-server detail").detail, /mailbox is full/);
  assert.doesNotMatch(describeDeliveryIssue("bounced", "unrecognised raw provider diagnostic").detail, /raw provider/);
  assert.equal(describeDeliveryIssue("complained").label, "Reported as spam");
  assert.equal(describeDeliveryIssue("suppressed").label, "Delivery blocked");
  assert.equal(describeDeliveryIssue("delivery_delayed").label, "Delivery delayed");
  assert.equal(describeDeliveryIssue("failed").label, "Email not sent");
  assert.equal(describeDeliveryIssue("delivered"), null);
});

test("delivery prioritizes the linked customer's name over the original recipient, with honest fallbacks", async () => {
  const { presentDeliveryCustomer } = await import("../lib/deliveryIssues.ts");
  const customer = { id: "safe-customer", full_name: "Chirag Fixture", email: "current@example.test" };
  assert.deepEqual(presentDeliveryCustomer(customer,"old@example.test"), {
    customerId:"safe-customer",label:"Chirag Fixture",recipient:"old@example.test",
  });
  assert.equal(presentDeliveryCustomer({...customer,full_name:"old@example.test"},"old@example.test").label,"Customer name not recorded");
  assert.equal(presentDeliveryCustomer(customer).recipient,"Send-time recipient not recorded");
  assert.deepEqual(presentDeliveryCustomer(null,"old@example.test"), {
    customerId:null,label:"No customer linked",recipient:"old@example.test",
  });
});

test("distinguishes historical provider setup rejection and previously suppressed bounce without displaying provider secrets", () => {
  const invalid = describeDeliveryIssue("failed", 'Resend 401: {"message":"API key is invalid","example":"do-not-display"}');
  assert.equal(invalid.label,"The email service rejected the sending setup");
  assert.doesNotMatch(invalid.detail,/Resend|401|do-not-display|API key/);
  for (const status of ["failed","skipped","suppressed"]) {
    const blocked = describeDeliveryIssue(status,"address suppressed: bounce");
    assert.equal(blocked.label,"Blocked after a previous bounce");
    assert.match(blocked.detail,/This email was not sent/);
  }
});
