import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
const env = process.env;
const url = env.NEXT_PUBLIC_SUPABASE_URL;
assert.match(url ?? "", /^https:\/\/[a-z0-9]+\.supabase\.co$/);
const client = (key) =>
  createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
const server = client(env.SUPABASE_SERVICE_ROLE_KEY);
const anon = client(env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
for (const table of [
  "pilot_reports",
  "pilot_incidents",
  "pilot_staff",
  "pilot_proofs",
  "pilot_messages",
  "pilot_events",
  "pilot_dispatches",
  "pilot_assignments",
  "pilot_offices",
  "pilot_journal",
  "pilot_plans",
  "pilot_volunteers",
  "pilot_support",
]) {
  const { error, count } = await server
    .from(table)
    .select("*", { count: "exact" })
    .limit(0);
  assert.ok(
    !error,
    table +
      " server read failed " +
      error?.code +
      (error?.code === "PGRST205"
        ? " (check migrations and API schema cache)"
        : ""),
  );
  const denied = await anon.from(table).select("*").limit(0);
  assert.ok(
    [401, 403].includes(denied.status),
    table + " unexpected anonymous response " + denied.status,
  );
  console.log(table, count, "rows, private");
}
const { data: bucket } = await server.storage.getBucket("pilot-evidence");
assert.equal(bucket?.public, false);
assert.equal(Number(bucket.file_size_limit), 20971520);
console.log("Private 20 MiB evidence bucket verified.");
const { error: schema } = await server
  .from("pilot_incidents")
  .select("id,latitude,longitude,radius_m,proof_id,sample,pilot_reports(id)")
  .limit(0);
assert.ok(!schema, "Incident relation unavailable " + schema?.code);
const { count } = await server
  .from("pilot_incidents")
  .select("id", { head: true, count: "exact" })
  .eq("sample", true);
assert.equal(count, 0);
console.log("Incident relation verified. No demo cases.");
