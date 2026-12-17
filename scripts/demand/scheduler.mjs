#!/usr/bin/env node
/**
 * node-cron scheduler for demand adapters.
 * MNRE/CEA monthly · NLDC/POSOCO daily · Vidyut hourly · OSM weekly.
 * Run: npm run demand:scheduler
 */
import { spawn } from "node:child_process";

let cron;
try {
  ({ default: cron } = await import("node-cron"));
} catch {
  console.error("Install node-cron: pnpm add -D node-cron");
  process.exit(1);
}

function run(name) {
  console.log(`[scheduler] starting ${name} @ ${new Date().toISOString()}`);
  const child = spawn(
    process.execPath,
    ["--experimental-strip-types", "scripts/demand/fetch.mjs", name],
    { stdio: "inherit", cwd: process.cwd() }
  );
  child.on("exit", (code) => console.log(`[scheduler] ${name} exited ${code}`));
}

// Hourly — Vidyut Pravah attempt
cron.schedule("15 * * * *", () => run("vidyut"), { timezone: "Asia/Kolkata" });
// Daily 06:30 IST — NLDC + POSOCO
cron.schedule("30 6 * * *", () => {
  run("nldc");
  setTimeout(() => run("posoco"), 5000);
  setTimeout(() => run("data-gov"), 10000);
}, { timezone: "Asia/Kolkata" });
// Monthly 1st 07:00 — MNRE + CEA
cron.schedule("0 7 1 * *", () => {
  run("mnre");
  setTimeout(() => run("cea"), 8000);
}, { timezone: "Asia/Kolkata" });
// Weekly Sunday 08:00 — OSM sample bbox
cron.schedule("0 8 * * 0", () => run("osm"), { timezone: "Asia/Kolkata" });

console.log("Demand adapter scheduler running (Asia/Kolkata). Ctrl+C to stop.");
console.log("Jobs: vidyut@hourly, nldc/posoco/data-gov@daily 06:30, mnre/cea@monthly, osm@weekly");
// Keep process alive
