import seed from '../../data/feeder-flex/config.json';
import reference from '../../data/feeder-flex/case33.json';
import type { Config, Controls, Feeder, FeederResult, History, Result, TiePlan, EV } from './types';
import { clamp, quantile, risk, std, sum } from './statistics';
import { bfs, type Network, type Flow } from './bfs';
export const defaultConfig = seed as Config;
export function initialHistory(config = defaultConfig): History { return { step: 0, feeders: structuredClone(config.feeders), sigmaTrend: config.feeders.map(f => [std(f.errors.map(e => e.margin))]), cumulativeENS: 0, cumulativeDemandEnergy: 0 }; }
export function initialControls(config = defaultConfig): Controls { return { scenario: 'normal', confidence: 95, cloud: 15, demand: 100, meter: 100, temperature: 30, wind: 100, hour: 14, soc: config.feeders.map(f => f.battery.soc), ties: true, weights: { ...config.weights }, gridAvailable: config.gridAvailable }; }
export function scenarioControls(name: Controls['scenario'], current: Controls): Controls { return { ...current, scenario: name, cloud: name === 'normal' ? 15 : name === 'drop' ? 85 : 93, demand: name === 'stress' ? 145 : 100, temperature: name === 'stress' ? 39 : 30 }; }
/** Latest corrections: charging may move, but remaining energy must still fit the departure window. */
export function evCapability(e: EV, dt: number) { const energy = Math.max(0, e.energyRequired - e.energyDelivered), hours = Math.max(0, e.hoursRemaining), remaining = hours - dt; if (hours <= 0)
    return { power: 0, minimum: 0, flex: 0, feasible: energy < 1e-7 }; const minimum = Math.max(0, (energy - e.maxPower * Math.max(0, remaining)) / Math.min(dt, hours)), power = Math.min(e.maxPower, energy / Math.min(dt, hours), Math.max(e.power, minimum)); return { power, minimum, flex: e.available ? Math.max(0, power - minimum) : 0, feasible: energy <= e.maxPower * hours + 1e-7 }; }
