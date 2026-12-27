// Run against an isolated PGlite database.
import { mkdtempSync } from "node:fs";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const port = 32179;
const server = spawn(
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
      CIVIC_SAMPLES: "no",
      CIVIC_KEY: crypto.randomUUID(),
      CIVIC_DATA: mkdtempSync(".civicsafe-check-"),
      PILOT_INTAKE: "open",
    },
  },
);
const url = "http://127.0.0.1:" + port;
try {
  for (let i = 0; i < 50; i++) {
    if (server.exitCode !== null) throw Error("Local server exited");
    try {
      await fetch(url);
      break;
    } catch {
      await delay(200);
    }
  }
  for (const path of [
    "/",
    "/admin",
    "/report",
    "/dashboard",
    "/transparency",
    "/contact",
    "/about",
  ]) {
    const response = await fetch(url + path);
    assert.equal(response.status, 200, path);
    assert.ok(!(await response.text()).includes("2,847"), path);
  }
  for (const [path, method, status] of [
    ["/admin", "GET", 403],
    ["/admin", "POST", 403],
    ["/report/case", "GET", 405],
    ["/report/case", "POST", 400],
    ["/report/map", "GET", 410],
  ]) {
    const r = await fetch(url + "/api" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      body:
        method === "POST"
          ? JSON.stringify({ id: "example", status: "Resolved" })
          : undefined,
    });
    assert.equal(r.status, status, path);
  }
  const form = new FormData();
  form.set("description", "Synthetic test");
  form.set("receipt", crypto.randomUUID());
  form.set("latitude", "19.2183");
  form.set("longitude", "72.9781");
  const outside = await fetch(url + "/api/report", {
    method: "POST",
    body: form,
  });
  assert.equal(outside.status, 400);
  assert.match((await outside.json()).message, /Greater Mumbai/);
  const headers = { "Content-Type": "application/json" };
  const post = (body, extra = {}) =>
    fetch(url + "/api/contact", {
      method: "POST",
      headers: { ...headers, ...extra },
      body: JSON.stringify(body),
    });
  const body = { body: "Pickup missed near the park", topic: "Feedback" };
  assert.equal(
    (await post(body, { Origin: "https://example.invalid" })).status,
    403,
  );
  assert.equal((await post({ ...body, website: "bot" })).status, 400);
  assert.equal((await post({ ...body, body: "a".repeat(80) })).status, 400);
  assert.equal((await post(body)).status, 201);
  assert.equal((await post(body)).status, 409);
  const first = await fetch(url),
    next = await fetch(url);
  const csp = first.headers.get("content-security-policy");
  assert.match(csp, /nonce-/);
  assert.notEqual(csp, next.headers.get("content-security-policy"));
  assert.match(await first.text(), /rel="canonical"/);
  assert.match(await (await fetch(url + "/admin")).text(), /noindex/);
  assert.match(await (await fetch(url + "/robots.txt")).text(), /Disallow: \//);
  console.log("Page, access, anti-spam, SEO and CSP checks passed.");
} finally {
  server.kill();
}
