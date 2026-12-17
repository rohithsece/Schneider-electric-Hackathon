# India Grid Explorer — Modules 1–5

This full project includes the existing Renewable Atlas and an opt-in grid laboratory at `/grid`.
All sample operating values and calculated flows are **Simulated**. They are not real-time Indian telemetry.

## Windows / VS Code setup

1. Extract the complete ZIP into a **new folder**. Open that folder in VS Code.
2. Open Terminal → New Terminal. Confirm `package.json` is in this folder.
3. Use Node.js 22.13+ (Node 24 recommended), then run:

```powershell
pnpm install
node scripts/grid/start.mjs
```

Open **http://localhost:5173/grid** after the terminal says the server is ready. Leave the terminal running. `pnpm run dev:grid` is an equivalent shortcut. `START-GRID.cmd` starts the same command. Stop with Ctrl+C. If port 5173 is occupied, stop the other server first.

Do not run `pnpm dev:local` from your user home folder. Do not paste JSON into PowerShell. The full ZIP already contains the scripts; no package.json editing is required.

The original map is at http://localhost:5173/. `pnpm run dev:local` runs with the grid flag disabled unless you set it yourself. The opt-in launcher sets `NEXT_PUBLIC_GRID_LAB_ENABLED=true` only for its child process. For other environments set that variable at **build time**. To build the enabled local Next application:

```powershell
pnpm run build:grid
node node_modules/next/dist/bin/next start --port 5173
```

## Files and component plan

- `lib/grid/model.ts`: eight electrical layers + control, node capabilities, validation, original aggregate solver retained for compatibility.
- `lib/grid/network.ts`: branches, geometry provenance, operational frames, engine interface, result types.
- `lib/grid/dc.ts`: sparse DC solver, AC islands, nodal equipment-loss accounting, source tracing, SOC and overloads.
- `lib/grid/operations.ts`: deterministic daily profiles, replay and what-if application, adapter contracts.
- `lib/grid/import-export.ts`: inventory imports and current solution exports.
- `lib/grid/geometry.ts`: cached OSM tile loading and Douglas–Peucker LOD.
- `app/grid/page.tsx`, `scene.tsx`, `power-flow.tsx`, `flow-map.tsx`, `grid.css`: workspace, 3D architecture/geography, inspector, separate flow column and GPU animation.
- `app/api/grid/operations/route.ts`: server-side bridge to administrator-configured normalized data endpoints.
- `public/data/grid-config.json`: editable sample ratings, positions, topology and images.
- `scripts/grid/fetch-osm.mjs`: bounded Overpass downloads, voltage filtering and seven-day cache.
- `scripts/grid/test.mjs`: isolated unit/integration tests; uses the installed TypeScript compiler without extra test dependencies.

## Included network

106 nodes: 10 generation/storage types, five GSU banks, five ±800 kV converter stations, five banks each at 765/400/220/132/110/66/33/11 kV, five local transformer banks at 415 or 440 V, 30 consumer clusters, NLDC, five RLDCs and five example SLDCs. There are 98 branches, including three ±800 kV HVDC teaching corridors. SLDC examples do not enumerate every state dispatch centre.

Coal, gas, nuclear, large hydro, pumped storage, solar, wind, biomass, small hydro and BESS are represented. Locations, capacities and paths in this sample are illustrative estimates. These are not claims about actual named plants or circuits. Config values can be changed without changing the solver.

## UI

Architecture supports a horizontal or vertical stack, click/hover, orbit/pan/zoom, state/region fly-to and reset. Geographic mode uses the bundled India boundary geometry. The existing map remains separate and unchanged except for the flagged navigation link.

The flow column displays signed branch MW, loading, renewable/non-renewable generation mix, demand, equipment losses and interregional transfers. Green indicates majority-renewable power, cyan other/mixed sources, gold storage and pink overloads. The source-tracing mix is an approximation; it does not certify electricity origin. Storage is excluded from the generation-mix denominator.

Replay is deterministic, 96 quarter-hour samples per simulated day (UTC labels). Seeking starts from the same baseline and integrates SOC through all preceding intervals, so repeated seeks do not double-count charging. The displayed solution is the selected interval; the inspector shows beginning-of-interval SOC, while Advance commits the next SOC. Apply settings establishes a new replay baseline. What-if settings trip one line, add 1 GW of solar capacity following the daylight shape, or raise demand 10%. Load selected day reloads the chosen adapter. Reported frames may contain a different number of samples.

JSON export preserves the scenario configuration. CSV/GeoJSON exports contain the displayed **simulated solution** and provenance. PNG captures the central 3D canvas with a simulation watermark, not the surrounding controls. All capabilities are entered in the base units shown in the inspector (MW/MVA/MWh), even if display units are GW.

## Data schema

See exported TypeScript types in `lib/grid/model.ts` and `network.ts`.

