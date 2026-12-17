"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import {
  Cloud, Layers3, ArrowLeft, RefreshCw, Settings2, Info, X,
  Play, Pause, ChevronLeft, ChevronRight, Satellite, Eye,
  Check, Clock, Radio
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import "maplibre-gl/dist/maplibre-gl.css";
import "mapbox-gl/dist/mapbox-gl.css";

const EUMETSAT_WMS = "https://view.eumetsat.int/geoserver/ows";

const LAYER_DEFS = [
  {
    id: "clm",
    layer: "msg_iodc:clm",
    style: "msg_clm",
    label: "Cloud Mask (EUMETSAT)",
    description: "Binary cloud vs clear-sky classification from Meteosat-9 IODC @ 45.5°E",
    color: "#2563a8",
    icon: "🌥️",
    type: "eumetsat",
  },
  {
    id: "cth",
    layer: "msg_iodc:cth",
    style: "msg_cth",
    label: "Cloud Top Height",
    description: "Height of cloud tops in km — bright high clouds from Meteosat-9 IODC",
    color: "#b42335",
    icon: "☁️",
    type: "eumetsat",
  },
  {
    id: "nasa_truecolor",
    layer: "MODIS_Terra_CorrectedReflectance_TrueColor",
    style: "default",
    label: "NASA TrueColor Satellite",
    description: "Global optical satellite imagery showing real-time visible cloud formations",
    color: "#087f5b",
    icon: "🛰️",
    type: "nasa",
  },
] as const;

type LayerId = (typeof LAYER_DEFS)[number]["id"];

function latestSlot(): Date {
  const d = new Date();
  d.setMinutes(Math.floor((d.getMinutes() - 45) / 15) * 15, 0, 0);
  return d;
}

function safeDate(d: any): Date {
  if (d instanceof Date && !isNaN(d.getTime())) return d;
  const p = new Date(d);
  return isNaN(p.getTime()) ? new Date() : p;
}

function stepSlot(base: any, delta: number): Date {
  const b = safeDate(base);
  return new Date(b.getTime() + delta * 15 * 60 * 1000);
}

function fmtISO(d: any): string {
  return safeDate(d).toISOString().replace(/\.\d{3}Z$/, ".000Z");
}

function fmtDateYYYYMMDD(d: any): string {
  return safeDate(d).toISOString().slice(0, 10);
}

function fmtLocal(d: any): string {
  return (
    safeDate(d).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }) + " IST"
  );
}

function buildTileUrl(def: (typeof LAYER_DEFS)[number], time: Date): string {
  if (def.type === "nasa") {
    const dateStr = fmtDateYYYYMMDD(time);
    return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${def.layer}/default/${dateStr}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
  }
  // XYZ tile template — z/x/y are injected by MapLibre/Mapbox at render time
  const p = new URLSearchParams({ layer: def.layer, style: def.style, time: fmtISO(time) });
  return `/api/satellite-tile?${p.toString()}&z={z}&x={x}&y={y}`;
}


