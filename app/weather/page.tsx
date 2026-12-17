"use client";
import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Cloud, Sun, CloudRain, Snowflake, Wind, Thermometer, Droplets,
  Eye, Gauge, CloudLightning, CloudFog, ArrowLeft, RefreshCw,
  BarChart2, Calendar, Radio, TrendingUp, X, MapPin, Settings2,
  Sparkles, Layers3, Compass, Info, Check, Zap, Search
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip
} from 'recharts';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import reHistory from '@/lib/history.json';
import 'maplibre-gl/dist/maplibre-gl.css';
import 'mapbox-gl/dist/mapbox-gl.css';

// ─── Interfaces ───────────────────────────────────────────────────────────────

type AnimationType = 'sunny' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog' | 'haze';

interface CurrentWeather {
  temperature: number;
  feelsLike: number;
  humidity: number;
  precipitation: number;
  rain: number;
  windSpeed: number;
  windDir: number;
  cloudCover: number;
  uvIndex: number;
  pressure: number;
  weatherCode: number;
  condition: string;
  animation: AnimationType;
  time: string;
}

interface HourlyForecast {
  time: string;
  temp: number;
  precip: number;
  precipProb: number;
  code: number;
  wind: number;
  uvIndex: number;
  radiation: number;
  animation: AnimationType;
}

interface DailyForecast {
  date: string;
  code: number;
  maxTemp: number;
  minTemp: number;
  precip: number;
  uvMax: number;
  windMax: number;
  condition: string;
  animation: AnimationType;
}

interface LocationWeather {
  name: string;
  state: string;
  lat: number;
  lon: number;
  type?: string;
  current: CurrentWeather | null;
  hourly: HourlyForecast[];
  daily: DailyForecast[];
  error?: string;
}

interface YearlyClimate {
  year: number;
  avgTemp: number | null;
  totalPrecip: number | null;
  avgWind: number | null;
}

// ─── Cartoon & Animated SVG Components ────────────────────────────────────────

