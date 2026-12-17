import type { DataBadge, WeatherDay, WeatherImpact } from "./types";

export interface OpenMeteoForecast {
  daily?: {
    time: string[];
    temperature_2m_max?: (number | null)[];
    temperature_2m_min?: (number | null)[];
    relative_humidity_2m_mean?: (number | null)[];
    cloud_cover_mean?: (number | null)[];
    wind_speed_10m_max?: (number | null)[];
    precipitation_sum?: (number | null)[];
  };
}

/** Derive demand/RE impact flags from a 7-day forecast. Never invents weather values. */
export function deriveWeatherImpact(
  lat: number,
  lng: number,
  forecast: WeatherDay[] | null,
  badge: DataBadge
): WeatherImpact {
  if (!forecast || !forecast.length) {
    return {
      lat,
      lng,
      forecast: [],
      impacts: {
        heatwave_ac_spike: false,
        cloud_solar_drop: false,
        high_wind_boost: false,
        monsoon_pump_spike: false,
        cyclone_outage_risk: false,
      },
      demand_delta_pct: null,
      solar_delta_pct: null,
      wind_delta_pct: null,
      badge: { ...badge, provenance: "unavailable", note: "No weather data" },
    };
  }

  const temps = forecast.map((d) => d.temp_max_C).filter((v): v is number => v != null);
  const clouds = forecast.map((d) => d.cloud_cover_pct).filter((v): v is number => v != null);
  const winds = forecast.map((d) => d.wind_speed_ms).filter((v): v is number => v != null);
  const rains = forecast.map((d) => d.rainfall_mm).filter((v): v is number => v != null);

  const maxTemp = temps.length ? Math.max(...temps) : null;
  const avgCloud = clouds.length ? clouds.reduce((a, b) => a + b, 0) / clouds.length : null;
  const maxWind = winds.length ? Math.max(...winds) : null;
  const totalRain = rains.length ? rains.reduce((a, b) => a + b, 0) : null;

  const heatwave_ac_spike = maxTemp != null && maxTemp >= 38;
  const cloud_solar_drop = avgCloud != null && avgCloud >= 70;
  const high_wind_boost = maxWind != null && maxWind >= 8;
  const monsoon_pump_spike = totalRain != null && totalRain >= 40;
  const cyclone_outage_risk = maxWind != null && maxWind >= 20;

  let demand_delta = 0;
  if (heatwave_ac_spike) demand_delta += 8;
  if (monsoon_pump_spike) demand_delta += 5;
  if (cyclone_outage_risk) demand_delta -= 3;

  let solar_delta = 0;
  if (cloud_solar_drop) solar_delta -= 25;
  else if (avgCloud != null && avgCloud < 30) solar_delta += 5;

  let wind_delta = 0;
  if (high_wind_boost) wind_delta += 20;
  if (cyclone_outage_risk) wind_delta -= 40;

  return {
    lat,
    lng,
    forecast,
    impacts: {
      heatwave_ac_spike,
      cloud_solar_drop,
      high_wind_boost,
      monsoon_pump_spike,
      cyclone_outage_risk,
    },
    demand_delta_pct: Math.round(demand_delta),
    solar_delta_pct: Math.round(solar_delta),
    wind_delta_pct: Math.round(wind_delta),
    badge,
  };
}

export function parseOpenMeteoDaily(json: OpenMeteoForecast): WeatherDay[] {
  const d = json.daily;
  if (!d?.time?.length) return [];
  return d.time.map((date, i) => ({
    date,
    temp_max_C: d.temperature_2m_max?.[i] ?? null,
    temp_min_C: d.temperature_2m_min?.[i] ?? null,
    humidity_pct: d.relative_humidity_2m_mean?.[i] ?? null,
    cloud_cover_pct: d.cloud_cover_mean?.[i] ?? null,
    wind_speed_ms: d.wind_speed_10m_max?.[i] ?? null,
    rainfall_mm: d.precipitation_sum?.[i] ?? null,
  }));
}

export async function fetchOpenMeteoWeather(
  lat: number,
  lng: number
): Promise<{ days: WeatherDay[] | null; badge: DataBadge; error?: string }> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
    `&daily=temperature_2m_max,temperature_2m_min,relative_humidity_2m_mean,cloud_cover_mean,wind_speed_10m_max,precipitation_sum` +
    `&timezone=Asia%2FKolkata&forecast_days=7&wind_speed_unit=ms`;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) {
      return {
        days: null,
        badge: {
          provenance: "unavailable",
          sourceName: "Open-Meteo",
          sourceUrl: url,
          fetchedAt: new Date().toISOString(),
          note: `HTTP ${r.status}`,
        },
        error: `HTTP ${r.status}`,
      };
    }
    const json = (await r.json()) as OpenMeteoForecast;
    const days = parseOpenMeteoDaily(json);
    if (!days.length) {
      return {
        days: null,
        badge: {
          provenance: "unavailable",
          sourceName: "Open-Meteo",
          sourceUrl: url,
          fetchedAt: new Date().toISOString(),
          note: "parse_failed",
        },
        error: "parse_failed",
      };
    }
    return {
      days,
      badge: {
        provenance: "live",
        sourceName: "Open-Meteo",
        sourceUrl: "https://open-meteo.com/",
        fetchedAt: new Date().toISOString(),
      },
    };
  } catch (e) {
    return {
      days: null,
      badge: {
        provenance: "unavailable",
        sourceName: "Open-Meteo",
        sourceUrl: url,
        fetchedAt: new Date().toISOString(),
        note: "fetch_failed",
      },
      error: e instanceof Error ? e.message : "fetch_failed",
    };
  }
}