export default function CloudsPage() {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);

  const [token, setToken] = useState(process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "");
  const [draftToken, setDraftToken] = useState(process.env.NEXT_PUBLIC_MAPBOX_TOKEN || "");
  const [mapEngineType, setMapEngineType] = useState<"mapbox" | "maplibre">("maplibre");
  const [mapReady, setMapReady] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showInfo, setShowInfo] = useState(false);

  const [activeLayer, setActiveLayer] = useState<LayerId>("clm");
  const [opacity, setOpacity] = useState(0.85);
  const [timeSlot, setTimeSlot] = useState<Date>(() => latestSlot());
  const [playing, setPlaying] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);

  useEffect(() => {
    try {
      const t = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || sessionStorage.getItem("atlas-mapbox") || "";
      setToken(t);
      setDraftToken(t);
    } catch {}
  }, []);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    let destroyed = false;
    (async () => {
      const useMapbox = Boolean(token && token.trim().length > 10);
      setMapEngineType(useMapbox ? "mapbox" : "maplibre");
      const mod = useMapbox ? await import("mapbox-gl") : await import("maplibre-gl");
      const engine = (mod as any).default || mod;
      if (destroyed) return;
      if (useMapbox) (engine as any).accessToken = token.trim();
      const map = new (engine.Map as any)({
        container: mapContainerRef.current!,
        style: useMapbox
          ? "mapbox://styles/mapbox/light-v11"
          : "https://tiles.openfreemap.org/styles/positron",
        center: [80, 22],
        zoom: 4.2,
        minZoom: 2,
        maxZoom: 12,
        attributionControl: false,
      });
      mapRef.current = map;
      map.on("load", () => {
        if (destroyed) return;
        setMapReady(true);
        setLastRefreshed(new Date());
      });
    })();
    return () => {
      destroyed = true;
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; setMapReady(false); }
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const syncLayer = useCallback(
    (layerId: LayerId, time: Date, opa: number) => {
      const map = mapRef.current;
      if (!map || !mapReady) return;
      const def = LAYER_DEFS.find((l) => l.id === layerId)!;
      const url = buildTileUrl(def, time);
      const SID = "eumetsat-cloud";
      const LID = "eumetsat-cloud-layer";
      if (map.getLayer(LID)) map.removeLayer(LID);
      if (map.getSource(SID)) map.removeSource(SID);
      map.addSource(SID, {
        type: "raster",
        tiles: [url],
        tileSize: 256,
        attribution: "© EUMETSAT / Meteosat-9 IODC",
      });
      map.addLayer({
        id: LID,
        type: "raster",
        source: SID,
        paint: { "raster-opacity": opa, "raster-fade-duration": 400 },
      });
      setLastRefreshed(new Date());
    },
    [mapReady]
  );

  useEffect(() => {
    if (mapReady) syncLayer(activeLayer, timeSlot, opacity);
  }, [mapReady, activeLayer, timeSlot, opacity, syncLayer]);

  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      setTimeSlot((prev) => {
        const next = stepSlot(prev, 1);
        const now = latestSlot();
        if (next >= now) { setPlaying(false); return now; }
        return next;
      });
    }, 1200);
    return () => clearInterval(id);
  }, [playing]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => {
      const t = latestSlot();
      setTimeSlot(t);
      syncLayer(activeLayer, t, opacity);
    }, 15 * 60 * 1000);
    return () => clearInterval(id);
  }, [autoRefresh, activeLayer, opacity, syncLayer]);

  const now = latestSlot();
  const earliest = stepSlot(now, -8);
  const isLatest = timeSlot.getTime() >= now.getTime();

  function stepTime(delta: number) {
    setTimeSlot((prev) => {
      const next = stepSlot(prev, delta);
      if (next > now) return now;
      if (next < earliest) return earliest;
      return next;
    });
  }

  function saveToken() {
    if (!/^pk\.[A-Za-z0-9._-]+$/.test(draftToken.trim())) return;
    sessionStorage.setItem("atlas-mapbox", draftToken.trim());
    setToken(draftToken.trim());
    setShowSettings(false);
  }

  const activeDef = LAYER_DEFS.find((l) => l.id === activeLayer)!;

  return (
    <div className="cl-page">
      <header className="cl-header">
        <div className="cl-brand">
          <a className="cl-back" href="/" title="Back to Atlas">
            <ArrowLeft size={15} />
          </a>
          <span className="cl-logo"><Satellite size={18} /></span>
          <div>
            <strong>Cloud Satellite Viewer</strong>
            <small>INDIA · EUMETSAT IODC · Meteosat-9 @ 45.5°E</small>
          </div>
        </div>

        <div className="cl-status">
          {isLatest && (
            <span className="cl-live">
              <span className="cl-dot" />LIVE
            </span>
          )}
          <span className="cl-ts">{fmtLocal(timeSlot)}</span>
          {lastRefreshed && (
            <span className="cl-ref">
              <Radio size={11} /> {fmtLocal(lastRefreshed)}
            </span>
          )}
        </div>

        <div className="cl-actions">
          <button
            className={`cl-btn ${autoRefresh ? "active" : ""}`}
            onClick={() => setAutoRefresh((v) => !v)}
            title="Auto-refresh every 15 min"
          >
            <RefreshCw size={14} className={autoRefresh ? "spin-s" : ""} />
            <span>Auto</span>
          </button>
          <button className="cl-btn" onClick={() => setShowInfo(true)}>
            <Info size={14} />
          </button>
          <a className="cl-btn" href="/weather">
            <Cloud size={14} />
            <span>Weather Forecasting</span>
          </a>
        </div>
      </header>

      <div className="cl-workspace">
        <div ref={mapContainerRef} className="cl-map" />

        <aside className="cl-panel">
          <p className="cl-panel-title"><Layers3 size={12} /> Layers</p>
          {LAYER_DEFS.map((def) => (
            <button
              key={def.id}
              className={`cl-layer ${activeLayer === def.id ? "on" : ""}`}
              onClick={() => setActiveLayer(def.id)}
              title={def.description}
            >
              <span className="cl-licon">{def.icon}</span>
              <span>{def.label}</span>
              {activeLayer === def.id && <Check size={11} className="cl-chk" />}
            </button>
          ))}

          <hr className="cl-hr" />

          <p className="cl-panel-title"><Eye size={12} /> Opacity</p>
          <div className="cl-opa-row">
            <input
              type="range"
              min={0.1} max={1} step={0.05}
              value={opacity}
              onChange={(e) => setOpacity(parseFloat(e.target.value))}
              className="cl-slider"
            />
            <span className="cl-opa-val">{Math.round(opacity * 100)}%</span>
          </div>

          <hr className="cl-hr" />

          <p className="cl-leg-title" style={{ color: activeDef.color }}>● {activeDef.label}</p>
          <p className="cl-desc">{activeDef.description}</p>
          <a className="cl-src" href="https://view.eumetsat.int" target="_blank" rel="noreferrer">
            EUMETView ↗
          </a>
        </aside>

        <div className="cl-timeline">
          <button className="cl-tbtn" onClick={() => { setPlaying(false); stepTime(-8); }} title="−2h">
            <ChevronLeft size={14} /><ChevronLeft size={14} style={{ marginLeft: -8 }} />
          </button>
          <button className="cl-tbtn" onClick={() => stepTime(-1)} title="−15m">
            <ChevronLeft size={16} />
          </button>
          <button
            className={`cl-play ${playing ? "is-playing" : ""}`}
            onClick={() => {
              if (isLatest && !playing) setTimeSlot(stepSlot(now, -8));
              setPlaying((v) => !v);
            }}
          >
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button className="cl-tbtn" onClick={() => stepTime(1)} title="+15m" disabled={isLatest}>
            <ChevronRight size={16} />
          </button>
          <span className="cl-tdisplay">
            <Clock size={12} /> {fmtLocal(timeSlot)}
          </span>
          <button
            className={`cl-now ${isLatest ? "at-now" : ""}`}
            onClick={() => setTimeSlot(latestSlot())}
          >
            {isLatest ? "✓ Now" : "↻ Now"}
          </button>
          <div className="cl-track">
            {Array.from({ length: 9 }, (_, i) => {
              const s = stepSlot(now, i - 8);
              const active = Math.abs(s.getTime() - timeSlot.getTime()) < 60000;
              return (
                <button
                  key={i}
                  className={`cl-tick ${active ? "on" : ""}`}
                  onClick={() => { setPlaying(false); setTimeSlot(s); }}
                  title={fmtLocal(s)}
                />
              );
            })}
          </div>
        </div>

        <div className="cl-attr">
          © EUMETSAT / Meteosat-9 IODC · 15-min imagery ·{" "}
          {mapEngineType === "mapbox" ? "© Mapbox · © OSM" : "© OpenFreeMap · © OSM"}
        </div>
      </div>

      <Dialog open={showInfo} onOpenChange={setShowInfo}>
        <DialogContent>
          <DialogTitle>About the Cloud Satellite Viewer</DialogTitle>
          <DialogDescription>Real-time satellite imagery over India</DialogDescription>
          <div className="dlg-body">
            <h4>Data source</h4>
            <p>
              Imagery comes from <strong>EUMETSAT EUMETView WMS</strong>, using
              the <strong>Meteosat-9</strong> satellite at 45.5° E (Indian Ocean Data
              Coverage — IODC). This satellite has excellent coverage of the Indian
              subcontinent. Data updates every <strong>15 minutes</strong>.
            </p>
            <h4>Available layers</h4>
            <ul>
              {LAYER_DEFS.map((d) => (
                <li key={d.id}><strong>{d.label}</strong>: {d.description}</li>
              ))}
            </ul>
            <h4>Controls</h4>
            <p>
              Use the timeline at the bottom to step through the past 2 hours of imagery (9 frames × 15 min).
              Press ▶ to animate. "Auto" mode refreshes to the latest frame every 15 minutes.
            </p>
            <a href="https://www.eumetsat.int/iodc" target="_blank" rel="noreferrer">
              Learn about IODC ↗
            </a>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent>
          <DialogTitle>Map Engine & Mapbox Key</DialogTitle>
          <DialogDescription>
            Enter a Mapbox public token for the light premium basemap. Leave blank for OpenFreeMap.
          </DialogDescription>
          <div className="dlg-body">
            <label className="input-label" htmlFor="cl-map-token">Mapbox Public Token (pk.…)</label>
            <input
              id="cl-map-token"
              className="token-input"
              value={draftToken}
              onChange={(e) => setDraftToken(e.target.value)}
              placeholder="pk.eyJ1IjoiLi4uIg..."
              autoComplete="off"
              spellCheck={false}
            />
            <p className="muted">Only public tokens starting with pk. Shared across all Atlas modules.</p>
            <div className="dlg-actions">
              <button
                className="button"
                onClick={() => {
                  setDraftToken("");
                  try { sessionStorage.removeItem("atlas-mapbox"); } catch {}
                  setToken("");
                  setShowSettings(false);
                }}
              >Use OpenFreeMap</button>
              <button className="button primary-button" onClick={saveToken}>Use Mapbox</button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
        .cl-logo,.cl-play,.primary-button{color:white}
        .cl-page{display:flex;flex-direction:column;height:100dvh;background:#ffffff;color:#34526f;font-family:'Inter',system-ui,sans-serif;overflow:hidden;}
        .cl-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 18px;height:54px;background:rgba(255,255,255,.96);border-bottom:1px solid #d5e1e5;z-index:20;flex-shrink:0;backdrop-filter:blur(12px);}
        .cl-brand{display:flex;align-items:center;gap:9px;flex-shrink:0;}
        .cl-back{display:flex;align-items:center;justify-content:center;width:28px;height:28px;border-radius:7px;background:#f1f6f7;color:#526875;text-decoration:none;transition:.15s;}
        .cl-back:hover{background:#f1f6f7;color:#34526f;}
        .cl-logo{display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9px;background:linear-gradient(135deg,#0d47a1,#1565c0 60%,#42a5f5);color:#fff;flex-shrink:0;}
        .cl-brand strong{display:block;font-size:13px;font-weight:700;color:#34526f;}
        .cl-brand small{display:block;font-size:10px;color:#526875;letter-spacing:.07em;text-transform:uppercase;}
        .cl-status{display:flex;align-items:center;gap:10px;flex:1;justify-content:center;min-width:0;}
        .cl-live{display:flex;align-items:center;gap:5px;background:rgba(255,255,255,.96);border:1px solid rgba(0,200,100,.25);border-radius:20px;padding:2px 9px;font-size:10px;font-weight:700;color:#0c9752;letter-spacing:.1em;flex-shrink:0;}
        .cl-dot{width:6px;height:6px;border-radius:50%;background:#00c864;animation:pd 1.4s ease-in-out infinite;}
        @keyframes pd{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.65)}}
        .cl-ts{font-size:12px;font-weight:600;color:#526875;font-variant-numeric:tabular-nums;}
        .cl-ref{display:flex;align-items:center;gap:3px;font-size:10px;color:#526875;}
        .cl-actions{display:flex;align-items:center;gap:5px;flex-shrink:0;}
        .cl-btn{display:flex;align-items:center;gap:5px;background:#f1f6f7;border:1px solid #d5e1e5;border-radius:7px;padding:5px 9px;font-size:11px;color:#526875;cursor:pointer;text-decoration:none;transition:.15s;font-family:inherit;}
        .cl-btn:hover{background:#f1f6f7;color:#34526f;}
        .cl-btn.active{background:rgba(66,165,245,.1);border-color:rgba(66,165,245,.3);color:#0c5997;}
        @keyframes ss{from{transform:rotate(0)}to{transform:rotate(360deg)}}
        .spin-s{animation:ss 4s linear infinite;}
        .cl-workspace{position:relative;flex:1;overflow:hidden;}
        .cl-map{position:absolute;inset:0;}
        .cl-panel{position:absolute;top:14px;left:14px;z-index:10;width:192px;background:rgba(255,255,255,.96);backdrop-filter:blur(14px);border:1px solid #d5e1e5;border-radius:13px;padding:13px;display:flex;flex-direction:column;gap:5px;}
        .cl-panel-title{display:flex;align-items:center;gap:5px;font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.1em;color:#526875;margin-bottom:1px;}
        .cl-layer{display:flex;align-items:center;gap:7px;background:#f1f6f7;border:1px solid #d5e1e5;border-radius:7px;padding:7px 9px;cursor:pointer;color:#526875;font-size:12px;font-family:inherit;transition:.15s;text-align:left;}
        .cl-layer:hover{background:#f1f6f7;color:#36596d;}
        .cl-layer.on{background:rgba(66,165,245,.09);border-color:rgba(66,165,245,.3);color:#0c5697;}
        .cl-licon{font-size:15px;}
        .cl-chk{color:#0c5997;margin-left:auto;}
        .cl-hr{height:1px;background:#f1f6f7;border:none;margin:3px 0;}
        .cl-opa-row{display:flex;align-items:center;gap:7px;}
        .cl-slider{flex:1;height:3px;border-radius:2px;cursor:pointer;accent-color:#0c5997;}
        .cl-opa-val{font-size:10px;color:#526875;width:30px;text-align:right;font-variant-numeric:tabular-nums;}
        .cl-leg-title{font-size:11px;font-weight:600;color:#526875;}
        .cl-desc{font-size:10px;color:#526875;line-height:1.5;margin:0;}
        .cl-src{font-size:10px;color:#0c5997;text-decoration:none;margin-top:2px;}
        .cl-src:hover{text-decoration:underline;}
        .cl-timeline{position:absolute;bottom:34px;left:50%;transform:translateX(-50%);z-index:10;display:flex;align-items:center;gap:7px;background:rgba(255,255,255,.96);backdrop-filter:blur(16px);border:1px solid #d5e1e5;border-radius:36px;padding:7px 15px;white-space:nowrap;}
        .cl-tbtn{display:flex;align-items:center;background:#f1f6f7;border:1px solid #d5e1e5;border-radius:7px;padding:5px 7px;color:#526875;cursor:pointer;transition:.15s;font-family:inherit;}
        .cl-tbtn:hover:not(:disabled){background:#f1f6f7;color:#34526f;}
        .cl-tbtn:disabled{opacity:.3;cursor:not-allowed;}
        .cl-play{display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,#1565c0,#42a5f5);border:none;color:#fff;cursor:pointer;transition:.2s;box-shadow:0 0 14px rgba(66,165,245,.4);font-family:inherit;}
        .cl-play:hover{transform:scale(1.07);box-shadow:0 0 20px rgba(66,165,245,.6);}
        .cl-play.is-playing{background:linear-gradient(135deg,#c62828,#ef5350);box-shadow:0 0 14px rgba(239,83,80,.4);}
        .cl-tdisplay{display:flex;align-items:center;gap:4px;font-size:11px;color:#526875;font-variant-numeric:tabular-nums;padding:0 5px;}
        .cl-now{font-size:10px;font-weight:600;padding:4px 10px;border-radius:16px;cursor:pointer;transition:.15s;background:#f1f6f7;border:1px solid #d5e1e5;color:#526875;font-family:inherit;}
        .cl-now:hover{background:rgba(66,165,245,.1);color:#0c5997;border-color:rgba(66,165,245,.3);}
        .cl-now.at-now{background:rgba(255,255,255,.96);color:#0c9752;border-color:rgba(0,200,100,.3);}
        .cl-track{display:flex;align-items:center;gap:3px;padding:0 3px;}
        .cl-tick{width:7px;height:7px;border-radius:50%;background:#f1f6f7;border:none;cursor:pointer;transition:.15s;padding:0;}
        .cl-tick:hover{background:rgba(66,165,245,.5);transform:scale(1.4);}
        .cl-tick.on{background:#42a5f5;transform:scale(1.3);box-shadow:0 0 7px rgba(66,165,245,.7);}
        .cl-attr{position:absolute;bottom:5px;right:8px;z-index:10;font-size:9px;color:#526875;pointer-events:none;}
        .dlg-body{display:flex;flex-direction:column;gap:9px;margin-top:6px;}
        .dlg-body h4{font-size:13px;font-weight:700;margin:6px 0 2px;}
        .dlg-body p,.dlg-body li{font-size:12px;color:#526875;line-height:1.6;}
        .dlg-body ul{padding-left:16px;display:flex;flex-direction:column;gap:3px;}
        .dlg-body a{color:#0c5997;font-size:12px;}
        .dlg-actions{display:flex;gap:7px;justify-content:flex-end;margin-top:4px;}
        .input-label{font-size:12px;font-weight:600;color:#526875;}
        .token-input{width:100%;padding:8px 11px;border-radius:7px;background:#f1f6f7;border:1px solid #d5e1e5;color:#34526f;font-size:12px;font-family:monospace;outline:none;transition:.15s;box-sizing:border-box;}
        .token-input:focus{border-color:rgba(66,165,245,.5);}
        .muted{font-size:11px;color:#526875;line-height:1.5;}
        .button{display:inline-flex;align-items:center;gap:5px;padding:7px 13px;border-radius:7px;font-size:12px;font-weight:500;background:#f1f6f7;border:1px solid #d5e1e5;color:#526875;cursor:pointer;transition:.15s;font-family:inherit;}
        .button:hover{background:#f1f6f7;color:#34526f;}
        .primary-button{background:linear-gradient(135deg,#1565c0,#1976d2);border-color:rgba(66,165,245,.4);color:#fff;}
        .primary-button:hover{background:linear-gradient(135deg,#1976d2,#42a5f5);}
      `}</style>
    </div>
  );
}
