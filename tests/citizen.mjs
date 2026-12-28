import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
const base = "http://127.0.0.1:32276",
  key = crypto.randomUUID();
const dir = fs.mkdtempSync(".civicsafe-citizen-");
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "32276",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      CIVIC_LOCAL: "yes",
      CIVIC_SAMPLES: "yes",
      CIVIC_PRACTICE: "yes",
      CIVIC_DATA: dir,
      CIVIC_KEY: key,
      PILOT_INTAKE: "open",
    },
  },
);
const headers = {
  Authorization: "Bearer " + key,
  "Content-Type": "application/json",
};
const get = async () => {
  const res = await fetch(base + "/api/admin", { headers });
  assert.equal(res.status, 200);
  return res.json();
};
const post = async (data) =>
  (
    await fetch(base + "/api/admin", {
      headers,
      method: "POST",
      body: JSON.stringify(data),
    })
  ).status;
let browser;
try {
  for (let n = 0; n < 40; n++) {
    if (
      await fetch(base + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await new Promise((r) => setTimeout(r, 500));
  }
  assert.equal((await fetch(base + "/api/admin")).status, 403);
  const q = await get();

  const target = q.incidents.find((i) => i.id.startsWith("d30c0000")).id;
  const another = q.incidents.find((i) => i.id.startsWith("d30c0004")).id;
  const closed = q.incidents.find((i) => i.status === "Confirmed resolved").id;
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const c = await browser.newContext({
    viewport: { width: 390, height: 850 },
    geolocation: { latitude: 18.934, longitude: 72.835 },
    permissions: ["geolocation"],
  });
  const p = await c.newPage(),
    errors = [];
  p.setDefaultTimeout(12000);
  p.on("pageerror", (e) => errors.push(e.message));
  const go = async (path) => {
    await p.goto(base + path, { waitUntil: "domcontentloaded" });
    await p.waitForTimeout(750);
  };
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const seen = (text) => p.getByText(text, { exact: false }).first().waitFor();
  const fits = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      p.url() + " overflow",
    );
  const endpoint = base + "/api/participation";
  const other = await browser.newContext();
  const write = async (ctx, command, fields = {}) =>
    (
      await ctx.request.post(endpoint, { data: { target, command, ...fields } })
    ).status();
  const read = async (ctx) => (await ctx.request.get(endpoint)).json();
  const before = await read(other);
  assert.equal(before.support[target].count, 8);
  assert.equal(
    await write(other, "Plan", { day: before.today, agree: true }),
    409,
  );
  assert.equal(await write(other, "Support", { target: closed }), 409);
  assert.equal(
    await write(other, "Register", {
      alias: "Other",
      kind: "Group",
      agree: true,
    }),
    200,
  );
  assert.equal(
    await write(other, "Plan", { day: "2000-01-01", agree: true }),
    409,
  );
  await go("/");
  await fits();
  await p.screenshot({ path: dir + "/home.png" });
  await p.getByLabel("Search local cases").fill("CS-D30C0000");
  await p.locator(".quickResults a").first().click();
  await click("Support this case");
  await seen("9 supporters");
  await fits();
  assert.equal(await write(c, "Support"), 200);
  assert.equal((await read(c)).support[target].count, 9);
  await p.getByText("Plan a cleanup", { exact: true }).click();
  await p.locator("input[name=alias]").fill("Quiet Crew");
  await p.locator(".volunteer select[name=kind]").selectOption("Group");
  await p.locator(".volunteer input[type=checkbox]").check();
  await click("Register volunteer");
  await seen("Choose a cleanup day");
  await p.locator(".volunteer input[type=checkbox]").check();
  await click("Confirm cleanup plan");
  await seen("Your cleanup");
  await fits();
  await p
    .locator(".participate")
    .screenshot({ path: dir + "/participate.png" });
  const snapshot = await read(other);
  assert(!JSON.stringify(snapshot).includes("Quiet Crew"));
  assert.equal(snapshot.plans[target].id, null);
  assert.equal(snapshot.plans[target].mine, false);
  assert.equal(
    await write(other, "Plan", { day: before.today, agree: true }),
    409,
  );
  assert.equal(
    await write(c, "Plan", { target: another, day: before.today, agree: true }),
    409,
  );
  const plan = (await get()).plans.find((x) => x.incident_id === target);
  assert.equal(plan.alias, "Quiet Crew");
  assert.equal(await write(other, "Cancel", { plan: plan.id }), 409);
  const [card] = await Promise.all([
    p.waitForEvent("download"),
    click("Download case card"),
  ]);
  const image = fs.readFileSync(await card.path());
  assert.equal(image.readUInt32BE(16), 1080);
  assert.equal(image.readUInt32BE(20), 1080);
  await go("/dashboard");
  await seen("Your plan");
  await fits();
  await p.locator("input[name=receipt]").fill("cs-d30c0000");
  await click("Check status");
  await seen("View CS-D30C0000");
  await go("/report");
  await click("Use my location");
  await seen("Is this the same issue");
  await fits();
  await go("/community");
  await seen("Where can I help");
  await seen("Cleanup rates by ward");
  await p.locator(".citizenGallery input[type=range]").first().waitFor();
  await fits();
  await go("/cases/" + target);
  await click("Cancel plan");
  await seen("Your plan was cancelled");
  await click("Remove support");
  await seen("8 supporters");
  await go("/dashboard");
  await p.getByText("Manage my data").click();
  p.once("dialog", (d) => d.accept());
  await click("Remove participation data");
  await p.waitForTimeout(800);
  assert.equal((await read(c)).profile, null);
  assert.equal(
    await post({
      target: q.plans[0].id,
      operation: "Release plan",
      reason: "Test cancellation",
    }),
    200,
  );
  assert.equal(
    await post({
      target: q.plans[0].id,
      operation: "Release plan",
      reason: "Stale cancellation",
    }),
    409,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Citizen search, support, registration, privacy, scheduling, tracking, gallery, cards, mobile and moderation passed",
    dir,
  );
} finally {
  await browser?.close();
  child.kill();
}
