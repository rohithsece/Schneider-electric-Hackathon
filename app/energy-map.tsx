"use client";
import { useEffect, useRef, useState } from 'react';
import { LocateFixed, Building2, ExternalLink, X, MapPin, Zap } from 'lucide-react';
import paths from '@/lib/map-paths.json';
import capacity from '@/lib/capacity.json';
import renewableSites from '@/lib/renewable-sites.json';
import 'maplibre-gl/dist/maplibre-gl.css';
import 'mapbox-gl/dist/mapbox-gl.css';

type Key = 'solar' | 'wind' | 'hydro' | 'biomass';
const colors = { solar: '#dca33b', wind: '#1e847dff', hydro: '#4e83cc', biomass: '#81984b', all: '#258273' };
const typeIcons: Record<string, string> = { solar: '☀️', wind: '💨', hydro: '💧', biomass: '🌿' };

export interface RenewableSite {
  id: string;
  name: string;
  type: string;
  district: string;
  state: string;
  region: string;
  longitude: number;
  latitude: number;
  capacity_MW: number;
  commissioned_year?: number | string;
  operator?: string;
  description?: string;
  source?: string;
}

function create3DMarkerElement(site: RenewableSite, onClick: () => void): HTMLElement {
  const container = document.createElement('div');
  container.className = `map-3d-marker marker-type-${site.type}`;
  container.setAttribute('aria-label', `${site.name}, ${site.district} - ${site.capacity_MW} MW`);

  let svgHtml = '';
  if (site.type === 'wind') {
    svgHtml = `
      <div class="marker-glow-ring ring-wind"></div>
      <div class="marker-base-shadow"></div>
      <div class="marker-3d-graphic">
        <svg width="42" height="46" viewBox="0 0 44 48" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Isometric Ground Base Platform -->
          <path d="M12 43L22 38L32 43L22 47L12 43Z" fill="#184e46"/>
          <path d="M12 43L22 47V48L12 44V43Z" fill="#103630"/>
          <path d="M32 43L22 47V48L32 44V43Z" fill="#0c2622"/>
          
          <!-- Sleek Tapered 3D Tower Mast -->
          <path d="M20.5 14L19.2 43H24.8L23.5 14H20.5Z" fill="url(#wind-mast-${site.id})"/>
          <path d="M22 14L22 43H24.8L23.5 14H22Z" fill="#cbdde8" fill-opacity="0.65"/>
          
          <!-- Nacelle Generator Housing -->
          <rect x="18.5" y="11.5" width="8.5" height="5" rx="2" fill="#edf3f7"/>
          <rect x="25.5" y="12.5" width="2" height="3" rx="0.8" fill="#a4b8c4"/>
          <circle class="beacon-light" cx="22" cy="11" r="1.3" fill="#ff2a4b"/>
          
          <!-- Continuously Rotating 3-Blade Aerodynamic Rotor -->
          <g class="turbine-rotor">
            <circle cx="22" cy="14" r="2.4" fill="#f8fafc" stroke="#94a3b8" stroke-width="0.5"/>
            <!-- Blade 1 (0 deg) -->
            <path d="M21.2 14L21.7 1.8C21.8 0.9 22.2 0.9 22.3 1.8L22.8 14H21.2Z" fill="#ffffff" filter="drop-shadow(0 1px 1px rgba(0,0,0,0.25))"/>
            <path d="M21.5 4.5L22.5 4.5L22.3 1.8C22.2 0.9 21.8 0.9 21.7 1.8L21.5 4.5Z" fill="#ef4444"/>
            
            <!-- Blade 2 (120 deg) -->
            <g transform="rotate(120 22 14)">
              <path d="M21.2 14L21.7 1.8C21.8 0.9 22.2 0.9 22.3 1.8L22.8 14H21.2Z" fill="#ffffff" filter="drop-shadow(0 1px 1px rgba(0,0,0,0.25))"/>
              <path d="M21.5 4.5L22.5 4.5L22.3 1.8C22.2 0.9 21.8 0.9 21.7 1.8L21.5 4.5Z" fill="#ef4444"/>
            </g>
            
            <!-- Blade 3 (240 deg) -->
            <g transform="rotate(240 22 14)">
              <path d="M21.2 14L21.7 1.8C21.8 0.9 22.2 0.9 22.3 1.8L22.8 14H21.2Z" fill="#ffffff" filter="drop-shadow(0 1px 1px rgba(0,0,0,0.25))"/>
              <path d="M21.5 4.5L22.5 4.5L22.3 1.8C22.2 0.9 21.8 0.9 21.7 1.8L21.5 4.5Z" fill="#ef4444"/>
            </g>
            <circle cx="22" cy="14" r="1.1" fill="#1e293b"/>
          </g>
          
          <defs>
            <linearGradient id="wind-mast-${site.id}" x1="19" y1="14" x2="25" y2="14" gradientUnits="userSpaceOnUse">
              <stop stop-color="#ffffff"/>
              <stop offset="0.45" stop-color="#e8f1f7"/>
              <stop offset="1" stop-color="#9eb6c7"/>
            </linearGradient>
          </defs>
        </svg>
      </div>
    `;
  } else if (site.type === 'solar') {
    svgHtml = `
      <div class="marker-glow-ring ring-solar"></div>
      <div class="marker-base-shadow"></div>
      <div class="marker-3d-graphic">
        <svg width="42" height="36" viewBox="0 0 44 38" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Isometric Grass/Ground Base -->
          <path d="M4 27L22 22L40 27L22 32L4 27Z" fill="#2d3748" fill-opacity="0.8"/>
          
          <!-- Row 1: Back Solar Panel Array -->
          <path d="M10 14L24 10L36 13L22 17L10 14Z" fill="url(#pv-grad-1-${site.id})"/>
          <path d="M10 14L22 17V19L10 16V14Z" fill="#092842"/>
          <path d="M36 13L22 17V19L36 15V13Z" fill="#061c2e"/>
          <!-- Cell Grid Lines Row 1 -->
          <path d="M14 13L27 9.5M18 14.5L31 11M22 15.8L35 12.5" stroke="#67e8f9" stroke-width="0.5" opacity="0.65"/>
          <path d="M17 12L14 15M23 11L20 16M29 12L26 17" stroke="#38bdf8" stroke-width="0.5" opacity="0.6"/>
          
          <!-- Row 2: Front Solar Panel Array -->
          <path d="M6 21L20 17L34 20L20 24L6 21Z" fill="url(#pv-grad-2-${site.id})"/>
          <path d="M6 21L20 24V26L6 23V21Z" fill="#092842"/>
          <path d="M34 20L20 24V26L34 22V20Z" fill="#061c2e"/>
          <!-- Cell Grid Lines Row 2 -->
          <path d="M10 20L24 16.5M14 21.5L28 18M18 22.8L32 19.5" stroke="#67e8f9" stroke-width="0.6" opacity="0.8"/>
          <path d="M13 19L10 22M19 18L16 23M25 19L22 24" stroke="#38bdf8" stroke-width="0.6" opacity="0.75"/>
          
          <!-- Inverter / Transformer Control Hub (Yellow/Amber Block) -->
          <path d="M30 22L36 20.5L40 22L34 23.5L30 22Z" fill="#f59e0b"/>
          <path d="M30 22L34 23.5V27L30 25.5V22Z" fill="#d97706"/>
          <path d="M40 22L34 23.5V27L40 25.5V22Z" fill="#b45309"/>
          <circle cx="34" cy="22.5" r="0.9" fill="#10b981"/>
          
          <!-- Glistening Sun Reflection -->
          <circle class="solar-glint-bar" cx="20" cy="19" r="3" fill="#ffffff" fill-opacity="0.8" filter="blur(1px)"/>
          
          <defs>
            <linearGradient id="pv-grad-1-${site.id}" x1="10" y1="10" x2="36" y2="17" gradientUnits="userSpaceOnUse">
              <stop stop-color="#0284c7"/>
              <stop offset="0.6" stop-color="#0369a1"/>
              <stop offset="1" stop-color="#082f49"/>
            </linearGradient>
            <linearGradient id="pv-grad-2-${site.id}" x1="6" y1="17" x2="34" y2="24" gradientUnits="userSpaceOnUse">
              <stop stop-color="#38bdf8"/>
              <stop offset="0.5" stop-color="#0284c7"/>
              <stop offset="1" stop-color="#0c4a6e"/>
            </linearGradient>
          </defs>
        </svg>
      </div>
    `;
  } else if (site.type === 'hydro') {
    svgHtml = `
      <div class="marker-glow-ring ring-hydro"></div>
      <div class="marker-base-shadow"></div>
      <div class="marker-3d-graphic">
        <svg width="42" height="38" viewBox="0 0 44 40" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Upper Water Reservoir Pool -->
          <path class="hydro-ripple" d="M8 15L22 10L36 15L22 18L8 15Z" fill="#0284c7" fill-opacity="0.9"/>
          
          <!-- Concrete Dam Embankment Face -->
          <path d="M9 16L22 13L35 16L32 26L22 24L12 26L9 16Z" fill="url(#dam-grad-${site.id})"/>
          <path d="M9 16L12 26V29L9 19V16Z" fill="#475569"/>
          <path d="M35 16L32 26V29L35 19V16Z" fill="#334155"/>
          <path d="M12 26L22 24L32 26V29L22 27L12 29V26Z" fill="#64748b"/>
          
          <!-- Spillway Water Cascade -->
          <path d="M17 17L22 15L27 17L25 24L22 23L19 24L17 17Z" fill="#38bdf8"/>
          <path d="M19 20L22 18.5L25 20L24 25L22 24.5L20 25L19 20Z" fill="#ffffff" fill-opacity="0.92"/>
          
          <!-- Lower Hydro Powerhouse Station Block -->
          <path d="M14 27L22 25L30 27L22 29L14 27Z" fill="#38bdf8" fill-opacity="0.3"/>
          <path d="M15 28L22 26L29 28L29 33L22 35L15 33V28Z" fill="#1e293b"/>
          <path d="M22 26L29 28V33L22 35V26Z" fill="#0f172a"/>
          
          <!-- Penstock pipes -->
          <line x1="17" y1="21" x2="19" y2="28" stroke="#cbd5e1" stroke-width="1.2"/>
          <line x1="27" y1="21" x2="25" y2="28" stroke="#cbd5e1" stroke-width="1.2"/>
          
          <defs>
            <linearGradient id="dam-grad-${site.id}" x1="9" y1="13" x2="35" y2="26" gradientUnits="userSpaceOnUse">
              <stop stop-color="#cbd5e1"/>
              <stop offset="0.4" stop-color="#94a3b8"/>
              <stop offset="1" stop-color="#64748b"/>
            </linearGradient>
          </defs>
        </svg>
      </div>
    `;
  } else {
    // Biomass Complex (Bio-Digester Dome, Silo, Processing Plant, Exhaust Smokestack)
    svgHtml = `
      <div class="marker-glow-ring ring-biomass"></div>
      <div class="marker-base-shadow"></div>
      <div class="marker-3d-graphic">
        <svg width="42" height="40" viewBox="0 0 44 42" fill="none" xmlns="http://www.w3.org/2000/svg">
          <!-- Ground Shadow Base -->
          <path d="M6 31L22 27L38 31L22 35L6 31Z" fill="#1e293b" fill-opacity="0.75"/>
          
          <!-- Biomass Anaerobic Digester Dome (Ochre / Gold Dome) -->
          <ellipse cx="14" cy="27" rx="8" ry="6" fill="url(#dome-base-${site.id})"/>
          <path d="M6 27C6 22 9.5 18 14 18C18.5 18 22 22 22 27H6Z" fill="url(#dome-top-${site.id})"/>
          <ellipse cx="14" cy="23" rx="4.5" ry="2" fill="#fde047" fill-opacity="0.6"/>
          <circle cx="14" cy="18" r="1.2" fill="#d97706"/>
          
          <!-- Processing Facility Building (Industrial Pink / Magenta Block matching 3D preview) -->
          <path d="M20 25L28 22.5L34 25L26 27.5L20 25Z" fill="#ec4899"/>
          <path d="M20 25L26 27.5V31L20 28.5V25Z" fill="#db2777"/>
          <path d="M34 25L26 27.5V31L34 28.5V25Z" fill="#be185d"/>
          
          <!-- Cylindrical Feedstock Silo -->
          <path d="M29 19C29 17.5 31 16.5 33 16.5C35 16.5 37 17.5 37 19V26C37 27.5 35 28.5 33 28.5C31 28.5 29 27.5 29 26V19Z" fill="url(#silo-grad-${site.id})"/>
          <ellipse cx="33" cy="19" rx="4" ry="1.8" fill="#e2e8f0"/>
          
          <!-- Industrial Clean Exhaust Chimney & Rising Steam Plumes -->
          <rect x="23" y="10" width="3.5" height="15" rx="0.5" fill="url(#chimney-grad-${site.id})"/>
          <rect x="22.5" y="10" width="4.5" height="2" fill="#ef4444"/>
          <circle class="biomass-steam" cx="24.8" cy="6.5" r="2.6" fill="#ffffff" fill-opacity="0.75"/>
          <circle class="biomass-steam" cx="25.2" cy="3.5" r="3.2" fill="#ffffff" fill-opacity="0.5" style="animation-delay: 0.6s;"/>
          
          <defs>
            <linearGradient id="dome-base-${site.id}" x1="6" y1="22" x2="22" y2="29" gradientUnits="userSpaceOnUse">
              <stop stop-color="#f59e0b"/>
              <stop offset="1" stop-color="#b45309"/>
            </linearGradient>
            <linearGradient id="dome-top-${site.id}" x1="6" y1="18" x2="22" y2="27" gradientUnits="userSpaceOnUse">
              <stop stop-color="#fbbf24"/>
              <stop offset="0.6" stop-color="#d97706"/>
              <stop offset="1" stop-color="#92400e"/>
            </linearGradient>
            <linearGradient id="silo-grad-${site.id}" x1="29" y1="17" x2="37" y2="28" gradientUnits="userSpaceOnUse">
              <stop stop-color="#f1f5f9"/>
              <stop offset="0.5" stop-color="#cbd5e1"/>
              <stop offset="1" stop-color="#94a3b8"/>
            </linearGradient>
            <linearGradient id="chimney-grad-${site.id}" x1="23" y1="10" x2="26.5" y2="25" gradientUnits="userSpaceOnUse">
              <stop stop-color="#f8fafc"/>
              <stop offset="0.5" stop-color="#94a3b8"/>
              <stop offset="1" stop-color="#475569"/>
            </linearGradient>
          </defs>
        </svg>
      </div>
    `;
  }

  container.innerHTML = `
    ${svgHtml}
    <div class="marker-label-pill">
      <span class="marker-dot dot-${site.type}"></span>
      <span class="marker-dist-name">${site.district}</span>
      <span class="marker-cap-val">${site.capacity_MW >= 1000 ? (site.capacity_MW / 1000).toFixed(1) + ' GW' : site.capacity_MW + ' MW'}</span>
    </div>
  `;

  container.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });

  return container;
}

