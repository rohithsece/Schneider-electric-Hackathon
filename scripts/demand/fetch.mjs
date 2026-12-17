#!/usr/bin/env node
/**
 * Unified fetch runner.
 * Usage: node scripts/demand/fetch.mjs <mnre|cea|nldc|vidyut|data-gov|posoco|osm|all>
 */
import ts from "typescript";
import { readFile, mkdtemp, writeFile, rm, mkdir, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const adapterArg = (process.argv[2] || "").toLowerCase();
const map = {
  mnre: "mnre",
  cea: "cea",
  nldc: "nldc",
  vidyut: "vidyut-pravah",
  "vidyut-pravah": "vidyut-pravah",
  "data-gov": "data-gov",
  datagov: "data-gov",
  posoco: "posoco",
  osm: "osm-substations",
};

const temp = await mkdtemp(path.join(tmpdir(), "demand-fetch-"));
const adaptersDir = path.resolve("lib/demand/adapters");

async function transpileFile(srcPath, outName) {
  const src = await readFile(srcPath, "utf8");
  let js = ts.transpileModule(src, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      esModuleInterop: true,
    },
  }).outputText;
  js = js.replace(/from ['"]\.\/([^'"]+)['"]/g, (m, p) => {
    if (p.endsWith(".json")) return `from './${p}' assert { type: 'json' }`;
    if (p.startsWith("../")) {
      // types import — stub
      return `from './types-stub.mjs'`;
    }
    return `from './${p}.mjs'`;
  });
  // Fix ../types imports already handled; also rewrite ../types specifically
  js = js.replace(/from ['"]\.\.\/types['"]/g, "from './types-stub.mjs'");
  js = js.replace(/from ['"]\.\.\/types\.ts['"]/g, "from './types-stub.mjs'");
  await writeFile(path.join(temp, outName), js);
}

async function buildBundle() {
  await writeFile(path.join(temp, "types-stub.mjs"), "export {};\n");
  const files = [
    "common",
    "mnre",
    "cea",
    "nldc",
    "vidyut-pravah",
    "data-gov",
    "posoco",
    "osm-substations",
    "store",
  ];
  for (const f of files) {
    await transpileFile(path.join(adaptersDir, `${f}.ts`), `${f}.mjs`);
  }
}

async function runOne(fileBase) {
  const mod = await import(pathToFileURL(path.join(temp, `${fileBase}.mjs`)).href);
  const store = await import(pathToFileURL(path.join(temp, "store.mjs")).href);
  const fetchFn =
    mod.fetchMnre ||
    mod.fetchCea ||
    mod.fetchNldc ||
    mod.fetchVidyutPravah ||
    mod.fetchDataGov ||
    mod.fetchPosoco ||
    mod.fetchOsmSubstations;
  if (!fetchFn) throw new Error(`No fetch export in ${fileBase}`);
  console.log(`→ Fetching ${mod.meta?.name || fileBase}…`);
  const result = await fetchFn();
  await store.persistAdapterResult(mod.meta, result);
  // Mirror into lib/demand-cache for Workers fallback
  try {
    const cacheDir = path.resolve("lib/demand-cache");
    await mkdir(cacheDir, { recursive: true });
    await writeFile(
      path.join(cacheDir, `${mod.meta.id}.latest.json`),
      JSON.stringify(result, null, 2)
    );
    const statusPath = path.resolve("data/demand/status.json");
    try {
      await copyFile(statusPath, path.join(cacheDir, "status.json"));
    } catch {
      /* optional */
    }
  } catch (e) {
    console.warn("  cache mirror skipped:", e.message);
  }
  console.log(`  status=${result.status} at ${result.fetchedAt}`);
  if (result.error) console.log(`  error: ${result.error}`);
  if (result.data) {
    const preview = JSON.stringify(result.data).slice(0, 400);
    console.log(`  data preview: ${preview}${preview.length >= 400 ? "…" : ""}`);
  }
  return result;
}

try {
  await mkdir(path.resolve("data/demand"), { recursive: true });
  await buildBundle();

  if (adapterArg === "all") {
    for (const key of ["mnre", "cea", "nldc", "vidyut-pravah", "data-gov", "posoco", "osm-substations"]) {
      try {
        await runOne(key);
      } catch (e) {
        console.error(`  FAILED ${key}:`, e.message || e);
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
  } else {
    const file = map[adapterArg];
    if (!file) {
      console.error(
        "Usage: node scripts/demand/fetch.mjs <mnre|cea|nldc|vidyut|data-gov|posoco|osm|all>"
      );
      process.exit(1);
    }
    const result = await runOne(file);
    process.exit(result.status === "ok" ? 0 : 2);
  }
} finally {
  await rm(temp, { recursive: true, force: true });
}
