import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { weekOf } from "../lib/calendar.ts";
import { inArea, uuid } from "../lib/pilot.ts";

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

import { readPages, handoff } from "../lib/registerData.ts";
test("public register reads beyond 1,000 and rejects partial pages", async () => {
  const source = Array.from({ length: 1253 }, (_, i) => i);
  assert.deepEqual(
    await readPages(async (from, to) => ({
      data: source.slice(from, to + 1),
      count: source.length,
      error: null,
    })),
    source,
  );
  assert.equal(
    await readPages(async () => ({ data: [], count: 2, error: null })),
    null,
  );
});
test("seven-day follow-up starts with the handoff", () => {
  const day = 86400000,
    event = (action, n) => ({
      action,
      created_at: new Date(n * day).toISOString(),
    });
  const history = [event("Created", 0), event("Forwarded", 2)];
  assert.equal(handoff(history, 8 * day).overdue, false);
  assert.equal(handoff(history, 9 * day).overdue, true);
  assert.equal(
    handoff([...history, event("Acknowledged", 3)], 9 * day).overdue,
    false,
  );
});

import { groups, wardName, workload } from "../lib/outcomes.ts";
test("only confirmed cleanups close a case and neighbourhoods combine by ward", () => {
  const rows = [
    "Confirmed resolved",
    "Disputed",
    "Authority reports resolved",
    "No response",
  ].map((status, n) => ({
    status,
    area: n + " · Ward K/W",
    created_at: new Date(0).toISOString(),
  }));
  assert.deepEqual(groups(rows, wardName), [
    { label: "Ward K/W", total: 4, done: 1, open: 3, rate: 0.25 },
  ]);
  const summary = workload(rows, 8 * 86400000);
  assert.equal(summary.aging.length, 3);
  assert.equal(summary.late.length, 1);
});

import {
  monthlyReport,
  mumbaiMonth,
  previousMonth,
  repeats,
} from "../lib/community.ts";
test("IST monthly cases and distinct recurrences after verified cleanup", () => {
  assert.equal(previousMonth("2026-01"), "2025-12");
  assert.equal(mumbaiMonth("2025-12-31T18:30:00Z"), "2026-01");
  const closed = {
    id: "a",
    area: "Fort · Ward A",
    latitude: 18.934,
    longitude: 72.835,
    category: "Plastic waste",
    status: "Confirmed resolved",
    sample: false,
    created_at: "2025-12-20T00:00:00Z",
    history: [
      { action: "Confirmed resolved", created_at: "2025-12-25T00:00:00Z" },
    ],
  };
  const next = {
    ...closed,
    id: "b",
    status: "Verified",
    latitude: 18.9339,
    created_at: "2026-01-05T00:00:00Z",
    history: [],
  };
  const rows = [closed, next];
  assert.equal(repeats(rows).get("b").distance, 11);
  for (const diff of [
    { category: "Other" },
    { latitude: 18.95 },
    { sample: true },
    { created_at: "2025-12-23T00:00:00Z" },
    { created_at: "2026-04-01T00:00:00Z" },
  ])
    assert.equal(repeats([closed, { ...next, ...diff }]).size, 0);
  const r = monthlyReport(rows, "2026-01", "Ward A");
  assert.equal(r.totals.repeat, 1);
  assert.equal(r.totals.open, 1);
  assert.equal(r.prior, 1);
  assert.equal(monthlyReport(rows, "2026-01", "Ward B").totals.total, 0);
});

import { confirmedAt } from "../lib/recognition.ts";
test("recognition requires a current confirmed closure and uses the latest confirmation", () => {
  const history = ["2026-01-04", "2026-01-01"].map((created_at) => ({
    created_at,
    action: "Confirmed resolved",
  }));
  assert.equal(
    confirmedAt({ history, status: "Confirmed resolved" }),
    "2026-01-04",
  );
  for (const status of ["Disputed", "Authority reports resolved", "Verified"])
    assert.equal(confirmedAt({ history, status }), null);
  assert.equal(
    confirmedAt({ status: "Confirmed resolved", history: [] }),
    null,
  );
});

import { guard, spam, once } from "../lib/requestBudget.ts";
test("request caps, validation and transient duplicate suppression", async () => {
  const check = (extra = {}) =>
    guard(
      new Request("http://localhost/api/contact", {
        headers: {
          "content-type": "application/json",
          "content-length": "80",
          ...extra,
        },
      }),
      "test",
      5,
      2,
    );
  assert.equal(check({ "sec-fetch-site": "cross-site" }).status, 403);
  assert.equal(check().status, 413);
  assert.equal(check({ "content-length": "2" }), null);
  assert.equal(check({ "content-length": "2" }).status, 429);
  assert.ok(spam("a".repeat(25)));
  assert.ok(!spam("Missed pickup near school"));
  assert.equal(
    (await once("m", async () => new Response("", { status: 503 }))).status,
    503,
  );
  assert.equal((await once("m", async () => new Response(""))).status, 200);
  assert.equal((await once("m", async () => new Response(""))).status, 409);
});

import {
  measure,
  totals,
  groupBy,
  summaryCsv,
  dayMs,
} from "../lib/performance.ts";
test("Authority counts use first handoff and first authority reply, never a volunteer closure", () => {
  const start = Date.parse("2026-01-31T19:00:00Z");
  const event = (action, h) => ({
    action,
    created_at: new Date(start + h * 3600000).toISOString(),
  });
  const row = (id, status, history) => ({
    id,
    status,
    area: "Dadar · Ward G/N",
    authority: "=TEST",
    history,
  });
  const results = measure(
    [
      row("a", "Confirmed resolved", [
        event("Confirmed resolved", 55),
        event("In progress", 8),
        event("Acknowledged", 2),
        event("Forwarded", 0),
        event("Forwarded", 1),
        event("Escalation", 5),
        event("Escalation", 6),
      ]),
      row("b", "Forwarded", [event("Acknowledged", -1), event("Forwarded", 0)]),
      row("c", "Confirmed resolved", [
        event("Forwarded", 0),
        event("Confirmed resolved", 12),
      ]),
      row("d", "Authority reports resolved", [
        event("Forwarded", 0),
        event("Authority reports resolved", 6),
        event("Disputed", 8),
      ]),
      row("e", "Verified", []),
      row("f", "Forwarded", [event("Forwarded", 1)]),
    ],
    start + 7 * dayMs,
    new Set(["a"]),
  );
  assert.deepEqual(totals(results), {
    sent: 5,
    verified: 2,
    rate: 40,
    pending: 3,
    ack: 1,
    responded: 2,
    average: 4,
    waiting: 1,
    claimed: 1,
    disputed: 1,
    repeat: 1,
    escalations: 2,
    due: 0,
  });
  assert.equal(groupBy(results, "month")[0].label, "2026-02");
  assert.equal(groupBy(results, "ward")[0].label, "Ward G/N");
  assert.match(summaryCsv(results, "office", true), /'=TEST/);
  assert.doesNotMatch(
    summaryCsv(results, "office", false),
    /Escalations|Follow-ups/,
  );
  assert.equal(totals([]).rate, null);
  assert.equal(totals([]).average, null);
});
