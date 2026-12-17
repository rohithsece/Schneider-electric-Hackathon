"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ResponsiveContainer,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { DemandShell } from "../../components/DemandShell";
import { DataSourceBadge } from "../../components/DataSourceBadge";

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

export default function SubstationDetailPage() {
  const params = useParams();
  const id = String(params?.id || "");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    fetch(`/api/demand/substations/${id}`)
      .then(async (r) => {
        if (!r.ok) throw new Error("not found");
        setData(await r.json());
      })
      .catch(() => setError("Substation not found"));
  }, [id]);

  if (error) {
    return (
      <DemandShell>
        <p>{error}</p>
        <Link href="/demand/substation">Back to list</Link>
      </DemandShell>
    );
  }

  if (!data) {
    return (
      <DemandShell>
        <p style={{ color: "#5f7278" }}>Loading…</p>
      </DemandShell>
    );
  }

  const s = data.substation;
  const chart = MONTHS.map((month, i) => ({
    month,
    demand: s.month_wise_demand.months_MW[i],
    peak: s.month_wise_demand.monthly_peak_MW[i],
    solar: (s.renewable_feed_in.solar_MW || 0) * (0.6 + 0.4 * Math.sin((i / 12) * Math.PI * 2)),
    wind: (s.renewable_feed_in.wind_MW || 0) * (0.5 + 0.5 * ((i >= 5 && i <= 8) ? 1 : 0.4)),
    hydro: (s.renewable_feed_in.hydro_MW || 0) * (0.5 + 0.5 * ((i >= 5 && i <= 9) ? 1 : 0.35)),
    biomass: s.renewable_feed_in.biomass_MW || 0,
  }));

  const absorbPct = Math.min(100, (s.absorb.max_MW / Math.max(s.rated_MVA * 0.9, 1)) * 100);
  const releasePct = Math.min(100, (s.release.max_MW / Math.max(s.rated_MVA * 0.9, 1)) * 100);
  const w = data.weather;

  return (
    <DemandShell>
      <div className="demand-panel">
        <div className="demand-panel-head">
          <div>
            <p style={{ margin: 0, fontSize: 12, letterSpacing: "0.08em", color: "#5f7278" }}>
              {s.layer_type.toUpperCase()} · {s.region}
            </p>
            <h2 style={{ margin: "4px 0" }}>{s.name}</h2>
            <p>
              {s.voltage_kV} kV · {s.rated_MVA} MVA · {s.state} ·{" "}
              <span className={`status-pill ${s.status}`}>{s.status}</span>
            </p>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
            <DataSourceBadge badge={s.badges.loading} />
            <DataSourceBadge badge={s.badges.topology} />
            <Link href="/demand/substation" className="demand-btn">All substations</Link>
          </div>
        </div>

        <div className="demand-grid">
          <div className="demand-card">
            <h3>Loading</h3>
            <div className="value">{s.current_loading_pct ?? "—"}<small>%</small></div>
          </div>
          <div className="demand-card">
            <h3>Inherited RE share</h3>
            <div className="value">
              {s.inherited_renewable_share_pct != null
                ? s.inherited_renewable_share_pct.toFixed(1)
                : "—"}
              <small>%</small>
            </div>
            <DataSourceBadge badge={s.badges.renewables} />
          </div>
          <div className="demand-card">
            <h3>Solar feed-in</h3>
            <div className="value">{s.renewable_feed_in.solar_MW ?? "—"}<small>MW</small></div>
          </div>
          <div className="demand-card">
            <h3>Wind feed-in</h3>
            <div className="value">{s.renewable_feed_in.wind_MW ?? "—"}<small>MW</small></div>
          </div>
        </div>

        <div className="gauge-row">
          <div className="gauge">
            <strong>Absorb from upstream</strong>
            <div style={{ fontSize: 13, color: "#5f7278", marginTop: 4 }}>
              {s.absorb.min_MW} – {s.absorb.max_MW} MW
            </div>
            <div className="bar"><span style={{ width: `${absorbPct}%` }} /></div>
          </div>
          <div className="gauge">
            <strong>Release to downstream</strong>
            <div style={{ fontSize: 13, color: "#5f7278", marginTop: 4 }}>
              {s.release.min_MW} – {s.release.max_MW} MW · ramp {s.release.ramp_MW_per_min} MW/min · loss {s.loss_pct}%
            </div>
            <div className="bar"><span style={{ width: `${releasePct}%` }} /></div>
          </div>
        </div>
      </div>

      <div className="demand-panel">
        <div className="demand-panel-head">
          <div>
            <h2>Month-wise demand & RE</h2>
            <p>Seasonal profile with live mix overlay when available</p>
          </div>
          <DataSourceBadge badge={s.badges.demand} />
        </div>
        <div style={{ width: "100%", height: 260 }}>
          <ResponsiveContainer>
            <ComposedChart data={chart}>
              <CartesianGrid vertical={false} stroke="#e7edee" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <Tooltip />
              <Area type="monotone" dataKey="solar" stackId="1" fill="#d59a25" stroke="#d59a25" name="Solar" />
              <Area type="monotone" dataKey="wind" stackId="1" fill="#279b94" stroke="#279b94" name="Wind" />
              <Area type="monotone" dataKey="hydro" stackId="1" fill="#4e83cc" stroke="#4e83cc" name="Hydro" />
              <Area type="monotone" dataKey="biomass" stackId="1" fill="#81984b" stroke="#81984b" name="Biomass" />
              <Line type="monotone" dataKey="demand" stroke="#b91c1c" strokeWidth={2} name="Demand" />
              <Line type="monotone" dataKey="peak" stroke="#7c3aed" strokeDasharray="4 3" name="Monthly peak" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="demand-two-col">
        <div className="demand-panel">
          <div className="demand-panel-head">
            <div>
              <h2>Festival forecast</h2>
              <p>Uplifts from festivals.json · overrides applied</p>
            </div>
          </div>
          <table className="demand-table">
            <thead>
              <tr>
                <th>Festival</th>
                <th>Window</th>
                <th>Uplift</th>
                <th>Predicted peak</th>
                <th>Flag</th>
              </tr>
            </thead>
            <tbody>
              {(data.festivalRisks || []).map((f: any) => (
                <tr key={f.festival_id + f.date}>
                  <td>{f.festival_name}</td>
                  <td>{f.date}</td>
                  <td>{f.uplift_pct}%</td>
                  <td>{f.predicted_peak_MW} MW</td>
                  <td>
                    {f.exceeds_rated ? (
                      <span className="status-pill overload">exceeds {f.rated_MW} MW</span>
                    ) : (
                      <span className="status-pill normal">within rating</span>
                    )}
                  </td>
                </tr>
              ))}
              {!data.festivalRisks?.length && (
                <tr><td colSpan={5}>No upcoming festivals for this node/year.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="demand-panel">
          <div className="demand-panel-head">
            <div>
              <h2>Weather card</h2>
              <p>Scoped to {s.lat.toFixed(3)}, {s.lng.toFixed(3)}</p>
            </div>
            {w?.badge && <DataSourceBadge badge={w.badge} />}
          </div>
          {!w?.forecast?.length ? (
            <p style={{ color: "#64748b" }}>No data</p>
          ) : (
            <>
              <div style={{ fontSize: 13, marginBottom: 8 }}>
                Demand Δ {w.demand_delta_pct ?? "—"}% · Solar Δ {w.solar_delta_pct ?? "—"}% · Wind Δ {w.wind_delta_pct ?? "—"}%
              </div>
              <div className="impact-flags">
                {w.impacts?.heatwave_ac_spike && <span>Heatwave AC spike</span>}
                {w.impacts?.cloud_solar_drop && <span>Cloud solar drop</span>}
                {w.impacts?.high_wind_boost && <span>High wind boost</span>}
                {w.impacts?.monsoon_pump_spike && <span>Monsoon pump spike</span>}
                {w.impacts?.cyclone_outage_risk && <span>Cyclone outage risk</span>}
              </div>
              <table className="demand-table" style={{ marginTop: 8 }}>
                <thead>
                  <tr><th>Date</th><th>Max</th><th>Hum</th><th>Cloud</th><th>Wind</th><th>Rain</th></tr>
                </thead>
                <tbody>
                  {w.forecast.map((d: any) => (
                    <tr key={d.date}>
                      <td>{d.date.slice(5)}</td>
                      <td>{d.temp_max_C ?? "—"}</td>
                      <td>{d.humidity_pct ?? "—"}</td>
                      <td>{d.cloud_cover_pct ?? "—"}</td>
                      <td>{d.wind_speed_ms ?? "—"}</td>
                      <td>{d.rainfall_mm ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>

      <div className="demand-two-col">
        <div className="demand-panel">
          <div className="demand-panel-head">
            <div>
              <h2>Hierarchy</h2>
              <p>Upstream → this node → downstream</p>
            </div>
          </div>
          <div className="hierarchy-tree">
            {(data.upstream || []).map((u: any) => (
              <div className="node" key={u.id}>
                <Link href={`/demand/substation/${u.id}`}>{u.name}</Link>
                <span style={{ color: "#5f7278" }}> · {u.voltage_kV} kV</span>
              </div>
            ))}
            <div className="node current">
              <strong>{s.name}</strong>
              <span style={{ color: "#5f7278" }}> · {s.voltage_kV} kV (current)</span>
            </div>
            {(data.children || []).map((c: any) => (
              <div className="node" key={c.id}>
                <Link href={`/demand/substation/${c.id}`}>{c.name}</Link>
                <span style={{ color: "#5f7278" }}> · {c.voltage_kV} kV</span>
              </div>
            ))}
            {!data.children?.length && (
              <div className="node" style={{ color: "#5f7278" }}>No downstream children (leaf / LT)</div>
            )}
          </div>
        </div>

        <div className="demand-panel">
          <div className="demand-panel-head">
            <div>
              <h2>Suggested demand-response actions</h2>
              <p>Ranked by urgency for this node</p>
            </div>
          </div>
          <div className="action-list">
            {(data.actions || []).map((a: any) => (
              <div key={a.id} className={`action-item ${a.urgency}`}>
                <strong>{a.title}</strong>
                <p>{a.description}</p>
                <p style={{ marginTop: 6 }}>
                  Relief ≈ <b>{a.estimated_relief_MW} MW</b> · priority {a.priority} · {a.urgency}
                </p>
              </div>
            ))}
            {!data.actions?.length && (
              <p style={{ color: "#5f7278" }}>No actions — node within normal operating band.</p>
            )}
          </div>
        </div>
      </div>
    </DemandShell>
  );
}
