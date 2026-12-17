import { NextResponse } from "next/server";
import { populateSubstations } from "@/lib/demand/populate";
import {
  deriveWeatherImpact,
  fetchOpenMeteoWeather,
} from "@/lib/demand/weather-impact";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const lat = Number(url.searchParams.get("lat"));
  const lng = Number(url.searchParams.get("lng"));
  const substationId = url.searchParams.get("substation");

  if (substationId) {
    const s = populateSubstations().find((x) => x.id === substationId);
    if (!s) return NextResponse.json({ error: "not_found" }, { status: 404 });
    const fetched = await fetchOpenMeteoWeather(s.lat, s.lng);
    return NextResponse.json({
      substation_id: s.id,
      ...deriveWeatherImpact(s.lat, s.lng, fetched.days, fetched.badge),
    });
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    // Map overview: weather for each unique high-voltage node
    const nodes = populateSubstations().filter((s) => s.voltage_kV >= 220);
    const results = [];
    for (const s of nodes) {
      const fetched = await fetchOpenMeteoWeather(s.lat, s.lng);
      results.push({
        substation_id: s.id,
        name: s.name,
        state: s.state,
        ...deriveWeatherImpact(s.lat, s.lng, fetched.days, fetched.badge),
      });
      // courtesy pause
      await new Promise((r) => setTimeout(r, 200));
    }
    return NextResponse.json({ points: results });
  }

  const fetched = await fetchOpenMeteoWeather(lat, lng);
  return NextResponse.json(deriveWeatherImpact(lat, lng, fetched.days, fetched.badge));
}
