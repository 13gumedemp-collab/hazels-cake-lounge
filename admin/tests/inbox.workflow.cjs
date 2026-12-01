// Run against local PostgreSQL WASM; no production credentials, records or network.
const { PGlite } = require(process.env.PGLITE_PATH || "@electric-sql/pglite");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

(async()=>{
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create table public.email_threads (id uuid primary key, status text not null);
      create table public.email_messages (
        id uuid primary key, thread_id uuid not null references public.email_threads(id),
        direction text not null, status text not null, created_at timestamptz not null
      );
      alter table public.email_threads enable row level security;
      alter table public.email_messages enable row level security;
      grant select on public.email_threads, public.email_messages to service_role;
    `);
    const migration = readFileSync(join(__dirname,"../../supabase/migrations/0025_command_centre_inbox_workflow.sql"),"utf8");
    await db.exec(migration); await db.exec(migration);
    assert.match((await db.query("show server_version")).rows[0].server_version,/^(15|16|17|18)\./);
    const id = n => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
    for (let i=1;i<=6;i++) await db.query("insert into email_threads values ($1,$2)",[id(i),i===4?"closed":"open"]);
    for (const [message, thread, direction, status, day, source] of [
      [11,1,"inbound","received",1,null],
      [12,2,"outbound","sent",2,"manual"],
      [13,3,"outbound","sent",3,"automated"],
      [14,3,"outbound","failed",4,"manual"],
      [15,4,"inbound","received",5,null],
      [16,5,"inbound","received",1,null],
      [17,5,"outbound","bounced",3,"automated"],
    ]) await db.query("insert into email_messages values ($1,$2,$3,$4,$5,$6)",[id(message),id(thread),direction,status,`2026-11-0${day}`,source]);
    await db.exec("set role service_role");
    const queues = await db.query("select queue from email_thread_queue order by id");
    assert.deepEqual(queues.rows.map(row=>row.queue),["needs_reply","waiting","needs_reply","done","needs_reply","needs_reply"]);
    await db.exec("reset role");
    for (const role of ["anon","authenticated"]) {
      await db.exec(`set role ${role}`);
      await assert.rejects(db.query("select * from email_thread_queue"),/permission denied/);
      await db.exec("reset role");
    }
    await assert.rejects(db.query("update email_messages set source = 'invented'"),/check constraint/);
    console.log("PASS migration (repeatable), queues including failures/bounces, source check, and service-role-only view on local PostgreSQL");
  } finally { await db.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
