"use client";

import type { DataBadge, DataProvenance } from "@/lib/demand/types";

const COLORS: Record<DataProvenance, string> = {
  live: "#0f766e",
  official: "#1d4ed8",
  estimated: "#a16207",
  simulated: "#7c3aed",
  osm: "#0369a1",
  unavailable: "#64748b",
};

const LABELS: Record<DataProvenance, string> = {
  live: "Live",
  official: "Official",
  estimated: "Estimated",
  simulated: "Simulated",
  osm: "Estimated from OSM",
  unavailable: "No data",
};

export function DataSourceBadge({ badge }: { badge: DataBadge }) {
  const label = LABELS[badge.provenance] || badge.provenance;
  const color = COLORS[badge.provenance] || COLORS.unavailable;
  const when = badge.fetchedAt
    ? new Date(badge.fetchedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
    : null;

  return (
    <span
      className="demand-badge"
      title={[badge.sourceName, when && `as of ${when} IST`, badge.note].filter(Boolean).join(" · ")}
      style={{ borderColor: color, color }}
    >
      <i style={{ background: color }} />
      {label}
      {badge.provenance === "official" && when ? ` (as of ${when.split(",")[0]})` : ""}
      <small>{badge.sourceName}</small>
    </span>
  );
}