function WeatherCartoonGraphic({ type, size = 64 }: { type: AnimationType; size?: number }) {
  if (type === 'sunny') {
    return (
      <div className="wx-cartoon-wrap" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="wx-cartoon-sun" width={size} height={size}>
          <defs>
            <radialGradient id="sunGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFF176" />
              <stop offset="70%" stopColor="#FFA000" />
              <stop offset="100%" stopColor="#FF6D00" />
            </radialGradient>
            <filter id="sunGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="6" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>
          {/* Animated Rays */}
          <g className="wx-cartoon-rays">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((angle, i) => (
              <line
                key={i}
                x1="50"
                y1="12"
                x2="50"
                y2="2"
                stroke="#FFB300"
                strokeWidth="5"
                strokeLinecap="round"
                transform={`rotate(${angle} 50 50)`}
              />
            ))}
          </g>
          {/* Sun Core with 3D gradient */}
          <circle cx="50" cy="50" r="28" fill="url(#sunGrad)" filter="url(#sunGlow)" />
          {/* Cartoon Cute Face */}
          <circle cx="41" cy="46" r="3.5" fill="#3E2723" />
          <circle cx="59" cy="46" r="3.5" fill="#3E2723" />
          <ellipse cx="36" cy="52" rx="4" ry="2" fill="#FF8A80" opacity="0.8" />
          <ellipse cx="64" cy="52" rx="4" ry="2" fill="#FF8A80" opacity="0.8" />
          <path d="M 44 56 Q 50 63 56 56" stroke="#3E2723" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (type === 'rain' || type === 'storm') {
    return (
      <div className="wx-cartoon-wrap" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="wx-cartoon-rain" width={size} height={size}>
          <defs>
            <linearGradient id="cloudGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={type === 'storm' ? '#546E7A' : '#ECEFF1'} />
              <stop offset="100%" stopColor={type === 'storm' ? '#263238' : '#90A4AE'} />
            </linearGradient>
            <linearGradient id="dropGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4FC3F7" />
              <stop offset="100%" stopColor="#0288D1" />
            </linearGradient>
          </defs>
          {/* 3D Cloud */}
          <g className="wx-cartoon-cloud-body">
            <path
              d="M 28 62 L 72 62 A 16 16 0 0 0 72 30 A 22 22 0 0 0 35 34 A 15 15 0 0 0 28 62 Z"
              fill="url(#cloudGrad)"
              filter="drop-shadow(0 4px 6px rgba(0,0,0,0.2))"
            />
            {/* Cartoon Eyes */}
            <circle cx="42" cy="48" r="3" fill="#263238" />
            <circle cx="58" cy="48" r="3" fill="#263238" />
            <path d="M 46 54 Q 50 58 54 54" stroke="#263238" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
          {/* Rain Drops */}
          <g className="wx-cartoon-raindrops">
            <path d="M 33 68 C 33 68, 30 78, 30 81 A 3 3 0 0 0 36 81 C 36 78, 33 68, 33 68 Z" fill="url(#dropGrad)" className="wx-drop-1" />
            <path d="M 50 70 C 50 70, 47 80, 47 83 A 3 3 0 0 0 53 83 C 53 80, 50 70, 50 70 Z" fill="url(#dropGrad)" className="wx-drop-2" />
            <path d="M 67 68 C 67 68, 64 78, 64 81 A 3 3 0 0 0 70 81 C 70 78, 67 68, 67 68 Z" fill="url(#dropGrad)" className="wx-drop-3" />
          </g>
          {type === 'storm' && (
            <path
              d="M 52 56 L 44 68 L 51 68 L 47 80 L 59 66 L 52 66 Z"
              fill="#FFD600"
              stroke="#FFAB00"
              strokeWidth="1"
              className="wx-cartoon-lightning"
            />
          )}
        </svg>
      </div>
    );
  }

  if (type === 'snow') {
    return (
      <div className="wx-cartoon-wrap" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="wx-cartoon-snow" width={size} height={size}>
          <defs>
            <linearGradient id="snowCloud" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#CFD8DC" />
            </linearGradient>
          </defs>
          <path
            d="M 28 58 L 72 58 A 16 16 0 0 0 72 26 A 22 22 0 0 0 35 30 A 15 15 0 0 0 28 58 Z"
            fill="url(#snowCloud)"
            filter="drop-shadow(0 4px 6px rgba(0,180,216,0.25))"
          />
          <g className="wx-cartoon-snowflakes">
            <text x="32" y="78" fontSize="16" fill="#80DEEA" className="wx-flake-1">❄</text>
            <text x="50" y="86" fontSize="18" fill="#4DD0E1" className="wx-flake-2">❄</text>
            <text x="68" y="76" fontSize="15" fill="#80DEEA" className="wx-flake-3">❄</text>
          </g>
        </svg>
      </div>
    );
  }

  if (type === 'fog' || type === 'haze') {
    return (
      <div className="wx-cartoon-wrap" style={{ width: size, height: size }}>
        <svg viewBox="0 0 100 100" className="wx-cartoon-fog" width={size} height={size}>
          <g className="wx-cartoon-fog-bars">
            <line x1="20" y1="36" x2="80" y2="36" stroke="#B0BEC5" strokeWidth="6" strokeLinecap="round" opacity="0.8" className="wx-fog-1" />
            <line x1="14" y1="50" x2="74" y2="50" stroke="#CFD8DC" strokeWidth="6" strokeLinecap="round" opacity="0.9" className="wx-fog-2" />
            <line x1="26" y1="64" x2="86" y2="64" stroke="#90A4AE" strokeWidth="6" strokeLinecap="round" opacity="0.85" className="wx-fog-3" />
            <line x1="22" y1="76" x2="68" y2="76" stroke="#B0BEC5" strokeWidth="5" strokeLinecap="round" opacity="0.75" className="wx-fog-4" />
          </g>
        </svg>
      </div>
    );
  }

  // Default Cloudy
  return (
    <div className="wx-cartoon-wrap" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" className="wx-cartoon-cloud" width={size} height={size}>
        <defs>
          <linearGradient id="cloudyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#B0BEC5" />
          </linearGradient>
        </defs>
        <path
          d="M 24 68 L 76 68 A 18 18 0 0 0 76 32 A 24 24 0 0 0 34 36 A 16 16 0 0 0 24 68 Z"
          fill="url(#cloudyGrad)"
          filter="drop-shadow(0 4px 8px rgba(0,0,0,0.15))"
        />
        <circle cx="44" cy="50" r="3" fill="#37474F" />
        <circle cx="58" cy="50" r="3" fill="#37474F" />
        <path d="M 47 57 Q 51 61 55 57" stroke="#37474F" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function TempColor({ temp }: { temp: number | null | undefined }) {
  if (temp == null) return <span style={{ color: '#888' }}>--°C</span>;
  let color = '#42a5f5';
  if (temp > 40) color = '#f44336';
  else if (temp > 35) color = '#ff7043';
  else if (temp > 28) color = '#ffa726';
  else if (temp > 22) color = '#ffee58';
  else if (temp > 15) color = '#66bb6a';
  else if (temp > 5) color = '#42a5f5';
  else color = '#29b6f6';
  return <span style={{ color, fontWeight: 700 }}>{temp.toFixed(1)}°C</span>;
}

function windDirLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

function fmtTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  } catch {
    return iso.slice(11, 16);
  }
}

function fmtDate(iso: string): string {
  try {
    return new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short' });
  } catch {
    return iso;
  }
}

// ─── Main Weather Page ────────────────────────────────────────────────────────

export default function WeatherAtlasPage() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const engineRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);

  const [allWeather, setAllWeather] = useState<LocationWeather[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<LocationWeather | null>(null);
  const [history, setHistory] = useState<YearlyClimate[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [panel, setPanel] = useState<'current' | 'forecast' | 'history'>('current');
  const [sidebarTab, setSidebarTab] = useState<'locations' | 'seasons'>('locations');
  const [lastRefresh, setLastRefresh] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'rain' | 'hot' | 'cool'>('all');
  const [seasonFilter, setSeasonFilter] = useState<'all' | 'summer' | 'monsoon' | 'post_monsoon' | 'winter'>('all');
  const [currentZoom, setCurrentZoom] = useState(4.2);
  const [showAllDistricts, setShowAllDistricts] = useState(false);

  // Mapbox token state from sessionStorage
  const [token, setToken] = useState(process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '');
  const [draftToken, setDraftToken] = useState(process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '');
  const [showSettings, setShowSettings] = useState(false);
  const [mapEngineType, setMapEngineType] = useState<'mapbox' | 'maplibre'>('maplibre');

  // Read Mapbox token from env or sessionStorage on mount
  useEffect(() => {
    try {
      const t = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || sessionStorage.getItem('atlas-mapbox') || '';
      setToken(t);
      setDraftToken(t);
    } catch {}
  }, []);

  // ── Fetch all weather points ──
  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/weather');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as any;
      const list = data.locations || data.states || [];
      setAllWeather(list);
      setLastRefresh(new Date(data.fetchedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }));
    } catch (e) {
      console.error('Weather fetch failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Fetch single location ──
  const fetchLocation = useCallback(async (name: string) => {
    try {
      const r = await fetch(`/api/weather?location=${encodeURIComponent(name)}`);
      if (!r.ok) return;
      const data = (await r.json()) as LocationWeather;
      setSelectedLocation(data);
      setPanel('current');
    } catch {}
  }, []);

  // ── Fetch historical climate ──
  const fetchHistory = useCallback(async (name: string) => {
    setHistoryLoading(true);
    setHistory([]);
    try {
      const r = await fetch(`/api/weather?history=${encodeURIComponent(name)}`);
      if (!r.ok) return;
      const data = (await r.json()) as any;
      setHistory(data.history || []);
    } catch {} finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // ── Init Map (Mapbox if token is present, else MapLibre) ──
  useEffect(() => {
    if (!mapContainer.current) return;
    let m: any;
    let isCancelled = false;
    setMapReady(false);

    async function initMap() {
      try {
        const useMapbox = Boolean(token && token.trim().length > 10);
        setMapEngineType(useMapbox ? 'mapbox' : 'maplibre');

        const mod = useMapbox ? await import('mapbox-gl') : await import('maplibre-gl');
        const engine = (mod as any).default || mod;
        engineRef.current = engine;

        if (isCancelled || !mapContainer.current) return;

        if (useMapbox) {
          (engine as any).accessToken = token.trim();
        }

        m = new (engine.Map as any)({
          container: mapContainer.current,
          style: useMapbox ? 'mapbox://styles/mapbox/standard' : 'https://tiles.openfreemap.org/styles/positron',
          center: [78.9629, 22.5937],
          zoom: 4.2,
          minZoom: 3.5,
          maxZoom: 18,
          maxBounds: [[64, 4], [100, 38]],
          renderWorldCopies: false,
          ...(useMapbox ? { config: { basemap: { lightPreset: 'day', show3dObjects: true } } } : {})
        });

        mapRef.current = m;
        m.addControl(new engine.NavigationControl(), 'top-right');

        m.on('zoom', () => {
          if (m) setCurrentZoom(m.getZoom());
        });

        m.on('load', () => {
          if (isCancelled) return;
          m.resize();

          // Add boundaries & mask
          try {
            m.addSource('india-boundaries', { type: 'geojson', data: '/data/india-states.geojson' });
            m.addSource('outside-mask', { type: 'geojson', data: '/data/india-mask.geojson' });

            m.addLayer({
              id: 'outside-mask-fill',
              type: 'fill',
              source: 'outside-mask',
              paint: { 'fill-color': '#e6edf0', 'fill-opacity': 0.95 }
            });

            m.addLayer({
              id: 'india-fill',
              type: 'fill',
              source: 'india-boundaries',
              paint: {
                'fill-color': '#258273',
                'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.12, 7, 0.05, 11, 0.01]
              }
            });

            m.addLayer({
              id: 'india-line',
              type: 'line',
              source: 'india-boundaries',
              paint: {
                'line-color': '#258273',
                'line-width': ['interpolate', ['linear'], ['zoom'], 3, 1, 7, 1.8],
                'line-opacity': 0.65
              }
            });
          } catch (err) {
            console.warn('GeoJSON layers skipped:', err);
          }

          setMapReady(true);
        });

        const handleResize = () => m.resize();
        window.addEventListener('resize', handleResize);
      } catch (e) {
        console.error('Failed to initialize map:', e);
      }
    }

    initMap();

    return () => {
      isCancelled = true;
      markersRef.current.forEach(mk => mk?.remove?.());
      markersRef.current = [];
      m?.remove();
      mapRef.current = null;
    };
  }, [token]);

  // ── Render 3D animated weather markers on map ──
  useEffect(() => {
    if (!mapReady || !mapRef.current || !engineRef.current || allWeather.length === 0) return;
    const m = mapRef.current;
    const engine = engineRef.current;

    // Clear previous markers
    markersRef.current.forEach(mk => mk?.remove?.());
    markersRef.current = [];

    const isZoomedIn = currentZoom >= 5.6 || showAllDistricts || searchQuery.trim().length > 0;

    // Filter markers based on filterType, seasonFilter, and zoom density
    const filtered = allWeather.filter(loc => {
      if (!loc.current) return false;

      // At national zoom, display primary hub locations across states to keep map crystal clear
      if (!isZoomedIn && loc.type !== 'solar_wind') {
        return false;
      }

      if (seasonFilter === 'summer') {
        return loc.current.temperature >= 26 || loc.current.animation === 'sunny';
      }
      if (seasonFilter === 'monsoon') {
        return loc.current.animation === 'rain' || loc.current.animation === 'storm' || loc.current.rain > 0 || loc.current.humidity >= 60;
      }
      if (seasonFilter === 'winter') {
        return loc.current.temperature <= 28 || loc.current.animation === 'snow' || loc.current.animation === 'fog';
      }
      if (seasonFilter === 'post_monsoon') {
        return loc.current.temperature >= 20 || loc.current.humidity >= 50;
      }
      if (filterType === 'rain') return loc.current.animation === 'rain' || loc.current.animation === 'storm' || loc.current.rain > 0;
      if (filterType === 'hot') return loc.current.temperature >= 32;
      if (filterType === 'cool') return loc.current.temperature <= 20 || loc.current.animation === 'snow';
      return true;
    });

    filtered.forEach(loc => {
      if (!loc.current) return;
      const el = document.createElement('div');
      const anim = loc.current.animation;
      const temp = loc.current.temperature;

      el.className = `wx-3d-marker wx-marker-${anim}`;
      el.setAttribute('aria-label', `${loc.name}: ${loc.current.condition}, ${temp?.toFixed(1)}°C`);

      let tempBadgeBg = '#0288d1';
      if (temp > 38) tempBadgeBg = '#e53935';
      else if (temp > 32) tempBadgeBg = '#f57c00';
      else if (temp > 24) tempBadgeBg = '#eab308';
      else if (temp > 16) tempBadgeBg = '#43a047';
      else if (temp < 10) tempBadgeBg = '#00acc1';

      // Marker inner HTML with rich graphics and animations
      let animationHtml = '';
      if (anim === 'sunny') {
        animationHtml = `
          <div class="wx-3d-sun-halo"></div>
          <div class="wx-3d-sun-rays"></div>
          <span class="wx-3d-icon">☀️</span>
        `;
      } else if (anim === 'rain' || anim === 'storm') {
        animationHtml = `
          <span class="wx-3d-icon">${anim === 'storm' ? '⛈️' : '🌧️'}</span>
          <div class="wx-3d-raindrops">
            <span class="wx-3d-drop d1"></span>
            <span class="wx-3d-drop d2"></span>
            <span class="wx-3d-drop d3"></span>
          </div>
          <div class="wx-3d-rain-ripple"></div>
        `;
      } else if (anim === 'snow') {
        animationHtml = `
          <span class="wx-3d-icon">❄️</span>
          <div class="wx-3d-snowflakes">
            <span class="wx-3d-flake f1">❄</span>
            <span class="wx-3d-flake f2">❄</span>
          </div>
        `;
      } else if (anim === 'fog' || anim === 'haze') {
        animationHtml = `
          <span class="wx-3d-icon">🌫️</span>
          <div class="wx-3d-fog-layers">
            <span class="wx-3d-fog-line fl1"></span>
            <span class="wx-3d-fog-line fl2"></span>
          </div>
        `;
      } else {
        animationHtml = `<span class="wx-3d-icon">⛅</span>`;
      }

      el.innerHTML = `
        <div class="wx-3d-marker-card" style="background: #ffffff; color: #1e293b; border: 1.5px solid #cbd5e1; box-shadow: 0 4px 14px rgba(0,0,0,0.14);">
          <div class="wx-3d-graphic-slot">
            ${animationHtml}
          </div>
          <div class="wx-3d-marker-info">
            <span class="wx-3d-temp" style="background: ${tempBadgeBg}; color: #ffffff; border-radius: 6px; padding: 1px 5px; font-size: 11px; font-weight: 800;">${temp?.toFixed(0)}°</span>
            <span class="wx-3d-name" style="color: #0f172a; font-weight: 700;">${loc.name.split(' ')[0]}</span>
          </div>
        </div>
        <div class="wx-3d-pin-arrow" style="border-top-color: #ffffff;"></div>
      `;

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        fetchLocation(loc.name);
        m.flyTo({ center: [loc.lon, loc.lat], zoom: 7.5, duration: 1000 });
      });

      const marker = new (engine.Marker)({ element: el, anchor: 'bottom' })
        .setLngLat([loc.lon, loc.lat])
        .addTo(m);

      markersRef.current.push(marker);
    });
  }, [mapReady, allWeather, filterType, seasonFilter, currentZoom, showAllDistricts, searchQuery, fetchLocation]);

  // Save Token Handler
  const handleSaveToken = () => {
    try {
      sessionStorage.setItem('atlas-mapbox', draftToken.trim());
      setToken(draftToken.trim());
      setShowSettings(false);
    } catch {}
  };

  // Filtered list for search
  const filteredList = allWeather.filter(loc => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return loc.name.toLowerCase().includes(q) || loc.state.toLowerCase().includes(q);
  });

  return (
    <div className="wx-root">
      {/* ── Top Bar ── */}
      <header className="wx-topbar">
        <div className="wx-topbar-left">
          <a href="/" className="wx-back-btn">
            <ArrowLeft size={16} />
            <span>Renewable Atlas</span>
          </a>
          <div className="wx-brand">
            <span className="wx-brand-badge"><Cloud size={20} style={{ color: '#0288d1' }} /></span>
            <div>
              <strong>Weather Forecasting</strong>
              <small>LIVE METEOROLOGY · 7-DAY FORECAST · 6-YEAR CLIMATE</small>
            </div>
          </div>
        </div>

        <div className="wx-topbar-right">
          {/* Map Engine Badge */}
          <div className="wx-engine-badge" title="Active mapping engine">
            <Layers3 size={14} />
            <span>{mapEngineType === 'mapbox' ? 'Mapbox 3D Engine' : 'OpenFreeMap'}</span>
          </div>

          <a className="button" href="/wind" style={{ fontSize: 13, gap: 6, color: '#00897b', borderColor: '#80cbc4', textDecoration: 'none' }}>
            <Wind size={15} />
            <span>Wind Atlas</span>
          </a>

          {lastRefresh && (
            <span className="wx-refresh-time">
              <Radio size={12} className="spin" style={{ color: '#00897b' }} /> Updated {lastRefresh} IST
            </span>
          )}

          <button className="wx-refresh-btn" onClick={fetchAll} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>{loading ? 'Refreshing…' : 'Refresh Data'}</span>
          </button>
        </div>
      </header>

      {/* ── Main Layout ── */}
      <div className="wx-layout">
        {/* ── Map Viewport ── */}
        <div className="wx-map-area">
          <div ref={mapContainer} className="wx-map-canvas" />

          {/* Interactive Season & Weather Filter Bar */}
          <div className="wx-map-filters" style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 800, color: '#004d40', background: '#e0f2f1', padding: '3px 8px', borderRadius: 12, letterSpacing: 0.5 }}>
                SEASONS:
              </span>
              <button
                className={`wx-filter-chip ${seasonFilter === 'all' ? 'active' : ''}`}
                onClick={() => setSeasonFilter('all')}
              >
                All 4 Seasons
              </button>
              <button
                className={`wx-filter-chip ${seasonFilter === 'summer' ? 'active' : ''}`}
                onClick={() => { setSeasonFilter('summer'); setFilterType('all'); }}
                style={seasonFilter === 'summer' ? { background: '#f59e0b', borderColor: '#d97706', color: '#ffffff' } : {}}
              >
                ☀️ Summer (Apr–Jun)
              </button>
              <button
                className={`wx-filter-chip ${seasonFilter === 'monsoon' ? 'active' : ''}`}
                onClick={() => { setSeasonFilter('monsoon'); setFilterType('all'); }}
                style={seasonFilter === 'monsoon' ? { background: '#0288d1', borderColor: '#0277bd', color: '#ffffff' } : {}}
              >
                🌧️ Monsoon (Jul–Sep)
              </button>
              <button
                className={`wx-filter-chip ${seasonFilter === 'post_monsoon' ? 'active' : ''}`}
                onClick={() => { setSeasonFilter('post_monsoon'); setFilterType('all'); }}
                style={seasonFilter === 'post_monsoon' ? { background: '#d97706', borderColor: '#b45309', color: '#ffffff' } : {}}
              >
                🍂 Post-Monsoon (Oct–Dec)
              </button>
              <button
                className={`wx-filter-chip ${seasonFilter === 'winter' ? 'active' : ''}`}
                onClick={() => { setSeasonFilter('winter'); setFilterType('all'); }}
                style={seasonFilter === 'winter' ? { background: '#0284c7', borderColor: '#0369a1', color: '#ffffff' } : {}}
              >
                ❄️ Winter / Spring (Jan–Mar)
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#546e7a', background: '#eceff1', padding: '3px 8px', borderRadius: 12 }}>
                CONDITIONS:
              </span>
              <button className={`wx-filter-chip ${filterType === 'all' && seasonFilter === 'all' ? 'active' : ''}`} onClick={() => { setFilterType('all'); setSeasonFilter('all'); }}>
                <Compass size={13} /> All Districts
              </button>
              <button className={`wx-filter-chip ${filterType === 'rain' ? 'active' : ''}`} onClick={() => { setFilterType('rain'); setSeasonFilter('all'); }}>
                <CloudRain size={13} /> Rain & Storms
              </button>
              <button className={`wx-filter-chip ${filterType === 'hot' ? 'active' : ''}`} onClick={() => { setFilterType('hot'); setSeasonFilter('all'); }}>
                <Sun size={13} /> Hot & Sunny (&gt;32°C)
              </button>
              <button className={`wx-filter-chip ${filterType === 'cool' ? 'active' : ''}`} onClick={() => { setFilterType('cool'); setSeasonFilter('all'); }}>
                <Snowflake size={13} /> Cool / Snow (&lt;20°C)
              </button>
              <button
                className={`wx-filter-chip ${showAllDistricts ? 'active' : ''}`}
                onClick={() => setShowAllDistricts(!showAllDistricts)}
                style={showAllDistricts ? { background: '#0f766e', borderColor: '#0d9488', color: '#ffffff', fontWeight: 700 } : { borderColor: '#99f6e4', color: '#0f766e', fontWeight: 600 }}
              >
                <MapPin size={13} /> {showAllDistricts ? '📍 All 789 Pins Visible' : '🎯 Clean Map (Zoom for 789)'}
              </button>
              <button
                className="wx-filter-chip"
                onClick={() => { setSelectedLocation(null); setSidebarTab('seasons'); }}
                style={{ background: '#e8f5e9', borderColor: '#a5d6a7', color: '#2e7d32', fontWeight: 700 }}
              >
                <BarChart2 size={13} /> ⚡ 10-Yr Season Data (CEA/MNRE)
              </button>
            </div>
          </div>

          {/* Season Intelligence Floating Card on Map */}
          {seasonFilter !== 'all' && (
            <div style={{
              position: 'absolute',
              top: 112,
              left: 20,
              right: 20,
              maxWidth: 560,
              zIndex: 10,
              background: 'rgba(255, 255, 255, 0.96)',
              backdropFilter: 'blur(10px)',
              border: '1.5px solid #00796b',
              borderRadius: 12,
              padding: '10px 14px',
              boxShadow: '0 8px 24px rgba(0,0,0,0.14)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 800, color: '#004d40' }}>
                    {seasonFilter === 'summer' && '☀️ SUMMER SEASON (Apr–Jun · 3 Months)'}
                    {seasonFilter === 'monsoon' && '🌧️ MONSOON SEASON (Jul–Sep · 3 Months)'}
                    {seasonFilter === 'post_monsoon' && '🍂 POST-MONSOON / AUTUMN (Oct–Dec · 3 Months)'}
                    {seasonFilter === 'winter' && '❄️ WINTER / SPRING (Jan–Mar · 3 Months)'}
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: '#0f766e', background: '#ccfbf1', padding: '1px 6px', borderRadius: 4 }}>
                    CEA & MNRE Official
                  </span>
                </div>
                <button
                  onClick={() => setSeasonFilter('all')}
                  style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: 2 }}
                >
                  <X size={15} />
                </button>
              </div>

              <div style={{ fontSize: 11.5, color: '#334155', lineHeight: 1.4 }}>
                {seasonFilter === 'summer' && 'Delivers peak solar yield (~33% of annual solar generation) with high DNI across Rajasthan, Gujarat, MP & peninsular states.'}
                {seasonFilter === 'monsoon' && 'Delivers peak wind speeds (~44% of annual wind generation) & maximum hydro dam reservoir inflows (~45% of hydro generation).'}
                {seasonFilter === 'post_monsoon' && 'High post-monsoon hydro storage peaking discharge, recovering sunny skies, and start of sugarcane bagasse cogeneration.'}
                {seasonFilter === 'winter' && 'Clear skies across peninsular India with steady solar output and peak bagasse biomass co-generation in sugar mills.'}
              </div>

              {/* Latest Year Seasonal Breakdown Row */}
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: '#f8fafc', padding: '6px 10px', borderRadius: 8, fontSize: 11 }}>
                <span style={{ fontWeight: 700, color: '#1e293b' }}>FY25 Yield:</span>
                <span style={{ color: '#d97706', fontWeight: 600 }}>☀️ Solar {(reHistory.records[9].seasons as any)[seasonFilter]?.solar} TWh</span>
                <span style={{ color: '#0d9488', fontWeight: 600 }}>💨 Wind {(reHistory.records[9].seasons as any)[seasonFilter]?.wind} TWh</span>
                <span style={{ color: '#2563eb', fontWeight: 600 }}>💧 Hydro {(reHistory.records[9].seasons as any)[seasonFilter]?.hydro} TWh</span>
                <span style={{ color: '#65a30d', fontWeight: 600 }}>🌿 Bio {(reHistory.records[9].seasons as any)[seasonFilter]?.biomass} TWh</span>
                <button
                  onClick={() => { setSelectedLocation(null); setSidebarTab('seasons'); }}
                  style={{ marginLeft: 'auto', background: '#00796b', color: '#fff', border: 'none', borderRadius: 6, padding: '3px 8px', fontSize: 10.5, fontWeight: 700, cursor: 'pointer' }}
                >
                  View 10-Yr Charts →
                </button>
              </div>
            </div>
          )}

          {/* Loading Overlay */}
          {loading && (
            <div className="wx-map-loading">
              <div className="wx-spinner" />
              <span>Fetching live atmospheric models from Open-Meteo NWP…</span>
            </div>
          )}

          {/* Map Legend */}
          <div className="wx-map-legend">
            <span className="wx-legend-title">LIVE WEATHER & TEMPERATURE</span>
            <div className="wx-legend-bar" />
            <div className="wx-legend-labels">
              <span>&lt;10°C Cool</span>
              <span>25°C Mild</span>
              <span>40°C+ Extreme Hot</span>
            </div>
            <div className="wx-legend-icons">
              <span className="wx-legend-item">☀️ Sunny 3D</span>
              <span className="wx-legend-item">🌧️ Rain drops</span>
              <span className="wx-legend-item">⛈️ Storm</span>
              <span className="wx-legend-item">❄️ Snow</span>
            </div>
          </div>

          <div className="wx-source-tag">
            WMO / Open-Meteo (ECMWF, GFS & DWD models) · Updated hourly
          </div>
        </div>

        {/* ── Sidebar Panel ── */}
        <aside className="wx-panel">
          {!selectedLocation ? (
            <div className="wx-panel-list">
              {/* Sidebar Tabs */}
              <div style={{ display: 'flex', borderBottom: '1px solid #e0eaee', background: '#f8fafb', padding: '8px 12px', gap: 6 }}>
                <button
                  className={`wx-tab ${sidebarTab === 'locations' ? 'active' : ''}`}
                  onClick={() => setSidebarTab('locations')}
                  style={{ flex: 1 }}
                >
                  <MapPin size={13} /> Districts ({allWeather.length})
                </button>
                <button
                  className={`wx-tab ${sidebarTab === 'seasons' ? 'active' : ''}`}
                  onClick={() => setSidebarTab('seasons')}
                  style={{ flex: 1 }}
                >
                  <BarChart2 size={13} /> 10-Yr Seasons (CEA)
                </button>
              </div>

              {sidebarTab === 'locations' ? (
                // ── Locations Directory ──
                <>
                  <div className="wx-panel-head">
                    <span className="wx-eyebrow">INDIA METEOROLOGICAL NETWORK · {allWeather.length} LOCATIONS</span>
                    <h2>All Districts & States</h2>
                    <p className="wx-muted">Coverage for all 28 states & 8 UTs. Click any district to open live data & history.</p>
                    <div className="wx-search-bar">
                      <Search size={15} style={{ color: '#78909c' }} />
                      <input
                        type="text"
                        placeholder="Search district, city or state…"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                      />
                      {searchQuery && (
                        <button className="wx-search-clear" onClick={() => setSearchQuery('')}>
                          <X size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="wx-state-list">
                    {loading ? (
                      [...Array(10)].map((_, i) => <div key={i} className="wx-state-skeleton" />)
                    ) : filteredList.length === 0 ? (
                      <div className="wx-empty">
                        <Cloud size={32} style={{ color: '#b0bec5' }} />
                        <p>No locations match &quot;{searchQuery}&quot;</p>
                      </div>
                    ) : (
                      filteredList.map(loc => (
                        <button
                          key={loc.name}
                          className="wx-state-row"
                          onClick={() => {
                            fetchLocation(loc.name);
                            mapRef.current?.flyTo({ center: [loc.lon, loc.lat], zoom: 7.5, duration: 900 });
                          }}
                        >
                          <div className="wx-state-icon">
                            <WeatherCartoonGraphic type={loc.current?.animation || 'cloudy'} size={38} />
                          </div>
                          <div className="wx-state-info">
                            <strong>{loc.name}</strong>
                            <small>{loc.state} · {loc.current?.condition || 'Loading…'}</small>
                          </div>
                          {loc.current && (
                            <div className="wx-state-temp-tag">
                              <TempColor temp={loc.current.temperature} />
                            </div>
                          )}
                        </button>
                      ))
                    )}
                  </div>
                </>
              ) : (
                // ── 10-Year Seasonal RE Archive View in Sidebar ──
                <div className="wx-history-body" style={{ padding: '16px 18px' }}>
                  <div className="wx-history-head">
                    <span className="wx-eyebrow">OFFICIAL CEA & MNRE ARCHIVE</span>
                    <h2 style={{ fontSize: 18, color: '#1b3037', margin: '3px 0' }}>10-Year Renewable Energy Seasons</h2>
                    <p className="wx-muted" style={{ fontSize: 12 }}>
                      Actual government records (FY 2015–16 to FY 2024–25 + FY 2025–26) across 4 meteorological seasons of 3 months each.
                    </p>
                  </div>

                  {/* Interactive Season Switcher Chips */}
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', margin: '10px 0 12px' }}>
                    <button
                      className={`button ${seasonFilter === 'all' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('all')}
                    >
                      All 4 Seasons (Annual)
                    </button>
                    <button
                      className={`button ${seasonFilter === 'summer' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('summer')}
                    >
                      ☀️ Summer (Apr–Jun)
                    </button>
                    <button
                      className={`button ${seasonFilter === 'monsoon' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('monsoon')}
                    >
                      🌧️ Monsoon (Jul–Sep)
                    </button>
                    <button
                      className={`button ${seasonFilter === 'post_monsoon' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('post_monsoon')}
                    >
                      🍂 Post-Monsoon (Oct–Dec)
                    </button>
                    <button
                      className={`button ${seasonFilter === 'winter' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('winter')}
                    >
                      ❄️ Winter / Spring (Jan–Mar)
                    </button>
                  </div>

                  {/* Season Explanation Card */}
                  <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '8px 11px', marginBottom: 12, fontSize: 11.5, color: '#166534', lineHeight: 1.5 }}>
                    {seasonFilter === 'summer' && <span>☀️ <b>Summer (Apr–Jun):</b> Peak national solar irradiance across Rajasthan, Gujarat, Karnataka. Delivers ~33% of annual solar yield.</span>}
                    {seasonFilter === 'monsoon' && <span>🌧️ <b>Monsoon (Jul–Sep):</b> Peak southwest monsoon wind speeds & maximum hydro dam reservoir filling. Delivers ~44% of wind & 45% of hydro generation.</span>}
                    {seasonFilter === 'post_monsoon' && <span>🍂 <b>Post-Monsoon (Oct–Dec):</b> High post-rain hydro discharge duty, post-monsoon sunny skies, beginning of sugarcane bagasse cogeneration.</span>}
                    {seasonFilter === 'winter' && <span>❄️ <b>Winter / Spring (Jan–Mar):</b> High solar clear-sky factor in peninsular India; peak bagasse biomass co-generation in sugar mills.</span>}
                    {seasonFilter === 'all' && <span>🇮🇳 <b>10-Year Overview:</b> India clean energy generation grew from 187 TWh (FY16) to 400+ TWh (FY25) across all 4 meteorological seasons.</span>}
                  </div>

                  {/* 10-Year Generation Trend Chart */}
                  <div className="wx-chart-box">
                    <div className="wx-chart-header">
                      <strong>10-Year Clean Generation (TWh / Billion Units)</strong>
                      <small>{seasonFilter === 'all' ? 'Annual totals (4 seasons)' : `${seasonFilter.replace('_', '-')} 3-month season`}</small>
                    </div>
                    <div className="wx-chart-wrap">
                      <ResponsiveContainer width="100%" height={175}>
                        <AreaChart
                          data={reHistory.records.map(r => {
                            const gen = seasonFilter === 'all' ? r.generation : (r.seasons as any)[seasonFilter];
                            return {
                              year: r.year.replace('20', '').replace('–20', '–'),
                              Solar: gen?.solar || 0,
                              Wind: gen?.wind || 0,
                              Hydro: gen?.hydro || 0,
                              Biomass: gen?.biomass || 0,
                              Total: ((gen?.solar || 0) + (gen?.wind || 0) + (gen?.hydro || 0) + (gen?.biomass || 0)).toFixed(1)
                            };
                          })}
                          margin={{ top: 8, right: 10, left: -20, bottom: 0 }}
                        >
                          <CartesianGrid vertical={false} stroke="#e4eced" strokeDasharray="3 4" />
                          <XAxis dataKey="year" tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} />
                          <YAxis tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} unit=" TWh" />
                          <Tooltip contentStyle={{ borderRadius: 8, fontSize: 11 }} formatter={(v: any, n: any) => [`${v} TWh`, n]} />
                          <Area type="monotone" dataKey="Solar" stackId="1" stroke="#d97706" fill="#f59e0b" fillOpacity={0.8} />
                          <Area type="monotone" dataKey="Wind" stackId="1" stroke="#0d9488" fill="#14b8a6" fillOpacity={0.8} />
                          <Area type="monotone" dataKey="Hydro" stackId="1" stroke="#2563eb" fill="#3b82f6" fillOpacity={0.7} />
                          <Area type="monotone" dataKey="Biomass" stackId="1" stroke="#65a30d" fill="#84cc16" fillOpacity={0.7} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div style={{ display: 'flex', gap: 12, justifyContent: 'center', fontSize: 11, color: '#64748b', marginTop: 6 }}>
                      <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#f59e0b', marginRight: 4 }} />Solar</span>
                      <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#14b8a6', marginRight: 4 }} />Wind</span>
                      <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#3b82f6', marginRight: 4 }} />Hydro</span>
                      <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#84cc16', marginRight: 4 }} />Biomass</span>
                    </div>
                  </div>

                  {/* 10-Year Annual & Seasonal Statistics Cards */}
                  <div style={{ marginTop: 14 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.6 }}>
                      Official 10-Year Data Points (TWh)
                    </span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 8 }}>
                      {reHistory.records.slice(-6).map(r => {
                        const gen = seasonFilter === 'all' ? r.generation : (r.seasons as any)[seasonFilter];
                        const sum = (gen ? (gen.solar + gen.wind + gen.hydro + gen.biomass) : 0).toFixed(1);
                        return (
                          <div key={r.year} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px', fontSize: 11 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>
                              <span>FY {r.year}</span>
                              <span style={{ color: '#0f766e' }}>{sum} TWh</span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3, color: '#64748b', fontSize: 10.5 }}>
                              <span>☀️ Solar: <b>{gen?.solar || '—'}</b></span>
                              <span>💨 Wind: <b>{gen?.wind || '—'}</b></span>
                              <span>💧 Hydro: <b>{gen?.hydro || '—'}</b></span>
                              <span>🌿 Bio: <b>{gen?.biomass || '—'}</b></span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14 }}>
                    <a
                      href="https://gen-re.cea.gov.in/"
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: 11, color: '#0d9488', textDecoration: 'none', fontWeight: 600 }}
                    >
                      CEA Generation Portal ↗
                    </a>
                    <a
                      href="https://mnre.gov.in/"
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: 11, color: '#0d9488', textDecoration: 'none', fontWeight: 600 }}
                    >
                      MNRE Official Portal ↗
                    </a>
                  </div>
                </div>
              )}
            </div>
          ) : (
            // ── Single Location Detailed Analytics ──
            <div className="wx-detail-panel">
              <div className="wx-detail-head">
                <button
                  className="wx-close-btn"
                  onClick={() => {
                    setSelectedLocation(null);
                    setHistory([]);
                    mapRef.current?.flyTo({ center: [81.5, 22.5], zoom: 4.4, duration: 800 });
                  }}
                >
                  <ArrowLeft size={14} /> All India Overview
                </button>

                <div className="wx-detail-title">
                  <WeatherCartoonGraphic type={selectedLocation.current?.animation || 'cloudy'} size={68} />
                  <div className="wx-detail-header-text">
                    <h2>{selectedLocation.name}</h2>
                    <span className="wx-location-state">{selectedLocation.state}</span>
                    <div className="wx-condition-chip">
                      <span>{selectedLocation.current?.condition || 'Standard Conditions'}</span>
                      {selectedLocation.current && (
                        <div className="wx-big-temp">
                          <TempColor temp={selectedLocation.current.temperature} />
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Tabs */}
                <div className="wx-tabs">
                  <button
                    className={`wx-tab ${panel === 'current' ? 'active' : ''}`}
                    onClick={() => setPanel('current')}
                  >
                    <Radio size={13} /> Live Now
                  </button>
                  <button
                    className={`wx-tab ${panel === 'forecast' ? 'active' : ''}`}
                    onClick={() => setPanel('forecast')}
                  >
                    <Calendar size={13} /> 7-Day Forecast
                  </button>
                  <button
                    className={`wx-tab ${panel === 'history' ? 'active' : ''}`}
                    onClick={() => {
                      setPanel('history');
                      if (history.length === 0) fetchHistory(selectedLocation.name);
                    }}
                  >
                    <BarChart2 size={13} /> 10-Yr Seasons
                  </button>
                </div>
              </div>

              {/* ── TAB 1: Live Meteorology ── */}
              {panel === 'current' && selectedLocation.current && (
                <div className="wx-current-body">
                  <div className="wx-kpi-grid">
                    <div className="wx-kpi">
                      <Thermometer size={16} style={{ color: '#e53935' }} />
                      <div className="wx-kpi-info">
                        <span>Feels Like</span>
                        <b><TempColor temp={selectedLocation.current.feelsLike} /></b>
                      </div>
                    </div>
                    <div className="wx-kpi">
                      <Droplets size={16} style={{ color: '#0288d1' }} />
                      <div className="wx-kpi-info">
                        <span>Humidity</span>
                        <b>{selectedLocation.current.humidity}%</b>
                      </div>
                    </div>
                    <div className="wx-kpi">
                      <CloudRain size={16} style={{ color: '#1e88e5' }} />
                      <div className="wx-kpi-info">
                        <span>Rainfall</span>
                        <b>{selectedLocation.current.rain?.toFixed(1) || '0.0'} mm</b>
                      </div>
                    </div>
                    <div className="wx-kpi">
                      <Wind size={16} style={{ color: '#00897b' }} />
                      <div className="wx-kpi-info">
                        <span>Wind (10m)</span>
                        <b>{selectedLocation.current.windSpeed?.toFixed(1)} m/s ({windDirLabel(selectedLocation.current.windDir)})</b>
                      </div>
                    </div>
                    <div className="wx-kpi">
                      <Sun size={16} style={{ color: '#f57f17' }} />
                      <div className="wx-kpi-info">
                        <span>UV Index</span>
                        <b>{selectedLocation.current.uvIndex} ({selectedLocation.current.uvIndex > 7 ? 'Very High' : selectedLocation.current.uvIndex > 5 ? 'Moderate' : 'Low'})</b>
                      </div>
                    </div>
                    <div className="wx-kpi">
                      <Gauge size={16} style={{ color: '#5e35b1' }} />
                      <div className="wx-kpi-info">
                        <span>Surface Pressure</span>
                        <b>{selectedLocation.current.pressure?.toFixed(0)} hPa</b>
                      </div>
                    </div>
                    <div className="wx-kpi">
                      <Eye size={16} style={{ color: '#78909c' }} />
                      <div className="wx-kpi-info">
                        <span>Cloud Cover</span>
                        <b>{selectedLocation.current.cloudCover}%</b>
                      </div>
                    </div>
                    <div className="wx-kpi">
                      <MapPin size={16} style={{ color: '#d81b60' }} />
                      <div className="wx-kpi-info">
                        <span>Coordinates</span>
                        <b>{selectedLocation.lat.toFixed(2)}°N, {selectedLocation.lon.toFixed(2)}°E</b>
                      </div>
                    </div>
                  </div>

                  {/* 24-Hour Diurnal Temperature Curve */}
                  <div className="wx-chart-box">
                    <div className="wx-chart-header">
                      <div>
                        <strong>24-Hour Temperature & Rain Profile</strong>
                        <small>Hourly forecast curve from numerical weather prediction models</small>
                      </div>
                    </div>
                    <div className="wx-chart-wrap">
                      <ResponsiveContainer width="100%" height={160}>
                        <AreaChart
                          data={selectedLocation.hourly.slice(0, 24).map(h => ({
                            time: fmtTime(h.time),
                            temp: h.temp,
                            precip: h.precip,
                            radiation: h.radiation
                          }))}
                          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="wxTempGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#ff7043" stopOpacity={0.7} />
                              <stop offset="95%" stopColor="#42a5f5" stopOpacity={0.1} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid vertical={false} stroke="#e4eced" strokeDasharray="3 4" />
                          <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} minTickGap={24} />
                          <YAxis tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} unit="°" />
                          <Tooltip
                            contentStyle={{ borderRadius: 8, border: '1px solid #cfd8dc', fontSize: 12, boxShadow: '0 4px 12px rgba(0,0,0,0.08)' }}
                            formatter={(v: any, n: any) => [
                              typeof v === 'number' ? (n === 'Temperature' ? `${v.toFixed(1)}°C` : `${v.toFixed(1)} mm`) : v,
                              n
                            ]}
                          />
                          <Area type="monotone" dataKey="temp" name="Temperature" stroke="#ff5722" strokeWidth={2.5} fill="url(#wxTempGrad)" />
                          <Area type="monotone" dataKey="precip" name="Rainfall" stroke="#0288d1" fill="#b3e5fc" fillOpacity={0.6} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Hourly 24-hr strip */}
                  <div className="wx-hour-strip-wrap">
                    <span className="wx-strip-title">Hourly Timeline (Next 24 Hours)</span>
                    <div className="wx-hour-strip">
                      {selectedLocation.hourly.slice(0, 24).map((h, i) => (
                        <div key={i} className="wx-hour-cell">
                          <span className="wx-hour-time">{fmtTime(h.time).replace(':00', '').toLowerCase()}</span>
                          <span className="wx-hour-icon">
                            {h.animation === 'sunny' ? '☀️' : h.animation === 'rain' ? '🌧️' : h.animation === 'storm' ? '⛈️' : h.animation === 'snow' ? '❄️' : h.animation === 'fog' ? '🌫️' : '⛅'}
                          </span>
                          <span className="wx-hour-temp">{h.temp?.toFixed(0)}°</span>
                          {h.precipProb > 15 && <span className="wx-hour-rain-tag">{h.precipProb}%</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 2: 7-Day Forecast ── */}
              {panel === 'forecast' && (
                <div className="wx-forecast-body">
                  <div className="wx-daily-list">
                    {selectedLocation.daily.map((d, i) => (
                      <div key={i} className="wx-daily-row">
                        <div className="wx-daily-date-block">
                          <strong>{i === 0 ? 'Today' : fmtDate(d.date).split(',')[0]}</strong>
                          <small>{fmtDate(d.date).split(',')[1] || ''}</small>
                        </div>
                        <div className="wx-daily-icon-block">
                          <WeatherCartoonGraphic type={d.animation} size={32} />
                        </div>
                        <div className="wx-daily-desc-block">
                          <span>{d.condition}</span>
                          {d.precip > 0 && <small className="wx-daily-rain-tag">💧 {d.precip.toFixed(1)} mm rain</small>}
                        </div>
                        <div className="wx-daily-range-block">
                          <span className="wx-max-temp">{d.maxTemp?.toFixed(0)}°</span>
                          <span className="wx-min-temp">/ {d.minTemp?.toFixed(0)}°</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 7-Day Trend Chart */}
                  <div className="wx-chart-box" style={{ marginTop: 14 }}>
                    <div className="wx-chart-header">
                      <strong>7-Day Max / Min Temperature Trend</strong>
                    </div>
                    <div className="wx-chart-wrap">
                      <ResponsiveContainer width="100%" height={140}>
                        <LineChart data={selectedLocation.daily.map(d => ({ date: fmtDate(d.date).slice(0, 6), max: d.maxTemp, min: d.minTemp }))}>
                          <CartesianGrid vertical={false} stroke="#e4eced" strokeDasharray="3 4" />
                          <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} />
                          <YAxis tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} unit="°" />
                          <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} formatter={(v: any) => [`${v?.toFixed(1)}°C`]} />
                          <Line type="monotone" dataKey="max" name="Max Temp" stroke="#ff5722" strokeWidth={2.5} dot={{ r: 4, fill: '#ff5722' }} />
                          <Line type="monotone" dataKey="min" name="Min Temp" stroke="#0288d1" strokeWidth={2} dot={{ r: 3, fill: '#0288d1' }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 3: 10-Year Seasonal Generation & Climate Archive ── */}
              {panel === 'history' && (
                <div className="wx-history-body">
                  <div className="wx-history-head">
                    <span className="wx-eyebrow">10-YEAR RE GENERATION BY SEASON (CEA & MNRE)</span>
                    <p className="wx-muted">Official Indian clean power output (TWh) across 4 meteorological seasons (3 months each).</p>
                  </div>

                  {/* Season Filter Chips */}
                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', margin: '10px 0 14px' }}>
                    <button
                      className={`button ${seasonFilter === 'all' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('all')}
                    >
                      All (Annual)
                    </button>
                    <button
                      className={`button ${seasonFilter === 'summer' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('summer')}
                    >
                      ☀️ Summer (Apr–Jun)
                    </button>
                    <button
                      className={`button ${seasonFilter === 'monsoon' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('monsoon')}
                    >
                      🌧️ Monsoon (Jul–Sep)
                    </button>
                    <button
                      className={`button ${seasonFilter === 'post_monsoon' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('post_monsoon')}
                    >
                      🍂 Post-Monsoon (Oct–Dec)
                    </button>
                    <button
                      className={`button ${seasonFilter === 'winter' ? 'primary-button' : ''}`}
                      style={{ fontSize: 11, padding: '4px 9px', borderRadius: 20 }}
                      onClick={() => setSeasonFilter('winter')}
                    >
                      ❄️ Winter (Jan–Mar)
                    </button>
                  </div>

                  {/* Season Weather Profile Note */}
                  <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 8, padding: '8px 11px', marginBottom: 12, fontSize: 11.5, color: '#166534', lineHeight: 1.5 }}>
                    {seasonFilter === 'summer' && <span>☀️ <b>Summer (Apr–Jun):</b> Peak national solar irradiance across Rajasthan, Gujarat, Karnataka. Delivers ~33% of annual solar yield.</span>}
                    {seasonFilter === 'monsoon' && <span>🌧️ <b>Monsoon (Jul–Sep):</b> Peak southwest monsoon wind speeds & maximum hydro dam reservoir filling. Delivers ~44% of wind & 45% of hydro generation.</span>}
                    {seasonFilter === 'post_monsoon' && <span>🍂 <b>Post-Monsoon (Oct–Dec):</b> High post-rain hydro discharge duty, post-monsoon sunny skies, beginning of sugarcane bagasse cogeneration.</span>}
                    {seasonFilter === 'winter' && <span>❄️ <b>Winter (Jan–Mar):</b> High solar clear-sky factor in peninsular India; peak bagasse biomass co-generation in sugar mills.</span>}
                    {seasonFilter === 'all' && <span>🇮🇳 <b>10-Year Overview:</b> India clean energy generation grew from 187 TWh (FY16) to 400+ TWh (FY25) across all 4 meteorological seasons.</span>}
                  </div>

                  {/* 10-Year Generation Trend Chart */}
                  <div className="wx-chart-box">
                    <div className="wx-chart-header">
                      <strong>10-Year Clean Generation (TWh / Billion Units)</strong>
                      <small>{seasonFilter === 'all' ? 'Annual totals' : `${seasonFilter.replace('_', '-')} 3-month season`}</small>
                    </div>
                    <div className="wx-chart-wrap">
                      <ResponsiveContainer width="100%" height={175}>
                        <AreaChart
                          data={reHistory.records.map(r => {
                            const gen = seasonFilter === 'all' ? r.generation : (r.seasons as any)[seasonFilter];
                            return {
                              year: r.year.replace('20', '').replace('–20', '–'),
                              Solar: gen?.solar || 0,
                              Wind: gen?.wind || 0,
                              Hydro: gen?.hydro || 0,
                              Biomass: gen?.biomass || 0,
                              Total: ((gen?.solar || 0) + (gen?.wind || 0) + (gen?.hydro || 0) + (gen?.biomass || 0)).toFixed(1)
                            };
                          })}
                          margin={{ top: 8, right: 10, left: -20, bottom: 0 }}
                        >
                          <CartesianGrid vertical={false} stroke="#e4eced" strokeDasharray="3 4" />
                          <XAxis dataKey="year" tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} />
                          <YAxis tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} unit=" TWh" />
                          <Tooltip contentStyle={{ borderRadius: 8, fontSize: 11 }} formatter={(v: any, n: any) => [`${v} TWh`, n]} />
                          <Area type="monotone" dataKey="Solar" stackId="1" stroke="#d97706" fill="#f59e0b" fillOpacity={0.8} />
                          <Area type="monotone" dataKey="Wind" stackId="1" stroke="#0d9488" fill="#14b8a6" fillOpacity={0.8} />
                          <Area type="monotone" dataKey="Hydro" stackId="1" stroke="#2563eb" fill="#3b82f6" fillOpacity={0.7} />
                          <Area type="monotone" dataKey="Biomass" stackId="1" stroke="#65a30d" fill="#84cc16" fillOpacity={0.7} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                    <div style={{ display: 'flex', gap: 12, justifyContent: 'center', fontSize: 11, color: '#64748b', marginTop: 6 }}>
                      <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#f59e0b', marginRight: 4 }} />Solar</span>
                      <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#14b8a6', marginRight: 4 }} />Wind</span>
                      <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#3b82f6', marginRight: 4 }} />Hydro</span>
                      <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#84cc16', marginRight: 4 }} />Biomass</span>
                    </div>
                  </div>

                  {/* 10-Year Data Cards Table */}
                  <div style={{ marginTop: 14 }}>
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: 0.6 }}>
                      10-Year Annual & Seasonal Statistics (TWh)
                    </span>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginTop: 8 }}>
                      {reHistory.records.slice(-6).map(r => {
                        const gen = seasonFilter === 'all' ? r.generation : (r.seasons as any)[seasonFilter];
                        const sum = (gen ? (gen.solar + gen.wind + gen.hydro + gen.biomass) : 0).toFixed(1);
                        return (
                          <div key={r.year} style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8, padding: '8px 10px', fontSize: 11 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#1e293b', marginBottom: 4 }}>
                              <span>FY {r.year}</span>
                              <span style={{ color: '#0f766e' }}>{sum} TWh</span>
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3, color: '#64748b', fontSize: 10.5 }}>
                              <span>☀️ Solar: <b>{gen?.solar || '—'}</b></span>
                              <span>💨 Wind: <b>{gen?.wind || '—'}</b></span>
                              <span>💧 Hydro: <b>{gen?.hydro || '—'}</b></span>
                              <span>🌿 Bio: <b>{gen?.biomass || '—'}</b></span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <a
                    href="https://gen-re.cea.gov.in/"
                    target="_blank"
                    rel="noreferrer"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, color: '#0d9488', marginTop: 12, textDecoration: 'none', fontWeight: 600 }}
                  >
                    Central Electricity Authority (CEA) Portal ↗
                  </a>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* ── Mapbox Settings Dialog ── */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent>
          <DialogTitle>Map Engine & Mapbox Access Key</DialogTitle>
          <DialogDescription>
            Use your Mapbox Access Token to enable 3D vector basemaps and terrain. If no token is provided, OpenFreeMap is used automatically.
          </DialogDescription>
          <div style={{ marginTop: 14 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 6, color: '#37474f' }}>
              Mapbox Public Access Token (pk....)
            </label>
            <input
              type="text"
              placeholder="pk.eyJ1Ijo..."
              value={draftToken}
              onChange={(e) => setDraftToken(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: 8,
                border: '1px solid #cfd8dc',
                fontSize: 13,
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
            <p style={{ fontSize: 11, color: '#78909c', marginTop: 6 }}>
              Saved in your browser&apos;s sessionStorage and shared with the main Renewable Energy map.
            </p>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
            <button className="button" onClick={() => setShowSettings(false)}>
              Cancel
            </button>
            <button
              className="button"
              onClick={handleSaveToken}
              style={{ background: '#00796b', color: '#fff', borderColor: '#00796b' }}
            >
              <Check size={14} /> Save & Apply
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
