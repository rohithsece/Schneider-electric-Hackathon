import type { Substation } from "./types";

export interface ConservationResult {
  parent_id: string;
  parent_release_MW: number;
  children_absorb_sum_MW: number;
  expected_after_loss_MW: number;
  loss_pct: number;
  delta_MW: number;
  delta_pct: number;
  ok: boolean;
}

export interface RollupResult {
  substations: Substation[];
  conservation: ConservationResult[];
  all_ok: boolean;
}

const TOLERANCE_PCT = 5;

/** Approximate MW capacity from rated MVA (pf ≈ 0.9). */
export function ratedMW(s: Substation): number {
  return s.rated_MVA * 0.9;
}

/**
 * Enforce parent/child conservation:
 * sum(children.absorb.max) ≈ parent.release.max × (1 − loss_pct/100)
 * Recalculate inherited_renewable_share_% rolled down from upstream.
 */
export function rollupHierarchy(
  nodes: Substation[],
  options: { tolerance_pct?: number; repair?: boolean } = {}
): RollupResult {
  const tolerance = options.tolerance_pct ?? TOLERANCE_PCT;
  const byId = new Map(nodes.map((n) => [n.id, { ...n, child_ids: [...n.child_ids] }]));
  const conservation: ConservationResult[] = [];

  // Topological order: roots first
  const roots = [...byId.values()].filter((n) => !n.parent_id);
  const ordered: Substation[] = [];
  const visit = (id: string) => {
    const n = byId.get(id);
    if (!n || ordered.find((x) => x.id === id)) return;
    ordered.push(n);
    for (const c of n.child_ids) visit(c);
  };
  for (const r of roots) visit(r.id);
  // orphans
  for (const n of byId.values()) if (!ordered.find((x) => x.id === n.id)) ordered.push(n);

  // Roll renewable share downward
  for (const n of ordered) {
    const local =
      (n.renewable_feed_in.solar_MW ?? 0) +
      (n.renewable_feed_in.wind_MW ?? 0) +
      (n.renewable_feed_in.hydro_MW ?? 0) +
      (n.renewable_feed_in.biomass_MW ?? 0);
    const cap = Math.max(ratedMW(n), 1);
    if (!n.parent_id) {
      n.inherited_renewable_share_pct = Math.min(100, (local / cap) * 100);
    } else {
      const parent = byId.get(n.parent_id);
      const parentShare = parent?.inherited_renewable_share_pct ?? 0;
      const localShare = (local / cap) * 100;
      // Weighted: inherit parent share on absorb path, blend with local feed-in
      n.inherited_renewable_share_pct = Math.min(
        100,
        parentShare * 0.7 + localShare * 0.3 + localShare * 0.15
      );
    }
    byId.set(n.id, n);
  }

  // Conservation checks (and optional repair of child absorb max)
  for (const parent of ordered) {
    if (!parent.child_ids.length) continue;
    const children = parent.child_ids
      .map((id) => byId.get(id))
      .filter((c): c is Substation => !!c);
    const expected = parent.release.max_MW * (1 - parent.loss_pct / 100);
    let childSum = children.reduce((a, c) => a + c.absorb.max_MW, 0);

    if (options.repair && childSum > 0 && Math.abs(childSum - expected) / Math.max(expected, 1) * 100 > tolerance) {
      const scale = expected / childSum;
      for (const c of children) {
        c.absorb = {
          ...c.absorb,
          max_MW: Math.round(c.absorb.max_MW * scale * 10) / 10,
        };
        byId.set(c.id, c);
      }
      childSum = children.reduce((a, c) => a + c.absorb.max_MW, 0);
    }

    const delta = childSum - expected;
    const delta_pct = (delta / Math.max(expected, 1)) * 100;
    conservation.push({
      parent_id: parent.id,
      parent_release_MW: parent.release.max_MW,
      children_absorb_sum_MW: Math.round(childSum * 10) / 10,
      expected_after_loss_MW: Math.round(expected * 10) / 10,
      loss_pct: parent.loss_pct,
      delta_MW: Math.round(delta * 10) / 10,
      delta_pct: Math.round(delta_pct * 100) / 100,
      ok: Math.abs(delta_pct) <= tolerance,
    });
  }

  return {
    substations: [...byId.values()],
    conservation,
    all_ok: conservation.every((c) => c.ok),
  };
}

/** Derive loading % and status from demand vs rated. */
export function deriveLoading(
  demand_MW: number,
  rated_MVA: number
): { loading_pct: number; status: Substation["status"] } {
  const cap = rated_MVA * 0.9;
  const loading_pct = Math.round((demand_MW / Math.max(cap, 0.01)) * 1000) / 10;
  let status: Substation["status"] = "normal";
  if (loading_pct >= 100) status = "overload";
  else if (loading_pct >= 85) status = "warning";
  return { loading_pct, status };
}
