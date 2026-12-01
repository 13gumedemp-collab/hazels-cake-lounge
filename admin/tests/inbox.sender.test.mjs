// Exercise the actual shared sender with local stand-ins for Supabase and
// fetch. The request capture cannot connect to any external service.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
const root = new URL("../../supabase/functions/_shared/", import.meta.url);
const client = readFileSync(new URL("client.ts", root), "utf8");
const sender = readFileSync(new URL("email.ts", root), "utf8");
const textHelpers = client.slice(client.indexOf("function htmlEscape"), client.indexOf("export function businessVars"));
const shim = `
const Deno = { env: { get: () => undefined } };
const fetch = (...args) => globalThis.__hazelFixtureSenderFetch(...args);
const businessVars = () => ({ business_name: "Fixture Bakery" });
const firstName = name => name.split(" ")[0];
const notify = async () => {};
`;
assert.match(textHelpers,/function fillTemplate/);
const transformed = ts.transpileModule(shim + textHelpers + sender.replace(/^import .*$/gm,""), {
  compilerOptions: { module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022 },
}).outputText;
const {sendEmail} = await import("data:text/javascript;base64,"+Buffer.from(transformed).toString("base64"));

const uuid = "00000000-0000-4000-8000-000000000001";
const fixture = {id:"fixture-customer",full_name:"Fixture Customer",email:"fixture@example.test",email_consent:true,email_unsubscribed:false};
function fakeSupabase() {
  const db = {
    customers:[fixture], email_threads:[], email_suppressions:[], email_messages:[], reminder_log:[],
    message_templates:[{template_name:"reminder",subject:"Birthday for {{person_name}}",body:"<p>Hello {{first_name}}.</p><p>Your date is {{occasion_date}}.</p>"}],
  };
  return { db, from(name) {
    let action = "select", data = {}, filters = {}, ignore = false, conflict;
    const all = () => {
      let rows = db[name].filter(row=>Object.entries(filters).every(([column,value])=>row[column]===value));
      if (action==="insert" || action==="upsert") {
        const duplicate = ignore && db[name].some(row=>row[conflict]===data[conflict]);
        rows = duplicate ? [] : [{id: name+"-"+db[name].length,...data}];
        db[name].push(...rows);
      } else if (action==="update") for(const row of rows) Object.assign(row,data);
      return {data:rows,error:null};
    };
    return {
      select() {return this},
      insert(value) {action="insert";data=value;return this},
      upsert(value, cfg) {action="upsert";data=value;ignore=cfg.ignoreDuplicates;conflict=cfg.onConflict;return this},
      update(value) {action="update";data=value;return this},
      eq(column,value) {filters[column]=value;return this},
      async single() {return {data:all().data[0]||null,error:null}},
      async maybeSingle(){return this.single()},
      then(resolve,reject){return Promise.resolve(all()).then(resolve,reject)},
    };
  }};
}

test("personalized protected preview is read-only; missing fields and changes cannot reach the provider", async () => {
  const sb=fakeSupabase();
  globalThis.__hazelFixtureSenderFetch = async()=>{assert.fail("unexpected provider request")};
  const original={customer_id:fixture.id,template_name:"reminder",dynamic_variables:{person_name:"Nomsa",occasion_date:"22 January 2027"}};
  const {preview}=await sendEmail(sb,{...original,preview:true});
  assert.equal(preview.subject,"Birthday for Nomsa");
  assert.match(preview.text,/Hello Fixture\.[\s\S]*22 January 2027/);
  assert.equal(sb.db.email_threads.length,0);
  assert.equal(sb.db.reminder_log.length,0);
  assert.deepEqual((await sendEmail(sb,{...original,preview:true,dynamic_variables:{person_name:"Nomsa"}})).missing_fields,["occasion_date"]);
  assert.equal((await sendEmail(sb,{...original,attempt_id:uuid,preview_signature:preview.signature,dynamic_variables:{...original.dynamic_variables,occasion_date:"30 January 2027"}})).status,"failed");
  assert.equal(sb.db.email_threads.length,0);
});

test("same attempt uses a stable provider key and thread, records one accepted message and preserves reviewed plain body", async ()=>{
  const sb=fakeSupabase();
  const received=[];
  globalThis.__hazelFixtureSenderFetch=async(url,options)=>{
    assert.equal(url,"https://api.resend.com/emails");
    received.push({key:options.headers["Idempotency-Key"],body:JSON.parse(options.body)});
    return new Response('{"id":"fixture-resend-id"}');
  };
  const input={customer_id:fixture.id,attempt_id:uuid,source:"manual",subject:"New order",text:"<select>\n\nAnother paragraph"};
  const first=await sendEmail(sb,input);
  const duplicate=await sendEmail(sb,input);
  assert.equal(first.status,"sent"); assert.equal(duplicate.status,"sent");
  assert.deepEqual(received[0],received[1]);
  assert.equal(received[0].key,"hazel-inbox/"+uuid);
  assert.match(received[0].body.reply_to,new RegExp(uuid));
  assert.match(received[0].body.html,/&lt;select&gt;<br><br>Another paragraph/);
  assert.equal(sb.db.email_threads.length,1);
  assert.equal(sb.db.email_messages.length,1);
  assert.equal(sb.db.reminder_log.length,1);
  assert.equal(sb.db.email_messages[0].text_body,input.text);
  assert.equal(sb.db.email_messages[0].source,"manual");
});

test("saved manual copy uses exact personalized plain content rather than built-in HTML", async()=>{
  const sb=fakeSupabase();
  const input={
    customer_id:fixture.id,template_name:"reminder",manual_template:{subject:"Saved {{first_name}}",body:"Hello {{first_name}}. <strong>literal</strong>"},
    attempt_id:uuid,source:"manual",
  };
  let payload;
  globalThis.__hazelFixtureSenderFetch=async(_url,options)=>{
    payload=JSON.parse(options.body);
    return new Response('{"id":"fixture-resend-copy"}');
  };
  const {preview}=await sendEmail(sb,{...input,preview:true});
  assert.deepEqual({subject:preview.subject,text:preview.text},{subject:"Saved Fixture",text:"Hello Fixture. <strong>literal</strong>"});
  assert.equal((await sendEmail(sb,{...input,preview_signature:preview.signature})).status,"sent");
  assert.match(payload.html,/&lt;strong&gt;literal/);
  assert.equal(sb.db.message_templates[0].subject,"Birthday for {{person_name}}");
});