export function validate(c: Config, u: Controls) { if (c.dt <= 0 || c.dt > 1)
    throw Error('Time step must be in (0,1] hours'); if (c.feeders.length !== 5 || new Set(c.feeders.map(f => f.id)).size !== 5)
    throw Error('Five unique feeders required'); if (![90, 95, 99].includes(u.confidence))
    throw Error('Invalid confidence'); for (const [v, lo, hi] of [[u.cloud, 0, 100], [u.demand, 60, 180], [u.meter, 70, 130], [u.temperature, 15, 45], [u.wind, 0, 150], [u.hour, 0, 23], [u.gridAvailable, 0, 3000], ...u.soc.map((s, i) => [s, c.feeders[i].battery.minSoc, c.feeders[i].battery.maxSoc])])
    if (!Number.isFinite(v) || v < lo || v > hi)
        throw Error('Input outside simulation bounds'); if (u.soc.length !== 5 || Object.values(u.weights).some(w => !Number.isFinite(w) || w < 0 || w > 2))
    throw Error('Invalid SOC/weights'); for (const f of c.feeders) {
    const b = f.battery;
    if (!(b.capacity > 0 && b.minSoc >= 0 && b.maxSoc <= 100 && b.minSoc < b.maxSoc && b.efficiency > 0 && b.efficiency <= 1 && b.chargeEfficiency > 0 && b.chargeEfficiency <= 1 && b.maxPower >= 0 && b.chargeMax >= 0))
        throw Error('Invalid battery');
    if (f.dr.some(d => d.flexibleFraction < 0 || d.flexibleFraction > 1))
        throw Error('Invalid flexible load fraction');
} }
function forecast(f: Feeder, i: number, c: Config, u: Controls): FeederResult {
    const solar = f.solar * Math.max(0, Math.sin((u.hour - 6) / 12 * Math.PI)) * (1 - u.cloud / 100), wind = f.wind * .45 * u.wind / 100;
    const evs = f.ev.map(e => evCapability(e, c.dt)), evPower = sum(evs.map(e => e.power)), evMinimum = sum(evs.map(e => e.minimum));
    const base = f.base * f.loadProfile[Math.floor(u.hour)] * u.demand / 100 * u.meter / 100 * (1 + f.eveningPeak * Math.max(0, 1 - Math.abs(u.hour - 19) / 3)) + evPower, trend = f.trend, weather = f.weatherSensitivity * (u.temperature - 30), demand = Math.max(evPower, base + trend + weather), supply = solar + wind, mu = supply - demand;
    const scaleS = 1 + u.cloud / 45, scaleD = 1 + Math.abs(u.demand - 100) / 100, errors = f.errors.map(e => ({ s: e.supply * scaleS, d: e.demand * scaleD, m: e.supply * scaleS - e.demand * scaleD })), sigma = std(errors.map(e => e.m)), sigmaSupply = std(errors.map(e => e.s)), sigmaDemand = std(errors.map(e => e.d)), z = quantile[u.confidence];
    const noncritical = Math.max(0, demand * (1 - f.critical) - evMinimum), ev = Math.min(noncritical, sum(evs.map(e => e.flex))), dr = Math.min(Math.max(0, demand * (1 - f.critical) - evPower), sum(f.dr.map(v => v.flexibleFraction * v.load * v.participation * v.available))), battery = Math.max(0, Math.min(f.battery.maxPower, (f.battery.capacity * u.soc[i] / 100 - f.battery.capacity * f.battery.minSoc / 100) / c.dt * f.battery.efficiency));
    const history = sum(f.curtailments.slice(-c.historyWindow)), priority = u.weights.history * history + u.weights.critical * f.critical + u.weights.access * f.vulnerability;
    return { id: f.id, supply, demand, base, trend, weather, grid: 0, solar, wind, baselineBattery: 0, mu, deficit: Math.max(0, -mu), sigma, sigmaSupply, sigmaDemand, rangeSupply: [Math.max(0, supply - z * sigmaSupply), supply + z * sigmaSupply], rangeDemand: [Math.max(0, demand - z * sigmaDemand), demand + z * sigmaDemand], lolp: risk(mu, sigma), dr, ev, battery, batteryTotal: battery, pvFlex: 0, network: 0, potential: dr + ev + battery, safe: 0, failure: 0, reserve: Math.max(0, -mu + z * sigma), gap: 0, priority, history, status: mu < 0 ? 'RENEWABLE DEFICIT' : 'SURPLUS', risk: 'LOW', remainingCapacity: 0, dispatch: { battery: 0, charge: 0, dr: 0, ev: 0, network: 0 }, used: 0, utilization: 0, remaining: 0, reserveShortfall: 0, ens: 0, reliability: 1, allocation: 0, gridAfter: 0, spill: 0, voltage: 1, loading: 0, criticalUnserved: 0, socAfter: u.soc[i], loss: 0, maxVoltage: 1, gridSupport: 0, evMinimum, evBasePower: evPower, evCharging: evPower, evEnergyRemaining: sum(f.ev.map(e => Math.max(0, e.energyRequired - e.energyDelivered))) };
}
/** Five independent 33-bus reference sections share the same 11-kV source: 161 unique buses.
 * Branch endpoints/ohms are case33bw; load scale, 11 kV and all ratings are synthetic.
 * A selected AC tie replaces receiver branch 6→26 with donor 6→receiver26. No mesh.
 * P2P is measured from the solved tie flow, never added as a fictitious kW switch resource.
 */
