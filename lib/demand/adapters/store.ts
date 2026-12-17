/**
 * File-backed historical store for adapter results.
 * Appends snapshots (does not overwrite-only) under data/demand/history/.
 * Also maintains data/demand/status.json for /api/data-sources/status.
 */
import { mkdir, readFile, writeFile, appendFile } from "node:fs/promises";
import path from "node:path";
import type { AdapterResult, SourceStatus } from "../types";
import type { AdapterMeta } from "./common";

const ROOT = path.resolve("data/demand");
const HISTORY = path.join(ROOT, "history");
const RAW = path.join(ROOT, "raw");
const STATUS_FILE = path.join(ROOT, "status.json");

async function ensureDirs() {
  await mkdir(HISTORY, { recursive: true });
  await mkdir(RAW, { recursive: true });
}

export async function cacheRaw(sourceId: string, content: string | Buffer, ext = "txt") {
  await ensureDirs();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const file = path.join(RAW, `${sourceId}-${stamp}.${ext}`);
  await writeFile(file, content);
  return file;
}

export async function appendHistory(sourceId: string, result: AdapterResult) {
  await ensureDirs();
  const file = path.join(HISTORY, `${sourceId}.jsonl`);
  await appendFile(file, JSON.stringify(result) + "\n", "utf8");
  return file;
}

export async function readHistory(sourceId: string, limit = 50): Promise<AdapterResult[]> {
  try {
    const text = await readFile(path.join(HISTORY, `${sourceId}.jsonl`), "utf8");
    return text
      .trim()
      .split("\n")
      .filter(Boolean)
      .slice(-limit)
      .map((line) => JSON.parse(line) as AdapterResult);
  } catch {
    return [];
  }
}

export async function loadStatus(): Promise<Record<string, SourceStatus>> {
  try {
    return JSON.parse(await readFile(STATUS_FILE, "utf8"));
  } catch {
    return {};
  }
}

export async function updateStatus(meta: AdapterMeta, result: AdapterResult) {
  await ensureDirs();
  const all = await loadStatus();
  const prev = all[meta.id];
  const next: SourceStatus = {
    id: meta.id,
    name: meta.name,
    sourceUrl: result.sourceUrl || meta.sourceUrl,
    lastAttemptAt: result.fetchedAt,
    lastSuccessAt:
      result.status === "ok" ? result.fetchedAt : prev?.lastSuccessAt ?? null,
    status: result.status,
    error: result.error,
    schedule: meta.schedule,
  };
  all[meta.id] = next;
  await writeFile(STATUS_FILE, JSON.stringify(all, null, 2));
  return next;
}

export async function persistAdapterResult(
  meta: AdapterMeta,
  result: AdapterResult,
  raw?: string | Buffer
) {
  if (raw != null) {
    const ext = typeof raw === "string" && raw.trimStart().startsWith("%PDF") ? "pdf" : "txt";
    result.rawCachePath = await cacheRaw(meta.id, raw, ext);
  }
  await appendHistory(meta.id, result);
  await updateStatus(meta, result);
  // Also write latest snapshot for API convenience
  await writeFile(path.join(ROOT, `${meta.id}.latest.json`), JSON.stringify(result, null, 2));
  return result;
}

export async function readLatest(sourceId: string): Promise<AdapterResult | null> {
  try {
    return JSON.parse(await readFile(path.join(ROOT, `${sourceId}.latest.json`), "utf8"));
  } catch {
    return null;
  }
}
