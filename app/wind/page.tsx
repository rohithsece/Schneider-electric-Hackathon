"use client";
import { useEffect, useRef, useState, useCallback } from 'react';
import {
  Wind, Zap, Gauge, Compass, ArrowLeft, RefreshCw, BarChart2,
  Calendar, Radio, TrendingUp, X, MapPin, Settings2, Sparkles,
  Layers3, Play, Pause, Activity, ShieldCheck, Check, Search, Info,
  Sliders, Eye
} from 'lucide-react';
import {
  ResponsiveContainer, AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip
} from 'recharts';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import 'maplibre-gl/dist/maplibre-gl.css';
import 'mapbox-gl/dist/mapbox-gl.css';

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface WindStationCurrent {
  windSpeed10m: number;
  windSpeed100m: number;
  windDir: number;
  windGust: number;
  powerDensity: number;
  capacityFactor: number;
  temperature: number;
  pressure: number;
  estimatedDailyMU: number;
  time: string;
}

interface HourlyWind {
  time: string;
  speed10m: number;
  speed80m: number;
  speed120m: number;
  windDir: number;
  powerDensity: number;
  capacityFactor: number;
  powerMW: number;
}

interface DailyWind {
  date: string;
  maxSpeed: number;
  maxGust: number;
  dominantDir: number;
}

interface WindStation {
  id: string;
  name: string;
  district: string;
  state: string;
  lat: number;
  lon: number;
  capacity_MW: number;
  turbines: number;
  hubHeight_m: number;
  operator: string;
  commissioned: number;
  type: string;
  description: string;
  current?: WindStationCurrent;
  hourly?: HourlyWind[];
  daily?: DailyWind[];
}

interface YearlyWindClimate {
  year: number;
  avgSpeed: number;
  hubWind: number;
  maxGust: number;
  estCUF: number;
}

// ─── Helper Functions ─────────────────────────────────────────────────────────

function getWindColor(speed: number): string {
  if (speed >= 16) return '#ff1744'; // Red - Gale
  if (speed >= 12) return '#ff9100'; // Orange - Strong
  if (speed >= 8)  return '#138052'; // Green - Fresh breeze
  if (speed >= 4)  return '#007f91'; // Cyan - Moderate
  return '#2979ff';                  // Blue - Light
}

