# Corrected feeder flexibility simulation

This extension is integrated into the existing `/grid` page, above the existing national architecture/map controls. It retains the existing atlas, weather, wind, satellite, demand, government-data and grid modules. It does not replace the original national DC engine with a distribution solver: the new feeder section has its own balanced AC backward/forward-sweep (BFS) engine.

The latest `Student_Mathematical_Model_Corrections.docx` supersedes conflicting equations and assumptions in the first PDF. Unchanged copies of both supplied references are in `docs/feeder-flex/`.

## Start in VS Code on Windows

Extract the complete ZIP to a new folder. Open the folder containing `package.json`. In **Terminal → New Terminal**, run:

```powershell
pnpm install
pnpm run dev:feeder
```

Open http://localhost:5173/grid. The national atlas remains at http://localhost:5173. Keep the terminal open. Ctrl+C stops the server. Node.js 22.13 or newer is required; validation used Node 24. `START-FEEDER.cmd` is a shortcut after dependencies are installed.

Use the new `dev:feeder` command (or existing `dev:grid`), which enables the grid feature flag and starts native Next.js. The exported Vite hosting configuration references files omitted from the supplied ZIP; that unrelated hosting setup is preserved but is not needed for this local workflow. No new npm dependencies or API keys were added.

To hide only the new panel, set `NEXT_PUBLIC_FEEDER_FLEX_ENABLED=false` before starting/rebuilding. The existing `NEXT_PUBLIC_GRID_LAB_ENABLED` flag still controls the whole grid explorer; the launcher enables it.

## Demo walkthrough

1. Start with **A · Normal** and press **Run scenario**. Five unequal feeder states share the 11-kV bus. The normal dataset demonstrates two physically solved P2P tie transfers.
2. Select a feeder to view its envelope, calculation chain, forecast errors, raw inputs and 33-bus electrical results. Click individual buses for voltage, net P/Q and incoming current.
3. Press **Run renewable variability**. The cloud input changes, renewable forecasts fall, error bands widen, and the resource/flow results change. Animation speed, width and direction use solved feeder-head kW, including reverse flow.
4. Change confidence to 90%, 95% and 99%. Required reserve changes; dispatch is a simplified deterministic procedure, not a simultaneous probabilistic optimizer.
5. Expand **Scenario inputs & configurable equity weights**. Adjust weather, meter multiplier, demand, wind, hour, each battery SOC, upstream power and tie permissions. Renewable forecasts deliberately do not change with battery SOC; available battery flexibility does.
6. Run **C · Demand + forecast error** to see insufficient supply, non-critical ENS, upstream support needs and the baseline comparison.
7. At step 12, a separate simulated actual outcome is checked with BFS. Successful feedback advances one interval, updates battery energy, EV charging/departure obligations, uncertainty samples, cumulative energy metrics and curtailment history. Infeasible actual outcomes are withheld, not silently applied.

The run has pause/resume and reset controls. State is held in the browser component for the demonstration and resets on a full reload. It is not sent to equipment or presented as live utility telemetry.

## Architecture / files

| Files | Responsibility |
| --- | --- |
| `app/grid/page.tsx` | Mounts the feature in the existing page, behind its flag |
| `app/grid/feeder-flex/FeederFlex.tsx` | Inputs, staged transition, envelopes, calculations, matrix, feedback |
| `app/grid/feeder-flex/FlowPanel.tsx` | 33-bus inspection and baseline/proposed comparison |
| `app/grid/feeder-flex/feeder-flex.css` | Scoped dark styling and responsive layouts |
| `lib/feeder-flex/types.ts` | Feeder, EV, battery, history, controls and result contracts |
| `lib/feeder-flex/engine.ts` | Forecast, resource bounds, sequential dispatch, topology screening, repair, feedback |
| `lib/feeder-flex/bfs.ts` | Balanced three-phase constant-PQ backward/forward sweep |
| `lib/feeder-flex/statistics.ts` | Sample standard deviation, Gaussian CDF and confidence quantiles |
| `data/feeder-flex/config.json` | Five different feeder fleets, capacities, priorities, limits and costs |
| `data/feeder-flex/case33.json` | Reference radial topology, ohmic impedances and load-shape weights |
| `scripts/feeder-flex/test.mjs` | Mathematical, physical, feedback and rendered-component tests |
| `scripts/feeder-flex/smoke.mjs` | Local production HTTP/asset check after building |

