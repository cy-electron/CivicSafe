// Read-only rollout checks. Supply the HTTPS origin and the expected intake state.
import assert from "node:assert/strict";
const base = new URL(process.argv[2] || "https://civicsafe-kcix.onrender.com");
assert.equal(base.protocol, "https:");
const mode = process.argv[3] || "closed";
assert.ok(["open", "closed"].includes(mode));
async function get(path, status = 200) {
  const response = await fetch(new URL(path, base), {
    redirect: "error",
    signal: AbortSignal.timeout(90000),
  });
  assert.equal(response.status, status, path + " returned " + response.status);
  return response;
}
const health = await (await get("/api/health")).json();
assert.equal(health.ready, true);
assert.equal(health.mode, "supabase");
assert.equal(health.intake, mode === "open", "Unexpected intake state");
console.log("Supabase ready. Intake", mode);
const sitemap = await (await get("/sitemap.xml")).text();
for (const path of ["/", "/report", "/transparency", "/community", "/about"]) {
  const url = new URL(path, base).href;
  assert.ok(
    sitemap.includes("<loc>" + url + "</loc>"),
    "Missing sitemap entry for " + path,
  );
  const page = await get(path);
  assert.match(page.headers.get("content-security-policy") || "", /nonce-/);
  const html = await page.text();
  const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
  assert.ok(
    canonical && new URL(canonical).href === url,
    "Check SITE_URL for " + path,
  );
  assert.ok(!html.includes("Local preview · Test data only"));
}
assert.ok(
  (await (await get("/robots.txt")).text()).includes(
    base.origin + "/sitemap.xml",
  ),
);
for (const path of ["/admin", "/municipal", "/dashboard"]) {
  assert.match(
    await (await get(path)).text(),
    /name="robots" content="noindex/,
  );
}
await get("/api/admin", 403);
await get("/api/municipal", 403);
const { incidents } = await (await get("/api/report/stats")).json();
assert.ok(
  Array.isArray(incidents) &&
    incidents.every(
      (c) =>
        !c.sample &&
        !("description" in c) &&
        !("receipt_hash" in c) &&
        !("media" in c),
    ),
);
console.log(
  "Public pages, SEO, headers, anonymous access checks and register passed.",
);
