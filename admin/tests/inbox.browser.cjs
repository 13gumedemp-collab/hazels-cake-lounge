// Local fixture ONLY. Start Next with NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:44921,
// SUPABASE_SERVICE_ROLE_KEY=hazel-test-dummy, AUTH_SECRET=hazel-fixture-secret at port 44920.
// Browser dependency: PLAYWRIGHT_PATH and optionally CHROMIUM_PATH.
const { chromium } = process.env.ROUTES_ONLY ? {} : require(process.env.PLAYWRIGHT_PATH || "playwright");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { createHmac } = require("node:crypto");
const base = "http://127.0.0.1:44920";
const date = "2026-11-23T12:00:00Z";
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const one = {id:id(1),full_name:"Fixture Chirag",first_name:"Chirag",email:"chirag@example.test"};
const two = {id:id(2),full_name:"Fixture Alice",first_name:"Alice",email:"alice@example.test"};
const three = {id:id(3),full_name:"Fixture Bob",first_name:"Bob",email:"bob@example.test"};
const makeThread = (n,customer,subject,status="open") => ({id:id(n),customer_id:customer.id,contact_email:customer.email,contact_name:customer.full_name,subject,status,unread_count:0,last_message_at:date,last_message_preview:subject,customer});
const order = makeThread(11,one,"Bluey cake #A100");
const invoice = makeThread(12,one,"Invoice #A200");
const wait = makeThread(13,two,"Waiting subject");
const done = makeThread(14,three,"Done subject","closed");
const ack = makeThread(15,one,"Acknowledgement #A100");
const reminder = makeThread(16,one,"Occasion reminder #A100");
const threadRows = [order,invoice,ack,reminder,wait,done];
const makeMessage = (n,t,body,direction,status,source,attachments=[]) => ({
  id:id(n),thread_id:t.id,direction,from_address:direction==="inbound"?t.contact_email:"orders@example.test",
  to_addresses:[direction==="outbound"?t.contact_email:"orders@example.test"],subject:t.subject,text_body:body,
  attachments,status,status_detail:null,created_at:date,source,provider_message_id:`fixture-provider-${n}`,
  internet_message_id:direction==="inbound"?`<fixture-${n}@example.test>`:null,references_header:[],
});
const inOrder = makeMessage(21,order,"Original Bluey order", "inbound","received",null,[{filename:"fixture-reference.png"}]);
const outInvoice = makeMessage(22,invoice,"Original invoice notice","outbound","delivered","automated");
const outWaiting = makeMessage(23,wait,"Waiting message","outbound","sent","manual");
const inDone = makeMessage(24,done,"Done message","inbound","received",null);
const ackMail = makeMessage(25,ack,"Thank you for your enquiry, Chirag.\n\nWe’ll reply soon.", "outbound","sent","automated");
const reminderMail = makeMessage(26,reminder,"Here is your occasion reminder.", "outbound","sent","automated");
const captures = [];
const deliveryRows = [
  {id:id(32),customer_id:one.id,customer:one,reminder_type:"invoice",status:"delivered",sent_at:date,resend_email_id:"fixture-provider-22",email_thread_id:invoice.id},
  {id:id(33),customer_id:null,customer:null,reminder_type:"unlinked_fixture",status:"failed",sent_at:date,resend_email_id:null,email_thread_id:null},
];
const booking={id:id(41),customer_id:one.id,person_name:"Fixture Child",occasion_type:"Soccer celebration",occasion_date:"2027-01-22"};
const signature = "f".repeat(64);
const server = createServer(async (req,res) => {
  const url = new URL(req.url, "http://127.0.0.1:44921");
  const endpoint = url.pathname.split("/").at(-1);
  const bodyText = Buffer.concat(await Array.fromAsync(req)).toString();
  const body = bodyText ? JSON.parse(bodyText) : null;
  const queryId = (url.searchParams.get("id") || "").replace(/^eq\./,"");
  const oneRow = (req.headers.accept || "").includes("object");
  let output = [];
  if (req.method === "HEAD") {
    res.setHeader("Content-Range", "*/0");
    res.end(); return;
  }
  if (endpoint === "send-email") {
    if (body.preview) output = {status:"skipped",preview:{recipient:one.email,subject:body.subject||"Template fixture title",text:"Hello Chirag, template preview.",html:'<p>Hello Chirag, <strong>template preview.</strong></p><a href="https://remote.example.test/call" style="color:red">Cake order button</a><img src="https://remote.example.test/pixel" alt="Cake photograph"><script>window.parent.fail()</script>',signature}};
    else {
      captures.push(body);
      if (body.text === "Unknown fixture message") output = {status:"failed",delivery_unknown:true};
      else if (body.text === "Blocked fixture message") output = {status:"skipped"};
      else output = {status:"sent",thread_id:body.thread_id||order.id,message_id:id(29)};
    }
  } else if (endpoint === "customers") {
    output = queryId ? [one,two,three].filter(r=>r.id===queryId) : [one,two,three];
    if (oneRow) output = output[0] || null;
  } else if (endpoint === "email_threads") {
    if (req.method === "PATCH") {
      const target = threadRows.find(r=>r.id===queryId);
      if (target && url.searchParams.get("last_message_at") === `eq.${date}`) Object.assign(target,body);
      output = target ? [{id:target.id}] : [];
    } else {
      output = queryId ? threadRows.filter(r=>r.id===queryId) : threadRows; if (oneRow) output=output[0]||null;
    }
  } else if (endpoint === "email_thread_queue") {
    output = threadRows.map(r=>({id:r.id,queue:r.status==="closed"?"done":r===order?"needs_reply":"waiting"}));
  } else if (endpoint === "email_messages") {
    const filter = url.searchParams.get("thread_id")?.replace(/^eq\./,"");
    const all = [inDone,outWaiting,reminderMail,ackMail,outInvoice,inOrder];
    output = filter ? all.filter(r=>r.thread_id===filter && (queryId ? r.id===queryId : r.direction==="inbound")) : all;
    if (oneRow) output = output[0] || null;
  } else if (endpoint === "message_templates") {
    output = [{template_name:"fixture_template",subject:"Template fixture title"}];
  } else if (endpoint === "reminder_log") {
    output = deliveryRows;
  } else if (endpoint === "circle_members" && req.method === "GET" && (url.searchParams.get("select") || "").includes("person_name")) {
    output = oneRow ? booking : [booking];
  } else if (endpoint === "email_suppressions") {
    output = [
      {email_address:one.email,reason:"bounce",diagnostic_code:"550 5.1.1",provider_message_id:"fixture-provider-22",updated_at:date},
      {email_address:two.email,reason:"provider_suppressed",provider_message_id:"unrelated-provider-22",updated_at:date},
    ];
  }
  res.setHeader("Content-Type","application/json");
  res.end(JSON.stringify(output));
});
function token() {
  const enc = x=>Buffer.from(JSON.stringify(x)).toString("base64url");
  const raw = `${enc({alg:"HS256"})}.${enc({role:"admin",exp:Math.floor(Date.now()/1000)+3600})}`;
  return raw+"."+createHmac("sha256","hazel-fixture-secret").update(raw).digest("base64url");
}
(async()=>{
  await new Promise(resolve=>server.listen(44921,"127.0.0.1",resolve));
  let browser;
  try {
    if (process.env.ROUTES_ONLY) {
      const request = (path, body, auth=true) => fetch(base+path,{
        method:body?"POST":"GET",redirect:"manual",
        headers:{origin:base,"Content-Type":"application/json",...(auth?{cookie:"hcl_admin="+token()}:{})},
        body:body?JSON.stringify(body):undefined,
      });
      const html = await (await request("/messages")).text();
      assert.match(html,/Message Centre/);
      assert.match(html,/Original Bluey order/);
      assert.match(html,/Here is your occasion reminder/);
      assert.match(html,/Original invoice notice/);
      assert.match(html,/Thank you for your enquiry/);
      const reply = {thread_id:order.id,reply_target_id:inOrder.id,recipient:one.email,subject:"Re: Bluey cake #A100",text:"Reply fixture",attempt_id:id(70)};
      assert.equal((await request("/api/messages/reply",reply,false)).status,401);
      assert.equal((await request("/api/messages/reply",{...reply,recipient:two.email})).status,422);
      assert.equal((await request("/api/messages/reply",{...reply,subject:"Wrong"})).status,422);
      assert.equal((await request("/api/messages/reply",{...reply,reply_target_id:outInvoice.id})).status,422);
      assert.equal((await request("/api/messages/reply",reply)).status,200);
      assert.equal(captures.at(-1).in_reply_to,inOrder.internet_message_id);
      assert.equal(captures.at(-1).thread_id,order.id);
      const form = {action:"preview",customer_id:one.id,circle_member_id:booking.id,template_name:"fixture_template",subject:"Fixture occasion"};
      const preview = await (await request("/api/messages/send",form)).json();
      assert.match(preview.occasion,/Soccer celebration.*22 January 2027/);
      assert.equal(preview.signature,signature);
      assert.match(preview.html,/Cake order button/);
      const draft={action:"send",customer_id:one.id,recipient:one.email,subject:"Freeform",text:"Free text",attempt_id:id(71)};
      assert.equal((await request("/api/messages/send",{...draft,recipient:two.email})).status,422);
      assert.equal((await request("/api/messages/send",draft)).status,200);
      assert.equal(captures.at(-1).to_address,one.email);
      const gone=await request("/messages",null,false);
      assert.equal(gone.status,307);
      console.log("PASS real Next /messages SSR and send/reply routes, authenticated fixture, exact message reply target, recipient safeguards, personalized template+occasion+HTML, and unauthenticated refusal");
      return;
    }
    // Warm local development route bundles so HMR during the first XHR
    // cannot reset notices or inputs mid-test.
    for (const route of ["send","reply","thread"]) {
      await fetch(base+`/api/messages/${route}`);
    }
    const launch = () => chromium.launch({executablePath:process.env.CHROMIUM_PATH,
      args:["--no-sandbox","--disable-dev-shm-usage","--disable-gpu","--no-zygote","--single-process"]});
    for (const width of (process.env.INBOX_WIDTHS || "1440,390,320").split(",").map(Number)) {
      browser=await launch();
      const context = await browser.newContext({viewport:{width,height:950},reducedMotion:"reduce",bypassCSP:true});
      await context.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
      await context.addCookies([{name:"hcl_admin",value:token(),url:base}]);
      const page = await context.newPage();
      page.setDefaultTimeout(12000);
      page.on("pageerror", error => console.error("browser error:", String(error)));
      await page.goto(base+"/messages",{timeout:90000});
      await page.waitForFunction(() => {
        const element = document.querySelector(".message-queue button");
        return element && Object.keys(element).some(key => key.startsWith("__reactFiber"));
      });
      await page.getByRole("heading",{name:"Message Centre"}).waitFor();
      const button = (name,exact=true)=>page.getByRole("button",{name,exact});
      const review = page.getByRole("region",{name:/Review (email|reply)/});
      const group = name=>page.locator(".message-thread-group").getByRole("button",{name});
      assert.equal(await group(/Fixture Chirag/).count(),1);
      assert.equal(await page.getByText("Original Bluey order",{exact:true}).isVisible(),true);
      assert.equal(await page.getByText("Original invoice notice",{exact:true}).isVisible(),true);
      assert.equal(await page.getByText("fixture-reference.png",{exact:false}).isVisible(),true);
      assert.equal(await page.getByText("Automated email",{exact:true}).count(),3);
      assert.equal(await page.getByText("Here is your occasion reminder.",{exact:true}).count(),1);
      assert.equal(await page.locator("#message-"+ackMail.id+" .message-body p").count(),2);

      await button("Waiting for customer").click();
      await page.waitForFunction(()=>document.querySelector('.message-queue button[aria-pressed="true"]')?.textContent==="Waiting for customer");
      assert.equal(await group(/Fixture Alice/).count(),1);
      assert.equal(await group(/Fixture Chirag/).count(),0);
      await button("Done").click();
      assert.equal(await group(/Fixture Bob/).count(),1);
      await button("Needs reply").click();
      assert.equal(await group(/Fixture Chirag/).count(),1);
      await button("All").click();
      await page.getByRole("searchbox").fill("#A200");
      assert.equal(await group(/Fixture Chirag/).count(),1);
      assert.equal(await group(/Fixture Alice/).count(),0);
      await page.getByRole("searchbox").clear();

      await button("New email").click();
      await page.getByLabel("Find a customer by name or email",{exact:true}).fill("chirag@example.test");
      await page.locator('select[name="customer_id"]').selectOption(one.id);
      await page.getByLabel("Find a customer by name or email",{exact:true}).fill("nonexistent fixture");
      assert.equal(await page.getByText("No matching customers. Your selection is still kept.").isVisible(),true);
      assert.equal(await page.locator('select[name="customer_id"]').inputValue(),one.id);
      assert.equal(await button(/Continue conversation|Start new conversation/).count(),0);
      await page.getByLabel("Subject",{exact:true}).fill("Draft fixture");
      await page.getByLabel("Message",{exact:true}).fill("Hello fixture body.\n\nReference: "+"A".repeat(370));
      const before=captures.length;
      await button("Review email").click();
      await review.waitFor();
      assert.match(await review.innerText(),/chirag@example.test[\s\S]*Draft fixture[\s\S]*Hello fixture body/);
      assert.equal(captures.length,before);
      assert.equal(await review.locator(".message-body p").count(),2);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,`${width}: long preview line must wrap`);
      await button("Back to edit").click();
      assert.equal(await page.getByLabel("Subject",{exact:true}).inputValue(),"Draft fixture");
      await page.getByLabel("Subject",{exact:true}).fill("Updated fixture subject");
      await button("Review email").click();
      await page.evaluate(()=>{
        const send=[...document.querySelectorAll(".message-review-actions button")].find(b=>b.textContent==="Send email");
        send.click(); send.click();
      });
      await page.getByRole("status").filter({hasText:"Email accepted for delivery"}).waitFor();
      assert.equal(captures.length,before+1);
      assert.equal(captures.at(-1).subject,"Updated fixture subject");
      assert.equal(captures.at(-1).to_address,one.email);
      assert.equal(captures.at(-1).thread_id,undefined);
      assert.match(captures.at(-1).text,/body\.\n\nReference: /);

      const msg = page.locator("#message-"+outInvoice.id);
      await msg.getByRole("button",{name:"Reply to this email"}).click();
      await page.getByRole("textbox",{name:/Reply to: Invoice/}).fill("Safe invoice reply.");
      await button("Review reply").click();
      assert.match(await review.innerText(),/Re: Invoice #A200/);
      await button("Send email").click();
      await page.getByRole("status").filter({hasText:"Email accepted for delivery"}).waitFor();
      assert.equal(captures.at(-1).thread_id,invoice.id);
      assert.equal(captures.at(-1).subject,"Re: Invoice #A200");
      assert.equal(captures.at(-1).to_address,one.email);

      if(width===1440){
        await button("New email").click();
        await page.locator('select[name="customer_id"]').selectOption(one.id);
        await page.locator('select[name="circle_member_id"]').selectOption(booking.id);
        await page.locator('select[name="template_name"]').selectOption("fixture_template");
        await page.getByLabel(/Subject \(blank uses/).fill("Edited template subject");
        await button("Review email").click();
        assert.match(await review.innerText(),/Edited template subject[\s\S]*Soccer celebration[\s\S]*22 January 2027[\s\S]*Hello Chirag, template preview/);
        const frame=page.frameLocator('iframe[title="Visual email preview"]');
        await frame.getByText("Cake order button",{exact:true}).waitFor();
        assert.equal(await frame.locator("a, script, img").count(),0);
        assert.equal(await frame.getByText("Cake photograph",{exact:true}).isVisible(),true);
        await button("Send email").click();
        await page.getByRole("status").filter({hasText:"Email accepted for delivery"}).waitFor();
        assert.equal(captures.at(-1).preview_signature,signature);

        const mutate = async payload=>page.evaluate(async data=>{
          const res=await fetch("/api/messages/reply",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
          return res.status;
        },payload);
        assert.equal(await mutate({thread_id:order.id,recipient:two.email,subject:"Re: Bluey cake #A100",text:"Not sent",attempt_id:id(77)}),422);
        assert.equal(await mutate({thread_id:order.id,recipient:one.email,subject:"Different subject",text:"Not sent",attempt_id:id(78)}),422);

        await button(/Suppressed/,false).click();
        assert.equal(await page.getByText("Unmatched provider alert",{exact:true}).count(),1);
        assert.equal(await page.getByText("Email bounced",{exact:true}).count(),1);
        assert.equal(await button("Open matching message").count(),1);
        await button("Open matching message").click();
        assert.equal(await msg.evaluate(el=>el===document.activeElement),true);

        for(const [body,status] of [["Blocked fixture message","was not sent"],["Unknown fixture message","couldn’t confirm"]]){
          await page.getByRole("textbox",{name:/Reply to: Invoice/}).fill(body);
          await button("Review reply").click();
          await button("Send email").click();
          await page.getByRole("status").filter({hasText:status}).waitFor();
          if(body.startsWith("Blocked")) await button("Back to edit").click();
        }
        await button("Check Delivery").click();
        assert.equal(await page.getByRole("link",{name:"Fixture Chirag",exact:true}).count(),1);
        assert.equal(await page.getByText("No customer linked",{exact:true}).count(),1);
        assert.equal(await page.getByText("Send-time recipient not recorded",{exact:true}).count(),1);
        await button("failed").click();
        assert.equal(await page.getByRole("link",{name:"Fixture Chirag",exact:true}).count(),0);

        await button(/Inbox/,false).click();
        await group(/Fixture Chirag/).click();
        await button("Mark done").click();
        await page.getByRole("status").filter({hasText:"Conversation marked done"}).waitFor();
        await button("Done").click();
        await group(/Fixture Chirag/).waitFor();
        await group(/Fixture Chirag/).click();
        await button("Reopen").click();
        await page.getByRole("status").filter({hasText:"Conversation reopened"}).waitFor();
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true,`${width}: page must not scroll sideways`);
      console.log(`PASS /messages using a local mock: ${width}px`);
      // Reset mock statuses for each viewport.
      for (const row of [order,invoice,ack,reminder]) row.status="open";
      await browser.close();
      browser=undefined;
    }
    browser=await launch();
    const plain=await browser.newContext();
    await plain.route("**/*",r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
    const unauth=await plain.newPage();
    await unauth.goto(base+"/messages");
    assert.equal(new URL(unauth.url()).pathname,"/login");
    const status=await unauth.evaluate(async()=>(await fetch("/api/messages/reply",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"})).status);
    assert.equal(status,401);
    console.log("PASS unauthenticated dashboard redirect and API refusal");
  } finally {
    await browser?.close(); server.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