- Node: `id`, `name`, `layer`, `type`, `region`, `state`, longitude/latitude, `estimated`, `source`, `offline`, operating `mode`.
- Release: `max_release_MW`, `min_stable_MW`, `ramp_rate_MW_per_min`, `requested_MW`.
- Absorb: `max_absorb_MW`, `min_absorb_MW`.
- Storage: `capacity_MWh`, `state_of_charge_pct`, `round_trip_efficiency` (0–1).
- Electrical: `voltage_kV_range`, `losses_pct`, `rated_MVA`, `power_factor`.
- Branch: endpoint node IDs, kind (`ac`, `transformer`, `hvdc`), `voltage_kV`, `reactance_pu`, `rated_MVA`, `power_factor`, HVDC `setpoint_MW`, `offline`, geographic polyline, `geometry_source` and `estimated`.
- Dynamic reading: input, output, losses, release, absorb, loading and status; no capacities are embedded in the solver.

Node attributes can be null; unknown critical controllable attributes prevent dispatch. Unknown transit attributes are flagged and the result is not certified feasible. Imported plants start offline with null operational ratings. Branches must have explicit positive reactance and rating before entering the simulation. Geometry by itself is not sufficient to infer those values.

## DC approximation and conservation

AC lines use `Pij = base_MVA × (theta_i − theta_j) / x_ij`. A separate reference angle is selected for each AC island. A sparse preconditioned conjugate-gradient solve avoids dense matrices. Source dispatch and served loads are proportional within each island. Minimum stable generation can take a unit out of dispatch; ramp, min-absorption and transit capability conflicts are flagged. Offline nodes disconnect their incident branches. Line ratings are **checked, not enforced by an optimal power flow**. Overloads remain visible for study.

HVDC schedules are fixed, capped at their configured MW rating. In this initial implementation, a schedule bridging disconnected AC islands is disabled and reported; inter-island dispatch requires a more capable engine. AC transformers use the common per-unit DC model without tap or phase-shift control. No reactive power, voltage regulation, dynamic inertia, frequency response, protection or contingency-security certification is computed.

DC branches are lossless, so the transmission-branch-loss value is explicitly zero. Configured equipment losses are iterated as extra nodal demand. Storage uses symmetric efficiencies `sqrt(round_trip_efficiency)` and MWh integration. At every node and layer: input = output + losses. Consumer output means consumed energy; storage output means stored energy. Global accounting includes gross source input and storage withdrawal. Non-convergence or conservation error makes the operating point infeasible.

Frequency is an input: the simulated fixture uses the 50 Hz target. A configured official adapter can supply a reported value. The displayed 49.90–50.05 Hz band is a user-specified indicator, never a derived DC result.

Replace `dcEngine` with another implementation of `PowerFlowEngine` to connect a service running pandapower/MATPOWER. Preserve the result contract, status flags, timestamp/provenance and unit conventions. See https://matpower.app/manual/matpower/DCModeling.html and https://matpower.app/manual/matpower/DCPowerFlow.html.

## OSM geometry, cache and licensing

```powershell
pnpm run grid:osm -- --bbox=28.50,77.10,28.60,77.20
```

Bounding-box order is **south,west,north,east**. Downloads are restricted to the India viewing extent (5–38 N, 65–100 E) and at most four square degrees per request. The rectangle contains areas outside the national boundary: choose tiles within the desired area; it is a retrieval extent, not a sovereignty boundary. For wider coverage tile sequentially, respecting Overpass capacity; do not issue simultaneous nationwide requests. Cache files and `index.json` live in `public/data/osm`. Add `--refresh` to bypass the seven-day cache. The UI loads at most 100 indexed tiles; add a spatial tile service for larger inventories.

Only power line/cable ways with a parseable voltage ≥33,000 V are retained. Semicolon-separated voltage tags use the maximum voltage. Shared OSM node IDs are retained for topology review; spatial crossing is never automatically treated as an electrical connection. Curves are simplified for display; original coordinates remain in the cache. OSM geometry is shown as a static grey context layer with **no inferred operational flow**. To animate a verified physical route, explicitly assign its coordinates and reviewed endpoint IDs to a configured branch, set `geometry_source: "osm"` and retain attribution/OSM ID. Flows on that route are still simulated unless measured separately.

The public Overpass endpoint returned HTTP 504 during packaging, including a small Delhi-area retry. **No real OSM power-line cache is bundled in this release.** The fetch/cache pipeline is implemented but its successful network download was not verified here. Existing India state boundaries remain bundled.

OSM data: © OpenStreetMap contributors, Open Database License (ODbL) 1.0. Preserve attribution and applicable database share-alike obligations when redistributing a derived database. Keep attribution on published visualizations. Sources: https://www.openstreetmap.org/copyright and https://wiki.openstreetmap.org/wiki/Overpass_API. Mapping completeness and voltage/topology tags vary by area.

