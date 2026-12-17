"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { DemandShell } from "../components/DemandShell";
import { DataSourceBadge } from "../components/DataSourceBadge";

import { STATE_PROFILES } from "@/lib/demand/predictions";

const STATES = ["", ...Object.keys(STATE_PROFILES).sort()];
const STATUSES = ["", "normal", "warning", "overload", "offline"];

export default function SubstationListPage() {
  const [list, setList] = useState<any[]>([]);
  const [state, setState] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (state) params.set("state", state);
    if (status) params.set("status", status);
    if (q) params.set("q", q);
    fetch(`/api/demand/substations?${params}`)
      .then((r) => r.json() as Promise<{substations?: any[]}>)
      .then((j) => setList(j.substations || []))
      .catch(() => setList([]));
  }, [state, status, q]);

  const bounds = useMemo(() => {
    if (!list.length) return { minLat: 8, maxLat: 28, minLng: 71, maxLng: 79 };
    const lats = list.map((s) => s.lat);
    const lngs = list.map((s) => s.lng);
    return {
      minLat: Math.min(...lats) - 0.5,
      maxLat: Math.max(...lats) + 0.5,
      minLng: Math.min(...lngs) - 0.5,
      maxLng: Math.max(...lngs) + 0.5,
    };
  }, [list]);

  function pos(s: any) {
    const x = ((s.lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 100;
    const y = (1 - (s.lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * 100;
    return { left: `${x}%`, top: `${y}%` };
  }

  return (
    <DemandShell>
      <div className="demand-filters">
        <label>
          State
          <select value={state} onChange={(e) => setState(e.target.value)}>
            {STATES.map((s) => (
              <option key={s || "all"} value={s}>{s || "All"}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((s) => (
              <option key={s || "all"} value={s}>{s || "All"}</option>
            ))}
          </select>
        </label>
        <label>
          Search
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or id" />
        </label>
      </div>

      <div className="substation-list-layout">
        <div className="demand-panel" style={{ marginBottom: 0 }}>
          <div className="demand-panel-head">
            <div>
              <h2>Substations</h2>
              <p>{list.length} nodes · topology sample + OSM-estimated loading</p>
            </div>
            <DataSourceBadge
              badge={{ provenance: "osm", sourceName: "Sample topology / OSM", fetchedAt: null }}
            />
          </div>
          <table className="demand-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>kV</th>
                <th>State</th>
                <th>MVA</th>
                <th>Load%</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr
                  key={s.id}
                  onMouseEnter={() => setSelected(s.id)}
                  style={{ background: selected === s.id ? "#eef7f5" : undefined }}
                >
                  <td><Link href={`/demand/substation/${s.id}`}>{s.name}</Link></td>
                  <td>{s.voltage_kV}</td>
                  <td>{s.state}</td>
                  <td>{s.rated_MVA}</td>
                  <td>{s.current_loading_pct ?? "—"}</td>
                  <td><span className={`status-pill ${s.status}`}>{s.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mini-map" aria-label="Substation map">
          {list.map((s) => (
            <Link
              key={s.id}
              href={`/demand/substation/${s.id}`}
              className={`mini-map-dot ${s.status}`}
              style={{
                ...pos(s),
                width: s.voltage_kV >= 400 ? 16 : 12,
                height: s.voltage_kV >= 400 ? 16 : 12,
                outline: selected === s.id ? "2px solid #17685d" : undefined,
              }}
              title={`${s.name} (${s.voltage_kV} kV)`}
              onMouseEnter={() => setSelected(s.id)}
            />
          ))}
        </div>
      </div>
    </DemandShell>
  );
}
