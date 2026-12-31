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
    "202612200004_operations.sql",
    "202612200005_investigation.sql",
    "202612200006_participation.sql",
    "202612200007_dispatch.sql",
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
      if (process.env.CIVIC_PRACTICE !== "yes") return;
      const setup = await tx.query(
        "insert into local_versions values ('practice-v2') on conflict do nothing returning name",
      );
      const marker = await tx.query(
        "insert into local_versions values ('practice-v1') on conflict do nothing returning name",
      );

      if (marker.rows.length) {
        const sharp = (await import("sharp")).default;
        const scenes = [
          "Waste bags beside the pavement",
          "Rubbish spilling from a bin",
          "Pavement after cleanup",
        ];
        for (const [index, title] of scenes.entries()) {
          const path = "demo/practice-" + index + ".jpg";
          const scene = `<svg width="640" height="360" xmlns="http://www.w3.org/2000/svg">
          <rect width="640" height="360" fill="#daeef6"/><rect y="240" width="640" height="120" fill="#adc0cc"/>
          <path fill="#038775" d="M243 130h145l-14 142H257Z"/><path stroke="#123451" stroke-width="16" d="M230 126h172"/>
          ${index === 2 ? "" : '<g fill="#243b53"><circle cx="215" cy="255" r="42"/><circle cx="168" cy="261" r="36"/></g>'}
          ${index === 1 ? '<path fill="#243b53" d="M248 118l30-42 44 24 31-34 34 52Z"/>' : ""}
          <g fill="#102745" text-anchor="middle" font-size="24" font-family="Arial"><text x="320" y="44">DEMO ONLY</text><text x="320" y="334">${title}</text></g></svg>`;
          const jpeg = await sharp(Buffer.from(scene)).jpeg().toBuffer();
          await tx.query(
            "insert into local_evidence values($1,$2,'image/jpeg')",
            [path, new Uint8Array(jpeg)],
          );
          if (index === 2) {
            await tx.query(
              "insert into pilot_proofs(incident_id,latitude,longitude,media) select id,latitude,longitude,$1 from pilot_incidents where id='d30c0000-cafe-4000-8000-000000000001' and sample",
              [path],
            );
          } else {
            const [area, lat, lng, kind] = mumbaiSamples[index];
            await tx.query(
              "insert into pilot_reports(receipt_hash,area,category,description,latitude,longitude,media,created_at) values($1,$2,$3,$4,$5,$6,$7,now()-$8::int*interval '1 hour')",
              [
                randomUUID(),
                area,
                categories[kind],
                "Demo - " + title,
                lat,
                lng,
                path,
                index ? 2 : 27,
              ],
            );
          }
        }
        await tx.query(
          "insert into pilot_messages(topic,body) values('Demo enquiry','How can our group help with waste collection in Colaba?')",
        );
      }
      if (setup.rows.length) {
        await tx.query(
          "update pilot_incidents set status='Forwarded',authority='Demo ward office',updated_at=now()-interval '9 days' where id='d30c0004-cafe-4000-8000-000000000001' and sample and status='Verified'",
        );
        await tx.query(
          "insert into pilot_events(actor,incident_id,action,note,created_at) select $1,id,status,'Demo handoff',updated_at from pilot_incidents where id='d30c0004-cafe-4000-8000-000000000001' and sample and status='Forwarded'",
          [staffId],
        );
        await tx.query(
          "insert into local_evidence select 'demo/original.jpg',contents,mime from local_evidence where path='demo/practice-0.jpg'",
        );
        await tx.query(
          "insert into pilot_reports(receipt_hash,area,category,description,latitude,longitude,media,incident_id,created_at) select $1,area,category,'Demo - Waste bags beside the pavement',latitude,longitude,'demo/original.jpg',id,created_at from pilot_incidents where sample and id='d30c0000-cafe-4000-8000-000000000001'",
          [randomUUID()],
        );
        const colleague = randomUUID();
        await tx.query("insert into auth.users values($1)", [colleague]);
        await tx.query(
          "insert into pilot_staff(id,display_name) values($1,'Meera · Demo')",
          [colleague],
        );
        for (const [index, stage] of [
          [5, "Authority reports resolved"],
          [8, "Disputed"],
        ] as const) {
          const id = "d30c000" + index + "-cafe-4000-8000-000000000001";
          await tx.query(
            "update pilot_incidents set status=$1,authority='Demo ward office',updated_at=now()-interval '2 days' where id=$2 and sample and status<>'Confirmed resolved'",
            [stage, id],
          );
          await tx.query(
            "insert into pilot_events(actor,incident_id,action,note,created_at) select $1,id,status,'Demo site inspection',updated_at from pilot_incidents where id=$2 and sample",
            [staffId, id],
          );
        }
        for (const index of [1, 4, 5, 7, 8, 10]) {
          const id =
            "d30c000" + index.toString(16) + "-cafe-4000-8000-000000000001";
          await tx.query("select pilot_assign($1,$2,$3,$4,0)", [
            staffId,
            id,
            index % 2 ? colleague : staffId,
            index === 8 || index === 1 ? "Urgent" : "High",
          ]);
        }
        for (const index of [4, 6, 7, 9, 10]) {
          const [area, lat, lng, kind] = mumbaiSamples[index];
          const path = "demo/inbox-" + index + ".jpg";
          await tx.query(
            "insert into local_evidence select $1,contents,mime from local_evidence where path='demo/practice-0.jpg'",
            [path],
          );
          await tx.query(
            "insert into pilot_reports(receipt_hash,area,category,description,latitude,longitude,media,created_at,owner_id,source) values($1,$2,$3,$4,$5,$6,$7,now()-$8::int*interval '1 hour',$9,$10)",
            [
              randomUUID(),
              area,
              categories[kind],
              "Demo - " +
                categories[kind] +
                " obstructing a footpath in " +
                area,
              lat,
              lng,
              path,
              index * 4,
              index === 6 ? staffId : index === 7 ? colleague : null,
              index % 2 ? "Instagram" : "Web",
            ],
          );
        }
        const paired = "demo/site.pair.jpg";
        for (const before of [true, false])
          await tx.query(
            "insert into local_evidence select $1,contents,mime from local_evidence where path=$2",
            [
              (before ? "before-" : "") + paired,
              before ? "demo/practice-0.jpg" : "demo/practice-2.jpg",
            ],
          );
        await tx.query(
          "insert into pilot_proofs(incident_id,latitude,longitude,media,consent) select id,latitude+0.00008,longitude,$1,true from pilot_incidents where sample and id='d30c0005-cafe-4000-8000-000000000001' and status<>'Confirmed resolved'",
          [paired],
        );
      }
      const sprint = await tx.query(
        "insert into local_versions values ('practice-investigation-v1') on conflict do nothing returning name",
      );
      if (sprint.rows.length) {
        for (const [name, ward, tier, contact] of [
          ["Demo Fort sanitation office", "A", "Ward", "fort@example.invalid"],
          [
            "Demo Andheri waste office",
            "K/E",
            "Ward",
            "andheri@example.invalid",
          ],
          [
            "Demo Mumbai supervisor",
            "All",
            "Supervisor",
            "supervisor@example.invalid",
          ],
          [
            "Demo city coordination desk",
            "All",
            "City",
            "city@example.invalid",
          ],
        ]) {
          await tx.query(
            "select pilot_investigate($1,$2,'Office added',$3::jsonb)",
            [
              staffId,
              randomUUID(),
              JSON.stringify({
                name,
                ward,
                tier,
                contact,
                department: "Solid waste",
              }),
            ],
          );
        }
        await tx.query(
          "update pilot_reports r set area=i.area,latitude=i.latitude+0.00007,description='Demo - Waste bags beside the pavement near the crossing' from pilot_incidents i where i.id='d30c0000-cafe-4000-8000-000000000001' and i.sample and r.media='demo/practice-0.jpg' and not r.rejected and r.incident_id is null",
        );
        await tx.query(
          "insert into pilot_journal(incident_id,actor,office_id,office,action,note,channel,reference,created_at) select i.id,$1,o.id,o.name,'Reminder','Demo follow-up awaiting a response','Email','DEMO-017',now()-interval '4 days' from pilot_incidents i,pilot_offices o where i.sample and i.id='d30c0007-cafe-4000-8000-000000000001' and o.contact='city@example.invalid'",
          [staffId],
        );
        await tx.query(
          "insert into pilot_journal(incident_id,actor,action,note) select id,$1,'Private note','Demo inspection. Compare the original pavement with the new photo before linking.' from pilot_incidents where sample and id='d30c0000-cafe-4000-8000-000000000001'",
          [staffId],
        );
      }
      // Enrich only the original fictional fixtures, once, inside the practice transaction.
      const performanceSeed = await tx.query(
        "insert into local_versions values ('practice-performance-v1') on conflict do nothing returning name",
      );
      if (performanceSeed.rows.length) {
        for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13]) {
          const id =
            "d30c000" + n.toString(16) + "-cafe-4000-8000-000000000001";
          const office = [4, 5, 6, 13].includes(n)
            ? "andheri"
            : n % 2
              ? "city"
              : "supervisor";
          await tx.query(
            `with routed as (
          update pilot_incidents i set authority=o.name from pilot_offices o
          where i.id=$1 and i.sample and i.authority='Demo ward office' and o.contact=$2
          and not exists(select 1 from pilot_journal j where j.incident_id=i.id and j.action='Handoff')
          returning i.id,i.created_at,o.id as office_id,o.name)
          insert into pilot_journal(incident_id,actor,office_id,office,action,note,channel,reference,created_at)
          select r.id,$3,r.office_id,r.name,'Handoff','Practice handoff','Municipal portal',$4,
          coalesce((select min(e.created_at) from pilot_events e where e.incident_id=r.id and action='Forwarded'),r.created_at+interval '1 hour') from routed r`,
            [id, office + "@example.invalid", staffId, "DEMO-FILE-" + n],
          );
          if (n === 8) {
            await tx.query(
              `insert into pilot_events(incident_id,actor,action,note,created_at)
              select incident_id,$2,'Authority reports resolved','Demo completion claim',created_at+interval '21 days' from pilot_journal where incident_id=$1 and reference='DEMO-FILE-8'`,
              [id, staffId],
            );
            await tx.query(
              `insert into pilot_events(incident_id,actor,action,note,created_at)
            select incident_id,$2,'Forwarded','Demo initial filing',created_at from pilot_journal where incident_id=$1 and reference='DEMO-FILE-8'`,
              [id, staffId],
            );
            await tx.query(
              `insert into pilot_journal(incident_id,actor,office_id,office,action,note,channel,reference,created_at)
            select incident_id,actor,office_id,office,'Escalation','Demo reinspection','Email','DEMO-ESC-8',created_at+interval '14 days' from pilot_journal where incident_id=$1 and reference='DEMO-FILE-8'`,
              [id],
            );
          }
          if ([2, 3, 6, 11].includes(n)) {
            await tx.query(
              `update pilot_events e set created_at=i.created_at+($2::int+1)*interval '1 hour' from pilot_incidents i where i.sample and i.id=$1 and e.incident_id=i.id and e.note='Illustrative case' and e.action in ('In progress','Acknowledged')`,
              [id, n * 3],
            );
          }
        }
      }
      const participation = await tx.query(
        "insert into local_versions values ('practice-community-v1') on conflict do nothing returning name",
      );
      if (participation.rows.length) {
        for (const [n, count] of [
          [0, 8],
          [1, 5],
          [4, 3],
          [7, 4],
          [10, 1],
        ]) {
          const target =
            "d30c000" + n.toString(16) + "-cafe-4000-8000-000000000001";
          await tx.query(
            "insert into pilot_support(incident_id,visitor) select id,repeat(md5(k::text),2) from pilot_incidents cross join generate_series(1,$2::int) k where sample and id=$1 and status<>'Confirmed resolved'",
            [target, count],
          );
        }
        await tx.query(
          "insert into pilot_volunteers(visitor,alias,kind) values(repeat('x',64),'Demo neighbourhood group','Group')",
        );
        await tx.query(
          "insert into pilot_plans(incident_id,visitor,planned) select id,repeat('x',64),(now() at time zone 'Asia/Kolkata')::date+1 from pilot_incidents where sample and id='d30c0001-cafe-4000-8000-000000000001' and status<>'Confirmed resolved'",
        );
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
