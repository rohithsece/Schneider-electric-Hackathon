/**
 * OpenStreetMap / Overpass — substation topology (not demand numbers).
 * Respects small bbox limits (same policy as scripts/grid/fetch-osm.mjs).
 */
import { failResult, okResult, type AdapterMeta } from "./common";
import type { AdapterResult } from "../types";

export const meta: AdapterMeta = {
  id: "osm",
  name: "OpenStreetMap Overpass (substations)",
  sourceUrl: "https://overpass-api.de/api/interpreter",
  schedule: "weekly",
  notes: "Topology / voltage / location only. Capacity is approximate. Label as Estimated from OSM.",
};

export interface OsmSubstation {
  osm_id: number;
  name: string;
  voltage_kV: number | null;
  lat: number;
  lng: number;
  rated_MVA_estimate: number | null;
}

export interface OsmPayload {
  bbox: [number, number, number, number];
  substations: OsmSubstation[];
  attribution: string;
}

function estimateMVA(voltage_kV: number | null): number | null {
  if (voltage_kV == null) return null;
  if (voltage_kV >= 765) return 2500;
  if (voltage_kV >= 400) return 1000;
  if (voltage_kV >= 220) return 400;
  if (voltage_kV >= 132) return 150;
  if (voltage_kV >= 66) return 80;
  if (voltage_kV >= 33) return 40;
  if (voltage_kV >= 11) return 10;
  return 2;
}

function parseVoltage(tag?: string): number | null {
  if (!tag) return null;
  const volts = tag.split(";").map((v) => {
    const n = Number(v.trim());
    return Number.isFinite(n) ? n / 1000 : 0;
  });
  const max = Math.max(...volts);
  return max > 0 ? max : null;
}

export async function fetchOsmSubstations(
  bbox: [number, number, number, number] = [26.8, 75.6, 27.1, 76.0]
): Promise<AdapterResult<OsmPayload>> {
  const [s, w, n, e] = bbox;
  const area = (n - s) * (e - w);
  if (area > 4 || s < 5 || n > 38 || w < 65 || e > 100) {
    return failResult(
      "unavailable",
      meta.sourceUrl,
      "BBox must be inside India and ≤ 4 square degrees (rate-limit / etiquette)"
    );
  }

  const query = `[out:json][timeout:90];(
  node["power"="substation"](${s},${w},${n},${e});
  way["power"="substation"](${s},${w},${n},${e});
);out center tags;`;

  try {
    const r = await fetch(meta.sourceUrl, {
      method: "POST",
      body: new URLSearchParams({ data: query }),
      signal: AbortSignal.timeout(110000),
      headers: {
        "User-Agent": "IndiaRenewableAtlas/1.0 (educational OSM substation cache)",
      },
    });
    if (!r.ok) return failResult("fetch_failed", meta.sourceUrl, `HTTP ${r.status}`);
    const raw = (await r.json()) as {
      remark?: string;
      elements?: {
        id: number;
        type: string;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }[];
    };
    if (raw.remark) {
      return failResult("parse_failed", meta.sourceUrl, "Overpass incomplete: " + raw.remark);
    }

    const substations: OsmSubstation[] = (raw.elements || [])
      .map((el) => {
        const lat = el.lat ?? el.center?.lat;
        const lng = el.lon ?? el.center?.lon;
        if (lat == null || lng == null) return null;
        const voltage_kV = parseVoltage(el.tags?.voltage);
        return {
          osm_id: el.id,
          name: el.tags?.name || el.tags?.ref || `OSM substation ${el.id}`,
          voltage_kV,
          lat,
          lng,
          rated_MVA_estimate: estimateMVA(voltage_kV),
        };
      })
      .filter((x): x is OsmSubstation => !!x);

    return okResult(
      {
        bbox,
        substations,
        attribution: "© OpenStreetMap contributors (ODbL)",
      },
      meta.sourceUrl
    );
  } catch (e) {
    return failResult(
      "fetch_failed",
      meta.sourceUrl,
      e instanceof Error ? e.message : "fetch_failed"
    );
  }
}
