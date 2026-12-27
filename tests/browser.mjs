import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const fs = require("fs"),
  { chromium } = require("playwright-core"),
  { spawn } = require("node:child_process"),
  assert = require("node:assert/strict"),
  sharp = require("sharp");
(async () => {
  const folder = fs.mkdtempSync(".civicsafe-check-"),
    key = crypto.randomUUID(),
    base = "http://127.0.0.1:32187";
  const child = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "32187",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        CIVIC_LOCAL: "yes",
        CIVIC_DATA: folder,
        CIVIC_KEY: key,
        PILOT_INTAKE: "open",
        CIVIC_SAMPLES: "no",
        META_APP_SECRET: key,
        SOCIAL_INGEST_TOKEN: key + "-test",
      },
    },
  );
  let browser;
  try {
    for (let n = 0; n < 40; n++) {
      await new Promise((r) => setTimeout(r, 200));
      try {
        const response = await fetch(base + "/api/report/stats");
        console.log(
          "stats",
          response.status,
          (await response.text()).slice(0, 120),
        );
        break;
      } catch {}
    }
    browser = await chromium.launch({ channel: "chrome", headless: true });
    const context = await browser.newContext({
      viewport: { width: 1360, height: 900 },
      geolocation: { latitude: 19.1197, longitude: 72.8464 },
      permissions: ["geolocation"],
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on("pageerror", (e) => console.log(e.message.slice(0, 150)));
    page.on("response", (r) => {
      if (r.url().startsWith(base + "/api/"))
        console.log(r.status(), r.url().split("?")[0]);
    });
    const go = async (p) => {
      await page.goto(base + p, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(550);
    };
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).first().click();
    const see = (text) =>
      page.getByText(text, { exact: false }).first().waitFor();
    const notification = JSON.stringify({
      object: "instagram",
      entry: [
        {
          changes: [
            {
              field: "mentions",
              value: { media_id: "123", username: "do-not-save" },
            },
          ],
        },
      ],
    });
    const sig =
      "sha256=" +
      require("node:crypto")
        .createHmac("sha256", key)
        .update(notification)
        .digest("hex");
    assert.equal(
      (
        await fetch(base + "/api/social", {
          method: "POST",
          body: notification,
        })
      ).status,
      403,
    );
    for (let i = 0; i < 2; i++)
      assert.equal(
        (
          await fetch(base + "/api/social", {
            method: "POST",
            body: notification,
            headers: { "x-hub-signature-256": sig },
          })
        ).status,
        200,
      );
    const inbox = await (
      await fetch(base + "/api/admin", {
        headers: { Authorization: "Bearer " + key },
      })
    ).json();
    assert.equal(inbox.messages.length, 1);
    assert.ok(!JSON.stringify(inbox).includes("do-not-save"));
    await go("/");
    await see("India overview");
    await page.screenshot({ path: ".civicsafe-browser-home.png" });
    await click("Greater Mumbai");
    await go("/report");
    await page
      .locator("textarea")
      .fill("Synthetic test waste near a public bin");
    await page.locator("input[type=file]").setInputFiles({
      name: "test.png",
      mimeType: "image/png",
      buffer: await sharp({
        create: { width: 110, height: 60, channels: 3, background: "green" },
      })
        .png()
        .toBuffer(),
    });
    await click("Use my location");
    await see("Suggested ward");
    await click("Submit for review");
    await see("Received for review");
    const receipt = await page.locator("code").innerText();
    await go("/contact");
    await page.locator("textarea").fill("Please check this synthetic example");
    await click("Send to review inbox");
    await see("Your message is in");
    await go("/admin");
    await page.locator("input[type=password]").fill(key);
    await click("Sign in");
    await see("Synthetic test waste");
    await click("Mark handled");
    await click("View evidence");
    await page.locator("dialog img").evaluate((i) => i.decode());
    await click("Close");
    await click("Claim");
    await click("Create incident");
    page.on("dialog", (d) => d.accept("Test reference"));
    for (const action of [
      "Forwarded",
      "Acknowledged",
      "In progress",
      "Authority reports resolved",
    ]) {
      await click("Record " + action);
      if (action === "Forwarded")
        await page.locator("input[name=office]").fill("Synthetic office");
      await page.locator("textarea[name=detail]").fill("Private test note");
      await click("Save decision");
    }
    await see("Record Disputed");
    const adminPage = page;
    const resident = await page.context().newPage();
    const incident = (await (await fetch(base + "/api/report/stats")).json())
      .incidents[0];
    assert.equal(incident.radius_m, 20);
    const auth = { Authorization: "Bearer " + key };
    const premature = await fetch(base + "/api/admin", {
      method: "POST",
      headers: auth,
      body: JSON.stringify({
        target: incident.id,
        operation: "Confirmed resolved",
        detail: "bypass",
      }),
    });
    assert.equal(premature.status, 409);
    await resident.goto(base + "/cases/" + incident.id);
    const image = await sharp({
      create: { width: 180, height: 120, channels: 3, background: "orange" },
    })
      .png()
      .toBuffer();
    const incoming = new FormData();
    for (const [k, v] of Object.entries({
      source: "Instagram",
      postId: "123",
      description: "Synthetic private caption",
      receipt: crypto.randomUUID(),
      latitude: "19.1197",
      longitude: "72.8464",
      category: "Plastic waste",
    }))
      incoming.set(k, v);
    incoming.set(
      "media",
      new Blob([image], { type: "image/png" }),
      "social.png",
    );
    const submitSocial = (headers) =>
      fetch(base + "/api/report", { method: "POST", headers, body: incoming });
    assert.equal((await submitSocial({})).status, 403);
    assert.equal(
      (await submitSocial({ Authorization: "Bearer " + key + "-test" })).status,
      201,
    );
    assert.equal(
      (await submitSocial({ Authorization: "Bearer " + key + "-test" })).status,
      409,
    );
    const publicFeed = await (await fetch(base + "/api/report/stats")).text();
    assert.ok(
      !publicFeed.includes("Synthetic private caption") &&
        !publicFeed.includes("Instagram"),
    );
    const wrong = new FormData();
    wrong.set("incident", incident.id);
    wrong.set("latitude", "19.12");
    wrong.set("longitude", "72.8464");
    wrong.set("photo", new Blob([image], { type: "image/png" }), "after.png");
    assert.equal(
      (await fetch(base + "/api/proof", { method: "POST", body: wrong }))
        .status,
      422,
    );
    await resident.locator("input[type=file]").setInputFiles({
      name: "after.png",
      mimeType: "image/png",
      buffer: image,
    });
    await resident.getByText("Check my location").click();
    await resident.getByRole("checkbox").check();
    await resident.getByText("Send proof for review").click();
    await resident.getByText(/Photo received/).waitFor();
    assert.equal(
      (await fetch(base + "/api/proof?case=" + incident.id)).status,
      404,
    );
    await adminPage.bringToFront();
    await click("Refresh");
    await click("Review cleanup photo");
    await page.getByText(/I checked the original/).click();
    await page.getByText(/I checked for faces/).click();
    await click("Confirm cleanup");
    await see("0 cleanup submissions");
    assert.equal(
      (await fetch(base + "/api/proof?case=" + incident.id)).status,
      200,
    );
    await resident.close();
    await go("/dashboard");
    await page.locator("input").fill(receipt);
    await click("Check status");
    await see("Confirmed resolved");
    await go("/transparency");
    await see("100%");
    assert.ok(
      !(await page.locator("body").innerText()).includes(
        "Synthetic test waste",
      ),
    );
    await page.setViewportSize({ width: 390, height: 850 });
    for (const path of [
      "/",
      "/report",
      "/dashboard",
      "/transparency",
      "/admin",
      "/contact",
      "/about",
    ]) {
      await go(path);
      if (path === "/")
        await page.screenshot({ path: ".civicsafe-browser-mobile.png" });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
        path,
      );
    }
    console.log("Full UI passed");
  } finally {
    if (browser) await browser.close();
    child.kill();
  }
})().catch((e) => {
  console.error(e.message.slice(0, 500));
  process.exitCode = 1;
});