export function buildNetwork(rows: FeederResult[], c: Config, ties: TiePlan[] = []): Network {
    const buses: Network['buses'] = [{ id: 'S', p: 0, q: 0, feeder: -1 }], branches: Network['branches'] = [], pTotal = sum(reference.loads.map(l => l[0])), qTotal = sum(reference.loads.map(l => l[1]));
    rows.forEach((r, i) => {
        const f = c.feeders[i], served = r.demand - r.dispatch.dr - r.dispatch.ev - r.ens / c.dt, qLoad = Math.max(0, served) * Math.tan(Math.acos(c.pf)), prefix = f.id;
        for (let k = 2; k <= 33; k++)
            buses.push({ id: prefix + '-' + k, p: served * reference.loads[k - 1][0] / pTotal, q: qLoad * reference.loads[k - 1][1] / qTotal, feeder: i });
        const adjust = (bus: number, p: number) => { buses.find(b => b.id === prefix + '-' + bus)!.p += p; };
        adjust(8, -Math.max(0, r.solar - r.spill));
        adjust(14, -r.wind);
        adjust(18, r.dispatch.charge - r.dispatch.battery);
        for (const [a, b, R, X] of reference.branches) {
            if (a === 6 && b === 26 && ties.some(t => t.selected && t.to === i))
                continue;
            branches.push({ id: prefix + '-' + a + '-' + b, from: a === 1 ? 'S' : prefix + '-' + a, to: prefix + '-' + b, r: R, x: X, maxA: f.thermal / (Math.sqrt(3) * c.nominalKV), maxKVA: Math.min(f.thermal, f.transformer), feeder: i });
        }
    });
    for (const t of ties.filter(t => t.selected)) {
        const def = c.ties.find(x => x.id === t.id)!;
        branches.push({ id: t.id, from: c.feeders[t.from].id + '-6', to: c.feeders[t.to].id + '-26', r: def.r, x: def.x, maxA: t.cap / (Math.sqrt(3) * c.nominalKV), maxKVA: t.cap, feeder: -1, tie: t.id });
    }
    return { buses, branches, slack: 'S', kv: c.nominalKV, vmin: c.vmin, vmax: c.vmax, transformer: c.transformer };
}
const runFlow = (r: FeederResult[], c: Config, t: TiePlan[] = []) => bfs(buildNetwork(r, c, t));
function netDeficit(r: FeederResult, dt: number) { return r.demand - r.supply - r.dispatch.battery + r.dispatch.charge - r.dispatch.dr - r.dispatch.ev - r.ens / dt; }
function received(t: TiePlan[], flow: Flow, i: number) { return sum(t.filter(x => x.selected).map(x => { const b = flow.branches.find(b => b.id === x.id); return b ? (x.to === i ? b.pTo : x.from === i ? -b.pFrom : 0) : 0; })); }
function headroom(r: FeederResult, f: Feeder, c: Config) { return Math.max(0, r.demand * (1 - f.critical) - r.evBasePower - r.dispatch.dr - r.ens / c.dt); }
/** Iterative dispatch repair: curtail excess PV first, then only unprotected demand.
 * Failure to meet all checks returns an infeasible point; it is never executed.
 */
