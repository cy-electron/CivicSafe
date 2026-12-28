import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
const base = "http://127.0.0.1:32257",
  key = crypto.randomUUID();
const dir = fs.mkdtempSync(".civicsafe-ops-");
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "32257",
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
  assert.deepEqual(
    [q.reports.length, q.incidents.length, q.proofs.length, q.team.length],
    [7, 14, 2, 2],
  );
  assert.equal(new Set(q.incidents.map((i) => i.status)).size, 7);
  const i = q.incidents.find((x) => x.status === "Disputed");
  const d = {
    operation: "Assign",
    target: i.id,
    priority: "High",
    owner: q.staff,
    revision: i.revision,
  };
  assert.equal(await post({ ...d, priority: "Bad" }), 400);
  assert.equal(await post({ ...d, owner: crypto.randomUUID() }), 409);
  assert.equal(
    await post({
      ...d,
      target: q.incidents.find((v) => v.status === "Confirmed resolved").id,
      revision: 0,
    }),
    409,
  );
  assert.deepEqual((await Promise.all([post(d), post(d)])).sort(), [200, 409]);
  assert.equal(q.offices.length, 4);
  const supervisor = q.offices.find((o) => o.tier === "Supervisor"),
    ward = q.offices.find((o) => o.tier === "Ward");
  const contact = (task, office) => ({
    operation: task.next_step,
    target: task.incident_id,
    updated: q.incidents.find((x) => x.id === task.incident_id).updated_at,
    office: office.id,
    revision: office.revision,
    channel: "Email",
    reference: "TEST-081",
    completed: true,
    detail: "Synthetic reviewer phone record",
  });
  const step = q.schedule.find((t) => t.next_step === "Escalation");
  assert.equal(await post(contact(step, ward)), 409);
  assert.equal(
    await post({ ...contact(step, supervisor), completed: false }),
    400,
  );
  assert.equal(await post({ ...contact(step, supervisor), revision: 9 }), 409);
  assert.equal(
    await post({ ...contact(step, supervisor), operation: "Reminder" }),
    409,
  );
  const upcoming = q.schedule.find((t) => Date.parse(t.due_at) > Date.now());
  assert.equal(await post(contact(upcoming, supervisor)), 409);
  const reminder = q.schedule.find(
    (t) => t.next_step === "Reminder" && Date.parse(t.due_at) < Date.now(),
  );
  assert.deepEqual(
    (
      await Promise.all([
        post(contact(reminder, ward)),
        post(contact(reminder, ward)),
      ])
    ).sort(),
    [200, 409],
  );
  const after = (await get()).schedule.find(
    (t) => t.incident_id === reminder.incident_id,
  );
  assert.equal(after.next_step, "Escalation");
  assert(Date.parse(after.due_at) > Date.now() + 71 * 3600000);
  assert.equal(
    await post({ operation: "Private note", target: i.id, detail: " " }),
    409,
  );
  console.log("Deadline, reminder, escalation and stale office checks passed");
  const publicData = await (await fetch(base + "/api/report/stats")).text();
  assert(
    !publicData.includes(q.staff) &&
      !publicData.includes("Meera") &&
      !publicData.includes("owner_id") &&
      !publicData.includes("example.invalid") &&
      !publicData.includes("TEST-081") &&
      !publicData.includes("Demo inspection"),
  );
  console.log("Queue, concurrency, visibility and closed case checks passed");
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(9000);
  await p.goto(base + "/admin", { waitUntil: "networkidle" });
  const button = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  const nav = async (name) => {
    await p.locator("aside nav a").filter({ hasText: name }).click();
    await p.getByRole("heading", { level: 1, name, exact: true }).waitFor();
  };
  await p.fill("input[name=password]", key);
  await button("Sign in");
  await p.locator(".metrics").waitFor();
  await p.screenshot({ path: dir + "/desktop.png" });
  await nav("Volunteers");
  await p.getByText(/Demo neighbourhood group/).waitFor();
  await nav("Report inbox");
  await p.getByLabel("Source", { exact: true }).selectOption("Instagram");
  assert.equal(await p.locator(".opsContent>article").count(), 2);
  await button("Reset");
  await button("View evidence");
  await p.locator("dialog img").evaluate((i) => i.decode());
  await button("Close");
  await nav("Cases");
  await p.getByLabel("Search work").fill(i.id.slice(0, 8));
  await p
    .locator("select[name=owner]")
    .selectOption(q.team.find((v) => v.id !== q.staff).id);
  await p.locator("select[name=priority]").selectOption("Urgent");
  await button("Save assignment");
  await p.getByText("Assignment saved.").waitFor();
  const saved = (await get()).incidents.find((x) => x.id === i.id);
  assert.equal(saved.priority, "Urgent");
  assert.notEqual(saved.owner_id, q.staff);
  await button("Reset");
  await p
    .getByLabel("Status", { exact: true })
    .selectOption("Confirmed resolved");
  assert.equal(await p.locator(".caseItem").count(), 7);
  await nav("Verification");
  for (const b of await p
    .getByRole("button", { name: "Review cleanup photo" })
    .all())
    await b.click();
  await p.getByText("Original report · private").waitFor();
  await p.getByText("Before · contributor photo").waitFor();
  for (const img of await p.getByAltText("Before cleanup").all())
    await img.evaluate((i) => i.decode());
  assert.equal(await p.getByAltText("Before cleanup").count(), 2);
  await p
    .getByAltText("Pending cleanup evidence")
    .first()
    .evaluate((i) => i.decode());
  p.on("dialog", (dialog) => dialog.accept());
  await nav("Authorities");
  await button("Edit office");
  const officeForm = p.locator(".officeForm");
  await officeForm.locator("[name=contact]").fill("edited@example.invalid");
  await button("Save office");
  await p.getByText(/edited@example.invalid/).waitFor();
  const edited = (await get()).offices.find(
    (o) => o.contact === "edited@example.invalid",
  );
  assert.equal(
    await post({
      target: edited.id,
      operation: "Office archived",
      revision: 1,
    }),
    409,
  );
  await button("Archive");
  await p.getByText(/edited@example.invalid/).waitFor({ state: "hidden" });
  await button("Archived offices");
  await button("Restore");
  await button("Active offices");
  await p.getByText(/edited@example.invalid/).waitFor();
  await nav("Escalations");
  await p.getByLabel("Deadline filter").selectOption("Escalation");
  await p.locator("a.opsRow").first().click();
  await button("Record Escalation");
  await p.locator("select[name=office]").selectOption({ index: 1 });
  await p.fill("input[name=reference]", "TEST-119");
  await p.locator("input[name=completed]").check();
  await p.fill("[name=detail]", "Supervisor contacted for inspection");
  await button("Save decision");
  await p
    .getByText(/TEST-119/)
    .first()
    .waitFor();
  await nav("Report inbox");
  await p
    .getByLabel("Duplicates", { exact: true })
    .selectOption("Possible case matches");
  await p.getByLabel("Search work").fill("crossing");
  await p.getByText("Possible duplicates", { exact: true }).waitFor();
  await button("Claim");
  await button("Link to CS-D30C0000");
  await p.getByText("30 m", { exact: true }).first().waitFor();
  const linked = (await get()).incidents.find((x) =>
    x.id.startsWith("d30c0000"),
  );
  assert.equal(linked.radius_m, 30);
  assert.equal(linked.pilot_reports.length, 2);
  await button("Inspect location");
  await p.locator(".caseMap").waitFor();
  await p.getByText("Add private note", { exact: true }).click();
  await p.getByLabel("Investigation note").fill("Internal test inspection");
  await button("Save private note");
  await p.getByText("Changes saved.").waitFor();
  await p.getByText(/Investigation timeline/).click();
  await p
    .getByText(/Internal test inspection/)
    .first()
    .waitFor();
  await p.screenshot({ path: dir + "/case.png", fullPage: true });
  console.log(
    "Directory, follow-up, duplicate link, map and investigation checks passed",
  );
  await p.setViewportSize({ width: 360, height: 800 });
  for (const name of [
    "Overview",
    "Report inbox",
    "Cases",
    "Verification",
    "Messages",
    "Analytics",
    "Activity",
    "Authorities",
    "Escalations",
    "Volunteers",
  ]) {
    await nav(name);
    if (name === "Overview") await p.screenshot({ path: dir + "/mobile.png" });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      name + " overflow",
    );
  }
  await button("Sign out");
  await p.getByRole("heading", { name: "Reviewer sign-in" }).waitFor();
  assert.deepEqual(errors, []);
  console.log("Operations browser tests passed", dir);
} finally {
  await browser?.close();
  child.kill();
}