## Capacity imports

Use Import plant inventory. CSV headers:

```csv
id,name,type,region,state,longitude,latitude,capacity_MW,source
import-solar,Example inventory plant,solar,Southern,Tamil Nadu,78.1,11.2,100,Your licensed source citation
```

Or a GeoJSON FeatureCollection of Point features with the same properties (coordinates provide longitude/latitude). Imports create disconnected, offline inventory nodes. Fill unknown operating parameters and explicitly add branches through JSON before enabling dispatch. Do not substitute nameplate capacity for live generation. Respect the licensing and redistribution terms of the specific CEA/GEM dataset you import; none is silently fetched or relicensed by this feature.

## Connecting official operational data

The default `OperationsAdapter` uses simulated values. Grid-India, CEA and Vidyut Pravah adapter names are **integration interfaces**, not working public telemetry APIs. Their reports differ in granularity, publication delay, units and permissions. Do not scrape authenticated systems or invent timestamps.

Configure an administrator-owned HTTPS normalizer in `.env.local`, for example:

```
GRID_INDIA_NORMALIZED_URL=https://your-authorized-normalizer.example/grid-india
CEA_NORMALIZED_URL=https://your-authorized-normalizer.example/cea
VIDYUT_PRAVAH_NORMALIZED_URL=https://your-authorized-normalizer.example/vidyut-pravah
```

No key is included in the project. Keep upstream credentials on your normalizer server. The bridge appends `?day=YYYY-MM-DD`, uses a timeout and returns an error if unavailable. The UI retains its previous clearly labelled data; it never substitutes fake live data.

Return `{ "frames": [...] }` with strictly ascending frames:

```json
{"timestamp":"2026-09-24T12:00:00Z","provenance":"reported","source":"Publisher, report URL, publication time, mapping method","frequency_Hz":50.01,"interval_minutes":15,"node_MW":{"coal":120,"bess":-18}}
```

The snippet shows structure only: a valid response must map **every generation and consumer node** in the current configuration. Negative MW means charging for storage only. All source/load IDs must exist; frequency may be null. Setpoints are then passed to the DC simulation and may be redispatched, so the resulting flows remain labelled **Simulated solution from reported inputs**. Never label normalized national totals as individual plant telemetry. For daily-only reports, use the real reporting interval in a separate daily view; do not fabricate 15-minute samples (this adapter accepts intervals up to 60 minutes).

Official starting points: https://grid-india.in/ , https://cea.nic.in/ , https://vidyutpravah.in/ . The original Renewable Atlas's official historical/capacity and daily-report features remain on `/`. This grid module does not add a weather-based 24-hour forecast or verified live camera feed.

## Images

Bundled solar/wind images are real **reference photographs**, not live cameras. Credits/source URLs are in `grid-config.json`. Solar: American Public Power Association / Unsplash (Indiana, USA). Wind: Priyansh Patidar / Unsplash (Penukonda, India). For a licensed camera snapshot, configure an HTTPS URL, `kind: "snapshot"` and accurate `captured_at`. No verified live camera endpoint is connected. The UI always shows capture/reference status.

## Tests and performance limits

```powershell
pnpm run test:grid
```

Tests cover analytical DC flow, node/layer/global balance, BESS direction reversal and SOC, islanding, line trips, overloads, equipment losses, sample coverage, CSV parsing/import, replay determinism and varied-demand scenarios.

The separate flow map batches line segments with `InstancedBufferGeometry` and shader particles; context geometry uses LOD. The architecture models are intended for the 106-node sample, not 10,000 individual detailed meshes. A 10,000-segment GPU layer is supported by this batching approach, but **60 fps has not been measured or guaranteed**. Browser WebGL is disabled in the verification environment, so 3D visuals, PNG capture and GPU performance require validation on your Windows browser with hardware acceleration. The accessible layer list, inspector, metrics and branch table remain usable if WebGL is unavailable. Replay seeks run in a background worker. For larger networks, add cancellable jobs and server-side dispatch before production use.

## Verification performed for this release

- Next.js production build with the grid flag enabled: passed, including the replay worker bundle and TypeScript checks.
- New DC tests: passed, including 12 varied-demand scenarios.
- Legacy aggregate-model regression checks: passed, including 100 varied scenarios.
- Browser: original map renders with flag off; flagged navigation opens the new workspace; day replay completes at 12:00 UTC and the demand-increase checkbox applies. Source images load with reference-photo labels. Browser automation reported click timeouts even when the action completed; subsequent visible state confirmed these actions.
- GPU: browser reports WebGL disabled. 3D scene, animated GPU paths, PNG capture and 60 fps remain unverified on target hardware. No claim of a full visual/performance pass is made.
- OSM: two real endpoint requests returned HTTP 504. Cache-fetch success and nationwide power-line completeness are not verified.
