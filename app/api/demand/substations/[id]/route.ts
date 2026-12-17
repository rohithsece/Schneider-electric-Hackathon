import { NextResponse } from "next/server";
import { populateSubstations } from "@/lib/demand/populate";
import { festivalsForSubstation, predictFestivalPeaks } from "@/lib/demand/festivals";
import { suggestActions } from "@/lib/demand/demand-response";
import {
  deriveWeatherImpact,
  fetchOpenMeteoWeather,
} from "@/lib/demand/weather-impact";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const all = populateSubstations();
  const s = all.find((x) => x.id === id);
  if (!s) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const year = new Date().getFullYear();
  const festivals = festivalsForSubstation(s, year);
  const risks = predictFestivalPeaks([s], year);
  const weatherFetch = await fetchOpenMeteoWeather(s.lat, s.lng);
  const weather = deriveWeatherImpact(s.lat, s.lng, weatherFetch.days, weatherFetch.badge);
  const actions = suggestActions(s, { festivalRisks: risks, weather });

  const parent = s.parent_id ? all.find((x) => x.id === s.parent_id) || null : null;
  const children = s.child_ids.map((cid) => all.find((x) => x.id === cid)).filter(Boolean);

  // Upstream chain
  const upstream: typeof all = [];
  let cursor = parent;
  while (cursor) {
    upstream.unshift(cursor);
    cursor = cursor.parent_id ? all.find((x) => x.id === cursor!.parent_id) || null : null;
  }

  return NextResponse.json({
    substation: s,
    parent,
    children,
    upstream,
    festivals,
    festivalRisks: risks,
    weather,
    actions,
  });
}
