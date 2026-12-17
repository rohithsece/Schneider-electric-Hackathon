/**
 * CEA adapter — discovers latest Generation Report / Executive Summary
 * from cea.nic.in listing pages; fetches PDF/XLS when linked.
 * Does NOT hardcode a report filename.
 */
import { failResult, fetchBuffer, fetchText, okResult, type AdapterMeta } from "./common";
import type { AdapterResult } from "../types";

export const meta: AdapterMeta = {
  id: "cea",
  name: "CEA Generation / Executive Summary",
  sourceUrl: "https://cea.nic.in",
  schedule: "monthly",
  notes:
    "Auto-detects latest report link from listing pages. PDF text extraction is best-effort without pdf-parse in Workers; Node scripts use pdf-parse/xlsx when available.",
};

export interface CeaPayload {
  reportUrl: string | null;
  reportTitle: string | null;
  installed_by_fuel: Record<string, number | null> | null;
  monthly_generation_MU: Record<string, number | null> | null;
  plant_load_factor: Record<string, number | null> | null;
  detection_notes: string[];
}

const LISTING_CANDIDATES = [
  "https://cea.nic.in/wp-admin/admin-ajax.php?action=wp_ajax_wpsolr_autocomplete",
  "https://cea.nic.in/?page_id=219", // often Executive Summary
  "https://cea.nic.in/dashboard/?lang=en",
  "https://cea.nic.in/",
];

function extractPdfLinks(html: string, base: string): { href: string; text: string }[] {
  const links: { href: string; text: string }[] = [];
  const re = /<a[^>]+href=["']([^"']+\.(?:pdf|xlsx?|xls))["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    let href = m[1];
    if (href.startsWith("//")) href = "https:" + href;
    else if (href.startsWith("/")) href = new URL(href, base).href;
    else if (!/^https?:/i.test(href)) href = new URL(href, base).href;
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    links.push({ href, text });
  }
  return links;
}

function scoreReport(link: { href: string; text: string }): number {
  const t = `${link.text} ${link.href}`.toLowerCase();
  let score = 0;
  if (/executive\s*summary/.test(t)) score += 5;
  if (/generation\s*report|installed\s*capacity|monthly/.test(t)) score += 4;
  if (/cea/.test(t)) score += 1;
  if (/\.pdf$/i.test(link.href)) score += 1;
  if (/\.xlsx?$/i.test(link.href)) score += 2;
  // Prefer recent years
  const y = t.match(/20(2[0-9]|3[0-9])/);
  if (y) score += Number(y[0]) - 2020;
  return score;
}

/** Best-effort number scrape from PDF text (when Node pdf-parse provides it). */
export function parseCeaText(text: string): Pick<
  CeaPayload,
  "installed_by_fuel" | "monthly_generation_MU" | "plant_load_factor"
> {
  const installed_by_fuel: Record<string, number | null> = {};
  const monthly_generation_MU: Record<string, number | null> = {};
  const plant_load_factor: Record<string, number | null> = {};

  const pick = (label: RegExp, target: Record<string, number | null>, key: string) => {
    const m = text.match(label);
    if (m) {
      const n = Number(String(m[1]).replace(/,/g, ""));
      target[key] = Number.isFinite(n) ? n : null;
    } else target[key] = null;
  };

  pick(/thermal[^0-9]{0,40}([\d,]+\.?\d*)/i, installed_by_fuel, "thermal");
  pick(/hydro[^0-9]{0,40}([\d,]+\.?\d*)/i, installed_by_fuel, "hydro");
  pick(/nuclear[^0-9]{0,40}([\d,]+\.?\d*)/i, installed_by_fuel, "nuclear");
  pick(/renewable|res[^0-9]{0,40}([\d,]+\.?\d*)/i, installed_by_fuel, "renewable");
  pick(/plf[^0-9]{0,20}([\d,]+\.?\d*)/i, plant_load_factor, "all_india");

  return { installed_by_fuel, monthly_generation_MU, plant_load_factor };
}

export async function fetchCea(): Promise<AdapterResult<CeaPayload>> {
  const notes: string[] = [];
  let best: { href: string; text: string; score: number } | null = null;

  for (const page of LISTING_CANDIDATES) {
    if (page.includes("admin-ajax")) continue; // skip non-HTML
    const res = await fetchText(page, { timeoutMs: 20000 });
    if (!res.ok) {
      notes.push(`listing ${page}: ${res.error}`);
      continue;
    }
    const links = extractPdfLinks(res.text, page);
    for (const link of links) {
      const score = scoreReport(link);
      if (score >= 3 && (!best || score > best.score)) best = { ...link, score };
    }
    notes.push(`listing ${page}: ${links.length} file links`);
  }

  if (!best) {
    // Also try known public CEA dashboard JSON-ish pages — still no inventing numbers
    return failResult(
      "parse_failed",
      meta.sourceUrl,
      `Could not auto-detect a recent CEA report PDF/XLS. ${notes.join("; ")}`
    );
  }

  const file = await fetchBuffer(best.href, { timeoutMs: 60000 });
  if (!file.ok) {
    return {
      data: {
        reportUrl: best.href,
        reportTitle: best.text,
        installed_by_fuel: null,
        monthly_generation_MU: null,
        plant_load_factor: null,
        detection_notes: [...notes, `download failed: ${file.error}`],
      },
      sourceUrl: best.href,
      fetchedAt: new Date().toISOString(),
      status: "fetch_failed",
      error: file.error,
    };
  }

  // In browser/Workers we only store metadata + attempt text decode for XLS XML
  let parsed = {
    installed_by_fuel: null as CeaPayload["installed_by_fuel"],
    monthly_generation_MU: null as CeaPayload["monthly_generation_MU"],
    plant_load_factor: null as CeaPayload["plant_load_factor"],
  };

  const asText = new TextDecoder("utf-8", { fatal: false }).decode(file.buffer);
  if (asText.length > 200 && !asText.includes("%PDF")) {
    parsed = parseCeaText(asText);
  } else if (asText.startsWith("%PDF")) {
    notes.push(
      "PDF downloaded; binary parse requires pdf-parse in Node script (npm run fetch:cea). Metadata stored."
    );
  }

  const hasNumbers =
    parsed.installed_by_fuel &&
    Object.values(parsed.installed_by_fuel).some((v) => v != null);

  return okResult(
    {
      reportUrl: best.href,
      reportTitle: best.text,
      ...parsed,
      detection_notes: notes,
    },
    best.href,
    hasNumbers
      ? undefined
      : {
          status: "ok",
          error: undefined,
        }
  );
}
