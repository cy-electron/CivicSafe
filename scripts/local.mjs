import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
const port = Number(process.argv[2] || 3000);
const practice = process.argv[3] === "--practice";
const folder = practice
  ? ".civicsafe/practice"
  : process.env.CIVIC_DATA || ".civicsafe";
mkdirSync(folder, { recursive: true });
function getKey(name) {
  const file = folder + "/" + name + ".txt";
  if (!existsSync(file))
    writeFileSync(file, randomBytes(12).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
  const secret = readFileSync(file, "utf8").trim();
  if (secret.length < 20) throw Error("Invalid local review key");
  console.log("Local " + name + " key stored in " + file);
  return secret;
}
const secret = getKey("reviewer");
const officer = practice ? getKey("officer") : process.env.CIVIC_OFFICER_KEY;
const app = spawn(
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
      CIVIC_SAMPLES: practice ? "yes" : (process.env.CIVIC_SAMPLES ?? "yes"),
      CIVIC_PRACTICE: practice ? "yes" : "no",
      CIVIC_DATA: folder,
      CIVIC_KEY: secret,
      ...(officer ? { CIVIC_OFFICER_KEY: officer } : {}),
      PILOT_INTAKE: "open",
    },
  },
);
app.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGTERM", "SIGINT"])
  process.on(signal, () => app.kill());
