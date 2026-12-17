import festivalsData from "./festivals.json";
import type {
  FestivalEvent,
  FestivalPrediction,
  ResolvedFestival,
  Substation,
} from "./types";
import { ratedMW } from "./rollup";

const data = festivalsData as {
  festivals: FestivalEvent[];
  lunar_overrides: Record<string, Record<string, { start: string; end: string }>>;
};

function pad(n: number) {
  return String(n).padStart(2, "0");
}

function iso(y: number, m: number, d: number) {
  return `${y}-${pad(m)}-${pad(d)}`;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function appliesToState(f: FestivalEvent, state: string): boolean {
  return f.applicable_states === "all" || f.applicable_states.includes(state);
}

/** Resolve festival dates for a calendar year (lunar via overrides when present). */
export function resolveFestivalsForYear(year: number): ResolvedFestival[] {
  const overrides = data.lunar_overrides[String(year)] || {};
  return data.festivals.map((festival) => {
    const rule = festival.date_rule;
    let start: string;
    let end: string;

    if (overrides[festival.id]) {
      start = overrides[festival.id].start;
      end = overrides[festival.id].end;
    } else if (rule.kind === "fixed") {
      start = iso(year, rule.month, rule.day);
      end = start;
    } else if (rule.kind === "range") {
      start = iso(year, rule.start_month, rule.start_day);
      end =
        rule.end_month < rule.start_month
          ? iso(year + 1, rule.end_month, rule.end_day)
          : iso(year, rule.end_month, rule.end_day);
    } else if (rule.kind === "hindu_lunar") {
      start = iso(year, rule.approx_month, rule.approx_day);
      end = addDays(start, (rule.duration_days ?? 1) - 1);
    } else if (rule.kind === "islamic") {
      // Fallback approx if no override — mark clearly via notes in UI
      start = rule.name === "eid_fitr" ? iso(year, 3, 20) : iso(year, 5, 27);
      end = addDays(start, 1);
    } else {
      start = iso(year, 1, 1);
      end = start;
    }

    return {
      festival,
      start_date: start,
      end_date: end,
      uplift_pct: festival.default_uplift_pct,
    };
  });
}

export function festivalsForSubstation(
  substation: Substation,
  year: number
): ResolvedFestival[] {
  return resolveFestivalsForYear(year)
    .filter((r) => appliesToState(r.festival, substation.state))
    .map((r) => {
      const override = substation.festival_uplift_overrides?.[r.festival.id];
      return {
        ...r,
        uplift_pct: override ?? r.uplift_pct,
      };
    });
}

/**
 * Predicted peak = seasonal baseline peak + festival uplift.
 * Flags substations where predicted exceeds rated MW — before the event.
 */
export function predictFestivalPeaks(
  substations: Substation[],
  year: number,
  asOfDate?: string
): FestivalPrediction[] {
  const today = asOfDate || new Date().toISOString().slice(0, 10);
  const out: FestivalPrediction[] = [];

  for (const s of substations) {
    const peaks = s.month_wise_demand.monthly_peak_MW;
    const fest = festivalsForSubstation(s, year);
    for (const f of fest) {
      if (f.end_date < today) continue; // only upcoming / current
      const monthIdx = Math.max(0, Number(f.start_date.slice(5, 7)) - 1);
      const baseline = peaks[monthIdx] || peaks.reduce((a, b) => Math.max(a, b), 0) || ratedMW(s) * 0.7;
      const predicted = baseline * (1 + f.uplift_pct / 100);
      const rated = ratedMW(s);
      out.push({
        substation_id: s.id,
        festival_id: f.festival.id,
        festival_name: f.festival.name,
        date: f.start_date,
        baseline_peak_MW: Math.round(baseline * 10) / 10,
        predicted_peak_MW: Math.round(predicted * 10) / 10,
        uplift_pct: f.uplift_pct,
        exceeds_rated: predicted > rated,
        rated_MW: Math.round(rated * 10) / 10,
      });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.predicted_peak_MW - a.predicted_peak_MW);
}

export function getFestivalCatalog(): FestivalEvent[] {
  return data.festivals;
}
