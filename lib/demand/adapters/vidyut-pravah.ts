/**
 * Vidyut Pravah — https://vidyutpravah.in
 * JS-rendered dashboard. Static fetch often returns shell HTML only.
 * This adapter attempts fetch; if state figures are absent, returns
 * status parse_failed / unavailable — never invents demand numbers.
 * Optional Playwright path is in scripts/demand/fetch-vidyut-pravah.mjs.
 */
import { failResult, fetchText, okResult, type AdapterMeta } from "./common";
import type { AdapterResult } from "../types";

export const meta: AdapterMeta = {
  id: "vidyut_pravah",
  name: "Vidyut Pravah",
  sourceUrl: "https://vidyutpravah.in",
  schedule: "hourly",
  notes:
    "Heavily JS-rendered. Static HTML fetch usually fails to yield live MW. Prefer Playwright script when available; otherwise status is unavailable — not simulated.",
};

export interface VidyutPravahPayload {
  states: { state: string; demand_MW: number | null }[];
  all_india_demand_MW: number | null;
  scraped_via: "static_html" | "playwright" | "none";
}

export function parseVidyutHtml(html: string): VidyutPravahPayload {
  const states: { state: string; demand_MW: number | null }[] = [];
  // Look for embedded JSON blobs common in SPA shells
  const jsonBlocks = [...html.matchAll(/<(?:script)[^>]*>([\s\S]*?)<\/script>/gi)]
    .map((m) => m[1])
    .filter((t) => /demand|MW|megawatt/i.test(t));

  for (const block of jsonBlocks) {
    const pairs = [...block.matchAll(/"([A-Za-z &.]+)"\s*:\s*([\d.]+)/g)];
    for (const p of pairs) {
      const state = p[1];
      const n = Number(p[2]);
      if (state.length > 2 && state.length < 40 && Number.isFinite(n) && n > 50 && n < 500000) {
        states.push({ state, demand_MW: n });
      }
    }
  }

  // Table fallback
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
  for (const row of rows) {
    const cells = [...row[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) =>
      c[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()
    );
    if (cells.length >= 2 && /^[A-Z]/.test(cells[0])) {
      const n = Number(cells[1].replace(/,/g, ""));
      if (Number.isFinite(n) && n > 50) states.push({ state: cells[0], demand_MW: n });
    }
  }

  const all = states.find((s) => /all\s*india|india/i.test(s.state));
  return {
    states: states.filter((s) => s !== all),
    all_india_demand_MW: all?.demand_MW ?? null,
    scraped_via: states.length ? "static_html" : "none",
  };
}

export async function fetchVidyutPravah(): Promise<AdapterResult<VidyutPravahPayload>> {
  const url = meta.sourceUrl;
  const res = await fetchText(url, { timeoutMs: 20000 });
  if (!res.ok) return failResult("fetch_failed", url, res.error);

  try {
    const parsed = parseVidyutHtml(res.text);
    if (!parsed.states.length && parsed.all_india_demand_MW == null) {
      return {
        data: { ...parsed, scraped_via: "none" },
        sourceUrl: url,
        fetchedAt: new Date().toISOString(),
        status: "unavailable",
        error:
          "Page is JS-rendered; static HTML has no demand figures. Run: npm run fetch:vidyut (Playwright) or configure VIDYUT_PRAVAH_NORMALIZED_URL.",
      };
    }
    return okResult(parsed, res.finalUrl);
  } catch (e) {
    return failResult("parse_failed", url, e instanceof Error ? e.message : "parse_failed");
  }
}
