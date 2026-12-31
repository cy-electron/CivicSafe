import assert from "node:assert/strict";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
const base = "http://127.0.0.1:32282",
  key = crypto.randomUUID();
const dir = fs.mkdtempSync(".civicsafe-assess-");
const child = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "32282",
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
      CIVIC_OFFICER_KEY: key + "-officer",
      PILOT_INTAKE: "open",
    },
  },
);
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

  const sharp = (await import("sharp")).default;
  const { incidents } = await (await fetch(base + "/api/report/stats")).json();
  const open = incidents.find((i) => i.id.startsWith("d30c0000")).id;
  const solved = incidents.find((i) => i.status === "Confirmed resolved").id;
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const errors = [];
  const fixed = process.argv.includes("--verify");
  const paths = [
    "/",
    "/report",
    "/dashboard",
    "/transparency",
    "/community",
    "/cases/" + open,
    "/cases/" + solved,
    "/contact",
    "/about",
    "/municipal",
    "/admin",
  ];
  for (const width of [360, 1360]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 360 ? 800 : 900 },
    });
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => errors.push(e.message));
    const photos = [];
    const visit = async (path) => {
      await p.goto(base + path, { waitUntil: "domcontentloaded" });
      await p.waitForTimeout(620);
    };
    const capture = async (name) => {
      const info = await p.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - innerWidth,
        height: document.body.scrollHeight,
        small: [...document.querySelectorAll("input,textarea,select")].filter(
          (n) => n.offsetWidth && parseFloat(getComputedStyle(n).fontSize) < 16,
        ).length,
        results: document.querySelector("#results")?.getBoundingClientRect()
          .top,
      }));
      if (info.overflow > 0) errors.push(name + " overflow " + info.overflow);
      console.log(
        width,
        name,
        info.height,
        info.overflow,
        info.small,
        info.results || "",
      );
      const shot = await p.screenshot();
      const w = width === 360 ? 196 : 356;
      photos.push({
        input: await sharp(shot).resize(w).png().toBuffer(),
        left: (photos.length % 4) * w,
        top:
          Math.floor(photos.length / 4) *
          Math.ceil((w * (width === 360 ? 800 : 900)) / width),
      });
    };
    async function performanceView(role) {
      const board = p.locator(".apBoard");
      await board.locator(".apNumbers").waitFor();
      assert.deepEqual(
        (await board.locator(".apNumbers b").allTextContents()).slice(0, 5),
        ["12", "6", "6", "1", "3"],
      );
      assert.equal(
        await board.locator(".apNumbers b").nth(8).textContent(),
        "1",
      );
      assert.equal(
        await board.locator(".apNumbers b").count(),
        role === "reviewer" ? 11 : 9,
      );
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        role + " dashboard overflow",
      );
      await board.screenshot({ path: dir + "/" + role + width + ".png" });
      assert(
        await board
          .locator(".apBars .apTrack")
          .first()
          .evaluate((n) => n.clientWidth > 80),
        "Chart bars should be visible",
      );
      if (width === 360) await board.locator(".apToggle").click();
      await board.getByLabel("Group by").selectOption("ward");
      await board.locator(".apBars button").first().click();
      assert(await board.getByLabel("Incident ward").inputValue());
      await board.getByText("Clear selection").click();
      await board.getByLabel("Handoff period").selectOption("7");
      assert.equal(
        await board.locator(".apNumbers b").first().textContent(),
        "2",
      );
      await board.getByText("Clear selection").click();
      await board.locator(".apNumbers button").nth(3).click();
      assert.equal(await board.locator(".apCases a").count(), 1);
      const path = await board
        .locator(".apCases a")
        .first()
        .getAttribute("href");
      assert(path.startsWith(role === "reviewer" ? "#cases/" : "/cases/"));
      const [dl] = await Promise.all([
        p.waitForEvent("download"),
        board.getByText("Export summary CSV").click(),
      ]);
      const csv = fs.readFileSync(await dl.path(), "utf8");
      assert.equal(csv.includes("Escalations"), role === "reviewer");
      assert(!/DEMO-FILE|@example|Demo reinspection/.test(csv));
      console.log("Authority dashboard passed", role, width);
    }
    for (const [i, path] of paths.entries()) {
      await visit(path);
      await capture(i === 5 ? "open" : i === 6 ? "closed" : path);
      if (fixed && i === 1) {
        await p.evaluate(() =>
          Object.defineProperty(navigator, "geolocation", {
            value: { getCurrentPosition: (_, reject) => reject() },
          }),
        );
        await p.getByRole("button", { name: "Use my location" }).click();
        await p.getByText(/GPS unavailable/).waitFor();
        await p.getByText("Pin map centre").click();
        await p
          .getByText(/-?\d{2}\.\d{5}, /)
          .first()
          .waitFor();
      }
      if (fixed && i === 2) {
        await p.locator("input[name=receipt]").fill("csd30c0000");
        await p
          .getByRole("button", { name: "Check status", exact: true })
          .click();
        await p.getByText(/View CS-D30C0000/).waitFor();
      }
      if (fixed && i === 3) {
        await p.locator("#results").waitFor();
        const y = await p
          .locator("#results")
          .evaluate((n) => n.getBoundingClientRect().top);
        assert(y < 780, "Results start too low " + y);
        await p.locator("input[type=search]").fill("fort dumping");
        await p.locator(".openRegisterCase").first().waitFor();
        await p.locator("input[type=search]").fill("");
        await p.getByRole("button", { name: "Analysis", exact: true }).click();
        await p.locator(".apSummary summary").first().click();
        await performanceView("resident");
      }
      if (fixed && i === 4) {
        await p.getByLabel("How do you want to help?").selectOption("planned");
        await p.locator("#help .peopleRow").first().waitFor();
        assert.equal(await p.locator("#help .peopleRow").count(), 1);
        await p.getByLabel("How do you want to help?").selectOption("verify");
        await p.locator('#help a[href$="#proof"]').first().waitFor();
      }
      if (fixed && i === 7) {
        const receipt = crypto.randomUUID();
        await p.locator("textarea").fill("Private code " + receipt);
        await p.getByText("Send to review inbox").click();
        await p.getByText(/Remove the private receipt/).waitFor();
      }
      if (i === 9) {
        await p.fill("input[name=key]", key + "-officer");
        await p.getByText("Open workspace").click();
        await p
          .getByText(/Open cases ·/)
          .first()
          .waitFor();
        await capture("officer");
        if (fixed) {
          await p.locator(".apSummary summary").first().click();
          await performanceView("officer");
        }
        if (fixed) {
          await p.getByLabel("Search open cases").fill("csd30c0000");
          assert.equal(
            await p.locator(".repeatList a").first().getAttribute("target"),
            "_blank",
          );
          await p.getByText("Reset filters").click();
          await p.locator(".officerStats a").nth(1).click();
          assert.equal(
            await p.getByLabel("Filter by status").inputValue(),
            "No response",
          );
        }
      }
      if (i === 10) {
        await p.fill("input[name=password]", key);
        await p.getByRole("button", { name: "Sign in", exact: true }).click();
        await p.locator(".metrics").waitFor();
        await capture("staff");
        if (fixed) {
          await p.locator('aside nav a[href="#analytics"]').click();
          await p.locator("a[href='#analytics/performance']").click();
          await performanceView("reviewer");
        }
        for (const name of ["Report inbox", "Cases", "Verification"]) {
          await p.locator("aside nav a").filter({ hasText: name }).click();
          await p
            .getByRole("heading", { level: 1, name, exact: true })
            .waitFor();
          await capture(name);
          if (fixed && width === 360) {
            await p.locator(".filterToggle").click();
            await p.locator("#staffFilters select").first().waitFor();
            assert(
              await p.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth,
              ),
            );
            await p.locator(".filterToggle").click();
          }
        }
      }
    }
    const w = width === 360 ? 196 : 356;
    await sharp({
      create: {
        width: w * 4,
        height: 4 * Math.ceil((w * (width === 360 ? 800 : 900)) / width),
        channels: 3,
        background: "white",
      },
    })
      .composite(photos)
      .png()
      .toFile(dir + "/" + width + ".png");
    for (const [url, id] of [
      ["/community#gallery", "gallery"],
      ["/cases/" + open + "#help", "help"],
      ["/cases/" + open + "#proof", "proof"],
      ["/cases/" + solved + "#thanks", "thanks"],
    ]) {
      await visit(url);
      const y = await p
        .locator("#" + id)
        .evaluate((n) => n.getBoundingClientRect().top);
      console.log("deep link", id, y);
      if (fixed && (y > 160 || y < -60)) errors.push("anchor " + id);
    }
    await p.close();
  }
  console.log("Audit", dir, errors);
  if (fixed) assert.deepEqual(errors, []);
} finally {
  await browser?.close();
  child.kill();
}
