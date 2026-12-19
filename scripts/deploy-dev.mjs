#!/usr/bin/env node
// Deploys this checkout's commit to the dev server and proves it, or fails: the build passes, each output is within
// budget.json, and after the restart /sign-in answers 200 and a Zitadel sign-in starts (Waypoint answers with
// Zitadel's authorize address, and Zitadel answers that with its login page).
// Needs: DEV_DIR (the checkout the dev server runs), DEV_SERVICE (its systemd --user unit), DEV_URL (https://host).
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { gzipSync } from "node:zlib";
import { ZITADEL_PROVIDER_ID } from "../src/shared/zitadel.ts";

const BYTES_PER_KIB = 1024;
const MS_PER_SECOND = 1000;
const POLL_MS = 5000;
const REQUEST_TIMEOUT_MS = 15_000;

function fail(message) {
  console.error(`deploy failed: ${message}`);
  process.exit(1);
}
const need = (name) => process.env[name] || fail(`${name} is not set`);
function run(cmd, args) {
  try {
    return execFileSync(cmd, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "inherit"],
    });
  } catch {
    return fail(`${cmd} ${args.join(" ")} failed`);
  }
}
const files = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory()
      ? files(join(dir, entry.name))
      : [join(dir, entry.name)],
  );

const devDir = need("DEV_DIR");
const service = need("DEV_SERVICE");
const url = need("DEV_URL");
const budget = JSON.parse(
  readFileSync(new URL("../budget.json", import.meta.url), "utf8"),
);

// The build is measured from disk and the commit is deployed: they must match.
if (run("git", ["status", "--porcelain"]).trim())
  fail("uncommitted changes: commit them or set them aside first");
run("pnpm", ["-s", "build"]);
for (const [dir, maxKiB] of Object.entries(budget.gzipKiB)) {
  const kib =
    files(dir)
      .filter((file) => /\.m?js$/.test(file))
      .reduce((sum, file) => sum + gzipSync(readFileSync(file)).length, 0) /
    BYTES_PER_KIB;
  console.log(`${dir}: ${kib.toFixed(0)} KiB gzip (budget ${maxKiB})`);
  if (kib > maxKiB) fail(`${dir} over budget`);
}

run("git", ["-C", devDir, "fetch", "-q", process.cwd(), "HEAD"]);
run("git", ["-C", devDir, "merge", "--ff-only", "-q", "FETCH_HEAD"]);
run("systemctl", ["--user", "restart", service]);

const deadline = Date.now() + budget.devStartupSeconds * MS_PER_SECOND;
const signIn = async () =>
  (
    await fetch(`${url}/sign-in`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }).catch(() => null)
  )?.status;
while ((await signIn()) !== 200) {
  if (Date.now() > deadline)
    fail(`/sign-in not 200 within ${budget.devStartupSeconds}s`);
  await sleep(POLL_MS);
}
console.log("/sign-in: 200");

const start = await fetch(`${url}/api/auth/sign-in/oauth2`, {
  method: "POST",
  headers: { "content-type": "application/json", origin: url },
  body: JSON.stringify({ providerId: ZITADEL_PROVIDER_ID, callbackURL: "/" }),
  signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
});
const { url: authorize } = await start.json().catch(() => ({}));
if (start.status !== 200 || typeof authorize !== "string")
  fail(`sign-in start answered ${start.status}`);
const login = await fetch(authorize, {
  redirect: "manual",
  signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
});
const loginPage = login.headers.get("location") ?? "";
console.log(`sign-in start: 200; Zitadel: ${login.status}`);
if (login.status !== 302 || !loginPage.includes("/login"))
  fail(`Zitadel answered ${login.status}`);
console.log("deployed and proven");
