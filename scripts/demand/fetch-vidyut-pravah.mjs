#!/usr/bin/env node
/**
 * Optional Playwright scrape for Vidyut Pravah (JS-rendered).
 * Requires: pnpm add -D playwright && npx playwright install chromium
 * Falls back to static adapter if Playwright is not installed.
 */
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";

const outDir = path.resolve("data/demand");
await mkdir(outDir, { recursive: true });

let playwright;
try {
  playwright = await import("playwright");
} catch {
  console.error("Playwright not installed. Falling back to static fetch…");
  const { spawn } = await import("node:child_process");
  const child = spawn(
    process.execPath,
    ["--experimental-strip-types", "scripts/demand/fetch.mjs", "vidyut"],
    { stdio: "inherit" }
  );
  child.on("exit", (c) => process.exit(c ?? 1));
  // prevent fallthrough
  await new Promise(() => {});
}

const browser = await playwright.chromium.launch({ headless: true });
const page = await browser.newPage();
const url = "https://vidyutpravah.in";
let status = "ok";
let error;
let states = [];

try {
  await page.goto(url, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(4000);
  const html = await page.content();
  await writeFile(path.join(outDir, "raw", `vidyut_pravah-pw-${Date.now()}.html`), html);

  states = await page.evaluate(() => {
    const rows = [];
    document.querySelectorAll("table tr").forEach((tr) => {
      const cells = [...tr.querySelectorAll("td,th")].map((c) => c.textContent?.trim() || "");
      if (cells.length >= 2) {
        const n = Number(String(cells[1]).replace(/,/g, ""));
        if (cells[0] && Number.isFinite(n) && n > 50) rows.push({ state: cells[0], demand_MW: n });
      }
    });
    return rows;
  });

  if (!states.length) {
    status = "parse_failed";
    error = "Playwright loaded page but found no state demand rows";
  }
} catch (e) {
  status = "fetch_failed";
  error = e instanceof Error ? e.message : String(e);
} finally {
  await browser.close();
}

const result = {
  data: status === "ok" ? { states, all_india_demand_MW: null, scraped_via: "playwright" } : null,
  sourceUrl: url,
  fetchedAt: new Date().toISOString(),
  status,
  error,
};

const { persistAdapterResult } = await import("../../lib/demand/adapters/store.ts");
const { meta } = await import("../../lib/demand/adapters/vidyut-pravah.ts");
await persistAdapterResult(meta, result);
console.log(JSON.stringify(result, null, 2));
process.exit(status === "ok" ? 0 : 2);
