/**
 * data.gov.in REST API adapter.
 * Requires process.env.DATA_GOV_IN_API_KEY — never hardcodes keys.
 */
import { failResult, okResult, type AdapterMeta } from "./common";
import type { AdapterResult } from "../types";

export const meta: AdapterMeta = {
  id: "data_gov_in",
  name: "data.gov.in",
  sourceUrl: "https://api.data.gov.in",
  schedule: "daily",
  notes: "Official REST API. Set DATA_GOV_IN_API_KEY. Catalog resource IDs may change.",
};

export interface DataGovPayload {
  resource_id: string;
  records: Record<string, unknown>[];
  count: number;
  title?: string;
}

/** Known catalog resources related to power / renewables (may be retired). */
export const DEFAULT_RESOURCE_IDS = [
  // Placeholder IDs — adapter verifies at runtime; failures → fetch_failed, not invented data
  "359b0a0d-ba5a-407c-bf8d-5e8806bc6f1a", // often cited energy datasets; may 404
];

export async function fetchDataGov(
  resourceId?: string,
  limit = 100
): Promise<AdapterResult<DataGovPayload>> {
  const key = process.env.DATA_GOV_IN_API_KEY;
  if (!key) {
    return failResult(
      "missing_key",
      meta.sourceUrl,
      "DATA_GOV_IN_API_KEY is not set. Get a free key at https://data.gov.in and add it to .env"
    );
  }

  const id = resourceId || process.env.DATA_GOV_IN_RESOURCE_ID || DEFAULT_RESOURCE_IDS[0];
  const url =
    `${meta.sourceUrl}/resource/${id}?api-key=${encodeURIComponent(key)}` +
    `&format=json&limit=${limit}`;

  try {
    const r = await fetch(url, {
      signal: AbortSignal.timeout(20000),
      headers: { Accept: "application/json" },
    });
    if (!r.ok) {
      return failResult("fetch_failed", url.replace(key, "***"), `HTTP ${r.status}`);
    }
    const json = (await r.json()) as {
      records?: Record<string, unknown>[];
      count?: number;
      title?: string;
      message?: string;
      status?: string;
    };
    if (!Array.isArray(json.records)) {
      return failResult(
        "parse_failed",
        url.replace(key, "***"),
        json.message || "No records array in response — resource may be retired"
      );
    }
    return okResult(
      {
        resource_id: id,
        records: json.records,
        count: json.count ?? json.records.length,
        title: json.title,
      },
      url.replace(key, "***")
    );
  } catch (e) {
    return failResult(
      "fetch_failed",
      meta.sourceUrl,
      e instanceof Error ? e.message : "fetch_failed"
    );
  }
}
