# India Renewable Demand-Response Dashboard

Routes: `/demand`, `/demand/weather`, `/demand/substation`, `/demand/substation/:id`

This module extends the existing Next.js / vinext atlas. It does **not** invent live grid telemetry. Every chart/card carries a provenance badge (`Live` / `Official` / `Estimated` / `Estimated from OSM` / `No data`) sourced from adapter `fetchedAt` / `status` metadata.

## Real vs estimated data


| Layer                                  | Label              | Source                                                 |
| -------------------------------------- | ------------------ | ------------------------------------------------------ |
| National/state RE capacity             | Official / Live    | MNRE Physical Progress adapter                         |
| National demand met / peak / frequency | Live / Official    | NLDC PSP adapter (when parse succeeds)                 |
| RE vs demand / curtailment             | Live / Official    | POSOCO/Grid-India adapter (when public file found)     |
| data.gov.in catalog rows               | Live               | REST API (`DATA_GOV_IN_API_KEY`)                       |
| Weather forecast                       | Live               | Open-Meteo (failures show **No data**)                 |
| Substation topology                    | Estimated from OSM | Sample hierarchy + Overpass OSM                        |
| Substation loading %                   | **Estimated**      | Never labeled Live — not published publicly            |
| Month-wise demand profile              | Estimated          | `seasonalDefaults.json` until historical fetches exist |


If a fetch or parse fails, adapters store `fetch_failed` / `parse_failed` / `unavailable` with **null** values — never a silent guessed number.

## Setup

```bash
pnpm install
# optional scrapers / scheduler
pnpm add -D node-cron playwright pdf-parse xlsx cheerio
npx playwright install chromium   # only for Vidyut Pravah JS scrape

cp DEMAND.env.example .env.local
# set DATA_GOV_IN_API_KEY from https://data.gov.in
```

### Fetch scripts (independently runnable)

```bash
npm run fetch:mnre
npm run fetch:cea
npm run fetch:nldc
npm run fetch:vidyut      # Playwright preferred; falls back to static HTML
npm run fetch:data-gov
npm run fetch:posoco
npm run fetch:osm
npm run fetch:demand     # all, with rate-limit pauses
npm run demand:scheduler # node-cron (Asia/Kolkata)
npm run test:demand      # parent/child conservation unit tests
```

Results append to `data/demand/history/*.jsonl`, raw HTML/PDF under `data/demand/raw/`, and `data/demand/status.json` (served by `GET /api/data-sources/status`).

## Prediction logic

1. **Seasonal baseline** — editable curves in `lib/demand/seasonalDefaults.json` (region + wind-state boosts). Used only as fallback.
2. **Festival uplift** — `lib/demand/festivals.json` date rules + lunar overrides per year. Per-substation overrides via `festival_uplift_overrides`. Predicted peak = monthly peak × (1 + uplift%). Nodes where predicted > rated MW are flagged **before** the event.
3. **Weather impact** — Open-Meteo 7-day → flags (heatwave AC, cloud/solar, wind boost, monsoon pumps, cyclone risk) and percent deltas. Failures → “No data”.
4. **Demand-response suggestions** — ranked actions for warning/overload / festival-risk / weather-stress nodes.

## Conservation rollup

`lib/demand/rollup.ts` enforces: children’s absorb ≈ parent release × (1 − loss%). Optional repair scales children. Tests: `npm run test:demand`.

## Sample topology

`lib/demand/sample-substations.json` — three chains:

- **Rajasthan** 765→415V renewable-fed (Bhadla → Sitapura LT)
- **Tamil Nadu** 765→415V wind corridor (Tirunelveli → agri pumps)
- **Maharashtra** 400→440V pure-load (Kalwa → Mulund tower)

## Known limitations of government sources


| Source                     | Limitation                                                                                                                                                                                                          |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **MNRE Physical Progress** | HTML table layout changes; monthly, not real-time.                                                                                                                                                                  |
| **CEA**                    | Reports are PDF/XLS with shifting filenames; auto-detect may miss pages that require session cookies. Full PDF text needs `pdf-parse` in Node.                                                                      |
| **NLDC / npp.nldc.in**     | Daily PSP often behind JS portals or login; public link discovery is best-effort.                                                                                                                                   |
| **Vidyut Pravah**          | Fully JS-rendered; static fetch usually returns shell HTML. Playwright required for near-real-time; may still break when DOM changes. Prefer authorized `VIDYUT_PRAVAH_NORMALIZED_URL` if you operate a normalizer. |
| **data.gov.in**            | Needs free API key. Resource IDs get retired; adapter returns `parse_failed` / `fetch_failed` rather than inventing rows.                                                                                           |
| **POSOCO curtailment**     | Many RE/curtailment figures are not on a stable public URL; adapter reports `unavailable` plainly.                                                                                                                  |
| **OSM Overpass**           | Topology only; voltage/capacity tags sparse; bbox capped ≤ 4 deg² for etiquette.                                                                                                                                    |
| **Substation loading**     | **Not published** at national open data level — always Estimated.                                                                                                                                                   |


Respect `robots.txt` and rate limits. Scripts insert pauses between sources.

## File plan

```
app/demand/                     UI routes + demand.css
app/api/demand/                 Dashboard / substations / weather APIs
app/api/data-sources/status/    Adapter status endpoint
lib/demand/types.ts             Shared TS types
lib/demand/festivals.json
lib/demand/seasonalDefaults.json
lib/demand/sample-substations.json
lib/demand/rollup.ts
lib/demand/adapters/*           mnre, cea, nldc, vidyut, data-gov, posoco, osm
scripts/demand/*                fetch, scheduler, tests
db/schema.ts                    Historical D1 tables
data/demand/                    Runtime history (gitignored recommended)
```

## API

- `GET /api/demand?state=&year=`
- `GET /api/demand/substations`
- `GET /api/demand/substations/:id`
- `GET /api/demand/weather`
- `GET /api/data-sources/status`

