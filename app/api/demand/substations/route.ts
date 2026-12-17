import { NextResponse } from "next/server";
import { populateSubstations } from "@/lib/demand/populate";
import { safeReadLatest } from "@/lib/demand/safe-store";
import type { AdapterResult, GenerationMix } from "@/lib/demand/types";
import type { MnrePayload } from "@/lib/demand/adapters/mnre";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const state = url.searchParams.get("state");
  const voltage = url.searchParams.get("voltage");
  const status = url.searchParams.get("status");
  const q = (url.searchParams.get("q") || "").toLowerCase();

  const mnre = (await safeReadLatest("mnre")) as AdapterResult<MnrePayload> | null;
  let liveMix: GenerationMix | null = null;
  if (mnre?.status === "ok" && mnre.data?.national) {
    const n = mnre.data.national;
    liveMix = {
      id: "mnre-national",
      scope: "national",
      scope_key: "India",
      as_of: mnre.data.as_of || mnre.fetchedAt,
      solar_MW: n.solar_MW,
      wind_MW: n.wind_MW,
      hydro_MW:
        n.small_hydro_MW != null || n.large_hydro_MW != null
          ? (n.small_hydro_MW ?? 0) + (n.large_hydro_MW ?? 0)
          : null,
      biomass_MW: n.bio_MW,
      other_MW: null,
      total_RE_MW: n.total_MW,
      badge: {
        provenance: "official",
        sourceName: "MNRE Physical Progress",
        sourceUrl: mnre.sourceUrl,
        fetchedAt: mnre.fetchedAt,
      },
    };
  }

  let list = populateSubstations({ liveMix });
  if (state) list = list.filter((s) => s.state === state);
  if (voltage) list = list.filter((s) => String(s.voltage_kV) === voltage || `${s.voltage_kV}kV` === voltage);
  if (status) list = list.filter((s) => s.status === status);
  if (q) list = list.filter((s) => s.name.toLowerCase().includes(q) || s.id.includes(q));

  return NextResponse.json({ substations: list, count: list.length });
}
