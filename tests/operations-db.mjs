import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
try {
  await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
 create table storage.objects(bucket_id text);`);
  for (const name of readdirSync("supabase/migrations")
    .filter((n) => /^20261220000[1-7]_.*sql$/.test(n))
    .sort()) {
    await db.exec(readFileSync("supabase/migrations/" + name, "utf8"));
  }
  const staff = crypto.randomUUID(),
    target = crypto.randomUUID();
  await db.query("insert into auth.users values ($1)", [staff]);
  await db.query("insert into pilot_staff(id) values($1)", [staff]);
  await db.query(
    "insert into pilot_incidents(id,area,category) values($1,'Bandra','Plastic waste')",
    [target],
  );
  const update = () =>
    db.query("select pilot_assign($1,$2,$1,'High',0)", [staff, target]);
  const read = () =>
    db.query("select pilot_community_desk($1) as desk", [staff]);
  for (const role of ["anon", "authenticated"]) {
    await db.exec("set role " + role);
    for (const action of [
      update,
      read,
      () => db.query("select * from pilot_dispatches"),
      () => db.query("select pilot_forwarding_desk($1)", [staff]),
      () =>
        db.query("select pilot_dispatch($1,$2,'Reserve','{}')", [
          staff,
          target,
        ]),
      () => db.query("select * from pilot_support"),
      () => db.query("select * from pilot_volunteers"),
      () => db.query("select * from pilot_plans"),
      () =>
        db.query("select pilot_participate(repeat('a',64),'Read',null,'{}')"),
      () =>
        db.query("select pilot_release_plan($1,$2,'test')", [staff, target]),
      () => db.query("select * from pilot_journal"),
      () => db.query("select * from pilot_offices"),
      () => db.query("select * from pilot_schedule()"),
      () =>
        db.query("select pilot_investigate($1,$2,'Private note',$3)", [
          staff,
          target,
          '{"detail":"private"}',
        ]),
      () => db.query("select * from pilot_assignments"),
    ])
      await assert.rejects(action, { code: "42501" });
    await db.exec("reset role");
  }
  await db.query(
    "update pilot_incidents set latitude=19,longitude=72 where id=$1",
    [target],
  );
  await db.exec("set role service_role");
  for (const [lat, category] of [
    [19.00019, "Plastic waste"],
    [19, "Overflowing bin"],
  ]) {
    const report = crypto.randomUUID();
    await db.query(
      "insert into pilot_reports(id,receipt_hash,area,category,description,latitude,longitude,media) values($1,$2,'Bandra',$3,'Synthetic evidence',$4,72,$2)",
      [report, crypto.randomUUID(), category, lat],
    );
    await db.query("select pilot_review($1,$2,'Claim',null,'','')", [
      staff,
      report,
    ]);
    await assert.rejects(
      db.query("select pilot_review($1,$2,'Link',$3,'','')", [
        staff,
        report,
        target,
      ]),
    );
  }
  assert.equal((await read()).rows[0].desk.incidents[0].radius_m, 20);
  await update();
  await db.query("select pilot_investigate($1,$2,'Private note',$3)", [
    staff,
    target,
    JSON.stringify({ detail: "private" }),
  ]);
  const { rows } = await read();
  assert.equal(rows[0].desk.incidents[0].owner_id, staff);
  assert.equal(rows[0].desk.incidents[0].priority, "High");
  assert.equal(rows[0].desk.events[0].actor, staff);
  const office = crypto.randomUUID();
  const change = (id, command, payload) =>
    db.query("select pilot_investigate($1,$2,$3,$4::jsonb)", [
      staff,
      id,
      command,
      JSON.stringify(payload),
    ]);
  await change(office, "Office added", {
    name: "Synthetic Office",
    ward: "H/W",
    tier: "Ward",
    department: "Sanitation",
    contact: "demo@example.invalid",
  });
  const payload = {
    office,
    channel: "Email",
    reference: "TEST",
    detail: "Contacted ward",
    completed: true,
    revision: 1,
    updated: rows[0].desk.incidents[0].updated_at,
  };
  await change(target, "Handoff", payload);
  await assert.rejects(change(target, "Handoff", payload));
  assert.equal((await read()).rows[0].desk.schedule[0].next_step, "Reminder");
  await db.query(
    "select pilot_review($1,$2,'Authority reports resolved',null,'Site inspection','')",
    [staff, target],
  );
  assert.equal((await read()).rows[0].desk.schedule.length, 0);
  await db.query(
    "select pilot_review($1,$2,'Disputed',null,'New evidence','')",
    [staff, target],
  );
  const due = Date.parse((await read()).rows[0].desk.schedule[0].due_at);
  assert(Math.abs(due - Date.now() - 86400000) < 60000);
  const participate = async (cmd, fields = {}) =>
    (
      await db.query(
        "select pilot_participate(repeat('a',64),$1,$2,$3) as result",
        [cmd, target, JSON.stringify(fields)],
      )
    ).rows[0].result;
  const profile = await participate("Register", {
    alias: "Test volunteers",
    kind: "Group",
  });
  await participate("Plan", { day: profile.today });
  assert.equal((await read()).rows[0].desk.plans.length, 1);
  const proof = crypto.randomUUID();
  await db.query(
    "insert into pilot_proofs(id,incident_id,latitude,longitude,media) values($1,$2,19,72,'test-proof.jpg')",
    [proof, target],
  );
  assert.equal((await read()).rows[0].desk.plans.length, 1);
  await db.query("select pilot_decide_proof($1,$2,true,false)", [staff, proof]);
  assert.equal((await read()).rows[0].desk.plans.length, 0);
  await assert.rejects(participate("Plan", { day: profile.today }));
  console.log("Plan closure checks passed");
  await db.exec("reset role");
  const second = crypto.randomUUID(),
    officeId = crypto.randomUUID();
  await db.query("insert into auth.users values($1)", [second]);
  await db.query("insert into pilot_staff(id) values($1)", [second]);
  await db.query(
    "insert into pilot_offices(id,name,ward,department,contact,tier) values ($1,'Example','ALL','SWM','https://marg.mcgm.gov.in/MARG/welcomePage.html','City')",
    [officeId],
  );
  async function make() {
    const id = crypto.randomUUID();
    await db.query(
      "insert into pilot_incidents(id,area,category,latitude,longitude) values($1,'Fort','Garbage dumping',18.934,72.835)",
      [id],
    );
    return id;
  }
  const a = await make(),
    b = await make();
  const desk = async () =>
    (await db.query("select pilot_forwarding_desk($1) as value", [staff]))
      .rows[0].value;
  const incident = async (id) =>
    (await desk()).incidents.find((i) => i.id === id);
  const attempt = async (id) =>
    (await desk()).dispatches.find((i) => i.incident_id === id);
  const send = async (id, command, extra = {}, actor = staff) => {
    const d = await attempt(id);
    await db.query("select pilot_dispatch($1,$2,$3,$4::jsonb)", [
      actor,
      id,
      command,
      JSON.stringify({
        confirmed: true,
        detail: "Fixture checked",
        site: "Street",
        route: "bmc",
        office: officeId,
        revision: 1,
        attempt: d?.id,
        changed: d?.changed_at,
        updated: (await incident(id)).updated_at,
        ...extra,
      }),
    ]);
  };
  await db.exec("set role service_role");
  await assert.rejects(send(a, "Reserve", { route: "rail" }));
  await assert.rejects(send(a, "Reserve", { confirmed: false }));
  const race = await Promise.allSettled([
    send(a, "Reserve"),
    send(a, "Reserve"),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const start = await attempt(a);
  await assert.rejects(send(a, "File", { reference: "ABC-01234" }, second));
  await assert.rejects(
    send(a, "Handoff", { channel: "Phone", completed: true }),
  );
  await send(a, "Uncertain");
  await assert.rejects(send(a, "Reserve"));
  await assert.rejects(send(a, "Failed", { changed: start.changed_at }));
  await assert.rejects(send(a, "File", { reference: "--" }));
  await send(a, "File", { reference: "abc-01234" });
  assert.equal((await incident(a)).status, "Forwarded");
  await send(b, "Reserve");
  await assert.rejects(send(b, "File", { reference: "ABC-01234" }));
  assert.equal((await incident(b)).status, "Verified");
  await send(b, "Failed");
  await send(b, "Reserve");
  await db.exec("reset role");
  await db.query(
    "update pilot_dispatches set changed_at=now()-interval '1 hour' where incident_id=$1 and phase='Reserved'",
    [b],
  );
  await db.exec("set role service_role");
  await send(b, "Take over", {}, second);
  assert.equal((await attempt(b)).phase, "Uncertain");
  const check = {
    reference: "ABC-01234",
    status: "Forwarded",
    outcome: "Acknowledged",
  };
  await assert.rejects(
    send(a, "Reconcile", { ...check, reference: "WRONG-01" }),
  );
  await send(a, "Reconcile", check);
  await send(a, "Reconcile", {
    ...check,
    status: "Acknowledged",
    outcome: "Authority reports resolved",
  });
  await assert.rejects(
    send(a, "Reconcile", {
      ...check,
      status: "Authority reports resolved",
      outcome: "Confirmed resolved",
    }),
  );
  assert.equal((await incident(a)).status, "Authority reports resolved");
  console.log(
    "Reservation race, failure recovery, takeover, receipt uniqueness, reconciliation and proof guard passed",
  );
  console.log("Operations migration and database role checks passed");
} finally {
  await db.close();
}