function repair(rows: FeederResult[], c: Config, ties: TiePlan[], gridAvailable: number) {
    let flow = runFlow(rows, c, ties), attempts = 0;
    for (; attempts < 160; attempts++) {
        if (flow.feasible && flow.sourceP <= gridAvailable + 1e-6)
            break;
        const over = [...flow.buses.filter(b => b.pu > c.vmax + 1e-7).map(b => b.feeder), ...flow.branches.filter(b => b.loading > 100 + 1e-6 && b.pFrom < 0).map(b => b.feeder)];
        let changed = false;
        for (const i of new Set(over)) {
            if (i < 0)
                continue;
            const r = rows[i];
            if (r.solar - r.spill > 1e-6) {
                r.spill += Math.min(r.solar - r.spill, Math.max(5, r.solar * .1));
                changed = true;
            }
        }
        if (changed) {
            flow = runFlow(rows, c, ties);
            continue;
        }
        if (flow.sourceP > gridAvailable + 1e-6) {
            const charging = rows.find(r => r.dispatch.charge > 1e-6);
            if (charging) {
                charging.dispatch.charge = Math.max(0, charging.dispatch.charge - (flow.sourceP - gridAvailable));
                flow = runFlow(rows, c, ties);
                continue;
            }
        }
        const bad = new Set<number>([...flow.buses.filter(b => b.pu < c.vmin - 1e-7).map(b => b.feeder), ...flow.branches.filter(b => b.loading > 100 + 1e-6).map(b => b.feeder)]);
        // A tie overload is resolved by restoring the original radial section, then re-solving.
        const badTies = flow.branches.filter(b => b.tie && b.loading > 100 + 1e-6);
        if (badTies.length) {
            for (const b of badTies) {
                ties.find(t => t.id === b.id)!.selected = false;
            }
            flow = runFlow(rows, c, ties);
            continue;
        }
        const candidates = rows.map((r, i) => ({ r, i, room: headroom(r, c.feeders[i], c) })).filter(x => x.room > 1e-6 && (bad.size === 0 || bad.has(x.i))).sort((a, b) => a.r.priority - b.r.priority || a.i - b.i);
        const target = candidates[0];
        if (!target)
            break;
        const delta = Math.min(target.room, Math.max(5, flow.sourceP - gridAvailable, (!flow.feasible ? target.r.demand * .05 : 0)));
        target.r.ens += delta * c.dt;
        flow = runFlow(rows, c, ties);
    }
    return { flow, attempts };
}
function screenTies(rows: FeederResult[], c: Config, u: Controls) {
    const plans: TiePlan[] = [], occupied = new Set<number>();
    const defs = [...c.ties].sort((a, b) => { const ia = c.feeders.findIndex(f => f.id === a.to), ib = c.feeders.findIndex(f => f.id === b.to); return rows[ib].priority - rows[ia].priority; });
    for (const d of defs) {
        let from = c.feeders.findIndex(f => f.id === d.from), to = c.feeders.findIndex(f => f.id === d.to);
        if (from < 0 || to < 0)
            throw Error('Invalid tie endpoints');
        if (netDeficit(rows[from], c.dt) > netDeficit(rows[to], c.dt))
            [from, to] = [to, from];
        const cap = Math.min(d.limit, c.feeders[from].transfer, c.feeders[to].transfer), surplus = Math.max(0, -netDeficit(rows[from], c.dt));
        const t: TiePlan = { id: d.id, from, to, cap, selected: false, flow: 0, received: 0, loss: 0, checks: [{ label: 'Tie permitted', passed: u.ties && d.enabled }, { label: 'Real renewable surplus after donor local actions', passed: surplus > 0 }, { label: 'Receiver has a residual deficit', passed: netDeficit(rows[to], c.dt) > 0 }, { label: 'Open 6→26 before closing donor6→receiver26; one source', passed: !occupied.has(to) }, { label: 'BFS voltages, branch currents and transformers', passed: false }, { label: 'Solved transfer within donor surplus / receiving limit', passed: false }] };
        if (t.checks.slice(0, 4).every(x => x.passed)) {
            t.selected = true;
            const flow = runFlow(rows, c, [...plans, t]), branch = flow.branches.find(b => b.id === t.id)!;
            t.checks[4].passed = flow.feasible;
            const exportTotal = sum([...plans, t].filter(x => x.selected && x.from === from).map(x => flow.branches.find(b => b.id === x.id)?.pFrom || 0));
            t.checks[5].passed = branch.pFrom > 0 && exportTotal <= surplus + 1e-6 && branch.pTo <= netDeficit(rows[to], c.dt) + 1e-6 && branch.loading <= 100 + 1e-6;
            t.selected = t.checks.every(x => x.passed);
            if (t.selected)
                occupied.add(to);
        }
        plans.push(t);
    }
    return plans;
}
function localDispatch(r: FeederResult, c: Config) { let need = r.deficit; const resources: [
    keyof Pick<FeederResult, 'battery' | 'dr' | 'ev'>,
    number
][] = [['battery', c.costs.battery], ['dr', c.costs.dr], ['ev', c.costs.ev]]; for (const [key] of resources.sort((a, b) => a[1] - b[1])) {
    const p = Math.min(need, r[key]);
    r.dispatch[key] = p;
    need -= p;
} }
export function evaluate(history: History, input: Controls, config = defaultConfig): Result {
    const c = { ...config, feeders: history.feeders };
    validate(c, input);
    const rows = c.feeders.map((f, i) => forecast(f, i, c, input));
    const baselineRows = structuredClone(rows), base = repair(baselineRows, c, [], input.gridAvailable);
    rows.forEach(r => localDispatch(r, c));
    const ties = screenTies(rows, c, input);
    // Surplus charging is separate from shortage flexibility and cannot coincide with discharge.
    const beforeCharge = runFlow(rows, c, ties);
    rows.forEach((r, i) => { if (r.dispatch.battery > 1e-9)
        return; const b = c.feeders[i].battery, surplus = Math.max(0, -netDeficit(r, c.dt) + received(ties, beforeCharge, i)); r.dispatch.charge = Math.min(surplus, b.chargeMax, (b.capacity * b.maxSoc / 100 - b.capacity * input.soc[i] / 100) / (c.dt * b.chargeEfficiency)); });
    const repaired = repair(rows, c, ties, input.gridAvailable), flow = repaired.flow;
    // Reject topology if later repair/charging would source P2P from upstream instead of donor surplus.
    let rerun = false;
    for (const t of ties.filter(t => t.selected)) {
        const donor = rows[t.from], exports = sum(ties.filter(x => x.selected && x.from === t.from).map(x => flow.branches.find(b => b.id === x.id)?.pFrom || 0));
        if (exports > Math.max(0, -netDeficit(donor, c.dt)) + 1e-6) {
            t.selected = false;
            rerun = true;
        }
    }
    const finalRepair = rerun ? repair(rows, c, ties, input.gridAvailable) : repaired, final = finalRepair.flow;
    ties.forEach(t => { const b = final.branches.find(b => b.id === t.id); t.flow = b?.pFrom || 0; t.received = b?.pTo || 0; t.loss = b?.loss || 0; });
    // Physically checked local capacity ceiling. No fixed kW credit for a switch.
    rows.forEach((r, i) => {
        const f = c.feeders[i];
        const at = (scale: number) => { const trial = structuredClone(rows), x = trial[i]; x.dispatch.battery = r.dispatch.battery + (r.battery - r.dispatch.battery) * scale; x.dispatch.dr = r.dispatch.dr + (r.dr - r.dispatch.dr) * scale; x.dispatch.ev = r.dispatch.ev + (r.ev - r.dispatch.ev) * scale; x.dispatch.charge = r.dispatch.charge * (1 - scale); return { trial, flow: runFlow(trial, c, ties) }; };
        let capacity = at(1), scale = 1;
        if (!capacity.flow.feasible) {
            let lo = 0, hi = 1;
            for (let k = 0; k < 12; k++) {
                const mid = (lo + hi) / 2, t = at(mid);
                if (t.flow.feasible)
                    lo = mid;
                else
                    hi = mid;
            }
            scale = lo;
            capacity = at(scale);
        }
        const x = capacity.trial[i];
        r.network = received(ties, final, i);
        r.dispatch.network = r.network;
        r.potential = r.dr + r.ev + r.battery + Math.max(0, r.network);
        r.safe = capacity.flow.feasible ? x.dispatch.battery + x.dispatch.dr + x.dispatch.ev + Math.max(0, received(ties, capacity.flow, i)) : 0;
        r.failure = risk(r.mu + r.safe, r.sigma);
        r.risk = r.failure > .2 ? 'HIGH' : r.failure > .05 ? 'MEDIUM' : 'LOW';
        r.gap = r.safe - r.deficit;
        r.used = r.dispatch.battery + r.dispatch.dr + r.dispatch.ev + Math.max(0, r.network);
        r.remainingCapacity = Math.max(0, r.safe - r.used);
        r.utilization = r.safe > 0 ? r.used / r.safe : 0;
        r.remaining = Math.max(0, r.deficit - r.used);
        r.reserveShortfall = Math.max(0, r.reserve - r.safe);
        r.gridSupport = Math.max(0, r.deficit - r.used);
        r.reliability = r.demand ? 1 - r.ens / (r.demand * c.dt) : 1;
        r.allocation = r.demand - r.dispatch.dr - r.dispatch.ev - r.ens / c.dt;
        const head = final.branches.find(b => b.id === f.id + '-1-2')!;
        r.gridAfter = head.pFrom;
        r.grid = base.flow.branches.find(b => b.id === f.id + '-1-2')!.pFrom;
        r.loss = sum(final.branches.filter(b => b.feeder === i).map(b => b.loss));
        r.voltage = Math.min(...final.buses.filter(b => b.feeder === i).map(b => b.pu));
        r.maxVoltage = Math.max(...final.buses.filter(b => b.feeder === i).map(b => b.pu));
        r.loading = Math.max(...final.branches.filter(b => b.feeder === i).map(b => b.loading));
        r.socAfter = input.soc[i] + (f.battery.chargeEfficiency * r.dispatch.charge * c.dt - r.dispatch.battery * c.dt / f.battery.efficiency) / f.battery.capacity * 100;
        r.evCharging -= r.dispatch.ev;
        r.criticalUnserved = Math.max(0, r.ens / c.dt - (r.demand * (1 - f.critical) - r.evBasePower - r.dispatch.dr));
    });
    const demand = sum(rows.map(r => r.demand)), ens = sum(rows.map(r => r.ens)), baselineENS = sum(baselineRows.map(r => r.ens)), physicalFeasible = final.feasible && final.sourceP <= input.gridAvailable + 1e-6 && rows.every(r => r.criticalUnserved < 1e-6) && c.feeders.every(f => f.ev.every(e => evCapability(e, c.dt).feasible));
    const gridShort = Math.max(0, final.sourceP - input.gridAvailable), criticalSupport = physicalFeasible ? 0 : gridShort;
    return { feeders: rows, ties, confidence: input.confidence, z: quantile[input.confidence], strictFeasible: rows.every(r => r.safe >= r.reserve), physicalFeasible, objective: sum(rows.map(r => r.dispatch.battery * c.costs.battery + r.dispatch.dr * c.costs.dr + r.dispatch.ev * c.costs.ev + r.ens * c.costs.ens)), solver: 'Sequential merit dispatch → topology candidates → BFS feasibility repair', totals: { supply: sum(rows.map(r => r.supply)), demand, deficit: sum(rows.map(r => r.deficit)), surplus: sum(rows.map(r => Math.max(0, r.mu))), safe: sum(rows.map(r => r.safe)), reserve: sum(rows.map(r => r.reserve)), ens, reliability: demand ? 1 - ens / (demand * c.dt) : 1, support: sum(rows.map(r => r.gridSupport)), criticalSupport, grid: base.flow.sourceP, gridAfter: final.sourceP }, internalBalance: final.sourceP <= 1e-6 && physicalFeasible, overallRisk: rows.some(r => r.risk === 'HIGH') ? 'HIGH' : rows.some(r => r.risk === 'MEDIUM') ? 'MEDIUM' : 'LOW', upstream: sum(rows.map(r => r.gridSupport)) > 1e-6, flow: final, baseline: base.flow, baselineENS, baselineReliability: demand ? 1 - baselineENS / (demand * c.dt) : 1, attempts: repaired.attempts + finalRepair.attempts };
}
export function feedback(history: History, u: Controls, result: Result, config = defaultConfig): {
    history: History;
    controls: Controls;
    blocked: string | null;
} {
    if (!result.physicalFeasible)
        return { history, controls: u, blocked: 'Execution withheld: network, source budget, critical loads or EV departure requirements are infeasible.' };
    const c = { ...config, feeders: history.feeders }, actualRows = structuredClone(result.feeders), records = actualRows.map((r, i) => { const sErr = (Math.sin((history.step + 1) * 1.71 + i) * .65 - .25) * r.sigmaSupply, dErr = Math.cos((history.step + 1) * 1.23 + i) * .5 * r.sigmaDemand; const renewable = Math.max(0, r.supply + sErr), load = Math.max(r.evMinimum, r.demand + dErr); r.solar = renewable * r.solar / Math.max(r.supply, 1e-9); r.wind = renewable - r.solar; r.supply = renewable; r.demand = load; r.ens = 0; r.spill = 0; return { id: r.id, forecast: result.feeders[i].mu, actual: renewable - load, error: renewable - load - result.feeders[i].mu, ens: 0, criticalUnserved: 0, supplyError: renewable - result.feeders[i].supply, demandError: load - result.feeders[i].demand }; });
    const ties = structuredClone(result.ties);
    let actual = repair(actualRows, c, ties, u.gridAvailable);
    for (const t of ties.filter(t => t.selected)) {
        const exports = sum(ties.filter(x => x.selected && x.from === t.from).map(x => actual.flow.branches.find(b => b.id === x.id)?.pFrom || 0));
        if (exports > Math.max(0, -netDeficit(actualRows[t.from], c.dt)) + 1e-6)
            t.selected = false;
    }
    actual = repair(actualRows, c, ties, u.gridAvailable);
    if (!actual.flow.feasible || actual.flow.sourceP > u.gridAvailable + 1e-6 || actualRows.some((r, i) => r.ens / c.dt > r.demand * (1 - c.feeders[i].critical) - r.evBasePower - r.dispatch.dr + 1e-6))
        return { history, controls: u, blocked: 'Actual-outcome BFS or protected-load check failed. No execution committed; upstream support is needed.' };
    const actualSoc = actualRows.map((r, i) => { const b = c.feeders[i].battery; return u.soc[i] + (b.chargeEfficiency * r.dispatch.charge * c.dt - r.dispatch.battery * c.dt / b.efficiency) / b.capacity * 100; });
    const feeders = history.feeders.map((f, i) => { const r = actualRows[i], rec = records[i]; rec.ens = r.ens; let shift = r.dispatch.ev; const ev = f.ev.map(e => { const a = evCapability(e, c.dt), reduction = Math.min(shift, a.flex); shift -= reduction; return { ...e, energyDelivered: Math.min(e.energyRequired, e.energyDelivered + (a.power - reduction) * c.dt), hoursRemaining: Math.max(0, e.hoursRemaining - c.dt) }; }); return { ...f, battery: { ...f.battery, soc: actualSoc[i] }, ev, errors: [...f.errors.slice(-23), { supply: rec.supplyError / (1 + u.cloud / 45), demand: rec.demandError / (1 + Math.abs(u.demand - 100) / 100), margin: rec.error }], curtailments: [...f.curtailments.slice(-c.historyWindow + 1), r.ens > 1e-6 ? 1 : 0] }; });
    const next = { ...u, hour: (u.hour + c.dt) % 24, soc: actualSoc }, nextHistory: History = { step: history.step + 1, feeders, sigmaTrend: history.sigmaTrend.map((s, i) => [...s.slice(-19), std(feeders[i].errors.map(e => e.supply * (1 + u.cloud / 45) - e.demand * (1 + Math.abs(u.demand - 100) / 100)))]), lastActual: records, cumulativeENS: history.cumulativeENS + sum(actualRows.map(r => r.ens)), cumulativeDemandEnergy: history.cumulativeDemandEnergy + sum(actualRows.map(r => r.demand)) * c.dt };
    return { history: nextHistory, controls: next, blocked: null };
}
