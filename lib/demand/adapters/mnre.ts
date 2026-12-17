/**
 * MNRE Physical Progress adapter
 * https://mnre.gov.in/en/physical-progress/
 * Parses the national HTML summary table + discovers latest state-wise PDF link.
 * Does not invent numbers; PDF binary text needs pdf-parse in Node for state rows.
 */
import { failResult, fetchText, okResult, type AdapterMeta } from "./common";
import type { AdapterResult } from "../types";

export const meta: AdapterMeta = {
  id: "mnre",
  name: "MNRE Physical Progress",
  sourceUrl: "https://mnre.gov.in/en/physical-progress/",
  schedule: "monthly",
  notes:
    "National cumulative MW is in the HTML table. State-wise detail is a linked PDF (auto-detected latest).",
};

export interface MnreCapacityRow {
  state: string;
  solar_MW: number | null;
  wind_MW: number | null;
  small_hydro_MW: number | null;
  bio_MW: number | null;
  large_hydro_MW: number | null;
  total_MW: number | null;
}

export interface MnrePayload {
  as_of: string | null;
  national: MnreCapacityRow | null;
  states: MnreCapacityRow[];
  raw_table_found: boolean;
  state_wise_pdf_url: string | null;
  sector_rows: { sector: string; cumulative_MW: number }[];
}

