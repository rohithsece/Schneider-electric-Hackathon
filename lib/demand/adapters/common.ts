import type { AdapterResult, FetchStatus } from "../types";

export interface AdapterMeta {
  id: string;
  name: string;
  sourceUrl: string;
  schedule: string;
  notes?: string;
}

export function okResult<T>(
  data: T,
  sourceUrl: string,
  extra?: Partial<AdapterResult<T>>
): AdapterResult<T> {
  return {
    data,
    sourceUrl,
    fetchedAt: new Date().toISOString(),
    status: "ok",
    ...extra,
  };
}

export function failResult<T = null>(
  status: Exclude<FetchStatus, "ok">,
  sourceUrl: string,
  error: string
): AdapterResult<T> {
  return {
    data: null,
    sourceUrl,
    fetchedAt: new Date().toISOString(),
    status,
    error,
  };
}

export async function fetchText(
  url: string,
  opts: { timeoutMs?: number; headers?: Record<string, string> } = {}
): Promise<{ ok: true; text: string; finalUrl: string } | { ok: false; error: string; status?: number }> {
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "User-Agent": "IndiaRenewableAtlas/1.0 (+educational; respectful rate limits)",
        ...opts.headers,
      },
      redirect: "follow",
    });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}`, status: r.status };
    return { ok: true, text: await r.text(), finalUrl: r.url };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "fetch_failed" };
  }
}

export async function fetchBuffer(
  url: string,
  opts: { timeoutMs?: number } = {}
): Promise<{ ok: true; buffer: ArrayBuffer; contentType: string; finalUrl: string } | { ok: false; error: string }> {
  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(opts.timeoutMs ?? 45000),
      headers: {
        "User-Agent": "IndiaRenewableAtlas/1.0 (+educational; respectful rate limits)",
      },
    });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
    return {
      ok: true,
      buffer: await r.arrayBuffer(),
      contentType: r.headers.get("content-type") || "",
      finalUrl: r.url,
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "fetch_failed" };
  }
}

export function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Exponential backoff retry wrapper. */
export async function withBackoff<T>(
  fn: () => Promise<T>,
  attempts = 3,
  baseMs = 800
): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (i < attempts - 1) await sleep(baseMs * Math.pow(2, i));
    }
  }
  throw last;
}
