# India Renewable Atlas — Schneider Electric Hackathon

An interactive geospatial energy explorer for India's renewable energy capacity, 10-year historical & seasonal generation, weather-based 24-hour forecasting, wind atlas, cloud satellite tracking, demand-response monitoring, and feeder-level grid architecture.

**Live Production Deployment:** https://ecoxperts.vercel.app

---

## Features & Routes

- **India Renewable Explorer (`/`)**
  - Interactive 3D Mapbox / OpenFreeMap visualization across 36 Indian states & union territories with animated solar, wind, hydro, and biomass site markers.
  - **Overview:** State-wise and national installed capacity breakdown (MNRE & CEA records).
  - **10 Years & Seasons:** FY 2015–16 to FY 2024–25 capacity (GW) and generation (TWh) across 4 meteorological seasons (Summer, Monsoon, Post-Monsoon, Winter).
  - **Live & Latest:** Daily solar and wind generation observations (MU) refreshed from CEA.
  - **Next 24 Hours:** Diurnal renewable generation forecast using solar zenith irradiance (GHI/DNI) and 100m hub-height wind aerodynamic models.
- **Wind Atlas (`/wind`)** — Wind station telemetry, 100m/coastal/desert layers, and animated wind streamline particles.
- **Weather Forecasting (`/weather`)** — Regional weather & renewable generation clusters with 3D map markers.
- **Cloud Satellite (`/clouds`)** — Satellite cloud cover layers with time-series playback.
- **Demand-Response (`/demand`)** — Demand-response dashboard with MNRE/CEA/NLDC data adapters. See [DEMAND-RESPONSE.md](DEMAND-RESPONSE.md).
- **Grid Architecture (`/grid`)** — Integrated grid explorer and feeder flexibility modeling. See [GRID-UPDATE.md](GRID-UPDATE.md) and [FEEDER-FLEXIBILITY.md](FEEDER-FLEXIBILITY.md).

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, React 19, TypeScript)
- **Mapping & Visualization:** Mapbox GL JS, MapLibre GL, Recharts, Three.js
- **UI & Styling:** Tailwind CSS v4, Radix UI, Lucide Icons
- **Deployment:** Vercel (`vercel.json` configured for Next.js webpack builds)

---

## Getting Started

### Prerequisites

- Node.js `>= 22.13.0`
- `pnpm`

### Installation & Local Development

```bash
pnpm install
```

Create a `.env.local` file in the project root (already ignored by `.gitignore` and `.vercelignore`):

```env
NEXT_PUBLIC_MAPBOX_TOKEN=your_mapbox_public_token
```

Start the local development server:

```bash
pnpm run dev:local
```

Open http://localhost:5173 in your browser.

---

## Deployment

This project is configured for Vercel via `vercel.json`:

```bash
pnpm dlx vercel --prod
```

Set `NEXT_PUBLIC_MAPBOX_TOKEN` in **Vercel Project Settings → Environment Variables** before building so Mapbox renders automatically without exposing the key in source control.
