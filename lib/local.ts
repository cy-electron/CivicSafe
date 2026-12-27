import { mumbaiSamples, categories } from "./community";
import { wardAt } from "./wardLookup";
import "server-only";
import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

export const local =
  process.env.CIVIC_LOCAL === "yes" && Boolean(process.env.CIVIC_KEY);
export const staffId = "528e3093-f2ff-424a-9f13-c55904d19e73";
const globals = globalThis as typeof globalThis & { civicDb?: Promise<PGlite> };
async function connect() {
  if (!local) throw Error("Local database disabled");
  const pg = new PGlite(join(process.env.CIVIC_DATA || ".civicsafe", "pg"));
  await pg.waitReady;
  const migrations = [
    "202612200001_pilot.sql",
    "202612200002_inbox.sql",
    "202612200003_community.sql",
  ];
  await pg.exec(
    "create table if not exists local_versions(name text primary key)",
  );
  for (const name of migrations) {
    if (
      (await pg.query("select name from local_versions where name=$1", [name]))
        .rows.length
    )
      continue;
    const sql = await readFile(
      join(process.cwd(), "supabase/migrations", name),
      "utf8",
    );
    await pg.transaction(async (tx) => {
      if (name === migrations[0])
        await tx.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
 create table storage.objects(bucket_id text);
 create table local_evidence(path text primary key,contents bytea not null, mime text not null);`);
      await tx.exec(sql.replace(/^begin;/i, "").replace(/commit;\s*$/i, ""));
      if (name === migrations[0]) {
        await tx.query("insert into auth.users values ($1)", [staffId]);
        await tx.query("insert into pilot_staff values ($1)", [staffId]);
      }
      await tx.query("insert into local_versions values ($1)", [name]);
    });
  }
  if (process.env.CIVIC_SAMPLES === "yes") {
    await pg.transaction(async (tx) => {
      for (const [index, [name, lat, lng, kind]] of mumbaiSamples.entries()) {
        const ward = wardAt(lat, lng);
        const area = name + (ward ? " · Ward " + ward : "");
        const status = ["Verified", "Forwarded", "In progress", "Acknowledged"][
          index % 4
        ];
        const id =
          "d30c000" + index.toString(16) + "-cafe-4000-8000-000000000001";
        const inserted = await tx.query(
          "insert into pilot_incidents(id,area,category,latitude,longitude,status,authority,sample,created_at,updated_at) values($1,$2,$3,$4,$5,$6,$7,true,now()-$8::int*interval '1 day',now()-$8::int*interval '1 day'+interval '2 hours') on conflict do nothing returning id",
          [
            id,
            area,
            categories[kind],
            lat,
            lng,
            status,
            status === "Verified" ? null : "Demo ward office",
            index * 3 + 1,
          ],
        );
        if (!inserted.rows.length) continue;
        for (const action of status === "Verified"
          ? []
          : status === "Forwarded"
            ? ["Forwarded"]
            : ["Forwarded", status]) {
          await tx.query(
            "insert into pilot_events(actor,incident_id,action,note,created_at) select $1,id,$2,'Illustrative case',created_at+$3::int*interval '1 hour' from pilot_incidents where id=$4",
            [staffId, action, action === "Forwarded" ? 1 : 2, id],
          );
        }
        // Fictional, unpublished evidence metadata only for the local demo.
        if ([2, 3, 6, 9, 11, 12, 13].includes(index)) {
          await tx.query(
            "with demo as (insert into pilot_proofs(incident_id,latitude,longitude,media,decision,created_at) select id,latitude,longitude,'demo/'||id||'.jpg','approved',created_at+interval '2 days' from pilot_incidents where id=$1 and sample returning id,incident_id,created_at) update pilot_incidents i set status='Confirmed resolved',proof_id=d.id,updated_at=d.created_at from demo d where i.id=d.incident_id",
            [id],
          );
          await tx.query(
            "insert into pilot_events(actor,incident_id,action,note,created_at) select $1,id,status,'Illustrative cleanup',updated_at from pilot_incidents where id=$2 and sample",
            [staffId, id],
          );
        }
      }
    });
  }
  return pg;
}
function database() {
  return (globals.civicDb ??= connect());
}
export async function rows<T = Record<string, unknown>>(
  sql: string,
  args: unknown[] = [],
) {
  return (await (await database()).query<T>(sql, args)).rows;
}
export async function saveLocal(
  report: {
    hash: string;
    source: string;
    source_key: string | null;
    area: string;
    category: string;
    description: string;
    latitude: number;
    longitude: number;
  },
  media: { ext: string; bytes: Buffer; type: string },
) {
  const pg = await database();
  return pg.transaction(async (tx) => {
    const path = randomUUID() + "." + media.ext;
    const { hash, area, category, description, latitude, longitude } = report;
    const res = await tx.query<{ id: string }>(
      "insert into pilot_reports(receipt_hash,area,category,description,latitude,longitude,media,source,source_key) values ($1,$2,$3,$4,$5,$6,$7,$8,$9) on conflict do nothing returning id",
      [
        hash,
        area,
        category,
        description,
        latitude,
        longitude,
        path,
        report.source,
        report.source_key,
      ],
    );
    if (!res.rows.length)
      return (
        await tx.query<{ id: string }>(
          "select id from pilot_reports where receipt_hash=$1",
          [hash],
        )
      ).rows[0].id;
    await tx.query("insert into local_evidence values ($1,$2,$3)", [
      path,
      media.bytes,
      media.type,
    ]);
    return res.rows[0].id;
  });
}

export async function savePhoto(
  path: string,
  contents: Buffer,
  id: string,
  lat: number,
  lng: number,
  consent: boolean,
  before?: Buffer,
) {
  const pg = await database();
  await pg.transaction(async (tx) => {
    await tx.query("insert into local_evidence values ($1,$2,'image/jpeg')", [
      path,
      contents,
    ]);
    if (before)
      await tx.query("insert into local_evidence values ($1,$2,'image/jpeg')", [
        "before-" + path,
        before,
      ]);
    await tx.query(
      "insert into pilot_proofs(incident_id,latitude,longitude,media,consent) values ($1,$2,$3,$4,$5)",
      [id, lat, lng, path, consent],
    );
  });
}
