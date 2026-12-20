import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { inArea, weekOf, uuid } from "../lib/pilot.ts";

test("boundary, identity and Monday in Mumbai", () => {
  for (const [name, lat, lng] of [
    ["Colaba", 18.915, 72.825],
    ["Fort", 18.934, 72.835],
    ["Andheri", 19.1197, 72.8464],
    ["Bandra", 19.06, 72.836],
    ["Dahisar", 19.25, 72.86],
    ["Mulund", 19.172, 72.956],
    ["Chembur", 19.06, 72.9],
    ["Borivali", 19.23, 72.856],
  ])
    assert.ok(inArea(lat, lng), name);
  for (const [name, lat, lng] of [
    ["Thane", 19.2183, 72.9781],
    ["Vashi", 19.07, 72.998],
    ["Mira Road", 19.28, 72.87],
    ["Arabian Sea", 19.04, 72.79],
    ["Delhi", 28.61, 77.2],
    ["invalid", NaN, 72.8],
  ])
    assert.ok(!inArea(lat, lng), name);
  assert.equal(weekOf("2026-12-20T19:00:00Z"), "2026-12-21");
  assert.ok(uuid.test(crypto.randomUUID()));
  assert.ok(!uuid.test("CIV-123456"));
});

test("migration, reviewer isolation, 20 receipts and one incident", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
 create schema auth; create table auth.users(id uuid primary key);
 create schema storage; create table storage.buckets(id text,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
 create table storage.objects(bucket_id text);`);
    await db.exec(
      await readFile("supabase/migrations/202612200001_pilot.sql", "utf8"),
    );
    await db.exec(
      await readFile("supabase/migrations/202612200002_inbox.sql", "utf8"),
    );
    await db.exec(
      await readFile("supabase/migrations/202612200003_community.sql", "utf8"),
    );
    const staff = crypto.randomUUID(),
      other = crypto.randomUUID();
    await db.query("insert into auth.users values ($1),($2)", [staff, other]);
    await db.exec(
      "insert into pilot_staff select * from auth.users;set role anon",
    );
    await assert.rejects(
      db.query("select * from pilot_reports"),
      /permission denied/,
    );
    const decide = (person, id, action, link = null, note = "", office = "") =>
      db.query("select pilot_review($1,$2,$3,$4,$5,$6) as result", [
        person,
        id,
        action,
        link,
        note,
        office,
      ]);
    await assert.rejects(decide(staff, staff, "Claim"), /permission denied/);
    await db.exec("set role service_role");
    const insert =
      "insert into pilot_reports(receipt_hash,area,category,description,latitude,longitude,media) values ($1,'Test','Garbage dumping','Test case',19,72,$1) returning id";
    let incident;
    for (let index = 0; index < 20; index++) {
      const id = (await db.query(insert, ["test" + index])).rows[0].id;
      if (!index) {
        await assert.rejects(
          decide(crypto.randomUUID(), id, "Claim"),
          /unauthorized/,
        );
        await assert.rejects(decide(staff, id, "Approve"), /claim required/);
      }
      await decide(staff, id, "Claim");
      await assert.rejects(decide(other, id, "Claim"), /claim required/);
      const result = await decide(
        staff,
        id,
        index ? "Link" : "Approve",
        incident,
      );
      incident ??= result.rows[0].result;
      assert.equal(result.rows[0].result, incident);
      const radius = (
        await db.query("select radius_m from pilot_incidents where id=$1", [
          incident,
        ])
      ).rows[0].radius_m;
      assert.equal(radius, index ? 30 : 20);
      if (index === 0)
        await assert.rejects(
          db.query(
            "insert into pilot_proofs(incident_id,latitude,longitude,media) values ($1,19.00023,72,'too-far.jpg')",
            [incident],
          ),
          /outside radius/,
        );
    }
    await assert.rejects(db.query(insert, ["test0"]), /duplicate key/);
    await assert.rejects(
      decide(staff, incident, "Confirmed resolved", null, "test"),
      /invalid transition/,
    );
    await decide(
      staff,
      incident,
      "Forwarded",
      null,
      "manual ref",
      "Test office",
    );
    await assert.rejects(
      decide(other, incident, "Forwarded", null, "duplicate", "Test office"),
      /invalid transition/,
    );
    for (const action of [
      "Acknowledged",
      "In progress",
      "Authority reports resolved",
    ])
      await decide(other, incident, action, null, "documented");
    await assert.rejects(
      decide(other, incident, "Confirmed resolved", null, "no photo"),
      /matching reviewed photograph/,
    );
    await assert.rejects(
      db.query(
        "insert into pilot_proofs(incident_id,latitude,longitude,media) values ($1,19.00031,72,'outside.jpg')",
        [incident],
      ),
      /outside radius/,
    );
    const proof = (
      await db.query(
        "insert into pilot_proofs(incident_id,latitude,longitude,media) values ($1,19.00023,72,'valid.jpg') returning id",
        [incident],
      )
    ).rows[0].id;
    await db.query("select pilot_decide_proof($1,$2,true,true)", [
      staff,
      proof,
    ]);
    assert.equal(
      (await db.query("select publish from pilot_proofs")).rows[0].publish,
      false,
    );
    const { rows } = await db.query(
      "select status, count(*)::int as n from pilot_reports r join pilot_incidents i on i.id=r.incident_id group by status",
    );
    assert.deepEqual(rows, [{ status: "Confirmed resolved", n: 20 }]);
    await decide(staff, incident, "Disputed", null, "reopened");
    assert.equal(
      (
        await db.query(
          "select count(*)::int as n from pilot_events where action='Forwarded'",
        )
      ).rows[0].n,
      1,
    );
  } finally {
    await db.close();
  }
});
