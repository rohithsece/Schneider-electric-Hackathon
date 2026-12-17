/**
 * POSOCO / Grid-India — renewable generation vs demand met, curtailment.
 * Shares infrastructure with NLDC NPP portal.
 */
import { failResult, fetchBuffer, fetchText, okResult, type AdapterMeta } from "./common";
import type { AdapterResult } from "../types";

export const meta: AdapterMeta = {
  id: "posoco",
  name: "POSOCO / Grid-India RE vs Demand",
  sourceUrl: "https://npp.nldc.in",
  schedule: "daily",
  notes:
    "Looks for renewable generation / curtailment reports on Grid-India public portals. Many files sit behind authenticated dashboards — unavailable is reported plainly.",
};

export interface PosocoPayload {
  reportUrl: string | null;
  re_generation_MW: number | null;
  demand_met_MW: number | null;
  curtailment_MW: number | null;
  detection_notes: string[];
}

const PAGES = ["https://npp.nldc.in/", "https://report.grid-india.in/", "https://www.grid-india.in/"];

function extract(html: string, base: string) {
  const out: { href: string; text: string }[] = [];
  const re = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    let href = m[1];
    try {
      if (href.startsWith("//")) href = "https:" + href;
      else if (href.startsWith("/")) href = new URL(href, base).href;
    } catch {
      continue;
    }
    out.push({
      href,
      text: m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim(),
    });
  }
  return out;
}

export function parsePosocoText(text: string) {
  const num = (re: RegExp): number | null => {
    const m = text.match(re);
    if (!m) return null;
    const n = Number(String(m[1]).replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  };
  return {
    re_generation_MW: num(/renewable[^0-9]{0,40}([\d,]+\.?\d*)/i),
    demand_met_MW: num(/demand\s*met[^0-9]{0,30}([\d,]+\.?\d*)/i),
    curtailment_MW: num(/curtail(?:ment)?[^0-9]{0,30}([\d,]+\.?\d*)/i),
  };
}

export async function fetchPosoco(): Promise<AdapterResult<PosocoPayload>> {
  const notes: string[] = [];
  let best: { href: string; text: string } | null = null;

  for (const page of PAGES) {
    const res = await fetchText(page, { timeoutMs: 20000 });
    if (!res.ok) {
      notes.push(`${page}: ${res.error}`);
      continue;
    }
    const links = extract(res.text, page).filter((l) =>
      /renewable|curtail|re\s*gen|green\s*energy/i.test(`${l.href} ${l.text}`)
    );
    notes.push(`${page}: ${links.length} RE-related links`);
    const files = links.filter((l) => /\.(pdf|xlsx?|csv)(\?|$)/i.test(l.href));
    if (files[0]) best = files[0];
    else if (links[0] && !best) best = links[0];
  }

  if (!best) {
    return failResult(
      "unavailable",
      meta.sourceUrl,
      `No public RE/curtailment report discovered. ${notes.join("; ")}`
    );
  }

  const file = await fetchBuffer(best.href, { timeoutMs: 60000 });
  if (!file.ok) return failResult("fetch_failed", best.href, file.error);

  const text = new TextDecoder("utf-8", { fatal: false }).decode(file.buffer);
  const parsed = parsePosocoText(text);
  const has =
    parsed.re_generation_MW != null ||
    parsed.demand_met_MW != null ||
    parsed.curtailment_MW != null;

  if (!has) {
    return {
      data: { reportUrl: best.href, ...parsed, detection_notes: notes },
      sourceUrl: best.href,
      fetchedAt: new Date().toISOString(),
      status: "parse_failed",
      error: "Report fetched but RE/demand/curtailment fields not found in text extract",
    };
  }

  return okResult({ reportUrl: best.href, ...parsed, detection_notes: notes }, best.href);
}