function getWindDirectionCompass(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  return dirs[Math.round((deg % 360) / 22.5) % 16];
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

// ─── Main Wind Atlas Page ─────────────────────────────────────────────────────

export default function WindAtlasPage() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<any>(null);
  const engineRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const animationFrameRef = useRef<number | null>(null);

  const [stations, setStations] = useState<WindStation[]>([]);
  const [selectedStation, setSelectedStation] = useState<WindStation | null>(null);
  const [history, setHistory] = useState<YearlyWindClimate[]>([]);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const [panel, setPanel] = useState<'current' | 'forecast' | 'history'>('current');
  const [lastRefresh, setLastRefresh] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Animation speed & streamline controls
  const [animatingParticles, setAnimatingParticles] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(0.6); // Gentle & slow movement
  const [mapStyleOption, setMapStyleOption] = useState<'light' | 'outdoors' | 'satellite'>('light');

  // Mapbox token state from sessionStorage
  const [token, setToken] = useState(process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '');
  const [draftToken, setDraftToken] = useState(process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '');
  const [showSettings, setShowSettings] = useState(false);
  const [mapEngineType, setMapEngineType] = useState<'mapbox' | 'maplibre'>('mapbox');
  const [activeLayer, setActiveLayer] = useState<'all' | '100m' | 'coastal' | 'desert'>('all');

  // Load Mapbox token from env or sessionStorage
  useEffect(() => {
    try {
      const t = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || sessionStorage.getItem('atlas-mapbox') || '';
      setToken(t);
      setDraftToken(t);
    } catch {}
  }, []);

  // ── Fetch all Wind Stations & Real-time Telemetry ──
  const fetchAllWind = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch('/api/wind');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const data = (await r.json()) as any;
      setStations(data.stations || []);
      setLastRefresh(new Date(data.fetchedAt).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata' }));
    } catch (e) {
      console.error('Wind fetch failed:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  // ── Fetch detailed station telemetry ──
  const fetchStation = useCallback(async (id: string) => {
    try {
      const r = await fetch(`/api/wind?id=${encodeURIComponent(id)}`);
      if (!r.ok) return;
      const data = (await r.json()) as WindStation;
      setSelectedStation(data);
      setPanel('current');
    } catch {}
  }, []);

  // ── Fetch 6-year ERA5 historical wind archive ──
  const fetchHistory = useCallback(async (id: string) => {
    setHistoryLoading(true);
    setHistory([]);
    try {
      const r = await fetch(`/api/wind?history=${encodeURIComponent(id)}`);
      if (!r.ok) return;
      const data = (await r.json()) as any;
      setHistory(data.history || []);
    } catch {} finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAllWind();
  }, [fetchAllWind]);

  // Mapbox Style URL mapping
  const getStyleUrl = (useMapbox: boolean, style: 'light' | 'outdoors' | 'satellite') => {
    if (!useMapbox) return 'https://tiles.openfreemap.org/styles/positron';
    if (style === 'satellite') return 'mapbox://styles/mapbox/satellite-streets-v12';
    if (style === 'outdoors') return 'mapbox://styles/mapbox/outdoors-v12';
    return 'mapbox://styles/mapbox/light-v11';
  };

  // ── Initialize Mapbox / Maplibre ──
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
          style: getStyleUrl(useMapbox, mapStyleOption),
          center: [78.9629, 22.5937],
          zoom: 4.3,
          minZoom: 3.5,
          maxZoom: 18,
          maxBounds: [[64, 4], [100, 38]],
          renderWorldCopies: false,
          ...(useMapbox ? { config: { basemap: { lightPreset: 'dusk', show3dObjects: true } } } : {})
        });

        mapRef.current = m;
        m.addControl(new engine.NavigationControl(), 'top-right');

        m.on('load', () => {
          if (isCancelled) return;
          m.resize();

          // Add Indian boundaries & subtle transparent mask
          try {
            m.addSource('india-boundaries', { type: 'geojson', data: '/data/india-states.geojson' });
            m.addSource('outside-mask', { type: 'geojson', data: '/data/india-mask.geojson' });

            m.addLayer({
              id: 'outside-mask-fill',
              type: 'fill',
              source: 'outside-mask',
              paint: { 'fill-color': '#060e14', 'fill-opacity': 0.35 }
            });

            m.addLayer({
              id: 'india-line',
              type: 'line',
              source: 'india-boundaries',
              paint: {
                'line-color': '#007f91',
                'line-width': ['interpolate', ['linear'], ['zoom'], 4, 1.2, 8, 2.5],
                'line-opacity': 0.65
              }
            });
          } catch (err) {
            console.warn('GeoJSON boundary skipped:', err);
          }

          setMapReady(true);
        });

        const handleResize = () => {
          m.resize();
        };
        window.addEventListener('resize', handleResize);
      } catch (e) {
        console.error('Failed to initialize wind map:', e);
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
  }, [token, mapStyleOption]);

  // ── Render 3D Spinning Windmill Markers on Map ──
  useEffect(() => {
    if (!mapReady || !mapRef.current || !engineRef.current || stations.length === 0) return;
    const m = mapRef.current;
    const engine = engineRef.current;

    // Clear old markers
    markersRef.current.forEach(mk => mk?.remove?.());
    markersRef.current = [];

    const filtered = stations.filter(s => {
      if (activeLayer === 'coastal') return s.state === 'Tamil Nadu' || s.state === 'Gujarat' || s.state === 'Kerala';
      if (activeLayer === 'desert') return s.state === 'Rajasthan';
      if (activeLayer === '100m') return s.hubHeight_m >= 90;
      return true;
    });

    filtered.forEach(st => {
      const el = document.createElement('div');
      const cur = st.current;
      const speed = cur?.windSpeed10m ?? 6.0;
      const speed100m = cur?.windSpeed100m ?? (speed * 1.35);
      const windDir = cur?.windDir ?? 240;
      const windColor = getWindColor(speed100m);

      // Slower, smooth realistic rotation (2.5s to 5.5s)
      const spinSpeedSec = (2.2 + 8 / Math.max(2, speed100m)).toFixed(2);

      el.className = 'wind-mill-marker';
      el.setAttribute('aria-label', `${st.name}: ${st.capacity_MW} MW, Wind: ${speed100m.toFixed(1)} m/s`);

      el.innerHTML = `
        <div class="wind-turbine-wrap" style="--turbine-speed: ${spinSpeedSec}s; --wind-accent: ${windColor};">
          <div class="wind-turbine-blade-rotator">
            <div class="turbine-blade b1"></div>
            <div class="turbine-blade b2"></div>
            <div class="turbine-blade b3"></div>
            <div class="turbine-hub"></div>
          </div>
          <div class="turbine-tower"></div>
        </div>
        <div class="wind-station-tag" style="border-color: ${windColor};">
          <span class="wind-tag-speed" style="color: ${windColor};">${speed100m.toFixed(1)} <small>m/s</small></span>
          <span class="wind-tag-name">${st.name.split(' ')[0]}</span>
          <span class="wind-tag-cap">${st.capacity_MW} MW</span>
        </div>
        <div class="wind-compass-indicator" style="transform: rotate(${windDir}deg); color: ${windColor};" title="Wind from ${getWindDirectionCompass(windDir)} (${windDir}°)">
          ▲
        </div>
      `;

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        fetchStation(st.id);
        m.flyTo({ center: [st.lon, st.lat], zoom: 7.8, duration: 1000 });
      });

      const marker = new (engine.Marker)({ element: el, anchor: 'center' })
        .setLngLat([st.lon, st.lat])
        .addTo(m);

      markersRef.current.push(marker);
    });
  }, [mapReady, stations, activeLayer, fetchStation]);

  // ── Real-Time Dynamic Wind Stream Particle Layer (Canvas) ──
  useEffect(() => {
    if (!mapReady || !mapRef.current || !canvasRef.current || !animatingParticles) return;
    const map = mapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = (canvas.width = canvas.offsetWidth);
    let height = (canvas.height = canvas.offsetHeight);

    const onResize = () => {
      if (!canvas) return;
      width = canvas.width = canvas.offsetWidth;
      height = canvas.height = canvas.offsetHeight;
    };
    window.addEventListener('resize', onResize);

    // Particle vector simulation with smooth graceful speed
    const PARTICLE_COUNT = 480;
    interface Particle {
      x: number;
      y: number;
      lon: number;
      lat: number;
      age: number;
      maxAge: number;
      speed: number;
      dirRad: number;
      trail: { x: number; y: number }[];
    }

    const particles: Particle[] = [];

    // Atmospheric wind field interpolation for India
    function getWindVectorAt(lon: number, lat: number) {
      let baseDir = 230 + Math.sin(lat * 0.1) * 20; // SW airflow
      let baseSpeed = 5.0 + Math.sin(lat * 0.15) * 2.5 + Math.cos(lon * 0.15) * 2.0;

      // Localized wind corridors
      if (lat < 10 && lon > 76 && lon < 78.5) { baseSpeed += 5.5; baseDir = 250; } // Muppandal Gap
      if (lat > 25 && lon < 72) { baseSpeed += 4.5; baseDir = 220; } // Thar Desert
      if (lat > 22 && lat < 24 && lon < 71) { baseSpeed += 4.5; baseDir = 240; } // Kutch/Kathiawar
      if (lat > 16 && lat < 18 && lon > 73 && lon < 75) { baseSpeed += 3.8; baseDir = 260; } // Maharashtra Ridge

      const dirRad = (baseDir * Math.PI) / 180;
      return { speed: Math.max(2.0, baseSpeed), dirRad };
    }

    function initParticle(): Particle {
      const lon = 66 + Math.random() * 30;
      const lat = 7 + Math.random() * 29;
      const w = getWindVectorAt(lon, lat);
      const pt = map.project([lon, lat]);
      return {
        x: pt.x,
        y: pt.y,
        lon,
        lat,
        age: Math.floor(Math.random() * 80),
        maxAge: 120 + Math.floor(Math.random() * 80),
        speed: w.speed,
        dirRad: w.dirRad,
        trail: []
      };
    }

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particles.push(initParticle());
    }

    let isRunning = true;

    function render() {
      if (!isRunning || !ctx) return;

      // CLEAR CANVAS COMPLETELY so Mapbox map is 100% visible beneath!
      ctx.clearRect(0, 0, width, height);

      particles.forEach((p) => {
        p.age++;
        if (p.age > p.maxAge || p.x < -30 || p.x > width + 30 || p.y < -30 || p.y > height + 30) {
          const np = initParticle();
          Object.assign(p, np);
        }

        // SLOW, ELEGANT DRIFT VELOCITY MULTIPLIER (0.07 * speedMultiplier)
        const moveScale = 0.075 * speedMultiplier;
        const vx = Math.sin(p.dirRad) * (p.speed * moveScale);
        const vy = -Math.cos(p.dirRad) * (p.speed * moveScale);

        p.x += vx;
        p.y += vy;

        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > 7) p.trail.shift();

        // Draw glowing sleek streamline vector
        if (p.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(p.trail[0].x, p.trail[0].y);
          for (let t = 1; t < p.trail.length; t++) {
            ctx.lineTo(p.trail[t].x, p.trail[t].y);
          }
          const strokeColor = getWindColor(p.speed * 1.3);
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = p.speed > 9 ? 2.0 : 1.4;
          ctx.lineCap = 'round';
          
          const alpha = (Math.min(1, p.age / 25) * (1 - p.age / p.maxAge)) * 0.85;
          ctx.globalAlpha = Math.max(0.1, alpha);
          ctx.stroke();
          ctx.globalAlpha = 1.0;
        }
      });

      animationFrameRef.current = requestAnimationFrame(render);
    }

    render();

    return () => {
      isRunning = false;
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      window.removeEventListener('resize', onResize);
    };
  }, [mapReady, animatingParticles, speedMultiplier]);

  // Save Token Handler
  const handleSaveToken = () => {
    try {
      sessionStorage.setItem('atlas-mapbox', draftToken.trim());
      setToken(draftToken.trim());
      setShowSettings(false);
    } catch {}
  };

  // Search filtered stations
  const filteredStations = stations.filter(st => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return st.name.toLowerCase().includes(q) || st.district.toLowerCase().includes(q) || st.state.toLowerCase().includes(q);
  });

  const totalNationalWindCapacityMW = stations.reduce((acc, s) => acc + s.capacity_MW, 0);

  return (
    <div className="wx-root wind-theme-root">
      {/* ── Top Bar ── */}
      <header className="wx-topbar wind-topbar">
        <div className="wx-topbar-left">
          <a href="/" className="wx-back-btn wind-nav-btn">
            <ArrowLeft size={16} />
            <span>Renewable Atlas</span>
          </a>
          <div className="wx-brand">
            <span className="wx-brand-badge wind-badge"><Wind size={20} style={{ color: '#007f91' }} /></span>
            <div>
              <strong>India Wind Atlas</strong>
              <small>LIVE WIND STREAM VECTORS · TURBINE SPEED · 6-YEAR CLIMATE</small>
            </div>
          </div>
        </div>

        <div className="wx-topbar-right">
          {/* Map Engine Badge */}
          <div className="wx-engine-badge wind-glow-badge" title="Active mapping engine">
            <Layers3 size={14} />
            <span>{mapEngineType === 'mapbox' ? 'Mapbox 3D' : 'OpenFreeMap'}</span>
          </div>

          {/* Map Style Selector */}
          <div className="wind-style-switcher">
            <button
              className={`wind-style-btn ${mapStyleOption === 'light' ? 'active' : ''}`}
              onClick={() => setMapStyleOption('light')}
              title="Light vector style"
            >
              Light Map
            </button>
            <button
              className={`wind-style-btn ${mapStyleOption === 'outdoors' ? 'active' : ''}`}
              onClick={() => setMapStyleOption('outdoors')}
              title="Terrain / Outdoors"
            >
              Terrain
            </button>
            <button
              className={`wind-style-btn ${mapStyleOption === 'satellite' ? 'active' : ''}`}
              onClick={() => setMapStyleOption('satellite')}
              title="Satellite imagery"
            >
              Satellite
            </button>
          </div>

          {/* Animation Speed Selector */}
          <div className="wind-speed-controls" title="Adjust wind flow speed">
            <span style={{ fontSize: 11, color: '#80deea', fontWeight: 700 }}>Speed:</span>
            <button className={`wind-spd-chip ${speedMultiplier === 0.35 ? 'active' : ''}`} onClick={() => setSpeedMultiplier(0.35)}>Slow</button>
            <button className={`wind-spd-chip ${speedMultiplier === 0.6 ? 'active' : ''}`} onClick={() => setSpeedMultiplier(0.6)}>Normal</button>
            <button className={`wind-spd-chip ${speedMultiplier === 1.2 ? 'active' : ''}`} onClick={() => setSpeedMultiplier(1.2)}>Fast</button>
          </div>

          <button
            className="wind-stream-toggle"
            onClick={() => setAnimatingParticles(!animatingParticles)}
            title="Toggle live wind streamline particles"
          >
            {animatingParticles ? <Pause size={14} /> : <Play size={14} />}
            <span>{animatingParticles ? 'Pause' : 'Play'}</span>
          </button>

          {lastRefresh && (
            <span className="wx-refresh-time" style={{ color: '#80deea' }}>
              <Radio size={12} className="spin" style={{ color: '#007f91' }} /> {lastRefresh} IST
            </span>
          )}

          <button className="wx-refresh-btn wind-action-btn" onClick={fetchAllWind} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
            <span>{loading ? 'Refreshing…' : 'Refresh'}</span>
          </button>
        </div>
      </header>

      {/* ── Main Layout ── */}
      <div className="wx-layout">
        {/* ── Map Viewport with Animated Streamlines & Windmills ── */}
        <div className="wx-map-area wind-map-area">
          <div ref={mapContainer} className="wx-map-canvas" />
          <canvas ref={canvasRef} className="wind-particle-canvas" />

          {/* Quick Wind Corridor Filters */}
          <div className="wx-map-filters">
            <button className={`wx-filter-chip wind-chip ${activeLayer === 'all' ? 'active' : ''}`} onClick={() => setActiveLayer('all')}>
              <Compass size={14} /> All Wind Parks ({stations.length})
            </button>
            <button className={`wx-filter-chip wind-chip ${activeLayer === 'coastal' ? 'active' : ''}`} onClick={() => setActiveLayer('coastal')}>
              <Wind size={14} /> Coastal & Ghats (Tamil Nadu, Gujarat, Kerala)
            </button>
            <button className={`wx-filter-chip wind-chip ${activeLayer === 'desert' ? 'active' : ''}`} onClick={() => setActiveLayer('desert')}>
              <Sparkles size={14} /> Thar Desert Corridor (Rajasthan)
            </button>
            <button className={`wx-filter-chip wind-chip ${activeLayer === '100m' ? 'active' : ''}`} onClick={() => setActiveLayer('100m')}>
              <Zap size={14} /> High-Tower ≥90m Hubs
            </button>
          </div>

          {/* Loading Overlay */}
          {loading && (
            <div className="wx-map-loading wind-dark-loading">
              <div className="wx-spinner wind-spinner" />
              <span>Simulating numerical wind streamlines across India…</span>
            </div>
          )}

          {/* Wind Speed Legend & Stream Vector Key */}
          <div className="wx-map-legend wind-map-legend">
            <span className="wx-legend-title">WIND SPEED & VECTOR VELOCITY (100m HUB HEIGHT)</span>
            <div className="wind-legend-gradient-bar" />
            <div className="wx-legend-labels" style={{ color: '#b0bec5' }}>
              <span>&lt;4 m/s Calm</span>
              <span>8 m/s Moderate</span>
              <span>12 m/s Fresh</span>
              <span>&gt;16 m/s Gale</span>
            </div>
            <div className="wind-legend-metrics">
              <span>🌀 Spinning 3D Windmills</span>
              <span>🌊 Monsoonal Flow ({speedMultiplier === 0.35 ? 'Slow 0.35x' : speedMultiplier === 0.6 ? 'Normal 0.6x' : 'Fast 1.2x'})</span>
            </div>
          </div>

          <div className="wx-source-tag wind-source-tag">
            National Institute of Wind Energy (NIWE) · ECMWF ERA5 & GFS 100m NWP
          </div>
        </div>

        {/* ── Sidebar Analytics Panel ── */}
        <aside className="wx-panel wind-sidebar-panel">
          {!selectedStation ? (
            // ── Stations Directory ──
            <div className="wx-panel-list">
              <div className="wx-panel-head wind-panel-head">
                <span className="wx-eyebrow" style={{ color: '#007f91' }}>INDIA WIND ENERGY NETWORK</span>
                <h2>Wind Power Stations</h2>
                <p className="wx-muted" style={{ color: '#526875' }}>
                  Harnessing <b>{(totalNationalWindCapacityMW / 1000).toFixed(2)} GW</b> of wind capacity. Click any park to view turbine telemetry & historical generation.
                </p>

                <div className="wx-search-bar wind-search-bar">
                  <Search size={15} style={{ color: '#80deea' }} />
                  <input
                    type="text"
                    placeholder="Search wind farm, district or operator…"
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
                  [...Array(6)].map((_, i) => <div key={i} className="wx-state-skeleton wind-skeleton" />)
                ) : filteredStations.length === 0 ? (
                  <div className="wx-empty">
                    <Wind size={32} style={{ color: '#546e7a' }} />
                    <p>No wind parks match &quot;{searchQuery}&quot;</p>
                  </div>
                ) : (
                  filteredStations.map(st => {
                    const spd = st.current?.windSpeed100m ?? 7.0;
                    const spdColor = getWindColor(spd);
                    return (
                      <button
                        key={st.id}
                        className="wx-state-row wind-station-row"
                        onClick={() => {
                          fetchStation(st.id);
                          mapRef.current?.flyTo({ center: [st.lon, st.lat], zoom: 7.8, duration: 1000 });
                        }}
                      >
                        <div className="wind-mini-windmill" style={{ '--wind-color': spdColor } as any}>
                          <div className="mini-blade-rotor"></div>
                          <div className="mini-tower"></div>
                        </div>
                        <div className="wx-state-info">
                          <strong>{st.name}</strong>
                          <small>{st.district}, {st.state} · {st.capacity_MW} MW ({st.turbines} Turbines)</small>
                        </div>
                        <div className="wind-station-badge-metric">
                          <span style={{ color: spdColor, fontWeight: 800 }}>{spd.toFixed(1)} m/s</span>
                          <small>{getWindDirectionCompass(st.current?.windDir ?? 240)}</small>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            // ── Detailed Wind Park Analytics ──
            <div className="wx-detail-panel wind-detail-panel">
              <div className="wx-detail-head wind-detail-head">
                <button
                  className="wx-close-btn wind-close-btn"
                  onClick={() => {
                    setSelectedStation(null);
                    setHistory([]);
                    mapRef.current?.flyTo({ center: [78.9629, 22.5937], zoom: 4.3, duration: 800 });
                  }}
                >
                  <ArrowLeft size={14} /> National Wind Overview
                </button>

                <div className="wind-detail-hero">
                  <div className="wind-hero-turbine" style={{ '--turbine-speed': `${(2.2 + 8 / Math.max(2, selectedStation.current?.windSpeed100m || 6)).toFixed(2)}s` } as any}>
                    <div className="wind-turbine-blade-rotator">
                      <div className="turbine-blade b1"></div>
                      <div className="turbine-blade b2"></div>
                      <div className="turbine-blade b3"></div>
                      <div className="turbine-hub"></div>
                    </div>
                    <div className="turbine-tower"></div>
                  </div>

                  <div className="wind-hero-meta">
                    <h2>{selectedStation.name}</h2>
                    <span className="wind-hero-location">{selectedStation.district}, {selectedStation.state}</span>
                    <div className="wind-hero-stats">
                      <span className="wind-hero-speed" style={{ color: getWindColor(selectedStation.current?.windSpeed100m || 6) }}>
                        {(selectedStation.current?.windSpeed100m || 0).toFixed(1)} <small>m/s @ 100m</small>
                      </span>
                      <span className="wind-hero-cuf">CUF: <b>{selectedStation.current?.capacityFactor}%</b></span>
                    </div>
                  </div>
                </div>

                {/* Tabs */}
                <div className="wx-tabs wind-tabs">
                  <button
                    className={`wx-tab wind-tab ${panel === 'current' ? 'active' : ''}`}
                    onClick={() => setPanel('current')}
                  >
                    <Radio size={13} /> Live Aerodynamics
                  </button>
                  <button
                    className={`wx-tab wind-tab ${panel === 'forecast' ? 'active' : ''}`}
                    onClick={() => setPanel('forecast')}
                  >
                    <Calendar size={13} /> 7-Day Curve
                  </button>
                  <button
                    className={`wx-tab wind-tab ${panel === 'history' ? 'active' : ''}`}
                    onClick={() => {
                      setPanel('history');
                      if (history.length === 0) fetchHistory(selectedStation.id);
                    }}
                  >
                    <BarChart2 size={13} /> 6-Year Records
                  </button>
                </div>
              </div>

              {/* ── TAB 1: Live Wind Aerodynamics ── */}
              {panel === 'current' && selectedStation.current && (
                <div className="wx-current-body wind-current-body">
                  <div className="wx-kpi-grid wind-kpi-grid">
                    <div className="wx-kpi wind-kpi">
                      <Wind size={16} style={{ color: '#007f91' }} />
                      <div className="wx-kpi-info">
                        <span>100m Hub Velocity</span>
                        <b>{selectedStation.current.windSpeed100m.toFixed(1)} m/s ({(selectedStation.current.windSpeed100m * 3.6).toFixed(0)} km/h)</b>
                      </div>
                    </div>
                    <div className="wx-kpi wind-kpi">
                      <Compass size={16} style={{ color: '#69f0ae' }} />
                      <div className="wx-kpi-info">
                        <span>Wind Direction</span>
                        <b>{getWindDirectionCompass(selectedStation.current.windDir)} ({selectedStation.current.windDir}°)</b>
                      </div>
                    </div>
                    <div className="wx-kpi wind-kpi">
                      <Zap size={16} style={{ color: '#946000' }} />
                      <div className="wx-kpi-info">
                        <span>Power Density</span>
                        <b>{selectedStation.current.powerDensity} W/m²</b>
                      </div>
                    </div>
                    <div className="wx-kpi wind-kpi">
                      <Activity size={16} style={{ color: '#ff4081' }} />
                      <div className="wx-kpi-info">
                        <span>Turbine CUF</span>
                        <b>{selectedStation.current.capacityFactor}% Capacity Factor</b>
                      </div>
                    </div>
                    <div className="wx-kpi wind-kpi">
                      <Gauge size={16} style={{ color: '#b388ff' }} />
                      <div className="wx-kpi-info">
                        <span>Peak Wind Gust</span>
                        <b>{selectedStation.current.windGust} m/s</b>
                      </div>
                    </div>
                    <div className="wx-kpi wind-kpi">
                      <ShieldCheck size={16} style={{ color: '#138052' }} />
                      <div className="wx-kpi-info">
                        <span>Daily Energy Output</span>
                        <b>~{selectedStation.current.estimatedDailyMU} MU / day</b>
                      </div>
                    </div>
                  </div>

                  {/* Station Overview & Technical Profile */}
                  <div className="wind-station-tech-box">
                    <span className="wind-tech-title">PROJECT TECHNICAL PROFILE</span>
                    <p className="wind-tech-desc">{selectedStation.description}</p>
                    <div className="wind-tech-specs">
                      <div><span>Total Capacity:</span> <b>{selectedStation.capacity_MW} MW</b></div>
                      <div><span>Turbine Units:</span> <b>{selectedStation.turbines} WTGs</b></div>
                      <div><span>Hub Height:</span> <b>{selectedStation.hubHeight_m} meters</b></div>
                      <div><span>Operator:</span> <b>{selectedStation.operator}</b></div>
                      <div><span>Commissioned:</span> <b>{selectedStation.commissioned}</b></div>
                    </div>
                  </div>

                  {/* 24h Hourly Wind Speed Curve */}
                  <div className="wx-chart-box wind-chart-box">
                    <div className="wx-chart-header">
                      <div>
                        <strong>24-Hour Diurnal Wind Velocity Profile (m/s)</strong>
                        <small>Simulated 10m & 100m hub height wind flow curve</small>
                      </div>
                    </div>
                    <div className="wx-chart-wrap">
                      <ResponsiveContainer width="100%" height={160}>
                        <AreaChart
                          data={(selectedStation.hourly || []).slice(0, 24).map(h => ({
                            time: fmtTime(h.time),
                            hub100m: +(h.speed10m * 1.35).toFixed(1),
                            surface10m: h.speed10m,
                            powerMW: h.powerMW
                          }))}
                          margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
                        >
                          <defs>
                            <linearGradient id="windGrad100" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#007f91" stopOpacity={0.7} />
                              <stop offset="95%" stopColor="#007f91" stopOpacity={0.05} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid vertical={false} stroke="#d5e1e5" strokeDasharray="3 4" />
                          <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} minTickGap={24} />
                          <YAxis tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} unit=" m/s" />
                          <Tooltip
                            contentStyle={{ borderRadius: 8, background: '#ffffff', border: '1px solid #d5e1e5', fontSize: 12, color: '#243e4a' }}
                            formatter={(v: any, n: any) => [`${v} m/s`, n]}
                          />
                          <Area type="monotone" dataKey="hub100m" name="100m Hub Height" stroke="#007f91" strokeWidth={2.5} fill="url(#windGrad100)" />
                          <Area type="monotone" dataKey="surface10m" name="10m Ground" stroke="#2979ff" strokeWidth={1.5} fill="none" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 2: 7-Day Forecast ── */}
              {panel === 'forecast' && (
                <div className="wx-forecast-body wind-forecast-body">
                  <div className="wx-daily-list">
                    {(selectedStation.daily || []).map((d, i) => (
                      <div key={i} className="wx-daily-row wind-daily-row">
                        <div className="wx-daily-date-block">
                          <strong>{i === 0 ? 'Today' : fmtDate(d.date).split(',')[0]}</strong>
                          <small>{fmtDate(d.date).split(',')[1] || ''}</small>
                        </div>
                        <div className="wind-daily-compass">
                          <span style={{ transform: `rotate(${d.dominantDir}deg)` }}>▲</span>
                          <small>{getWindDirectionCompass(d.dominantDir)}</small>
                        </div>
                        <div className="wx-daily-desc-block">
                          <span>Max Sustained: <b>{d.maxSpeed?.toFixed(1)} m/s</b></span>
                          <small style={{ color: '#946000' }}>Gusts up to {d.maxGust?.toFixed(1)} m/s</small>
                        </div>
                        <div className="wx-daily-range-block">
                          <span className="wx-max-temp" style={{ color: getWindColor(d.maxSpeed * 1.35) }}>
                            {(d.maxSpeed * 1.35).toFixed(1)} m/s
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* 7-Day Power Injection Forecast */}
                  <div className="wx-chart-box wind-chart-box" style={{ marginTop: 14 }}>
                    <div className="wx-chart-header">
                      <strong>7-Day Projected Power Generation (MW Peak)</strong>
                    </div>
                    <div className="wx-chart-wrap">
                      <ResponsiveContainer width="100%" height={140}>
                        <LineChart data={(selectedStation.daily || []).map(d => ({
                          date: fmtDate(d.date).slice(0, 6),
                          peakMW: +(selectedStation.capacity_MW * Math.min(1, Math.pow(d.maxSpeed / 10, 2.5))).toFixed(1),
                          gust: d.maxGust
                        }))}>
                          <CartesianGrid vertical={false} stroke="#d5e1e5" strokeDasharray="3 4" />
                          <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} />
                          <YAxis tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} unit=" MW" />
                          <Tooltip contentStyle={{ borderRadius: 8, background: '#ffffff', border: '1px solid #d5e1e5', fontSize: 12, color: '#243e4a' }} formatter={(v: any) => [`${v} MW`]} />
                          <Line type="monotone" dataKey="peakMW" name="Peak Generation" stroke="#138052" strokeWidth={2.5} dot={{ r: 4, fill: '#138052' }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              )}

              {/* ── TAB 3: 6-Year Historical Wind Archive ── */}
              {panel === 'history' && (
                <div className="wx-history-body wind-history-body">
                  <div className="wx-history-head">
                    <span className="wx-eyebrow" style={{ color: '#007f91' }}>HISTORICAL WIND REANALYSIS (2019–2024)</span>
                    <p className="wx-muted" style={{ color: '#526875' }}>
                      Long-term annual wind speed and capacity factors from ECMWF ERA5 wind archive.
                    </p>
                  </div>

                  {historyLoading ? (
                    <div className="wx-history-loading">
                      <div className="wx-spinner wind-spinner" />
                      <span>Fetching 6 years of ERA5 atmospheric wind archives…</span>
                    </div>
                  ) : history.length === 0 ? (
                    <div className="wx-empty">
                      <BarChart2 size={32} style={{ color: '#78909c' }} />
                      <p>Click below to load 6-year climate records for {selectedStation.name}.</p>
                      <button className="button" onClick={() => fetchHistory(selectedStation.id)}>
                        Fetch Wind History
                      </button>
                    </div>
                  ) : (
                    <>
                      {/* Year Cards */}
                      <div className="wx-year-cards-grid">
                        {history.map(y => (
                          <div key={y.year} className="wx-year-card wind-year-card">
                            <span className="wx-year-label" style={{ color: '#007f91' }}>{y.year}</span>
                            <div className="wx-year-stat">
                              <Wind size={13} style={{ color: '#007f91' }} />
                              <span>100m Wind:</span>
                              <strong>{y.hubWind} m/s</strong>
                            </div>
                            <div className="wx-year-stat">
                              <Zap size={13} style={{ color: '#946000' }} />
                              <span>Est. CUF:</span>
                              <strong>{y.estCUF}%</strong>
                            </div>
                            <div className="wx-year-stat">
                              <Gauge size={13} style={{ color: '#ff5252' }} />
                              <span>Max Gust:</span>
                              <strong>{y.maxGust} m/s</strong>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* 6-Year Annual Mean 100m Wind Speed Chart */}
                      <div className="wx-chart-box wind-chart-box">
                        <div className="wx-chart-header">
                          <strong>Annual Mean 100m Hub-Height Wind Speed (m/s)</strong>
                        </div>
                        <div className="wx-chart-wrap">
                          <ResponsiveContainer width="100%" height={130}>
                            <LineChart data={history}>
                              <CartesianGrid vertical={false} stroke="#d5e1e5" strokeDasharray="3 4" />
                              <XAxis dataKey="year" tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} />
                              <YAxis tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} unit=" m/s" domain={['auto', 'auto']} />
                              <Tooltip contentStyle={{ borderRadius: 8, background: '#ffffff', border: '1px solid #d5e1e5', fontSize: 12, color: '#243e4a' }} formatter={(v: any) => [`${v} m/s`, 'Mean Wind']} />
                              <Line type="monotone" dataKey="hubWind" name="100m Wind" stroke="#007f91" strokeWidth={2.5} dot={{ r: 5, fill: '#007f91', stroke: '#fff', strokeWidth: 2 }} />
                            </LineChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      {/* 6-Year Capacity Utilization Factor (CUF %) Bar Chart */}
                      <div className="wx-chart-box wind-chart-box">
                        <div className="wx-chart-header">
                          <strong>Historical Annual Capacity Factor (CUF %)</strong>
                        </div>
                        <div className="wx-chart-wrap">
                          <ResponsiveContainer width="100%" height={120}>
                            <BarChart data={history}>
                              <CartesianGrid vertical={false} stroke="#d5e1e5" />
                              <XAxis dataKey="year" tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} />
                              <YAxis tick={{ fontSize: 10, fill: '#78909c' }} tickLine={false} axisLine={false} unit="%" />
                              <Tooltip contentStyle={{ borderRadius: 8, background: '#ffffff', border: '1px solid #d5e1e5', fontSize: 12, color: '#243e4a' }} formatter={(v: any) => [`${v}%`, 'Capacity Factor']} />
                              <Bar dataKey="estCUF" name="CUF" fill="#138052" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* ── Mapbox Settings Modal ── */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent>
          <DialogTitle>Mapbox Access Token & Engine Settings</DialogTitle>
          <DialogDescription>
            Enter your Mapbox Access Token to enable 3D light vector basemaps and elevation terrain. Shared across all atlas modules.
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
              Saved in browser session and shared with the main dashboard at localhost:5173.
            </p>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 18 }}>
            <button className="button" onClick={() => setShowSettings(false)}>
              Cancel
            </button>
            <button
              className="button"
              onClick={handleSaveToken}
              style={{ background: '#00838f', color: '#fff', borderColor: '#00838f' }}
            >
              <Check size={14} /> Save & Apply
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