export default function EnergyMap({
  selected,
  layer,
  onSelect,
  token,
  showRenewables = false,
  setShowRenewables,
}: {
  selected: string;
  layer: Key | 'all';
  onSelect: (s: string) => void;
  token: string;
  showRenewables?: boolean;
  setShowRenewables?: (v: boolean) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const engineRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const select = useRef(onSelect);
  select.current = onSelect;
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [tilt, setTilt] = useState(false);
  const [activeSite, setActiveSite] = useState<RenewableSite | null>(null);

  const value = (name: string) => {
    const r = capacity.states.find(x => x.name === name);
    return r ? (layer === 'all' ? r.solar + r.wind + r.hydro + r.biomass : r[layer]) : 0;
  };
  const max = Math.max(...paths.map(p => value(p.name)));

  // Filtered sites based on current active layer and state selection
  const visibleSites = renewableSites.filter(s => {
    const matchesLayer = layer === 'all' || s.type === layer;
    const matchesState = selected === 'India' || s.state === selected;
    return matchesLayer && matchesState;
  });

  useEffect(() => {
    let cancelled = false, m: any;
    setReady(false);
    setError('');

    async function init() {
      try {
        const mod = token ? await import('mapbox-gl') : await import('maplibre-gl');
        const engine = (mod as any).default || mod;
        engineRef.current = engine;
        if (cancelled || !container.current) return;
        if (token) (engine as any).accessToken = token;

        m = new (engine.Map as any)({
          container: container.current,
          style: token ? 'mapbox://styles/mapbox/standard' : 'https://tiles.openfreemap.org/styles/positron',
          center: [81.5, 22.5],
          zoom: 4.1,
          minZoom: 3,
          maxZoom: 19,
          maxBounds: [[65, 5], [100, 38]],
          renderWorldCopies: false,
          ...(token ? { config: { basemap: { lightPreset: 'day', show3dObjects: true } } } : {})
        });
        map.current = m;
        m.addControl(new engine.NavigationControl(), 'top-right');

        m.on('error', (e: any) => {
          if (e.error?.status === 401 || e.error?.status === 403) {
            setError('Mapbox could not load. Check the token and its allowed website addresses.');
          }
        });

        m.on('load', () => {
          if (cancelled) return;

          // India State Boundaries & Capacity Fill
          m.addSource('india', { type: 'geojson', data: '/data/india-states.geojson' });
          m.addSource('outside', { type: 'geojson', data: '/data/india-mask.geojson' });

          m.addLayer({
            id: 'outside-mask',
            type: 'fill',
            source: 'outside',
            paint: { 'fill-color': '#e6edf0', 'fill-opacity': 0.95 }
          });

          m.addLayer({
            id: 'energy-fill',
            type: 'fill',
            source: 'india',
            paint: {
              'fill-color': '#258273',
              'fill-opacity': ['interpolate', ['linear'], ['zoom'], 3, 0.55, 7, 0.25, 11, 0.05]
            }
          });

          m.addLayer({
            id: 'state-lines',
            type: 'line',
            source: 'india',
            maxzoom: 10,
            paint: { 'line-color': 'white', 'line-width': 1.2 }
          });

          m.addLayer({
            id: 'selection',
            type: 'line',
            source: 'india',
            filter: ['==', ['get', 'name'], ''],
            paint: { 'line-color': '#0f4841', 'line-width': 2.8 }
          });

          // 3D Buildings in MapLibre when zoomed in
          if (!token) {
            const st = m.getStyle();
            const source = st.sources?.openmaptiles ? 'openmaptiles' : Object.keys(st.sources || {}).find(k => st.sources[k].type === 'vector');
            if (source) {
              m.addLayer({
                id: 'buildings-3d',
                type: 'fill-extrusion',
                source,
                'source-layer': 'building',
                minzoom: 14,
                paint: {
                  'fill-extrusion-color': '#d9ddd9',
                  'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 3],
                  'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
                  'fill-extrusion-opacity': 0.9
                }
              });
            }
          }

          // State click
          m.on('click', 'energy-fill', (e: any) => {
            if (m.getZoom() < 10 && e.features?.[0]?.properties?.name) {
              select.current(e.features[0].properties.name);
            }
          });
          m.on('mouseenter', 'energy-fill', () => { if (m.getZoom() < 10) m.getCanvas().style.cursor = 'pointer'; });
          m.on('mouseleave', 'energy-fill', () => (m.getCanvas().style.cursor = ''));

          setReady(true);
        });
      } catch {
        setError('Detailed map unavailable. Select a state on the outline map.');
      }
    }

    init();
    const timer = setTimeout(() => {
      if (!m?.loaded()) setError('Map tiles are taking longer to load. The state outline remains available.');
    }, 18000);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      markersRef.current.forEach(mk => mk.remove());
      markersRef.current = [];
      m?.remove();
      map.current = null;
    };
  }, [token]);

  // Update 3D Animated Markers on the Map whenever ready, layer, showRenewables, or selected state changes
  useEffect(() => {
    if (!ready || !map.current || !engineRef.current) return;
    const m = map.current;
    const engine = engineRef.current;

    // Clear existing 3D markers
    markersRef.current.forEach(mk => mk.remove());
    markersRef.current = [];

    // Only render markers if renewable sources are enabled
    if (!showRenewables) return;

    // Render 3D animated markers for all filtered renewable sites in their exact districts
    visibleSites.forEach(site => {
      const el = create3DMarkerElement(site, () => {
        setActiveSite(site);
        m.flyTo({
          center: [site.longitude, site.latitude],
          zoom: Math.max(m.getZoom(), 9.2),
          pitch: 50,
          duration: 1200
        });
        setTilt(true);
      });

      const marker = new (engine.Marker)({
        element: el,
        anchor: 'bottom'
      })
        .setLngLat([site.longitude, site.latitude])
        .addTo(m);

      markersRef.current.push(marker);
    });
  }, [ready, layer, selected, showRenewables]);

  // Update State Coloring & Selection
  useEffect(() => {
    const m = map.current;
    if (!ready || !m?.getLayer('energy-fill')) return;
    if (!showRenewables) {
      m.setPaintProperty('energy-fill', 'fill-color', '#dbe4e6');
      m.setFilter('selection', ['==', ['get', 'name'], selected]);
      return;
    }
    const exp: any[] = ['match', ['get', 'name']];
    paths.forEach(p => exp.push(p.name, Math.max(0.07, value(p.name) / max)));
    exp.push(0.07);
    m.setPaintProperty('energy-fill', 'fill-color', ['interpolate', ['linear'], exp, 0, '#f0f5f3', 1, colors[layer]]);
    m.setFilter('selection', ['==', ['get', 'name'], selected]);
  }, [ready, selected, layer, showRenewables]);

  // Fly to State Selection
  useEffect(() => {
    if (!ready) return;
    const m = map.current;
    const p = paths.find(x => x.name === selected);
    if (p) {
      m.flyTo({ center: p.center, zoom: 6, pitch: tilt ? 50 : 0, duration: 1000 });
    } else {
      m.fitBounds([[67.5, 6.5], [97.8, 36.5]], { padding: 45, pitch: tilt ? 40 : 0, duration: 1000 });
    }
  }, [selected, ready]);

  return (
    <div className="map-shell">
      <svg className="outline-map" viewBox="0 0 720 780" aria-label="India state map">
        {paths.map(p => (
          <path
            key={p.name}
            d={p.path}
            fill={selected === p.name ? '#17685d' : colors[layer]}
            fillOpacity={0.2 + (0.6 * value(p.name)) / max}
            stroke="white"
            strokeWidth="1.2"
            fillRule="evenodd"
            role="button"
            tabIndex={ready ? -1 : 0}
            aria-label={`Select ${p.name}`}
            onClick={() => onSelect(p.name)}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(p.name);
              }
            }}
          >
            <title>{`${p.name}: ${value(p.name).toLocaleString('en-IN')} MW`}</title>
          </path>
        ))}
      </svg>
      <div ref={container} className={'map-canvas ' + (ready ? 'ready' : '')} />
      {error && !ready && <p className="map-error" role="status">{error}</p>}

      {/* 3D Map Actions */}
      <div className="map-actions">
        <button
          aria-label="Return to India"
          onClick={() => {
            onSelect('India');
            setActiveSite(null);
            map.current?.fitBounds([[67.5, 6.5], [97.8, 36.5]], { padding: 45, pitch: 0 });
            setTilt(false);
          }}
        >
          <LocateFixed size={18} />
        </button>
        <button
          disabled={!ready}
          aria-pressed={tilt}
          title="Toggle 3D Perspective"
          onClick={() => {
            map.current?.easeTo({ pitch: tilt ? 0 : 55 });
            setTilt(!tilt);
          }}
        >
          3D
        </button>
      </div>

      {/* 3D City Preview: Chennai */}
      <button
        className="city-preview"
        disabled={!ready}
        onClick={() => {
          map.current?.flyTo({ center: [80.2707, 13.0827], zoom: 14.8, pitch: 60, bearing: -20, duration: 1800 });
          setTilt(true);
        }}
      >
        <Building2 size={15} style={{ color: '#279b94' }} /> Chennai 3D View
      </button>

      {/* Interactive Renewable Site Card / Detail Overlay */}
      {showRenewables && activeSite && (
        <div className="site-popup-card">
          <div className="site-card-header">
            <div className="site-tag-group">
              <span className={`site-badge badge-${activeSite.type}`}>
                {typeIcons[activeSite.type] || '⚡'} {activeSite.type.toUpperCase()}
              </span>
              <span className="site-region-badge">{activeSite.region} Region</span>
            </div>
            <button className="site-close-btn" onClick={() => setActiveSite(null)} aria-label="Close details">
              <X size={16} />
            </button>
          </div>
          <h3>{activeSite.name}</h3>
          <div className="site-location-text">
            <MapPin size={14} /> {activeSite.district} District, {activeSite.state}
          </div>
          <div className="site-stat-box">
            <div>
              <span>Installed Capacity</span>
              <strong>{activeSite.capacity_MW.toLocaleString('en-IN')} MW</strong>
              {activeSite.capacity_MW >= 1000 && <small className="gw-label">({(activeSite.capacity_MW / 1000).toFixed(2)} GW)</small>}
            </div>
            {activeSite.commissioned_year && (
              <div>
                <span>Commissioned</span>
                <strong>{activeSite.commissioned_year}</strong>
              </div>
            )}
          </div>
          {activeSite.operator && (
            <div className="site-meta-row">
              <strong>Operator / Developer:</strong> {activeSite.operator}
            </div>
          )}
          {activeSite.description && <p className="site-desc">{activeSite.description}</p>}
          {activeSite.source && (
            <div className="site-source-row">
              🏛️ <strong>Gov Source:</strong> {activeSite.source}
            </div>
          )}
        </div>
      )}

      <div className="map-provider">{token ? 'Mapbox Standard 3D' : 'OpenFreeMap'} · 3D Renewable Sites & MNRE Data</div>
    </div>
  );
}
