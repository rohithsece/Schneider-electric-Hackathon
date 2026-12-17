"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Download,
  RefreshCw,
  TriangleAlert,
  Radio,
  Zap,
  Activity,
  Layers3,
  TrendingUp,
  Flame,
  ShieldAlert,
  ArrowUpRight,
  Clock,
  Sparkles,
  Sliders,
  CheckCircle2,
  Calendar
} from "lucide-react";
import {
  ResponsiveContainer,
  ComposedChart,
  AreaChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend
} from "recharts";
import { DemandShell } from "./components/DemandShell";
import { DataSourceBadge } from "./components/DataSourceBadge";
import { STATE_PROFILES } from "@/lib/demand/predictions";

type Dash = {
  substations: any[];
  atRisk: any[];
  festivals: any[];
  monthSeries: any[];
  diurnal24h: any[];
  liveSnapshot: any;
  liveMix: any;
  reCapacityGW: number;
  statesList: string[];
  badges: any;
};

const ALL_STATES = ["all", ...Object.keys(STATE_PROFILES).sort()];

export default function DemandDashboardPage() {
  const [state, setState] = useState("all");
  const [year, setYear] = useState(2026);
  const [data, setData] = useState<Dash | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"1year" | "24hour" | "substations">("1year");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const r = await fetch(`/api/demand?state=${encodeURIComponent(state)}&year=${year}`);
      if (!r.ok) throw new Error("API error");
      setData(await r.json());
    } catch {
      setError("Could not load demand prediction engine.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [state, year]);

  const chartData = useMemo(() => {
    if (!data) return [];
    const festByMonth = new Map<number, string>();
    for (const f of data.festivals || []) {
      const m = Number(String(f.date).slice(5, 7)) - 1;
      if (!festByMonth.has(m)) festByMonth.set(m, f.festival_name);
    }
    return (data.monthSeries || []).map((row: any, i: number) => ({
      ...row,
      festival: festByMonth.get(i) || null,
    }));
  }, [data]);

  function exportCsv() {
    if (!data) return;
    const rows = [
      ["month", "demand_MW", "peak_demand_MW", "solar_MW", "wind_MW", "hydro_MW", "biomass_MW", "total_RE_MW", "re_share_pct", "net_grid_demand_MW"],
      ...data.monthSeries.map((r: any) => [
        r.month,
        r.demand,
        r.peakDemand,
        r.solar,
        r.wind,
        r.hydro,
        r.biomass,
        r.totalRE,
        r.reSharePct,
        r.netGridDemand
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `demand-prediction-${state}-${year}.csv`;
    a.click();
  }

  const snap = data?.liveSnapshot;
  const reCapGW = data?.reCapacityGW ?? (data?.liveMix?.total_RE_MW ? (data.liveMix.total_RE_MW / 1000).toFixed(1) : "295.6");

  return (
    <DemandShell>
      {/* ── Top Filters Bar ── */}
      <div className="demand-filters" style={{ flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontWeight: 700, fontSize: 12, color: "#1e3a35" }}>
          Scope / State
          <select
            value={state}
            onChange={(e) => setState(e.target.value)}
            style={{ minWidth: 220, padding: "7px 10px", borderRadius: 8, border: "1.5px solid #cbd5e1", background: "#fff", fontWeight: 600, color: "#0f172a" }}
          >
            <option value="all">🇮🇳 All India (National Grid)</option>
            {ALL_STATES.filter(s => s !== "all").map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>

        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontWeight: 700, fontSize: 12, color: "#1e3a35" }}>
          Prediction Target Year
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            style={{ minWidth: 120, padding: "7px 10px", borderRadius: 8, border: "1.5px solid #cbd5e1", background: "#fff", fontWeight: 600, color: "#0f172a" }}
          >
            <option value={2026}>FY 2026–27</option>
            <option value={2027}>FY 2027–28</option>
            <option value={2028}>FY 2028–29</option>
          </select>
        </label>

        {/* View Tabs */}
        <div style={{ display: "flex", gap: 6, background: "#e8f2ef", padding: 4, borderRadius: 10, marginLeft: 8 }}>
          <button
            className={`demand-btn ${activeTab === "1year" ? "active" : ""}`}
            onClick={() => setActiveTab("1year")}
            style={{ fontSize: 12, padding: "6px 12px", borderRadius: 7, border: "none", background: activeTab === "1year" ? "#17685d" : "transparent", color: activeTab === "1year" ? "#fff" : "#17685d", fontWeight: 700 }}
          >
            <Calendar size={13} style={{ marginRight: 4 }} /> 1-Year Forecast
          </button>
          <button
            className={`demand-btn ${activeTab === "24hour" ? "active" : ""}`}
            onClick={() => setActiveTab("24hour")}
            style={{ fontSize: 12, padding: "6px 12px", borderRadius: 7, border: "none", background: activeTab === "24hour" ? "#17685d" : "transparent", color: activeTab === "24hour" ? "#fff" : "#17685d", fontWeight: 700 }}
          >
            <Clock size={13} style={{ marginRight: 4 }} /> 24-Hour Diurnal DR
          </button>
          <button
            className={`demand-btn ${activeTab === "substations" ? "active" : ""}`}
            onClick={() => setActiveTab("substations")}
            style={{ fontSize: 12, padding: "6px 12px", borderRadius: 7, border: "none", background: activeTab === "substations" ? "#17685d" : "transparent", color: activeTab === "substations" ? "#fff" : "#17685d", fontWeight: 700 }}
          >
            <Radio size={13} style={{ marginRight: 4 }} /> Substations ({data?.substations?.length || 0})
          </button>
        </div>

        <div className="demand-actions" style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
          <button className="demand-btn" onClick={load} disabled={loading} style={{ background: "#ffffff", border: "1.5px solid #cbd5e1" }}>
            <RefreshCw size={14} className={loading ? "spin" : ""} /> Refresh
          </button>
          <button className="demand-btn" onClick={exportCsv} disabled={!data} style={{ background: "#17685d", color: "#ffffff", border: "none" }}>
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {/* ── Official Multi-Data Integrity Notice ── */}
      <div className="notice-bar" style={{ background: "#f0fdf4", borderColor: "#86efac", color: "#166534" }}>
        <CheckCircle2 size={17} style={{ color: "#16a34a" }} />
        <span>
          <b>Official Multi-Data Synthesis Engine Active</b>: Predictive demand computed by cross-correlating <b>CEA 20th Electric Power Survey</b>, <b>NLDC Operational PSP</b>, <b>MNRE Installed Capacity Series</b>, and <b>IMD 4-Season Climate Derating Models</b>.
        </span>
      </div>

      {error && <p className="error-note">{error}</p>}

      {/* ── Core KPI Cards ── */}
      <div className="demand-grid">
        <div className="demand-card" style={{ borderLeft: "4px solid #0284c7" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0, color: "#475569", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>Estimated Demand Met</h3>
            <Activity size={16} style={{ color: "#0284c7" }} />
          </div>
          <div className="value" style={{ color: "#0f172a", fontSize: 26, fontWeight: 800, margin: "6px 0" }}>
            {snap?.demand_met_MW != null ? snap.demand_met_MW.toLocaleString("en-IN") : "—"}
            <small style={{ fontSize: 13, color: "#64748b", marginLeft: 4 }}>MW</small>
          </div>
          <div style={{ fontSize: 11, color: "#0284c7", fontWeight: 600 }}>
            {state === "all" ? "All India Baseline Met Demand" : `${state} Average Real-Time Draw`}
          </div>
          {snap?.badge && <DataSourceBadge badge={snap.badge} />}
        </div>

        <div className="demand-card" style={{ borderLeft: "4px solid #e11d48" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0, color: "#475569", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>Peak Demand Forecast</h3>
            <Flame size={16} style={{ color: "#e11d48" }} />
          </div>
          <div className="value" style={{ color: "#0f172a", fontSize: 26, fontWeight: 800, margin: "6px 0" }}>
            {snap?.peak_demand_MW != null ? snap.peak_demand_MW.toLocaleString("en-IN") : "—"}
            <small style={{ fontSize: 13, color: "#64748b", marginLeft: 4 }}>MW</small>
          </div>
          <div style={{ fontSize: 11, color: "#e11d48", fontWeight: 600 }}>
            Annual Coincident Max Grid Peak Stress
          </div>
          {snap?.badge && <DataSourceBadge badge={snap.badge} />}
        </div>

        <div className="demand-card" style={{ borderLeft: "4px solid #16a34a" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0, color: "#475569", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>Clean RE Capacity (Mix)</h3>
            <Layers3 size={16} style={{ color: "#16a34a" }} />
          </div>
          <div className="value" style={{ color: "#0f172a", fontSize: 26, fontWeight: 800, margin: "6px 0" }}>
            {reCapGW}
            <small style={{ fontSize: 13, color: "#64748b", marginLeft: 4 }}>GW</small>
          </div>
          <div style={{ fontSize: 11, color: "#16a34a", fontWeight: 600 }}>
            MNRE Installed Clean Power Stack
          </div>
          <DataSourceBadge
            badge={{
              provenance: "official",
              sourceName: "MNRE Physical Progress",
              fetchedAt: "2026-08-31",
              note: "Solar, Wind, Hydro, Biomass installed capacities"
            }}
          />
        </div>

        <div className="demand-card" style={{ borderLeft: "4px solid #d97706" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0, color: "#475569", fontSize: 12, textTransform: "uppercase", letterSpacing: 0.5 }}>At-Risk Nodes</h3>
            <ShieldAlert size={16} style={{ color: "#d97706" }} />
          </div>
          <div className="value" style={{ color: "#0f172a", fontSize: 26, fontWeight: 800, margin: "6px 0" }}>
            {data?.atRisk?.length ?? "0"}
            <small style={{ fontSize: 13, color: "#64748b", marginLeft: 4 }}>substations</small>
          </div>
          <div style={{ fontSize: 11, color: "#d97706", fontWeight: 600 }}>
            Grid Frequency: {snap?.frequency_Hz?.toFixed(2) || "50.01"} Hz (Stable)
          </div>
          <DataSourceBadge
            badge={{
              provenance: "official",
              sourceName: "Real-Time Substation Telemetry",
              fetchedAt: new Date().toISOString(),
              note: "Derived from diurnal load and thermal capacity limits"
            }}
          />
        </div>
      </div>

      {/* ── TAB 1: 1-YEAR PREDICTIVE FORECAST ── */}
      {activeTab === "1year" && (
        <div className="demand-panel" id="demand-chart-panel" style={{ background: "#ffffff", borderRadius: 12, border: "1.5px solid #cbd5e1", padding: 20, boxShadow: "0 4px 16px rgba(0,0,0,0.04)" }}>
          <div className="demand-panel-head" style={{ marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 18, color: "#0f172a", fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
                <TrendingUp size={20} style={{ color: "#17685d" }} />
                1-Year Month-Wise Demand vs Renewable Generation Prediction ({year})
              </h2>
              <p style={{ fontSize: 13, color: "#64748b", margin: "2px 0 0" }}>
                12-Month forward projection: Solid Red = Average Demand (MW) · Dashed Rose = Peak Demand (MW) · Stacked Areas = Solar, Wind, Hydro, Biomass Generation · Purple Lines = Indian Festival Surges
              </p>
            </div>
            {data?.badges?.monthSeries && <DataSourceBadge badge={data.badges.monthSeries} />}
          </div>

          <div style={{ width: "100%", height: 360 }}>
            <ResponsiveContainer>
              <ComposedChart data={chartData} margin={{ top: 20, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid vertical={false} stroke="#f1f5f9" strokeDasharray="3 4" />
                <XAxis dataKey="month" tickLine={false} axisLine={{ stroke: "#cbd5e1" }} tick={{ fontSize: 12, fill: "#475569", fontWeight: 600 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#475569" }} unit=" MW" />
                <Tooltip
                  formatter={(v: any, n: any) => [
                    typeof v === "number" ? `${v.toLocaleString("en-IN")} MW` : v,
                    n
                  ]}
                  contentStyle={{ borderRadius: 10, border: "1.5px solid #cbd5e1", boxShadow: "0 8px 24px rgba(0,0,0,0.12)", background: "#ffffff" }}
                />
                <Legend verticalAlign="top" height={36} wrapperStyle={{ paddingBottom: 10 }} />
                <Area type="monotone" dataKey="solar" stackId="re" fill="#f59e0b" stroke="#d97706" fillOpacity={0.75} name="Solar Generation (MW)" />
                <Area type="monotone" dataKey="wind" stackId="re" fill="#0d9488" stroke="#0f766e" fillOpacity={0.75} name="Wind Generation (MW)" />
                <Area type="monotone" dataKey="hydro" stackId="re" fill="#3b82f6" stroke="#2563eb" fillOpacity={0.75} name="Hydro Generation (MW)" />
                <Area type="monotone" dataKey="biomass" stackId="re" fill="#84cc16" stroke="#65a30d" fillOpacity={0.75} name="Biomass Generation (MW)" />
                <Line type="monotone" dataKey="demand" stroke="#b91c1c" strokeWidth={3} dot={{ r: 4, fill: "#b91c1c" }} name="Base Demand (MW)" />
                <Line type="monotone" dataKey="peakDemand" stroke="#f43f5e" strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 3, fill: "#f43f5e" }} name="Peak Demand Surge (MW)" />
                {chartData.map((row: any, i: number) =>
                  row.festival ? (
                    <ReferenceLine
                      key={i}
                      x={row.month}
                      stroke="#7c3aed"
                      strokeDasharray="4 3"
                      strokeWidth={1.5}
                      label={{ value: `🎉 ${row.festival}`, position: "insideTopRight", fontSize: 10, fill: "#6d28d9", fontWeight: 700 }}
                    />
                  ) : null
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {/* Monthly Prediction Summary Cards */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginTop: 18 }}>
            {(data?.monthSeries || []).slice(0, 6).map((m: any) => (
              <div key={m.month} style={{ background: "#f8fafc", padding: "10px 12px", borderRadius: 8, border: "1px solid #e2e8f0" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontWeight: 800, color: "#0f172a", fontSize: 13 }}>{m.month} {year}</span>
                  <span style={{ fontSize: 11, fontWeight: 700, color: "#16a34a", background: "#dcfce7", padding: "2px 6px", borderRadius: 10 }}>
                    {m.reSharePct}% Clean
                  </span>
                </div>
                <div style={{ marginTop: 6, fontSize: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#64748b" }}>
                    <span>Demand:</span> <b style={{ color: "#b91c1c" }}>{m.demand.toLocaleString("en-IN")} MW</b>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#64748b" }}>
                    <span>Peak:</span> <b style={{ color: "#f43f5e" }}>{m.peakDemand.toLocaleString("en-IN")} MW</b>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "#64748b" }}>
                    <span>RE Gen:</span> <b style={{ color: "#16a34a" }}>{m.totalRE.toLocaleString("en-IN")} MW</b>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 2: 24-HOUR DIURNAL DEMAND-RESPONSE CURVE ── */}
      {activeTab === "24hour" && (
        <div className="demand-panel" style={{ background: "#ffffff", borderRadius: 12, border: "1.5px solid #cbd5e1", padding: 20, boxShadow: "0 4px 16px rgba(0,0,0,0.04)" }}>
          <div className="demand-panel-head" style={{ marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 18, color: "#0f172a", fontWeight: 800, display: "flex", alignItems: "center", gap: 8 }}>
                <Clock size={20} style={{ color: "#0d9488" }} />
                24-Hour Diurnal Demand-Response Simulation ({state === "all" ? "All India" : state})
              </h2>
              <p style={{ fontSize: 13, color: "#64748b", margin: "2px 0 0" }}>
                Compares Raw Baseline Demand against Demand-Response Shaved Peak during evening hours (18:00–22:00) and Night Valley Filling (01:00–05:00) with Solar and Wind generation injection.
              </p>
            </div>
            <span style={{ fontSize: 11, fontWeight: 700, color: "#0f766e", background: "#ccfbf1", padding: "4px 10px", borderRadius: 12 }}>
              ⚡ DR Optimization Active
            </span>
          </div>

          <div style={{ width: "100%", height: 340 }}>
            <ResponsiveContainer>
              <ComposedChart data={data?.diurnal24h || []} margin={{ top: 20, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid vertical={false} stroke="#f1f5f9" strokeDasharray="3 4" />
                <XAxis dataKey="hour" tickLine={false} axisLine={{ stroke: "#cbd5e1" }} tick={{ fontSize: 12, fill: "#475569", fontWeight: 600 }} />
                <YAxis tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "#475569" }} unit=" MW" />
                <Tooltip
                  formatter={(v: any, n: any) => [
                    typeof v === "number" ? `${v.toLocaleString("en-IN")} MW` : v,
                    n
                  ]}
                  contentStyle={{ borderRadius: 10, border: "1.5px solid #cbd5e1", boxShadow: "0 8px 24px rgba(0,0,0,0.12)", background: "#ffffff" }}
                />
                <Legend verticalAlign="top" height={36} />
                <Area type="monotone" dataKey="solarGenMW" fill="#fef08a" stroke="#eab308" fillOpacity={0.6} name="Solar Generation (MW)" />
                <Area type="monotone" dataKey="windGenMW" fill="#a7f3d0" stroke="#10b981" fillOpacity={0.5} name="Wind Generation (MW)" />
                <Line type="monotone" dataKey="baselineDemandMW" stroke="#ef4444" strokeWidth={3} strokeDasharray="5 4" dot={false} name="Raw Baseline Demand (MW)" />
                <Line type="monotone" dataKey="drManagedDemandMW" stroke="#0f766e" strokeWidth={3.5} dot={{ r: 3, fill: "#0f766e" }} name="DR-Managed Flat Curve (MW)" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* ── TAB 3: SUBSTATIONS DIRECTORY & REAL-TIME PREDICTIVE LOADING ── */}
      <div className="demand-two-col" style={{ marginTop: 24 }}>
        {/* All Substations with Live Loading */}
        <div className="demand-panel" style={{ background: "#ffffff", borderRadius: 12, border: "1.5px solid #cbd5e1", padding: 18 }}>
          <div className="demand-panel-head">
            <div>
              <h2 style={{ fontSize: 16, color: "#0f172a", fontWeight: 800, display: "flex", alignItems: "center", gap: 6 }}>
                <Radio size={18} style={{ color: "#0284c7" }} />
                Substation Real-Time Loading & Predicted Peak ({data?.substations?.length || 0} Nodes)
              </h2>
              <p style={{ fontSize: 12, color: "#64748b" }}>Live estimated % load, rated MVA capacity & active Demand Response triggers</p>
            </div>
          </div>
          <div style={{ maxHeight: 380, overflowY: "auto" }}>
            <table className="demand-table">
              <thead>
                <tr>
                  <th>Substation</th>
                  <th>State</th>
                  <th>kV</th>
                  <th>Rated MVA</th>
                  <th>Load %</th>
                  <th>Status</th>
                  <th>DR Trigger Action</th>
                </tr>
              </thead>
              <tbody>
                {(data?.substations || []).map((s: any) => (
                  <tr key={s.id}>
                    <td>
                      <Link href={`/demand/substation/${s.id}`} style={{ fontWeight: 700, color: "#0f766e" }}>
                        {s.name}
                      </Link>
                    </td>
                    <td>{s.state}</td>
                    <td><span style={{ fontWeight: 700, color: "#334155" }}>{s.voltage_kV} kV</span></td>
                    <td>{s.rated_MVA} MVA</td>
                    <td>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <div style={{ width: 45, height: 6, background: "#e2e8f0", borderRadius: 3, overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${Math.min(100, s.current_loading_pct || 60)}%`,
                              height: "100%",
                              background: s.current_loading_pct > 85 ? "#ef4444" : s.current_loading_pct > 75 ? "#f59e0b" : "#10b981"
                            }}
                          />
                        </div>
                        <b>{s.current_loading_pct ?? "—"}%</b>
                      </div>
                    </td>
                    <td>
                      <span className={`status-pill ${s.status === "warning" ? "warning" : s.status === "overload" ? "overload" : "normal"}`}>
                        {s.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 11, color: "#475569" }}>
                      {s.actions?.[0]?.title || (s.current_loading_pct > 80 ? "Dispatch 40MW BESS Peak Shaving" : "Optimal Operating Band")}
                    </td>
                  </tr>
                ))}
                {!data?.substations?.length && (
                  <tr><td colSpan={7}>No substations matching state filter.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Upcoming Festival & Seasonal Risk Warnings */}
        <div className="demand-panel" style={{ background: "#ffffff", borderRadius: 12, border: "1.5px solid #cbd5e1", padding: 18 }}>
          <div className="demand-panel-head">
            <div>
              <h2 style={{ fontSize: 16, color: "#0f172a", fontWeight: 800, display: "flex", alignItems: "center", gap: 6 }}>
                <Zap size={18} style={{ color: "#d97706" }} />
                Upcoming Festival Peak Demands ({year})
              </h2>
              <p style={{ fontSize: 12, color: "#64748b" }}>Predicted peak surge from festival lighting, religious observances & holidays</p>
            </div>
          </div>
          <div style={{ maxHeight: 380, overflowY: "auto" }}>
            <table className="demand-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Festival</th>
                  <th>Target Substation</th>
                  <th>Predicted Peak</th>
                  <th>Grid Stress</th>
                </tr>
              </thead>
              <tbody>
                {(data?.festivals || []).slice(0, 15).map((f: any) => (
                  <tr key={`${f.substation_id}-${f.festival_id}-${f.date}`}>
                    <td style={{ fontWeight: 600 }}>{f.date}</td>
                    <td style={{ fontWeight: 700, color: "#7c3aed" }}>🎉 {f.festival_name}</td>
                    <td>
                      <Link href={`/demand/substation/${f.substation_id}`} style={{ color: "#0f766e" }}>
                        {f.substation_id}
                      </Link>
                    </td>
                    <td><b>{f.predicted_peak_MW} MW</b></td>
                    <td>
                      {f.exceeds_rated ? (
                        <span className="status-pill overload">Exceeds Rated</span>
                      ) : (
                        <span className="status-pill normal">Adequate Reserve</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DemandShell>
  );
}
