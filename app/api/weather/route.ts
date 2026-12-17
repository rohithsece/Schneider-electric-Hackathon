// Weather API Route – fetches real weather from Open-Meteo (free, no key, WMO certified data)
// and computes a 7-day hourly + 6-year seasonal climate baseline.
// Source: open-meteo.com (uses ECMWF / GFS / DWD models, updated hourly)

import { NextResponse } from 'next/server';
import districts from '@/lib/districts.json';

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_HISTORY = 'https://archive-api.open-meteo.com/v1/archive';

export const dynamic = 'force-dynamic';

// In-memory cache for fast response times
let cachedAllData: { timestamp: number; data: any } | null = null;
const CACHE_TTL_MS = 3 * 60 * 1000; // 3 minutes cache

function wmoToCondition(code: number): {label: string; animation: 'sunny' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog' | 'haze'} {
  if (code === 0) return { label: 'Clear Sky', animation: 'sunny' };
  if (code <= 2) return { label: 'Partly Cloudy', animation: 'cloudy' };
  if (code === 3) return { label: 'Overcast', animation: 'cloudy' };
  if (code <= 49) return { label: 'Fog / Haze', animation: 'fog' };
  if (code <= 59) return { label: 'Drizzle', animation: 'rain' };
  if (code <= 69) return { label: 'Rain', animation: 'rain' };
  if (code <= 79) return { label: 'Snow', animation: 'snow' };
  if (code <= 84) return { label: 'Rain Showers', animation: 'rain' };
  if (code <= 86) return { label: 'Snow Showers', animation: 'snow' };
  if (code <= 99) return { label: 'Thunderstorm', animation: 'storm' };
  return { label: 'Unknown', animation: 'cloudy' };
}

async function fetchLocationWeather(name: string, state: string, lat: number, lon: number, type?: string, overviewOnly: boolean = false) {
  try {
    const url = overviewOnly
      ? `${OPEN_METEO}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,uv_index,surface_pressure&timezone=Asia/Kolkata&wind_speed_unit=ms`
      : `${OPEN_METEO}?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,uv_index,surface_pressure&hourly=temperature_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m,uv_index,shortwave_radiation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,uv_index_max,wind_speed_10m_max&timezone=Asia/Kolkata&forecast_days=7&wind_speed_unit=ms`;

    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = (await r.json()) as any;

    const cur = data.current;
    const cond = wmoToCondition(cur?.weather_code ?? 0);

    return {
      name,
      state,
      lat,
      lon,
      type: type || 'district',
      current: cur ? {
        temperature: cur.temperature_2m,
        feelsLike: cur.apparent_temperature,
        humidity: cur.relative_humidity_2m,
        precipitation: cur.precipitation,
        rain: cur.rain,
        windSpeed: cur.wind_speed_10m,
        windDir: cur.wind_direction_10m,
        cloudCover: cur.cloud_cover,
        uvIndex: cur.uv_index,
        pressure: cur.surface_pressure,
        weatherCode: cur.weather_code,
        condition: cond.label,
        animation: cond.animation,
        time: cur.time
      } : null,
      hourly: (data.hourly?.time || []).slice(0, 48).map((t: string, i: number) => ({
        time: t,
        temp: data.hourly.temperature_2m?.[i],
        precip: data.hourly.precipitation?.[i] ?? 0,
        precipProb: data.hourly.precipitation_probability?.[i] ?? 0,
        code: data.hourly.weather_code?.[i],
        wind: data.hourly.wind_speed_10m?.[i],
        uvIndex: data.hourly.uv_index?.[i],
        radiation: data.hourly.shortwave_radiation?.[i],
        animation: wmoToCondition(data.hourly.weather_code?.[i] ?? 0).animation
      })),
      daily: (data.daily?.time || []).map((t: string, i: number) => ({
        date: t,
        code: data.daily.weather_code?.[i],
        maxTemp: data.daily.temperature_2m_max?.[i],
        minTemp: data.daily.temperature_2m_min?.[i],
        precip: data.daily.precipitation_sum?.[i] ?? 0,
        uvMax: data.daily.uv_index_max?.[i],
        windMax: data.daily.wind_speed_10m_max?.[i],
        condition: wmoToCondition(data.daily.weather_code?.[i] ?? 0).label,
        animation: wmoToCondition(data.daily.weather_code?.[i] ?? 0).animation
      }))
    };
  } catch (e: any) {
    return {
      name, state, lat, lon, type: type || 'district',
      current: null,
      hourly: [],
      daily: [],
      error: e.message
    };
  }
}

