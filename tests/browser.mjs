import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const fs = require("fs"),
  { chromium } = require("playwright-core"),
  { spawn } = require("node:child_process"),
  assert = require("node:assert/strict"),
  sharp = require("sharp");
(async () => {
  fs.mkdirSync(".civicsafe", { recursive: true });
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
        CIVIC_OFFICER_KEY: key + "-officer",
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
    page.setDefaultTimeout(18000);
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
    async function checkMap() {
      await see("Fit Mumbai");
      assert.equal(await page.getByText("India overview").count(), 0);
      const zoomOut = page.locator(".leaflet-control-zoom-out");
      await zoomOut.waitFor();
      for (
        let i = 0;
        i < 6 && (await zoomOut.getAttribute("aria-disabled")) !== "true";
        i++
      ) {
        await zoomOut.click();
        await page.waitForTimeout(350);
      }
      assert.equal(await zoomOut.getAttribute("aria-disabled"), "true");
      await page
        .locator('img.leaflet-tile[src*="openstreetmap.org/7/"]')
        .first()
        .waitFor({ state: "attached" });
      await click("Fit Mumbai");
      await page
        .locator(".leaflet-control-zoom-out:not(.leaflet-disabled)")
        .waitFor();
    }
    await checkMap();
    await page.screenshot({ path: ".civicsafe-browser-home.png" });
    await go("/report");
    await context.addCookies([
      { url: base, name: "civic_language", value: "mr" },
    ]);
    await page.reload();
    assert.equal(await page.locator(".lang").count(), 0);
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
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
    const [savedReceipt] = await Promise.all([
      page.waitForEvent("download"),
      page.getByText("Download private receipt").click(),
    ]);
    assert(!savedReceipt.suggestedFilename().includes(receipt));
    await click("Check status");
    await see("Under review");
    assert.ok(!page.url().includes(receipt));
    await go("/contact");
    await page.locator("textarea").fill("Please check this synthetic example");
    await click("Send to review inbox");
    await see("Your message is in");
    await go("/admin");
    await page.locator("input[type=password]").fill(key);
    await click("Sign in");
    const section = async (name) =>
      page
        .getByRole("navigation", { name: "Reviewer queues" })
        .getByText(name, { exact: false })
        .click();
    await section("Analytics");
    await see("Review workload");
    await page.locator(".operations summary").first().click();
    await see("Where work is pending");
    await page.getByRole("navigation", { name: "Reviewer queues" }).waitFor();
    await page.screenshot({ path: ".civicsafe/reviewer-test.png" });
    await section("Authorities");
    await click("Add BMC MARG to directory");
    await see("BMC Solid Waste Management");
    await click("Add authority");
    for (const [name, value] of Object.entries({
      name: "Synthetic office",
      ward: "All",
      department: "Waste",
      contact: "test@example.invalid",
    }))
      await page.locator(".officeForm input[name=" + name + "]").fill(value);
    await click("Save office");
    await see("Synthetic office");
    await section("Messages");
    await click("Mark handled");
    await section("Report inbox");
    await see("Synthetic test waste");
    await click("View evidence");
    await page.locator("dialog img").evaluate((i) => i.decode());
    await click("Close");
    await click("Claim");
    await click("Create incident");
    page.on("dialog", (d) => d.accept("Test reference"));
    await page
      .getByRole("link", { name: "File with authority" })
      .first()
      .click();
    const desk = page.locator(".forward");
    await desk.getByLabel("Who maintains").selectOption("Street");
    await desk.locator("input[name=detail]").fill("Checked municipal street");
    await desk.getByRole("checkbox").check();
    await click("Reserve for filing");
    const complaint = await page
      .getByLabel("Complaint for the authority")
      .inputValue();
    assert.match(complaint, /Incident coordinates/);
    assert.doesNotMatch(complaint, /Synthetic test waste|@|http/);
    assert.equal(await desk.locator('a[href^="http"]').count(), 0);
    await page.getByRole("button", { name: "Open practice form" }).waitFor();
    assert.equal(await desk.getByText("Download form helper file").count(), 0);
    await desk.getByText("Prepare a photo attachment").click();
    await click("Load photo 1");
    await desk.locator("canvas").click();
    await desk.getByLabel(/permission to share/).check();
    const [photo] = await Promise.all([
      page.waitForEvent("download"),
      click("Download reviewed JPEG"),
    ]);
    assert(fs.statSync(await photo.path()).size > 50);
    await desk.getByLabel("Portal result").selectOption("Uncertain");
    await desk.locator("textarea[name=detail]").fill("Portal disconnected");
    await desk.locator("input[name=completed]").check();
    await click("Save attempt");
    await see("Do not submit again.");
    assert.equal(
      await page.getByLabel("Complaint for the authority").count(),
      0,
    );
    for (const outcome of [
      "File",
      "Acknowledged",
      "In progress",
      "Authority reports resolved",
    ]) {
      if (outcome !== "File")
        await desk.getByLabel("Portal status").selectOption(outcome);
      await desk.locator("input[name=reference]").fill("TEST-123456");
      await desk.locator("input[name=completed]").check();
      await desk.locator("textarea[name=detail]").fill("Private test note");
      await click(outcome === "File" ? "Save filing" : "Save status check");
      await page.waitForFunction(
        (s) =>
          document
            .querySelector(".forward")
            ?.innerText.includes(" · " + s + " ·"),
        outcome === "File" ? "Forwarded" : outcome,
      );
    }
    await desk.getByText("Inspect pin and evidence").click();
    await see("Record Disputed");
    const adminPage = page;
    const resident = await page.context().newPage();
    const incident = (await (await fetch(base + "/api/report/stats")).json())
      .incidents[0];
    assert.equal(incident.radius_m, 20);
    const auth = {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
    };
    assert.ok(!JSON.stringify(incident).includes("TEST-123456"));
    const savedQueue = await (
      await fetch(base + "/api/admin", { headers: auth })
    ).json();
    assert.ok(
      savedQueue.journal.some(
        (j) =>
          j.incident_id === incident.id &&
          j.reference === "TEST-123456" &&
          j.action === "Handoff",
      ),
    );
    for (const reference of ["", "  "]) {
      const missing = await fetch(base + "/api/admin", {
        method: "POST",
        headers: auth,
        body: JSON.stringify({
          operation: "Handoff",
          target: incident.id,
          completed: true,
          channel: "Municipal portal",
          reference,
        }),
      });
      assert.equal(missing.status, 400);
    }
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
    await resident.locator("input[name=photo]").setInputFiles({
      name: "after.png",
      mimeType: "image/png",
      buffer: image,
    });
    await resident.locator("input[name=before]").setInputFiles({
      name: "before.png",
      mimeType: "image/png",
      buffer: await sharp({
        create: { width: 100, height: 90, channels: 3, background: "red" },
      })
        .png()
        .toBuffer(),
    });
    await resident.getByText("Check my location").click();
    await resident.getByRole("checkbox").check();
    await resident.getByText("Send proof for review").click();
    await resident.getByText(/Photo received/).waitFor();
    assert.equal(
      (await fetch(base + "/api/proof?case=" + incident.id)).status,
      404,
    );
    assert.equal(
      (await fetch(base + "/api/proof?case=" + incident.id + "&side=before"))
        .status,
      404,
    );
    await adminPage.bringToFront();
    await click("Refresh");
    await section("Verification");
    await click("Review cleanup photo");
    await see("Before · contributor photo");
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
    await page.getByText("Open a saved receipt file").click();
    await page.locator("input[type=file]").setInputFiles({
      name: "receipt.txt",
      mimeType: "text/plain",
      buffer: fs.readFileSync(await savedReceipt.path()),
    });
    await see("Receipt loaded");
    assert.equal(
      await page.locator("input[name=receipt]").inputValue(),
      receipt,
    );
    await click("Check status");
    await see("Confirmed resolved");
    await page.getByText("View public case", { exact: false }).click();
    await see("Case history");
    const [card] = await Promise.all([
      page.waitForEvent("download"),
      click("Download thank-you card"),
    ]);
    const pixels = await sharp(await card.path()).metadata();
    assert.equal(pixels.width, 1200);
    assert.equal(pixels.height, 630);
    assert.ok(!card.suggestedFilename().includes(receipt));
    await page.getByRole("slider").waitFor();
    await page.getByRole("slider").press("ArrowRight");
    await page.locator(".caseMap").waitFor();
    await page.screenshot({ path: ".civicsafe/case-test.png" });
    assert.ok(!page.url().includes(receipt));
    await page.getByText("Report a mistake", { exact: false }).click();
    await page.waitForFunction(() =>
      document.querySelector("textarea")?.value.startsWith("CS-"),
    );
    await go("/community");
    await see("1 confirmed cleanup");
    await page.getByRole("checkbox").check();
    assert.equal(await page.locator(".wallCards a").count(), 1);
    assert.ok(!(await page.locator("body").innerText()).includes(receipt));
    await go("/transparency");
    await click("Analysis");
    await see("100%");
    await see("Cleanup progress");
    await see("Where work is pending");
    await click("Near me");
    await click("List");
    await see("m away");
    await click("Map");
    await page.locator(".caseMap").waitFor();
    await click("Repeat sites");
    await see("possible repeats");
    await click("Hotspots");
    await page.locator(".leaflet-image-layer").waitFor();
    await click("Case pins");
    await click("Analysis");
    await see("Response times");
    await page.screenshot({ path: ".civicsafe/analysis-test.png" });
    await click("Reset filters");
    await click("List");
    await page.getByRole("searchbox").fill("missing-case");
    await see("No matching incidents");
    await click("Reset filters");
    await see("Open case →");
    assert.ok(
      !(await page.locator("body").innerText()).includes(
        "Synthetic test waste",
      ),
    );
    const accessHeaders = (k) => ({
      headers: { Authorization: "Bearer " + k },
    });
    assert.equal(
      (await fetch(base + "/api/municipal", accessHeaders(key))).status,
      403,
    );
    assert.equal(
      (await fetch(base + "/api/admin", accessHeaders(key + "-officer")))
        .status,
      403,
    );
    await go("/municipal");
    await page.locator("input[name=key]").fill(key + "-officer");
    await click("Open workspace");
    await see("Monthly ward scorecards");
    for (const kind of ["PDF", "Excel"]) {
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        click(kind),
      ]);
      const bytes = fs.readFileSync(await file.path());
      assert.equal(
        bytes.subarray(0, 2).toString(),
        kind === "PDF" ? "%P" : "PK",
      );
      assert.ok(bytes.length > 1000);
    }
    await click("Sign out");
    await see("Officer sign-in");
    await page.setViewportSize({ width: 390, height: 850 });
    for (const path of [
      "/",
      "/report",
      "/dashboard",
      "/transparency",
      "/admin",
      "/municipal",
      "/community",
      "/contact",
      "/about",
    ]) {
      await go(path);
      if (path === "/") await checkMap();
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
