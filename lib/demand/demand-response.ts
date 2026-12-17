import type { DemandResponseAction, FestivalPrediction, Substation, WeatherImpact } from "./types";
import { ratedMW } from "./rollup";

/** Ranked demand-response actions for at-risk substations. */
export function suggestActions(
  s: Substation,
  opts: {
    festivalRisks?: FestivalPrediction[];
    weather?: WeatherImpact | null;
  } = {}
): DemandResponseAction[] {
  const actions: DemandResponseAction[] = [];
  const rated = ratedMW(s);
  const loading = s.current_loading_pct ?? 0;
  const headroom = Math.max(0, rated * (1 - loading / 100));
  const overload = Math.max(0, (loading / 100) * rated - rated);

  const festRisk = (opts.festivalRisks || []).filter(
    (f) => f.substation_id === s.id && f.exceeds_rated
  );
  const weather = opts.weather;

  if (s.status === "overload" || loading >= 100) {
    actions.push({
      id: `${s.id}-curtail`,
      substation_id: s.id,
      type: "curtail_industrial",
      title: `Curtail ${Math.ceil(Math.max(overload, rated * 0.05))} MW industrial load`,
      description: `Loading at ${loading}%. Temporary industrial curtailment restores N-1 margin.`,
      estimated_relief_MW: Math.ceil(Math.max(overload, rated * 0.05)),
      priority: 1,
      urgency: "high",
    });
    actions.push({
      id: `${s.id}-transfer`,
      substation_id: s.id,
      type: "request_inter_regional_transfer",
      title: `Request ${Math.ceil(rated * 0.08)} MW inter-regional transfer`,
      description: "Ask RLDC/SLDC for short-term support from adjacent corridor.",
      estimated_relief_MW: Math.ceil(rated * 0.08),
      priority: 2,
      urgency: "high",
    });
  }

  if (s.status === "warning" || loading >= 85) {
    actions.push({
      id: `${s.id}-bess`,
      substation_id: s.id,
      type: "dispatch_bess",
      title: `Dispatch BESS ~${Math.ceil(Math.min(headroom || rated * 0.05, rated * 0.1))} MW`,
      description: "Peak-shave with collocated or upstream battery energy storage.",
      estimated_relief_MW: Math.ceil(Math.min(Math.max(headroom, rated * 0.05), rated * 0.1)),
      priority: 3,
      urgency: "medium",
    });
  }

  if (weather?.impacts.monsoon_pump_spike || s.layer_type === "lt" || s.voltage_kV <= 11) {
    const agri = Math.ceil(rated * 0.12);
    actions.push({
      id: `${s.id}-agri`,
      substation_id: s.id,
      type: "shift_agri_load",
      title: `Shift ${agri} MW agri load off-peak`,
      description: "Move irrigation pump schedules to solar surplus / off-peak windows.",
      estimated_relief_MW: agri,
      priority: 4,
      urgency: weather?.impacts.monsoon_pump_spike ? "high" : "medium",
    });
  }

  if (festRisk.length) {
    const worst = festRisk[0];
    const relief = Math.ceil(worst.predicted_peak_MW - worst.rated_MW);
    actions.push({
      id: `${s.id}-fest-dr`,
      substation_id: s.id,
      type: "activate_dr_program",
      title: `Activate DR before ${worst.festival_name}`,
      description: `Predicted ${worst.predicted_peak_MW} MW vs rated ${worst.rated_MW} MW on ${worst.date}. Pre-event DR enrollment.`,
      estimated_relief_MW: Math.max(relief, 1),
      priority: 1,
      urgency: "high",
    });
  }

  if (weather?.impacts.heatwave_ac_spike) {
    actions.push({
      id: `${s.id}-volt`,
      substation_id: s.id,
      type: "voltage_reduction",
      title: "Conservative voltage reduction (CVR)",
      description: "1–2% voltage reduction during heatwave AC peak to cut demand ~1–2%.",
      estimated_relief_MW: Math.ceil(rated * 0.015),
      priority: 5,
      urgency: "medium",
    });
  }

  // Deduplicate by type, keep best priority
  const byType = new Map<string, DemandResponseAction>();
  for (const a of actions) {
    const prev = byType.get(a.type);
    if (!prev || a.priority < prev.priority) byType.set(a.type, a);
  }
  return [...byType.values()].sort((a, b) => a.priority - b.priority || b.estimated_relief_MW - a.estimated_relief_MW);
}

export function atRiskSubstations(substations: Substation[]): Substation[] {
  return substations
    .filter((s) => s.status === "warning" || s.status === "overload" || (s.current_loading_pct ?? 0) >= 85)
    .sort((a, b) => (b.current_loading_pct ?? 0) - (a.current_loading_pct ?? 0));
}
