/**
 * Safe latest-result reader for API routes.
 * Prefers filesystem history (Node scripts); falls back to bundled snapshots.
 */
import type { AdapterResult } from "./types";

export async function safeReadLatest(sourceId: string): Promise<AdapterResult | null> {
  try {
    const { readLatest } = await import("./adapters/store");
    return await readLatest(sourceId);
  } catch {
    // Cloudflare Workers / edge: no fs — try bundled snapshot
  }
  try {
    const mod = await import(`../demand-cache/${sourceId}.latest.json`);
    return (mod.default || mod) as AdapterResult;
  } catch {
    return null;
  }
}

export async function safeLoadStatus(): Promise<Record<string, unknown>> {
  try {
    const { loadStatus } = await import("./adapters/store");
    return await loadStatus();
  } catch {
    try {
      const mod = await import("../demand-cache/status.json");
      return (mod.default || mod) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
}
