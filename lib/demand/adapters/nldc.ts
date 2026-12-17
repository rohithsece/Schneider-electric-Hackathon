/**
 * Grid-India / NLDC daily PSP reports
 * https://www.nldc.in · https://npp.nldc.in
 * Auto-detects latest PSP PDF/XLS; does not invent demand numbers.
 */
import { failResult, fetchBuffer, fetchText, okResult, type AdapterMeta } from "./common";
import type { AdapterResult } from "../types";

export const meta: AdapterMeta = {
  id: "nldc",
  name: "NLDC / Grid-India Daily PSP",
  sourceUrl: "https://npp.nldc.in",
  schedule: "daily",
  notes:
    "Public portals change frequently. Adapter discovers newest PSP link; parse may need pdf-parse in Node.",
};

export interface NldcPspPayload {
  reportUrl: string | null;
  reportTitle: string | null;
  demand_met_MW: number | null;
  peak_demand_MW: number | null;
  frequency_Hz: number | null;
  regional_demand_MW: Record<string, number | null> | null;
  detection_notes: string[];
}

const PAGES = [
  "https://npp.nldc.in/",
  "https://www.nldc.in/",
  "https://report.grid-india.in/",
];

function extractLinks(html: string, base: string) {
  const out: { href: string; text: string }[] = [];
  const re = /<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    let href = m[1];
    if (href.startsWith("//")) href = "https:" + href;
    else if (href.startsWith("/")) {
      try {
        href = new URL(href, base).href;
      } catch {
        continue;
      }
    }
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    out.push({ href, text });
  }
  return out;
}

function isPsp(link: { href: string; text: string }) {
  const t = `${link.href} ${link.text}`.toLowerCase();
  return /psp|power\s*supply\s*position|daily\s*report|all.?india.?demand/.test(t);
}

export function parsePspText(text: string): Omit<NldcPspPayload, "reportUrl" | "reportTitle" | "detection_notes"> {
  const num = (re: RegExp): number | null => {
    const m = text.match(re);
    if (!m) return null;
    const n = Number(String(m[1]).replace(/,/g, ""));
    return Number.isFinite(n) ? n : null;
  };

  return {
    demand_met_MW: num(/demand\s*met[^0-9]{0,30}([\d,]+\.?\d*)/i),
    peak_demand_MW: num(/peak\s*demand[^0-9]{0,30}([\d,]+\.?\d*)/i),
    frequency_Hz: num(/frequency[^0-9]{0,20}([\d,]+\.?\d*)/i),
    regional_demand_MW: {
      Northern: num(/northern[^0-9]{0,40}([\d,]+\.?\d*)/i),
      Western: num(/western[^0-9]{0,40}([\d,]+\.?\d*)/i),
      Southern: num(/southern[^0-9]{0,40}([\d,]+\.?\d*)/i),
      Eastern: num(/eastern[^0-9]{0,40}([\d,]+\.?\d*)/i),
      "North-Eastern": num(/north[\s-]*eastern|ner[^0-9]{0,40}([\d,]+\.?\d*)/i),
    },
  };
}

export async function fetchNldc(): Promise<AdapterResult<NldcPspPayload>> {
  const notes: string[] = [];
  let best: { href: string; text: string } | null = null;

  for (const page of PAGES) {
    const res = await fetchText(page, { timeoutMs: 20000 });
    if (!res.ok) {
      notes.push(`${page}: ${res.error}`);
      continue;
    }
    const links = extractLinks(res.text, page).filter(isPsp);
    notes.push(`${page}: ${links.length} PSP-like links`);
    // Prefer file downloads
    const files = links.filter((l) => /\.(pdf|xlsx?|xls|csv)(\?|$)/i.test(l.href));
    if (files.length) best = files[0];
    else if (links.length && !best) best = links[0];
  }

  if (!best) {
    return failResult(
      "unavailable",
      meta.sourceUrl,
      `No public PSP report link discovered. Portals may require login or JS navigation. ${notes.join("; ")}`
    );
  }

  const file = await fetchBuffer(best.href, { timeoutMs: 60000 });
  if (!file.ok) {
    return failResult("fetch_failed", best.href, file.error);
  }

  const text = new TextDecoder("utf-8", { fatal: false }).decode(file.buffer);
  let parsed = parsePspText(text);
  if (text.startsWith("%PDF")) {
    notes.push("PDF binary stored; use Node pdf-parse via npm run fetch:nldc for full extract.");
  }

  const hasData =
    parsed.demand_met_MW != null ||
    parsed.peak_demand_MW != null ||
    parsed.frequency_Hz != null;

  if (!hasData) {
    return {
      data: {
        reportUrl: best.href,
        reportTitle: best.text,
        ...parsed,
        detection_notes: notes,
      },
      sourceUrl: best.href,
      fetchedAt: new Date().toISOString(),
      status: "parse_failed",
      error: "Downloaded report but could not extract demand/peak/frequency fields",
    };
  }

  return okResult(
    {
      reportUrl: best.href,
      reportTitle: best.text,
      ...parsed,
      detection_notes: notes,
    },
    best.href
  );
}