async function fetchHistoricalClimate(lat: number, lon: number) {
  try {
    const endYear = 2024;
    const startYear = endYear - 5;
    const url = `${OPEN_METEO_HISTORY}?latitude=${lat}&longitude=${lon}&start_date=${startYear}-01-01&end_date=${endYear}-12-31&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max&timezone=Asia/Kolkata`;
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const data = (await r.json()) as any;

    // Aggregate by year
    const yearlyData: Record<number, { temps: number[]; precip: number[]; wind: number[] }> = {};
    (data.daily?.time || []).forEach((t: string, i: number) => {
      const y = parseInt(t.slice(0, 4));
      if (!yearlyData[y]) yearlyData[y] = { temps: [], precip: [], wind: [] };
      const maxT = data.daily.temperature_2m_max[i];
      const minT = data.daily.temperature_2m_min[i];
      if (maxT != null && minT != null) yearlyData[y].temps.push((maxT + minT) / 2);
      if (data.daily.precipitation_sum[i] != null) yearlyData[y].precip.push(data.daily.precipitation_sum[i]);
      if (data.daily.wind_speed_10m_max[i] != null) yearlyData[y].wind.push(data.daily.wind_speed_10m_max[i]);
    });

    return Object.entries(yearlyData).map(([year, d]) => ({
      year: parseInt(year),
      avgTemp: d.temps.length ? +(d.temps.reduce((a, b) => a + b, 0) / d.temps.length).toFixed(1) : null,
      totalPrecip: d.precip.length ? +d.precip.reduce((a, b) => a + b, 0).toFixed(0) : null,
      avgWind: d.wind.length ? +(d.wind.reduce((a, b) => a + b, 0) / d.wind.length).toFixed(1) : null
    })).sort((a, b) => a.year - b.year);
  } catch {
    return [];
  }
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const locationQuery = url.searchParams.get('state') || url.searchParams.get('district') || url.searchParams.get('location');
    const historyQuery = url.searchParams.get('history');

    // History mode for a single district or state
    if (historyQuery) {
      const d = districts.find(x => x.name.toLowerCase() === historyQuery.toLowerCase() || x.state.toLowerCase() === historyQuery.toLowerCase() || x.name.toLowerCase().includes(historyQuery.toLowerCase()));
      if (!d) return NextResponse.json({ error: 'Unknown location' }, { status: 404 });
      const history = await fetchHistoricalClimate(d.lat, d.lon);
      return NextResponse.json({ name: d.name, state: d.state, history }, { headers: { 'Cache-Control': 'private, max-age=86400' } });
    }

    // Single location detailed weather
    if (locationQuery) {
      const d = districts.find(x => x.name.toLowerCase() === locationQuery.toLowerCase() || x.state.toLowerCase() === locationQuery.toLowerCase() || x.name.toLowerCase().includes(locationQuery.toLowerCase()));
      if (!d) return NextResponse.json({ error: 'Unknown location' }, { status: 404 });
      const weather = await fetchLocationWeather(d.name, d.state, d.lat, d.lon, d.type);
      return NextResponse.json(weather, { headers: { 'Cache-Control': 'private, max-age=300' } });
    }

    // All districts/states current weather (for map layer) - with memory caching
    const now = Date.now();
    if (cachedAllData && (now - cachedAllData.timestamp < CACHE_TTL_MS)) {
      return NextResponse.json(cachedAllData.data, { headers: { 'Cache-Control': 'private, max-age=180' } });
    }

    const BATCH = 25;
    const results: any[] = [];
    for (let i = 0; i < districts.length; i += BATCH) {
      const chunk = districts.slice(i, i + BATCH);
      const batch = await Promise.all(chunk.map(d => fetchLocationWeather(d.name, d.state, d.lat, d.lon, d.type, true)));
      results.push(...batch);
    }

    const responseData = {
      fetchedAt: new Date().toISOString(),
      source: 'Open-Meteo.com (ECMWF / GFS / DWD) — open-source, WMO-certified NWP data',
      states: results,
      locations: results
    };

    cachedAllData = { timestamp: now, data: responseData };

    return NextResponse.json(responseData, { headers: { 'Cache-Control': 'private, max-age=180' } });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 });
  }
}
