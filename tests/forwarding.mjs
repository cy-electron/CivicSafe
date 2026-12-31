import { fillComplaint } from "../tools/portal-helper/fields.mjs";
import { portals, routes, packet, receiptOK } from "../lib/portals.ts";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
const port = 32291,
  base = "http://127.0.0.1:" + port,
  key = crypto.randomUUID(),
  dir = fs.mkdtempSync(".civicsafe-forward-");
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    String(port),
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      CIVIC_LOCAL: "yes",
      CIVIC_PRACTICE: "yes",
      CIVIC_SAMPLES: "yes",
      CIVIC_DATA: dir,
      CIVIC_KEY: key,
      PILOT_INTAKE: "open",
    },
  },
);
let browser, context;
try {
  for (let n = 0; n < 60; n++) {
    if (
      await fetch(base + "/api/health")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    await new Promise((r) => setTimeout(r, 500));
  }
  // Fail closed even for extension-created tabs before Playwright attaches.
  const proxy = { server: "http://127.0.0.1:1", bypass: "127.0.0.1,localhost" };
  browser = await chromium.launch({ channel: "chrome", proxy });
  const mock = await browser.newPage({ serviceWorkers: "block" });
  // No upstream network. Fulfil every navigation inside Playwright.
  await mock.route("**/*", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<form><label>Complaint Description *<textarea></textarea></label><input required name="ward" value="Existing"><input name="area" type="hidden"><input name="category" placeholder="OTP"><input required aria-label="Latitude" name="otp"><input aria-required="true" aria-label="Latitude" type="number"><input required aria-label="Longitude"><input required aria-label="Longitude"><input aria-label="Incident locality"><input required aria-label="Incident locality" name="applicantAddress"><select required aria-label="Complaint category"><option value="">Select</option><option value="SWM">Garbage dumping</option></select><button>Submit</button></form>',
    }),
  );
  for (const route of routes) {
    const row = {
      id: "abcd1234",
      area: "Fort · Ward A",
      latitude: 18.934,
      longitude: 72.835,
      category: "Garbage dumping",
      description: "private description",
      receipt: "private receipt",
    };
    const p = packet(row, route, false);
    assert(!JSON.stringify(p).includes("private"));
    if (route === "rail")
      assert.match(p.fields.description, /^[a-zA-Z0-9. -]+$/);
    await mock.goto(portals[route].contact);
    await mock.evaluate(() => {
      document.forms[0].onsubmit = (e) => {
        e.preventDefault();
        window.didSubmit = true;
      };
    });
    assert.match(
      await mock.evaluate(fillComplaint, { ...p, practice: true }),
      /Nothing changed/,
    );
    assert.match(
      await mock.evaluate(fillComplaint, {
        ...p,
        route: route === "rail" ? "bmc" : "rail",
      }),
      /Nothing changed/,
    );
    const result = await mock.evaluate(fillComplaint, p);
    assert.match(result, /description, latitude/);
    assert.equal(
      await mock.locator("textarea").inputValue(),
      p.fields.description,
    );
    assert.deepEqual(
      await mock.locator("input").evaluateAll((a) => a.map((e) => e.value)),
      ["Existing", "", "", "", p.fields.latitude, "", "", "", ""],
    );
    assert.equal(await mock.locator("select").inputValue(), "SWM");
    await mock.locator("select").evaluate((el) => {
      el.value = "";
      el.add(new Option("Garbage dumping", "other"));
    });
    await mock.evaluate(fillComplaint, p);
    assert.equal(await mock.locator("select").inputValue(), "");
    assert.equal(await mock.evaluate(() => !!window.didSubmit), false);
  }
  await mock.close();
  const extension = fs.realpathSync("tools/portal-helper");
  context = await chromium.launchPersistentContext(dir + "/profile", {
    channel: "chromium",
    proxy,
    headless: true,
    args: [
      "--disable-extensions-except=" + extension,
      "--load-extension=" + extension,
    ],
  });
  context.setDefaultTimeout(20000);
  const worker =
    context.serviceWorkers()[0] ||
    (await context.waitForEvent("serviceworker"));
  const extensionOrigin = worker.url().split("/worker.js")[0];
  await context.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin === base || u.protocol === "chrome-extension:")
      return route.continue();
    if (u.host === "civicsafe-kcix.onrender.com")
      return route.fulfill({
        contentType: "text/html",
        body: `<button data-civic-launch="test-id">Link</button><script>window.addEventListener("message",e=>{if(e.data.type==="CS_ASSIST_RESULT")document.title=e.data.receipt||e.data.message});document.querySelector('button').onclick=()=>window.postMessage({type:"CS_ASSIST_BEGIN",channel:"x",attempt:"test-id",bundle:window.bundle},location.origin)</script>`,
      });
    if (routes.some((k) => new URL(portals[k].contact).hostname === u.host))
      return route.fulfill({
        contentType: "text/html",
        body: '<main><input required aria-label="Mobile number" type="tel"><input required aria-label="OTP"><input aria-label="Complaint description" required><button type="button">Submit</button></main>',
      });
    return route.abort();
  });
  const origin = await context.newPage();
  await origin.goto("https://civicsafe-kcix.onrender.com/admin");
  for (const route of routes) {
    const payload = packet(
      {
        id: "ABCD1234",
        area: "Fort",
        category: "Plastic waste",
        latitude: 18.93,
        longitude: 72.83,
      },
      route,
      false,
    );
    await origin.evaluate((b) => {
      window.bundle = b;
      document.title = "wait";
    }, payload);
    const [form] = await Promise.all([
      context.waitForEvent("page"),
      origin.getByText("Link").click(),
    ]);
    // Chromium may start the first navigation before routing attaches. The
    // closed proxy blocks it. Replay that same destination under interception.
    const url = portals[route].contact;
    await origin.waitForFunction(() => document.title !== "wait");
    const target = await worker.evaluate(async () => {
      const { job } = await chrome.storage.session.get("job");
      const t = await chrome.tabs.get(job.tab);
      return t.pendingUrl || t.url;
    });
    assert.equal(target, url);
    if (!(await form.getByLabel("Complaint description").count()))
      await form.goto(url);
    assert.equal(form.url(), url);
    assert.equal(await form.getByLabel("Complaint description").count(), 1);
    await form.waitForFunction(
      () =>
        !!document.querySelector('[aria-label="Complaint description"]')?.value,
    );
    assert.equal(
      await form.getByLabel("Complaint description").inputValue(),
      payload.fields.description,
    );
    assert.equal(await form.getByLabel("Mobile number").inputValue(), "");
    assert.equal(await form.getByLabel("OTP").inputValue(), "");
    await form.evaluate(() => {
      document
        .querySelector("main")
        .insertAdjacentHTML(
          "beforeend",
          '<input required aria-label="Latitude">',
        );
    });
    await form.waitForFunction(
      () => !!document.querySelector('[aria-label="Latitude"]')?.value,
    );
    await form.evaluate(() => {
      document.body.insertAdjacentHTML(
        "beforeend",
        "<p>Complaint ID: TEST-3210</p>",
      );
    });
    const panel = await context.newPage();
    await panel.goto(extensionOrigin + "/popup.html");
    await form.bringToFront();
    await panel.reload();
    await panel.locator("#connected").waitFor();
    await panel.evaluate(() => {
      document.querySelector("details").open = true;
      document.querySelector("#mobile").value = "9000000000";
      document.querySelector("#profile").requestSubmit();
    });
    await panel.getByText(/profile saved/).waitFor();
    panel.once("dialog", (dialog) => dialog.accept());
    await panel.evaluate(() => document.querySelector("#identity").click());
    await form.waitForFunction(
      () => document.querySelector("input").value === "9000000000",
    );
    assert.equal(await form.getByLabel("OTP").inputValue(), "");
    await panel.waitForFunction(
      () => document.querySelector("#receipt").value === "TEST-3210",
    );
    await panel.evaluate(() => {
      document.querySelector("#send").click();
    });
    await origin.waitForFunction(() => document.title === "TEST-3210");
    assert.equal(
      await worker.evaluate(
        async () => !!(await chrome.storage.session.get("job")).job,
      ),
      false,
    );
    await form.close();
    await panel.close();
    console.log("Unpacked extension passed on intercepted", route);
  }
  await origin.close();
  for (const bad of [
    "?",
    "XXXX",
    "AB 34",
    "1",
    "123\n4",
    "https://example.com",
  ])
    assert(!receiptOK(bad));
  const p = await context.newPage();
  await p.setViewportSize({ width: 360, height: 800 });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.goto(base + "/admin#authorities");
  await p.fill("input[name=password]", key);
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Sign in");
  const board = p.locator(".forward");
  const fits = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "phone overflow",
    );
  for (const route of routes) {
    const label =
      "Add " +
      (route === "bmc" ? "BMC MARG" : portals[route].name) +
      " to directory";
    await click(label);
    await p
      .getByRole("button", { name: label, exact: true })
      .waitFor({ state: "hidden" });
  }
  await fits();
  await p.locator('a[href="#authorities/queue"]').first().click();
  await board.locator(".opsRow").first().click();
  for (const route of ["rail", "state", "bmc"]) {
    await board.getByLabel("Who maintains").selectOption(portals[route].site);
    assert.equal(
      await board.getByLabel("Filing destination").inputValue(),
      route,
    );
    await board.locator("[name=detail]").fill("Synthetic ownership check");
    await board.getByRole("checkbox").check();
    await click("Reserve for filing");
    await board.getByLabel("Complaint for the authority").waitFor();
    await fits();
    assert.equal(await board.locator('a[href^="http"]').count(), 0);
    if (route === "rail")
      await p.screenshot({ path: dir + "/phone.png", fullPage: true });
    const [simulation] = await Promise.all([
      context.waitForEvent("page"),
      click("Open practice form"),
    ]);
    await simulation.waitForURL(extensionOrigin + "/practice.html");
    await simulation
      .getByRole("button", { name: /Return sample receipt DEMO/ })
      .waitFor();
    assert.match(
      await simulation.locator("textarea").inputValue(),
      /PRACTICE ONLY/,
    );
    assert.equal(
      await simulation.locator('[name="comments"]').inputValue(),
      "",
    );
    assert.equal(
      await worker.evaluate(
        async () =>
          !!(await chrome.storage.session.get("job")).job?.bundle?.practice,
      ),
      true,
    );
    await simulation.screenshot({
      path: dir + "/practice-" + route + ".png",
      fullPage: true,
    });
    await simulation.locator("#send").click();
    await p.waitForFunction(() =>
      document.querySelector('[name="reference"]')?.value.startsWith("DEMO-"),
    );
    assert.equal(
      await board.locator('input[name="completed"]').isChecked(),
      false,
    );
    await simulation.close();
    await board.getByLabel("Portal result").selectOption("Failed");
    await board.locator("[name=detail]").fill("Confirmed no complaint");
    await board.locator("[name=completed]").check();
    await click("Save attempt");
    await board.getByLabel("Who maintains").waitFor();
  }
  await p.setViewportSize({ width: 1360, height: 900 });
  await board.getByLabel("Who maintains").selectOption("Other");
  await board.getByLabel("Filing destination").selectOption("rail");
  assert.equal(
    await board.locator("input[name=detail]").getAttribute("minlength"),
    "15",
  );
  await board.getByText(/Filing history/).click();
  await board.getByText(/Filing history .3./).waitFor();
  await fits();
  assert.deepEqual(errors, []);
  console.log(
    "Three portal simulations, privacy, protected fields, mobile layouts, route overrides, failed attempts and recovery passed",
    dir,
  );
} finally {
  await context?.close();
  await browser?.close();
  child.kill();
}