No new server API or database is required for this browser simulation. Electrical calculations are in engine modules; React consumes the resulting state. Existing APIs are preserved. An exact archive comparison is provided in `FEEDER-FILES-CHANGED.md`.

## Corrected formulas and units

- Renewable forecast: P̂RES = forecast PV + forecast wind. Battery and grid import are excluded.
- Load forecast: time-of-day/meter baseline (including baseline EV charging) + synthetic trend + temperature deviation from 30°C climatology.
- Renewable margin: M̂ = P̂RES − P̂Load. Deficit D = max(0, P̂Load − P̂RES).
- DR availability: sum of flexible fraction × participating load × enrollment × availability. It is also capped to non-critical, non-EV load. It never assumes the whole feeder is flexible.
- EV flexibility: current charging can fall only as far as the minimum needed now to make the remaining energy achievable at maximum charging power before departure. Delivered kWh and remaining hours update after execution. Charging already committed for the interval is protected from involuntary ENS.
- Battery discharge: min(power rating, usable energy × discharge efficiency / Δt). Charging is bounded by the charge rating and SOC maximum. E_next = E + η_charge P_charge Δt − P_discharge Δt / η_discharge. No simultaneous charging and discharging.
- Local dispatched flexibility: DR + discharge + EV shift + actually received P2P. Charging is a separate load. No PV curtailment credit is used to cover shortage.
- P2P power is the BFS branch-end result after the receiver 6→26 branch opens and a donor6→receiver26 tie closes. Sending/receiving kW differ by tie losses. A switch is not a fixed-kW resource.
- Required reserve: max(0, −M̂ + z sigma), under an explicit Gaussian forecast-error assumption. z is 1.28155, 1.64485 or 2.32635 for 90%, 95%, 99% one-sided confidence.
- Fsafe is a conditional BFS-checked resource ceiling: increase one feeder's actions toward its physical caps while holding other actions/topology fixed; reduce that increase if the network fails. It is a conservative search along that resource direction, not an AC optimal-power-flow maximum. Shared P2P ceilings must not be summed as independently deployable reserves.
- Local reserve sufficiency is Fsafe ≥ Rreq. Grid support before losses/charging = max(0, D − dispatched local flexibility). Actual feeder-head and substation flow include losses, charging, exports and topology.
- ENS = sum(unserved kW × Δt) in kWh. Reliability = 1 − ENS / demand energy (kWh). VoLL is a monetary rate and is not ENS. Voluntary DR/EV shifting is not counted as involuntary ENS; recovery of DR energy is outside this prototype.

The sample uses one-hour intervals. Quantities in the implementation retain Δt where energy is calculated. Forecast bands use the selected one-sided z symmetrically for display; they are not claimed to be central two-sided intervals of the same percentage. Risk labels use configurable-in-code display thresholds of 5% and 20%; they are not regulatory limits.

## Physical model and dispatch sequence

Each feeder uses the 33-bus Baran–Wu / MATPOWER case33bw radial topology and impedance values. Five copies share their source, producing **161 unique buses and 160 energized branches**. The demo adapts the source to 11 kV and scales load profiles to the synthetic feeder values. It is not an actual Indian feeder or an exact unmodified 12.66-kV benchmark operating point.

BFS solves balanced per-phase complex voltages and currents for constant three-phase P/Q demands. Loads follow the reference bus weights; PV is at bus 8, wind at bus 14 and BESS at bus 18. Synthetic constant-power-factor load demand is distributed using the reactive weights. The solver checks convergence, active-power conservation, every bus voltage, branch current/MVA limits and the common transformer MVA loading. Source voltage is ideal and fixed. It includes resistive line/tie losses, not transformer no-load/copper losses, protection or switching dynamics.

Dispatch is intentionally simple, following the correction document:

