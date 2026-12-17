import seasonal from "./seasonalDefaults.json";
import sample from "./sample-substations.json";
import type { GenerationMix, Region, Substation } from "./types";
import { deriveLoading, rollupHierarchy } from "./rollup";

type Seasonal = typeof seasonal;

function monthIndexes(): number[] {
  return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
}

function regionalCurve(region: Region, key: keyof Seasonal["regions"]["Northern"]): number[] {
  const r = (seasonal.regions as Record<string, Seasonal["regions"]["Northern"]>)[region];
  return r?.[key] ?? seasonal.regions.Northern[key];
}

function windBoost(state: string): number {
  return (seasonal.wind_state_boost as Record<string, number>)[state] ?? 1;
}

/**
 * Populate month-wise demand & RE feed-in from seasonal defaults,
 * then overlay any real GenerationMix / demand records when provided.
 */
export function populateSubstations(options: {
  liveMix?: GenerationMix | null;
  stateMix?: Record<string, GenerationMix>;
  baseDemandFactor?: number;
} = {}): Substation[] {
  const raw = (sample.substations as Substation[]).map((s) => structuredClone(s));
  const now = new Date();
  const month = now.getMonth();

  for (const s of raw) {
    const demandIdx = regionalCurve(s.region, "demand");
    const solarIdx = regionalCurve(s.region, "solar");
    const windIdx = regionalCurve(s.region, "wind").map((v) => v * windBoost(s.state));
    const hydroIdx = regionalCurve(s.region, "hydro");
    const bioIdx = regionalCurve(s.region, "biomass");

    const baseDemand = s.absorb.max_MW > 0 ? s.absorb.max_MW * 0.75 : s.release.max_MW * 0.55;
    const factor = options.baseDemandFactor ?? 1;

    s.month_wise_demand = {
      months_MW: monthIndexes().map((i) =>
        Math.round(baseDemand * demandIdx[i] * factor * 10) / 10
      ),
      monthly_peak_MW: monthIndexes().map((i) =>
        Math.round(baseDemand * demandIdx[i] * factor * 1.18 * 10) / 10
      ),
    };

    // Scale RE feed-in by voltage layer — higher voltage / pooling gets more
    const reScale =
      s.voltage_kV >= 400 ? 1 : s.voltage_kV >= 220 ? 0.35 : s.voltage_kV >= 66 ? 0.08 : 0.02;
    const pureLoad =
      s.renewable_feed_in.solar_MW === 0 &&
      s.renewable_feed_in.wind_MW === 0 &&
      s.id.startsWith("mh-");

    if (!pureLoad) {
      const solarCap = s.release.max_MW * 0.55 * reScale;
      const windCap = s.release.max_MW * 0.4 * reScale * windBoost(s.state);
      const hydroCap = s.release.max_MW * 0.15 * reScale;
      const bioCap = s.release.max_MW * 0.05 * reScale;

      // Prefer live national/state mix ratios when available
      const mix = options.stateMix?.[s.state] || options.liveMix;
      if (mix && mix.badge.provenance !== "unavailable" && (mix.solar_MW || mix.wind_MW)) {
        const total =
          (mix.solar_MW ?? 0) +
          (mix.wind_MW ?? 0) +
          (mix.hydro_MW ?? 0) +
          (mix.biomass_MW ?? 0);
        if (total > 0) {
          const pool = s.release.max_MW * reScale;
          s.renewable_feed_in = {
            solar_MW: Math.round(pool * ((mix.solar_MW ?? 0) / total) * solarIdx[month] * 10) / 10,
            wind_MW: Math.round(pool * ((mix.wind_MW ?? 0) / total) * windIdx[month] * 10) / 10,
            hydro_MW: Math.round(pool * ((mix.hydro_MW ?? 0) / total) * hydroIdx[month] * 10) / 10,
            biomass_MW: Math.round(pool * ((mix.biomass_MW ?? 0) / total) * bioIdx[month] * 10) / 10,
          };
          s.badges.renewables = {
            ...mix.badge,
            note: `Allocated from ${mix.scope} ${mix.scope_key} mix · seasonal month factor`,
          };
        }
      } else {
        s.renewable_feed_in = {
          solar_MW: Math.round(solarCap * solarIdx[month] * 10) / 10,
          wind_MW: Math.round(windCap * windIdx[month] * 10) / 10,
          hydro_MW: Math.round(hydroCap * hydroIdx[month] * 10) / 10,
          biomass_MW: Math.round(bioCap * bioIdx[month] * 10) / 10,
        };
        s.badges.renewables = {
          provenance: "estimated",
          sourceName: "seasonalDefaults.json",
          fetchedAt: null,
          note: "Fallback — no live mix for this scope yet",
        };
      }
    }

    const demandNow = s.month_wise_demand.months_MW[month];
    // Bias pure-load MH nodes toward warning/overload to demo DR
    let demandAdj = demandNow;
    if (s.id === "mh-132-mulund") demandAdj = s.rated_MVA * 0.9 * 1.08;
    if (s.id === "mh-33-mulund-e") demandAdj = s.rated_MVA * 0.9 * 1.12;
    if (s.id === "mh-220-thane") demandAdj = s.rated_MVA * 0.9 * 0.92;
    if (s.id === "rj-33-sitapura") demandAdj = s.rated_MVA * 0.9 * 0.88;

    const { loading_pct, status } = deriveLoading(demandAdj, s.rated_MVA);
    s.current_loading_pct = loading_pct;
    s.status = s.status === "offline" ? "offline" : status;
    s.badges.demand = {
      provenance: "estimated",
      sourceName: "seasonalDefaults.json",
      fetchedAt: null,
      note: "Substation-level demand is not published publicly",
    };
    s.badges.loading = {
      provenance: "estimated",
      sourceName: "OSM capacity × seasonal demand model",
      fetchedAt: null,
    };
  }

  const rolled = rollupHierarchy(raw, { repair: true });
  return rolled.substations;
}

export function buildNationalMonthSeries(substations: Substation[]): {
  month: string;
  demand: number;
  solar: number;
  wind: number;
  hydro: number;
  biomass: number;
}[] {
  const months = seasonal.months;
  return months.map((month, i) => {
    let demand = 0;
    let solar = 0;
    let wind = 0;
    let hydro = 0;
    let biomass = 0;
    for (const s of substations) {
      // Count leaf-ish demand to avoid double-counting hierarchy
      if (s.child_ids.length === 0 || s.voltage_kV <= 33) {
        demand += s.month_wise_demand.months_MW[i] || 0;
      }
      if (s.voltage_kV >= 220) {
        const solarIdx = regionalCurve(s.region, "solar")[i];
        const windIdx = regionalCurve(s.region, "wind")[i] * windBoost(s.state);
        const hydroIdx = regionalCurve(s.region, "hydro")[i];
        const bioIdx = regionalCurve(s.region, "biomass")[i];
        const reScale = s.voltage_kV >= 400 ? 1 : 0.35;
        solar += (s.release.max_MW * 0.55 * reScale * solarIdx) || 0;
        wind += (s.release.max_MW * 0.4 * reScale * windIdx) || 0;
        hydro += (s.release.max_MW * 0.15 * reScale * hydroIdx) || 0;
        biomass += (s.release.max_MW * 0.05 * reScale * bioIdx) || 0;
      }
    }
    return {
      month,
      demand: Math.round(demand),
      solar: Math.round(solar),
      wind: Math.round(wind),
      hydro: Math.round(hydro),
      biomass: Math.round(biomass),
    };
  });
}