function parseNumber(cell: string): number | null {
  const cleaned = cell.replace(/,/g, "").replace(/[^\d.-]/g, "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function cellText(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

export function parseMnreHtml(html: string): MnrePayload {
  const asOfMatch =
    html.match(/as\s+on\s+([0-9]{1,2}\.?[0-9]{1,2}\.?[0-9]{4})/i) ||
    html.match(/as\s+on\s+([0-9]{1,2}\s+\w+\s+[0-9]{4})/i) ||
    html.match(/Cumulative Achievements\s*\(as on\s*([^)]+)\)/i);
  const as_of = asOfMatch?.[1]?.trim() ?? null;

  // Discover latest state-wise installed capacity PDF (do not hardcode filename)
  const pdfLinks = [...html.matchAll(/href=["']([^"']+\.pdf[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(
    (m) => ({
      href: m[1].startsWith("//")
        ? "https:" + m[1]
        : m[1].startsWith("http")
          ? m[1]
          : new URL(m[1], meta.sourceUrl).href,
      text: cellText(m[2]),
    })
  );
  const statePdf =
    pdfLinks.find((p) => /state\s*wise.*installed|installed\s*capacity.*state/i.test(p.text + p.href)) ||
    pdfLinks.find((p) => /state\s*wise.*RE|RE.*installed/i.test(p.text)) ||
    null;

  const tables = [...html.matchAll(/<table[^>]*>([\s\S]*?)<\/table>/gi)];
  const sector_rows: { sector: string; cumulative_MW: number }[] = [];
  let national: MnreCapacityRow | null = null;
  const states: MnreCapacityRow[] = [];
  let raw_table_found = false;

  for (const t of tables) {
    const rows = [...t[1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)];
    if (rows.length < 3) continue;

    const header = cellText(rows[0][1]).toLowerCase();
    const isSectorTable =
      header.includes("sector") ||
      /cumulative|achievement/i.test(header) ||
      t[1].toLowerCase().includes("solar power");

    if (isSectorTable) {
      const bySector: Record<string, number> = {};
      for (let r = 1; r < rows.length; r++) {
        const cells = [...rows[r][1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) =>
          cellText(c[1])
        );
        if (cells.length < 2) continue;
        const sector = cells[0];
        const cumulative = parseNumber(cells[cells.length - 1] || "");
        if (cumulative == null) continue;
        sector_rows.push({ sector, cumulative_MW: cumulative });
        bySector[sector.toLowerCase()] = cumulative;
        raw_table_found = true;
      }

      const pick = (...keys: string[]) => {
        for (const key of keys) {
          for (const [k, v] of Object.entries(bySector)) {
            if (k === key || k.startsWith(key)) return v;
          }
        }
        for (const key of keys) {
          for (const [k, v] of Object.entries(bySector)) {
            // Avoid "exc. large hydro" matching "large hydro"
            if (k.includes(key) && !k.includes("exc")) return v;
          }
        }
        return null;
      };

      const solar = pick("solar power", "solar");
      const wind = pick("wind power", "wind");
      const smallHydro = pick("small hydro power", "small hydro");
      const largeHydro = pick("large hydro");
      const bioBagasse = pick("biomass (bagasse)", "biomass(bagasse)");
      const bioNon = pick("biomass(non-bagasse)", "non-bagasse");
      const total = pick("total re");
      const subTotal = pick("sub total");

      if (solar != null || wind != null || total != null) {
        national = {
          state: "India",
          solar_MW: solar,
          wind_MW: wind,
          small_hydro_MW: smallHydro,
          bio_MW:
            bioBagasse != null || bioNon != null
              ? (bioBagasse ?? 0) + (bioNon ?? 0)
              : pick("biomass"),
          large_hydro_MW: largeHydro,
          total_MW: total ?? (subTotal != null && largeHydro != null ? subTotal + largeHydro : subTotal),
        };
      }
    }

    // Classic state-wise HTML table (if MNRE ever embeds one again)
    const headerCells = [...rows[0][1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) =>
      cellText(c[1]).toLowerCase()
    );
    if (headerCells.some((h) => h.includes("solar")) && headerCells.some((h) => h.includes("wind"))) {
      raw_table_found = true;
      const col = (names: string[]) =>
        headerCells.findIndex((h) => names.some((n) => h.includes(n)));
      const iSolar = col(["solar"]);
      const iWind = col(["wind"]);
      const iSmallHydro = col(["small hydro", "shp"]);
      const iBio = col(["bio", "biomass"]);
      const iLargeHydro = col(["large hydro"]);
      const iTotal = col(["total"]);
      for (let r = 1; r < rows.length; r++) {
        const cells = [...rows[r][1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) =>
          cellText(c[1])
        );
        const state = cells[0] || "";
        if (!state || /^(s\.?\s*no|sector)/i.test(state)) continue;
        const row: MnreCapacityRow = {
          state,
          solar_MW: iSolar >= 0 ? parseNumber(cells[iSolar] || "") : null,
          wind_MW: iWind >= 0 ? parseNumber(cells[iWind] || "") : null,
          small_hydro_MW: iSmallHydro >= 0 ? parseNumber(cells[iSmallHydro] || "") : null,
          bio_MW: iBio >= 0 ? parseNumber(cells[iBio] || "") : null,
          large_hydro_MW: iLargeHydro >= 0 ? parseNumber(cells[iLargeHydro] || "") : null,
          total_MW: iTotal >= 0 ? parseNumber(cells[iTotal] || "") : null,
        };
        if (/total|all\s*india|india/i.test(state)) national = national || row;
        else states.push(row);
      }
    }
  }

  return {
    as_of,
    national,
    states,
    raw_table_found,
    state_wise_pdf_url: statePdf?.href ?? null,
    sector_rows,
  };
}

export async function fetchMnre(): Promise<AdapterResult<MnrePayload>> {
  const url = meta.sourceUrl;
  const res = await fetchText(url, { timeoutMs: 25000 });
  if (!res.ok) return failResult("fetch_failed", url, res.error);

  try {
    const parsed = parseMnreHtml(res.text);
    if (!parsed.raw_table_found || !parsed.national) {
      return failResult(
        "parse_failed",
        url,
        "No national capacity table found — page structure may have changed"
      );
    }
    return okResult(parsed, res.finalUrl);
  } catch (e) {
    return failResult("parse_failed", url, e instanceof Error ? e.message : "parse_failed");
  }
}
