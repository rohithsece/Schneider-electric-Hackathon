"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CloudSun, RefreshCw } from "lucide-react";
import { DemandShell } from "../components/DemandShell";
import { DataSourceBadge } from "../components/DataSourceBadge";

export default function DemandWeatherPage() {
  const [points, setPoints] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/demand/weather");
      if (!r.ok) throw new Error("fail");
      const j = await r.json() as {points?: any[]};
      setPoints(j.points || []);
    } catch {
      setError("Weather overlay unavailable.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <DemandShell>
      <div className="demand-panel-head" style={{ marginBottom: 16 }}>
        <div>
          <h2 style={{ margin: 0, display: "flex", gap: 8, alignItems: "center" }}>
            <CloudSun size={22} color="#17685d" /> Weather → demand impact
          </h2>
          <p style={{ color: "#5f7278", margin: "6px 0 0" }}>
            7-day Open-Meteo forecast per HV substation · no fabricated weather
          </p>
        </div>
        <button className="demand-btn" onClick={load} disabled={loading}>
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && <div className="notice-bar">{error}</div>}

      <div className="weather-map-grid">
        {points.map((p) => (
          <div className="demand-card" key={p.substation_id}>
            <h3>{p.name}</h3>
            <p style={{ margin: "0 0 8px", fontSize: 13, color: "#5f7278" }}>
              {p.state} · {p.lat.toFixed(2)}, {p.lng.toFixed(2)}
            </p>
            <DataSourceBadge badge={p.badge} />
            {p.badge?.provenance === "unavailable" || !p.forecast?.length ? (
              <p style={{ marginTop: 12, color: "#64748b" }}>No data</p>
            ) : (
              <>
                <div style={{ marginTop: 10, fontSize: 13 }}>
                  <div>Demand Δ: <b>{p.demand_delta_pct ?? "—"}%</b></div>
                  <div>Solar Δ: <b>{p.solar_delta_pct ?? "—"}%</b></div>
                  <div>Wind Δ: <b>{p.wind_delta_pct ?? "—"}%</b></div>
                </div>
                <div className="impact-flags">
                  {p.impacts?.heatwave_ac_spike && <span>Heatwave → AC spike</span>}
                  {p.impacts?.cloud_solar_drop && <span>Cloud → solar drop</span>}
                  {p.impacts?.high_wind_boost && <span>High wind → wind boost</span>}
                  {p.impacts?.monsoon_pump_spike && <span>Monsoon → pump load</span>}
                  {p.impacts?.cyclone_outage_risk && <span>Cyclone → outage risk</span>}
                  {!Object.values(p.impacts || {}).some(Boolean) && <span>No elevated impact flags</span>}
                </div>
                <table className="demand-table" style={{ marginTop: 10 }}>
                  <thead>
                    <tr>
                      <th>Day</th>
                      <th>Max°C</th>
                      <th>Cloud%</th>
                      <th>Wind</th>
                      <th>Rain</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(p.forecast || []).slice(0, 7).map((d: any) => (
                      <tr key={d.date}>
                        <td>{d.date.slice(5)}</td>
                        <td>{d.temp_max_C ?? "—"}</td>
                        <td>{d.cloud_cover_pct ?? "—"}</td>
                        <td>{d.wind_speed_ms ?? "—"}</td>
                        <td>{d.rainfall_mm ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            <Link href={`/demand/substation/${p.substation_id}`} className="demand-btn" style={{ marginTop: 10 }}>
              Open substation
            </Link>
          </div>
        ))}
      </div>
      {!points.length && !loading && !error && (
        <p style={{ color: "#5f7278" }}>No weather points yet.</p>
      )}
    </DemandShell>
  );
}
