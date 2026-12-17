# DERMS & India Renewable Atlas — Dataset & Architecture Note

This repository contains the complete Next.js/React source code, components, API routes, data models, math/physics engines, and essential seed/configuration data for the **India Renewable Energy & DERMS (Distributed Energy Resource Management System) Atlas**.

## Included Essential Data Files
All core seed models, mock substation topologies, festival calendars, and state/district geometries needed to run the website offline or with live adapters are included in the source:

1. **`lib/districts.json`**: 802+ Indian districts with coordinates, RE resource types, and state mappings (generated via `scripts/build_all_802_districts.js`).
2. **`lib/demand/sample-substations.json`**: Complete Pan-India Grid Substation Network across 36 States & UTs (Interstate 765kV/400kV PGCIL pooling nodes + State Transco 400kV/220kV/132kV/66kV load centers, generated via `scripts/build_national_substations.js`).
3. **`public/data/india-states.geojson` & `india-mask.geojson`**: GeoJSON boundary definitions for map overlays.
4. **`public/data/grid-config.json` & `renewable-sites.json`**: Transmission lines, inter-regional links, and major solar/wind/hydro/biomass installations across India.
5. **`lib/demand/festivals.json` & `seasonalDefaults.json`**: Festival uplift rules and regional seasonal demand curves.
6. **`data/demand/` & `lib/demand-cache/`**: Local snapshots for MNRE progress, adapter status metadata, and rollup caches.

## External / Dynamic Data Sources (Fetchable via Scripts)
Heavy raw scrape artifacts (e.g. historical raw PDFs, HTML scrapes, full OSM overpass dumps) are intentionally excluded to keep the package lightweight. They can be fetched on-demand using the included adapter scripts:
- **MNRE Physical Progress**: `npm run fetch:mnre` (parses MNRE monthly reports)
- **NLDC / POSOCO PSP**: `npm run fetch:nldc`, `npm run fetch:posoco` (Grid-India power supply position)
- **Vidyut Pravah**: `npm run fetch:vidyut` (Scrapes state-level spot price and demand)
- **CEA 20th EPS**: `npm run fetch:cea` (Long-term electrical power survey forecasts)
- **OpenStreetMap Substation Queries**: `npm run fetch:osm` (Overpass API query for power substations)
- **Open-Meteo Weather API**: Dynamic client/server queries to `https://api.open-meteo.com/v1/forecast` for 7-day solar radiation, wind speeds, and temperature.

## Running Locally
```bash
pnpm install # or npm install
npm run dev
```
Visit `http://localhost:3000` (or `http://localhost:5173` if using Vite mode).