1. Calculate forecast deficit and physically available DR/EV/BESS.
2. Select local resources in configured cost order, limited by the deficit.
3. Screen radial tie candidates in configured priority order. Accept only if BFS passes and solved transfer respects donor renewable surplus, receiver need and line ratings.
4. Charge batteries only with remaining surplus and within energy limits.
5. Run BFS. Reduce excess PV where overvoltage/reverse-flow overload requires it. Cancel charging before shedding demand if upstream supply is insufficient.
6. If needed, reduce only unprotected load, lowest configured priority first, re-running BFS after each adjustment. Stop after a bounded number of iterations. An unresolved constraint blocks execution.
7. Compare with a no-flexibility baseline under the same forecast, physical limits and upstream budget.

This is a sequential merit-order and feasibility-repair heuristic, **not a global optimum**. It does not jointly optimize switching, risk, equity and all DER decisions. Transformer/source availability is not divided equally between feeders. Higher priority protects non-critical service where capacity is scarce; critical load and scheduled EV energy have hard protection regardless of weights. H is a raw rolling curtailment count, so its weighted contribution can exceed the critical-fraction contribution even when its coefficient is smaller.

All five feeder heads share a source bus. Natural feeder exports can therefore contribute to the common-bus balance; dedicated P2P tie transfers are separately identified and measured. Neither sharing route is treated as automatically feasible: the complete network is solved and constrained.

## Uncertainty and feedback

The seed contains 24 deterministic forecast-versus-actual supply/demand error observations per feeder. Cloud/demand conditions rescale this synthetic conditional error history; sigma is calculated from the resulting margin errors, not assigned as a constant. Feedback generates an independent deterministic actual error, checks the realized network, and stores normalized errors so the next conditional envelope can change. This is a demonstrator, not trained AI or a calibrated statistical guarantee. Trend/temperature coefficients are synthetic and not fitted to NSSO/NFHS/utility records.

Curtailment history is the trailing count of intervals with actual ENS > 0. Successfully executed intervals update cumulative ENS and demand energy. A blocked execution does not consume SOC or claim EV energy delivery. Reset starts a new deterministic demonstration.

## Validation

```powershell
pnpm run test:feeder
pnpm run test:grid
pnpm run build:feeder
node scripts/feeder-flex/smoke.mjs
```

Verified:

- Corrected margin/deficit, flexible-load fractions and removal of battery double counting.
- Analytic two-bus BFS voltage; topology rejection; branch-rating violation detection.
- 161-bus model convergence and individual-feeder/system conservation.
- Normal P2P transfers with explicit sending, receiving and lost power.
- Battery charge/discharge exclusivity, SOC bounds and EV energy fulfillment at departure.
- Reserve monotonicity across 90/95/99%; input sensitivity; history/feedback updates.
- Infeasible critical-load/source case blocks execution; surplus PV curtailment does not become shortage flexibility.
- Stress-case ENS is explicit and lower than the constrained no-flexibility baseline for the sample.
- React component rendering and displayed topology values match engine results.
- Independent SciPy nodal AC solution agreed with BFS for the full normal case: maximum voltage difference below 1e-7 pu and source power difference below 1e-4 kW. SciPy is not an application dependency.
- Existing grid tests and native Next.js production build pass.

The existing demand rollup test fails at `scripts/demand/test-rollup.mjs:169`; this same failure was reproduced from the untouched latest uploaded ZIP. Its dataset/test is preserved. The export also had unrelated TypeScript errors; small fixes address a relative type import, JSON response typing and satellite response-body typing. The missing Vite hosting imports are excluded from native Next.js typechecking.

The cloud browser could not access the local server (ERR_BLOCKED_BY_CLIENT). Browser click-through, visual regression, mobile device testing and real-time animation rendering remain unverified here. Server, rendered-component and engine checks do not substitute for those checks. Use the walkthrough above before the hackathon demonstration.

## Data sources and licensing

Reference numerical topology/impedance data: https://matpower.org/docs/ref/matpower6.0/case33bw.html; originating paper: Baran & Wu, 1989, DOI https://doi.org/10.1109/61.25627. The application uses numerical data, not copied MATPOWER solver code. The BFS implementation is new. Retain the source attribution in `case33.json` when reusing it. Operational values, equipment ratings, geography labels and error histories are **Simulation Dataset** values.

No new OSM map data was imported. Existing application datasets, external assets and their licenses/attribution remain unchanged. No official government/utility data has been fabricated or re-certified by this upgrade.
