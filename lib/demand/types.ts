/** India Renewable Demand-Response Dashboard — shared types */

export type VoltageLayer =
  | "765kV"
  | "400kV"
  | "220kV"
  | "132kV"
  | "66kV"
  | "33kV"
  | "11kV"
  | "415V"
  | "440V";

export type LayerType =
  | "interstate"
  | "intra-state"
  | "sub-transmission"
  | "distribution"
  | "lt";

export type SubstationStatus = "normal" | "warning" | "overload" | "offline";

export type DataProvenance =
  | "live"
  | "official"
  | "estimated"
  | "simulated"
  | "osm"
  | "unavailable";

export type FetchStatus =
  | "ok"
  | "fetch_failed"
  | "parse_failed"
  | "missing_key"
  | "robots_blocked"
  | "unavailable";

export type Region =
  | "Northern"
  | "Western"
  | "Southern"
  | "Eastern"
  | "North-Eastern";

export interface RenewableFeedIn {
  solar_MW: number | null;
  wind_MW: number | null;
  hydro_MW: number | null;
  biomass_MW: number | null;
}

export interface AbsorbCapability {
  max_MW: number;
  min_MW: number;
}

export interface ReleaseCapability {
  max_MW: number;
  min_MW: number;
  ramp_MW_per_min: number;
}

export interface MonthWiseDemand {
  /** Jan..Dec average demand MW */
  months_MW: number[];
  monthly_peak_MW: number[];
}

export interface DataBadge {
  provenance: DataProvenance;
  sourceName: string;
  sourceUrl?: string;
  fetchedAt: string | null;
  note?: string;
}

export interface Substation {
  id: string;
  name: string;
  voltage_kV: number;
  layer_type: LayerType;
  state: string;
  region: Region;
  lat: number;
  lng: number;
  rated_MVA: number;
  current_loading_pct: number | null;
  status: SubstationStatus;
  absorb: AbsorbCapability;
  release: ReleaseCapability;
  renewable_feed_in: RenewableFeedIn;
  inherited_renewable_share_pct: number | null;
  month_wise_demand: MonthWiseDemand;
  parent_id: string | null;
  child_ids: string[];
  loss_pct: number;
  festival_uplift_overrides?: Record<string, number>;
  badges: {
    topology: DataBadge;
    loading: DataBadge;
    renewables: DataBadge;
    demand: DataBadge;
  };
}

export interface SubstationLoad {
  substation_id: string;
  as_of: string;
  demand_MW: number | null;
  loading_pct: number | null;
  status: SubstationStatus;
  badge: DataBadge;
}

export interface DemandRecord {
  id: string;
  scope: "national" | "regional" | "state" | "substation";
  scope_key: string;
  date: string;
  demand_met_MW: number | null;
  peak_demand_MW: number | null;
  frequency_Hz: number | null;
  badge: DataBadge;
}

export interface GenerationMix {
  id: string;
  scope: "national" | "regional" | "state";
  scope_key: string;
  as_of: string;
  solar_MW: number | null;
  wind_MW: number | null;
  hydro_MW: number | null;
  biomass_MW: number | null;
  other_MW: number | null;
  total_RE_MW: number | null;
  badge: DataBadge;
}

export type FestivalDateRule =
  | { kind: "fixed"; month: number; day: number }
  | { kind: "hindu_lunar"; approx_month: number; approx_day: number; duration_days?: number }
  | { kind: "islamic"; name: "eid_fitr" | "eid_adha" }
  | { kind: "range"; start_month: number; start_day: number; end_month: number; end_day: number };

export interface FestivalEvent {
  id: string;
  name: string;
  date_rule: FestivalDateRule;
  applicable_states: string[] | "all";
  default_uplift_pct: number;
  notes?: string;
}

export interface ResolvedFestival {
  festival: FestivalEvent;
  start_date: string;
  end_date: string;
  uplift_pct: number;
}

export interface WeatherDay {
  date: string;
  temp_max_C: number | null;
  temp_min_C: number | null;
  humidity_pct: number | null;
  cloud_cover_pct: number | null;
  wind_speed_ms: number | null;
  rainfall_mm: number | null;
}

export interface WeatherImpact {
  lat: number;
  lng: number;
  forecast: WeatherDay[];
  impacts: {
    heatwave_ac_spike: boolean;
    cloud_solar_drop: boolean;
    high_wind_boost: boolean;
    monsoon_pump_spike: boolean;
    cyclone_outage_risk: boolean;
  };
  demand_delta_pct: number | null;
  solar_delta_pct: number | null;
  wind_delta_pct: number | null;
  badge: DataBadge;
}

export type DemandResponseActionType =
  | "shift_agri_load"
  | "dispatch_bess"
  | "curtail_industrial"
  | "request_inter_regional_transfer"
  | "activate_dr_program"
  | "voltage_reduction";

export interface DemandResponseAction {
  id: string;
  substation_id: string;
  type: DemandResponseActionType;
  title: string;
  description: string;
  estimated_relief_MW: number;
  priority: number;
  urgency: "high" | "medium" | "low";
}

export interface AdapterResult<T = unknown> {
  data: T | null;
  sourceUrl: string;
  fetchedAt: string;
  status: FetchStatus;
  error?: string;
  rawCachePath?: string;
}

export interface SourceStatus {
  id: string;
  name: string;
  sourceUrl: string;
  lastSuccessAt: string | null;
  lastAttemptAt: string | null;
  status: FetchStatus | "never_run";
  error?: string;
  schedule: string;
}

export interface FestivalPrediction {
  substation_id: string;
  festival_id: string;
  festival_name: string;
  date: string;
  baseline_peak_MW: number;
  predicted_peak_MW: number;
  uplift_pct: number;
  exceeds_rated: boolean;
  rated_MW: number;
}
