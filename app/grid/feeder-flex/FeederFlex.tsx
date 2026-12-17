'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Play, RotateCcw, ChevronDown, ChevronUp, Activity, SlidersHorizontal, Zap, ShieldCheck, AlertTriangle, XCircle, ArrowDown, Battery, RefreshCw, Car, GitCompare, CheckCircle2 } from 'lucide-react';
import { defaultConfig, evaluate, feedback, initialControls, initialHistory, scenarioControls } from '@/lib/feeder-flex/engine';
import type { Controls, FeederResult, Result, Scenario } from '@/lib/feeder-flex/types';
import './feeder-flex.css';
import FlowPanel from './FlowPanel';

const fmt = (n: number, d = 1) => Number.isFinite(n) ? n.toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }) : 'Infeasible';
const percent = (n: number, d = 1) => Number.isFinite(n) ? (n * 100).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%' : '0.0%';

const steps = [
    'Ready',
    'Substation receives power',
    'Feeder-specific allocations',
    'Weather / meter inputs change',
    'Forecast ranges update',
    'Margins recalculate',
    'Deficits identified',
    'Resource capabilities calculated',
    'Risk and reserve calculated',
    'Merit dispatch selects resources',
    'BFS checks power transitions',
    'Network repair / constraint checks',
    'Actual outcome → feedback'
];

const scenarioNames: Record<Scenario, string> = {
    normal: 'A · Normal',
    drop: 'B · Renewable drop',
    stress: 'C · Demand + forecast error'
};

function Range({ row }: { row: FeederResult }) {
    const max = Math.max(row.rangeSupply[1], row.rangeDemand[1], 1) * 1.1;
    return (
        <div className="ff-ranges">
            {[
                ['Supply', row.supply, row.rangeSupply, '#087f5b', '#76dcbe'],
                ['Demand', row.demand, row.rangeDemand, '#1864ab', '#74c0fc']
            ].map(([label, value, range, color, lightColor]) => {
                const r = range as number[];
                const val = value as number;
                return (
                    <div key={String(label)} className="ff-range-item">
                        <div className="ff-range-header">
                            <span className="ff-range-name"><b>{String(label)}</b></span>
                            <b className="ff-range-val" style={{ color: String(color) }}>{fmt(val)} kW</b>
                        </div>
                        <div className="ff-range-track" style={{ background: '#e9ecef' }}>
                            <i style={{ left: `${Math.max(0, Math.min(100, 100 * r[0] / max))}%`, width: `${Math.max(0, Math.min(100, 100 * (r[1] - r[0]) / max))}%`, background: String(lightColor), opacity: 0.6 }} />
                            <em style={{ left: `${Math.max(0, Math.min(100, 100 * val / max))}%`, background: String(color) }} />
                        </div>
                        <div className="ff-range-footer">
                            <small>{fmt(r[0])} — {fmt(r[1])} kW</small>
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

export function Topology({ result, after, onSelect, selected, running }: {
    result: Result;
    after: boolean;
    onSelect: (id: string) => void;
    selected: string;
    running: boolean;
}) {
    const totalDemand = result.totals.demand;
    const totalSupply = result.totals.supply;
    const totalDeficit = result.totals.deficit;
    const totalDispatched = result.feeders.reduce((a, r) => a + r.used, 0);
    return (
        <div className="ff-topology-scroll">
            <svg viewBox="0 0 1160 410" className="ff-topology" aria-label="One substation, 11-kV bus and five feeder branches">
                <defs>
                    <marker id="ff-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M0 0 L10 5 L0 10" fill="#087f5b" />
                    </marker>
                    <marker id="ff-arrow-rev" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M0 0 L10 5 L0 10" fill="#e8590c" />
                    </marker>
                </defs>

                {/* ── HIGHLIGHTED TOTAL DEMAND BADGE (inside SVG, above substation) ── */}
                <rect x="385" y="0" width="390" height="16" rx="5" fill="#fff3bf" stroke="#f08c00" strokeWidth="1.2" />
                <text x="580" y="12" textAnchor="middle" fontWeight="800" fill="#e67700" fontSize="10.5">
                    <tspan fill="#862e9c" fontWeight="900">TOTAL DEMAND: </tspan>
                    <tspan fill="#1864ab" fontWeight="900">{fmt(totalDemand)} kW</tspan>
                    <tspan fill="#555" fontWeight="600"> · Supply </tspan>
                    <tspan fill="#087f5b" fontWeight="800">{fmt(totalSupply)} kW</tspan>
                    <tspan fill="#555" fontWeight="600"> · Deficit </tspan>
                    <tspan fill={totalDeficit > 0 ? '#c92a2a' : '#087f5b'} fontWeight="900">{fmt(totalDeficit)} kW</tspan>
                </text>

                {/* Substation Header Box */}
                <rect x="380" y="18" width="400" height="66" rx="12" className="ff-substation" />
                <text x="580" y="42" textAnchor="middle" className="ff-svg-title">REFERENCE SUBSTATION</text>
                <text x="580" y="64" textAnchor="middle" className="ff-svg-sub">
                    <tspan fontWeight="800" fill="#087f5b">{fmt(after ? result.totals.gridAfter : result.totals.grid)} kW</tspan> total split flow · <tspan fontWeight="700">{defaultConfig.transformer} kVA</tspan> transformer
                </text>

                {/* 11 kV Bus */}
                <path d="M580 84 V112 M90 112 H1070" className="ff-bus" />
                <text x="95" y="98" className="ff-svg-label">11 kV BUS · 50 Hz nominal</text>
                <text x="1065" y="98" textAnchor="end" className="ff-svg-status-text">
                    {after ? 'AFTER · PLANNED DISPATCH' : 'BEFORE DISPATCH'}
                </text>

                {/* 5 Feeders */}
                {result.feeders.map((r, i) => {
                    const x = 120 + i * 230;
                    const flow = after ? r.gridAfter : r.grid;
                    const isSelected = selected === r.id;
                    const speed = Math.max(0.6, 2.6 - Math.min(2.0, Math.abs(flow) / 200));

                    return (
                        <g key={r.id} className="ff-feeder-branch">
                            {/* ── DEMAND PILL above wire ── */}
                            <rect x={x - 58} y="114" width="116" height="20" rx="5"
                                fill="#fff3bf" stroke="#f08c00" strokeWidth="1.2" />
                            <text x={x} y="128" textAnchor="middle" fontWeight="900" fill="#862e9c" fontSize="10">
                                DEMAND · <tspan fill="#1864ab">{fmt(r.demand)} kW</tspan>
                            </text>

                            {/* Power drop line connecting 11kV bus to Feeder (Always pointing down) */}
                            <path
                                id={'ff-path-' + r.id}
                                d={`M${x} 134 V202`}
                                className="ff-wire"
                                style={{ strokeWidth: Math.max(2.5, Math.min(7, 2.5 + Math.abs(flow) / 120)) }}
                                markerEnd="url(#ff-arrow)"
                            />

                            {/* Continuous Animated Power Flow Particles (Always Moving Downward) */}
                            <circle r="4.5" fill="#087f5b">
                                <animateMotion
                                    dur={`${speed}s`}
                                    repeatCount="indefinite"
                                    path={`M${x} 134 V202`}
                                />
                            </circle>
                            <circle r="2.5" fill="#ffffff" opacity="0.9">
                                <animateMotion
                                    dur={`${speed}s`}
                                    repeatCount="indefinite"
                                    path={`M${x} 134 V202`}
                                />
                            </circle>
                            <circle r="3.5" fill="#20c997" opacity="0.7">
                                <animateMotion
                                    dur={`${speed}s`}
                                    begin={`${speed * 0.5}s`}
                                    repeatCount="indefinite"
                                    path={`M${x} 134 V202`}
                                />
                            </circle>

                            {/* Flow readout badge - always positive / plus */}
                            <rect x={x - 48} y="155" width="96" height="24" rx="6" fill="#ffffff" stroke="#0ca678" strokeWidth="1.5" />
                            <text x={x} y="171" textAnchor="middle" fontWeight="800" fill="#087f5b" fontSize="11.5">
                                +{fmt(Math.abs(flow))} kW
                            </text>

                            {/* Feeder Card */}
                            <g
                                role="button"
                                tabIndex={0}
                                aria-label={`Inspect ${r.id}`}
                                onClick={() => onSelect(r.id)}
                                onKeyDown={e => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        onSelect(r.id);
                                    }
                                }}
                                style={{ cursor: 'pointer' }}
                            >
                                <rect
                                    x={x - 105}
                                    y={207}
                                    width={210}
                                    height={184}
                                    rx={10}
                                    className={isSelected ? 'ff-feeder selected' : 'ff-feeder'}
                                />
                                <text x={x - 90} y={232} className="ff-svg-title">
                                    <tspan fontWeight="800">{r.id}</tspan> · {defaultConfig.feeders[i].kind}
                                </text>
                                <text x={x - 90} y={255} className="ff-svg-metric">
                                    Supply <tspan fontWeight="700">{fmt(r.supply)}</tspan> / demand <tspan fontWeight="700">{fmt(r.demand)}</tspan>
                                </text>
                                <text x={x - 90} y={276} className="ff-svg-metric">
                                    Margin <tspan fontWeight="700" fill={r.mu < 0 ? "#c92a2a" : "#087f5b"}>{fmt(r.mu)}</tspan> · safe <tspan fontWeight="700">{fmt(r.safe)} kW</tspan>
                                </text>
                                <text x={x - 90} y={297} className="ff-svg-metric">
                                    {after ? (
                                        <>Used <tspan fontWeight="700">{fmt(r.used)} kW</tspan> · ENS <tspan fontWeight="700" fill={r.ens > 0 ? "#c92a2a" : "#495057"}>{fmt(r.ens)} kWh</tspan></>
                                    ) : (
                                        <>Deficit <tspan fontWeight="700" fill={r.deficit > 0 ? "#c92a2a" : "#087f5b"}>{fmt(r.deficit)} kW</tspan></>
                                    )}
                                </text>
                                <text x={x - 90} y={318} className="ff-svg-metric">
                                    PV + wind <tspan fontWeight="700">{fmt(r.solar + r.wind)} kW</tspan>
                                </text>
                                <text x={x - 90} y={339} className="ff-svg-metric">
                                    BESS <tspan fontWeight="700">{fmt(after ? r.socAfter : r.socAfter - (defaultConfig.feeders[i].battery.chargeEfficiency * r.dispatch.charge - r.dispatch.battery / defaultConfig.feeders[i].battery.efficiency) / defaultConfig.feeders[i].battery.capacity * 100)}%</tspan> · priority <tspan fontWeight="600">{fmt(r.priority, 2)}</tspan>
                                </text>
                                <text
                                    x={x - 90}
                                    y={366}
                                    fontWeight="800"
                                    fontSize="10.5"
                                    fill={after ? (r.criticalUnserved > 0 ? '#c92a2a' : r.ens > 0 ? '#d9480f' : '#087f5b') : (r.deficit > 0 ? '#d9480f' : '#087f5b')}
                                >
                                    {after ? (r.criticalUnserved > 0 ? 'EXECUTION WITHHELD' : r.ens > 0 ? 'NON-CRITICAL SHORTFALL' : 'EXPECTED DEMAND COVERED') : r.status}
                                </text>
                            </g>
                        </g>
                    );
                })}
            </svg>

            {/* ── HIGHLIGHTED TOTAL DEMAND BANNER (HTML, below SVG) ── */}
            <div className="ff-topo-demand-banner">
                <span className="ff-topo-demand-label">📊 TOTAL SYSTEM DEMAND</span>
                <strong className="ff-topo-demand-val">{fmt(totalDemand)} kW</strong>
                <span className="ff-topo-sep">|</span>
                <span>Renewable Supply <b className="ff-topo-ok">{fmt(totalSupply)} kW</b></span>
                <span className="ff-topo-sep">|</span>
                <span>Net Deficit <b className={totalDeficit > 0 ? 'ff-topo-deficit' : 'ff-topo-ok'}>{fmt(totalDeficit)} kW</b></span>
                <span className="ff-topo-sep">|</span>
                <span>Flex Dispatched <b className="ff-topo-flex">{fmt(totalDispatched)} kW</b></span>
            </div>

            {/* ── PER-FEEDER ARCHITECTURE RESPONSE STRIP ── */}
            <div className="ff-topo-response-strip">
                <div className="ff-topo-response-title">
                    ⚡ ARCHITECTURE RESPONSE — HOW OUR SYSTEM RESOLVED EACH FEEDER&apos;S UNIQUE LOAD PROFILE
                </div>
                <div className="ff-topo-response-grid">
                    {result.feeders.map((r, i) => {
                        const bessD = r.dispatch.battery;
                        const drD = r.dispatch.dr;
                        const evD = r.dispatch.ev;
                        const rem = r.remaining;
                        const isFeasible = rem <= 0.05;
                        const fDef = defaultConfig.feeders[i];
                        const archDesc = fDef.kind === 'Rural'
                            ? 'High PV · Low EV · BESS + DR'
                            : fDef.kind === 'Peri-Urban'
                                ? 'Heavy EV · Wind + BESS'
                                : 'Mixed PV/Wind · Full flex';
                        return (
                            <div key={r.id}
                                className={`ff-topo-resp-card${selected === r.id ? ' resp-selected' : ''}`}
                                onClick={() => onSelect(r.id)}
                                style={{ cursor: 'pointer' }}
                            >
                                <div className="resp-head">
                                    <strong className="resp-fid">{r.id}</strong>
                                    <span className="resp-kind">{fDef.kind}</span>
                                    <span className="resp-arch-tag">{archDesc}</span>
                                </div>
                                <div className="resp-demand-row">
                                    <span className="resp-pill pill-demand"><b>DEMAND</b> {fmt(r.demand)} kW</span>
                                    <span className="resp-pill pill-supply"><b>RENEW</b> {fmt(r.supply)} kW</span>
                                    <span className={`resp-pill ${r.deficit > 0.05 ? 'pill-deficit' : 'pill-surplus'}`}>
                                        <b>{r.deficit > 0.05 ? 'DEFICIT' : 'SURPLUS'}</b> {fmt(Math.abs(r.deficit))} kW
                                    </span>
                                </div>
                                <div className="resp-dispatch-row">
                                    <span className="resp-pill pill-bess"><b>BESS</b> {fmt(bessD)} kW</span>
                                    <span className="resp-pill pill-dr"><b>DR</b> {fmt(drD)} kW</span>
                                    <span className="resp-pill pill-ev"><b>EV</b> {fmt(evD)} kW</span>
                                    <span className={`resp-pill ${isFeasible ? 'pill-ok' : 'pill-rem'}`}>
                                        <b>{isFeasible ? 'COVERED ✓' : 'NET DEFICIT'}</b> {isFeasible ? '' : fmt(rem) + ' kW'}
                                    </span>
                                </div>
                                <div className={`resp-verdict ${isFeasible ? 'verdict-ok' : 'verdict-warn'}`}>
                                    {isFeasible
                                        ? '✅ FEASIBLE — Flexibility fully resolved the demand gap'
                                        : `⚠ PARTIAL — ${fmt(rem)} kW remaining drawn from substation`}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}

export default function FeederFlex() {
    const [history, setHistory] = useState(initialHistory);
    const [controls, setControls] = useState(initialControls);
    const [selected, setSelected] = useState('F3');
    const [step, setStep] = useState(0);
    const [playing, setPlaying] = useState(false);
    const [message, setMessage] = useState('');
    const [drawer, setDrawer] = useState(true);

    const preview = useMemo(() => evaluate(history, controls), [history, controls]);
    const [run, setRun] = useState<{
        before: Result;
        after: Result;
        history: ReturnType<typeof initialHistory>;
        controls: Controls;
    } | null>(null);
    const applied = useRef(false);

    useEffect(() => {
        if (!playing || step >= 12) return;
        const timer = setTimeout(() => setStep(s => s + 1), 850);
        return () => clearTimeout(timer);
    }, [playing, step]);

    useEffect(() => {
        if (step !== 12 || !run || applied.current) return;
        applied.current = true;
        setPlaying(false);
        const f = feedback(run.history, run.controls, run.after);
        if (f.blocked) {
            setMessage(f.blocked);
        } else {
            setHistory(f.history);
            setControls(f.controls);
            setMessage(`Step ${f.history.step} recorded. Actual errors updated sigma and the rolling curtailment history. Next operating ranges are shown below.`);
        }
    }, [step, run]);

    function change(patch: Partial<Controls>) {
        setRun(null);
        setStep(0);
        setPlaying(false);
        setMessage('');
        setControls(c => ({ ...c, ...patch }));
    }

    function start(name?: Scenario) {
        const u = name ? scenarioControls(name, controls) : controls;
        setControls(u);
        setRun({
            before: evaluate(history, scenarioControls('normal', u)),
            after: evaluate(history, u),
            history: structuredClone(history),
            controls: structuredClone(u)
        });
        applied.current = false;
        setStep(1);
        setPlaying(true);
        setMessage('');
    }

    const result = run ? (step < 3 ? run.before : run.after) : preview;
    const after = !!run && step >= 9 && result.physicalFeasible;
    const row = result.feeders.find(f => f.id === selected)!;
    const i = result.feeders.findIndex(f => f.id === selected);
    const f = (run?.history || history).feeders[i];
    const u = run?.controls || controls;

    const fields: [keyof Controls, string, number, number, string][] = [
        ['cloud', 'Cloud cover', 0, 100, '%'],
        ['demand', 'Demand multiplier', 60, 180, '%'],
        ['meter', 'Smart-meter adjustment', 70, 130, '%'],
        ['temperature', 'Temperature vs 30°C baseline', 15, 45, '°C'],
        ['wind', 'Wind resource', 0, 150, '%'],
        ['hour', 'Hour of day', 0, 23, ':00'],
        ['gridAvailable', 'Available upstream power', 0, 3000, ' kW']
    ];

    const totals = result.totals;

    // Derived system-level indicators
    const totalAvailableFlexibility = result.feeders.reduce((acc, r) => acc + r.dr + r.battery + r.ev + Math.max(0, r.network), 0);
    const totalDispatchedFlexibility = result.feeders.reduce((acc, r) => acc + r.used, 0);
    const totalRemainingShortfall = result.feeders.reduce((acc, r) => acc + r.remaining, 0);

    const systemStatus = !result.physicalFeasible
        ? 'INFEASIBLE'
        : totals.ens > 0 || result.flow.maxCurrentLoading > 95 || result.flow.transformerLoading > 95 || !result.strictFeasible
            ? 'CONSTRAINED'
            : 'FEASIBLE';

    // Feeder-level split calculations
    const deficitTotal = row.deficit;
    const bessDispatched = row.dispatch.battery;
    const drDispatched = row.dispatch.dr;
    const evDispatched = row.dispatch.ev;
    const p2pDispatched = Math.max(0, row.network);
    const remainingDeficit = row.remaining;

    const bessPct = deficitTotal > 0 ? (bessDispatched / deficitTotal) * 100 : 0;
    const drPct = deficitTotal > 0 ? (drDispatched / deficitTotal) * 100 : 0;
    const evPct = deficitTotal > 0 ? (evDispatched / deficitTotal) * 100 : 0;
    const p2pPct = deficitTotal > 0 ? (p2pDispatched / deficitTotal) * 100 : 0;
    const remainingPct = deficitTotal > 0 ? (remainingDeficit / deficitTotal) * 100 : 0;

    // Power flow formula decomposition (e.g. 90 kW nominal + 2 kW input variability)
    const nominalPower = Math.max(0, row.demand - row.supply - (bessDispatched + drDispatched + evDispatched));
    const variabilityPower = row.gridAfter - nominalPower;

    const calculation: [string, string][] = [
        ['Substation Power Split & Input Uncertainty Formula', `Substation Infeed = ${fmt(nominalPower)} kW (Net Deficit) + ${fmt(Math.max(0, variabilityPower))} kW (Input Variability & Losses) = ${fmt(row.gridAfter)} kW split flow.`],
        ['P̂RES · Forecast Renewable Supply (No BESS/Grid)', `${fmt(row.solar)} kW PV + ${fmt(row.wind)} kW wind = ${fmt(row.supply)} kW. Battery discharge is excluded from generation.`],
        ['P̂Load · Forecast Demand', `${fmt(row.base)} kW baseline (inc. EV) + ${fmt(row.trend)} kW trend + ${fmt(row.weather)} kW weather dev = ${fmt(row.demand)} kW`],
        ['M̂ · Renewable Margin', `${fmt(row.supply)} kW − ${fmt(row.demand)} kW = ${fmt(row.mu)} kW`],
        ['D · Renewable Deficit', `max(0, ${fmt(row.demand)} − ${fmt(row.supply)}) = ${fmt(row.deficit)} kW`],
        ['Deficit Resolution Split', `${fmt(row.deficit)} kW Initial Deficit − ${fmt(bessDispatched)} kW BESS − ${fmt(drDispatched)} kW DR − ${fmt(evDispatched)} kW EV − ${fmt(p2pDispatched)} kW P2P = ${fmt(remainingDeficit)} kW Remaining Deficit`],
        ['BESS · Usable Discharge & SOC Limits', `min(${f.battery.maxPower} kW, (${fmt(f.battery.capacity * u.soc[i] / 100)} − ${fmt(f.battery.capacity * f.battery.minSoc / 100)} kWh) × ${f.battery.efficiency} / ${defaultConfig.dt}h) = ${fmt(row.battery)} kW available. Actual dispatch: ${fmt(bessDispatched)} kW. Post-dispatch SOC: ${fmt(row.socAfter)}%. (Charge and discharge are mutually exclusive).`],
        ['Demand Response (DR) · Flexible Fraction', `${f.dr.map(d => `${d.flexibleFraction * 100}% flex × ${fmt(d.load)} kW × ${d.participation * 100}% part × ${d.available * 100}% avail`).join(' + ')} → Available: ${fmt(row.dr)} kW (capped to non-critical headroom). Dispatched: ${fmt(drDispatched)} kW. Remaining DR: ${fmt(Math.max(0, row.dr - drDispatched))} kW.`],
        ['EV Flexibility · Energy Before Departure', `Baseline charging: ${fmt(row.evBasePower)} kW. Required minimum this interval: ${fmt(row.evMinimum)} kW. Available flexible shift: ${fmt(row.ev)} kW. Dispatched EV flex: ${fmt(evDispatched)} kW. Selected charging: ${fmt(row.evCharging)} kW. Remaining required energy before departure: ${fmt(row.evEnergyRemaining)} kWh.`],
        ['BFS 15-Bus Validation & Power Balance', `Feeder-head grid flow ${fmt(row.gridAfter)} kW + Renewables ${fmt(row.supply)} kW + BESS discharge ${fmt(bessDispatched)} kW − BESS charge ${fmt(row.dispatch.charge)} kW − Losses ${fmt(row.loss)} kW − PV curtailment ${fmt(row.spill)} kW = ${fmt(row.allocation)} kW served demand. Global solver residual: ${fmt(result.flow.residualKW, 7)} kW.`],
        ['Reserve & Risk', `Rreq = max(0, −(${fmt(row.mu)}) + ${fmt(result.z, 4)} × ${fmt(row.sigma, 2)}) = ${fmt(row.reserve)} kW. Safe ceiling Fsafe = ${fmt(row.safe)} kW. Gap G = ${fmt(row.gap)} kW. Pfailure = ${percent(row.failure)} (${row.risk}).`],
        ['ENS & System Reliability', `ENS = ${fmt(row.ens / defaultConfig.dt)} kW involuntary unserved × ${defaultConfig.dt} h = ${fmt(row.ens)} kWh. Reliability = 1 − (${fmt(row.ens)} kWh / (${fmt(row.demand)} kW × ${defaultConfig.dt} h)) = ${percent(row.reliability)}.`]
    ];

    return (
        <section className="ff" id="feeder-flexibility" aria-label="Feeder flexibility simulation">
            {/* Main Header */}
            <header className="ff-heading">
                <div>
                    <span className="grid-kicker">NEIGHBOURHOOD FLEXIBILITY · DYNAMIC GRID DASHBOARD</span>
                    <h2>Demand Analysis, Feeder Calculations & Flexibility Dispatch</h2>
                    <p>Substation 11 kV bus · 5 test feeders · 15-bus radial network · Dynamic calculations with input variability</p>
                </div>
                <div className="ff-header-badges">
                    <span className="ff-badge">11 kV Bus · 50 Hz Nominal</span>
                    <span className={`ff-status-pill status-${systemStatus.toLowerCase()}`}>
                        SYSTEM: <b>{systemStatus}</b>
                    </span>
                </div>
            </header>

            {/* Top Method Bar */}
            <div className="ff-method">
                <b>ENGINEERING MODEL:</b> Balanced 3-phase 15-bus BFS solver · Gaussian forecast errors · Substation split flow adjusted for input variability · Battery discharge separated from generation · Flexible-load DR · EV departure guarantee.
            </div>

            {/* Command & Control Bar */}
            <div className="ff-command">
                <label>
                    <b>Scenario</b>
                    <select aria-label="Feeder scenario" value={controls.scenario} disabled={playing} onChange={e => change(scenarioControls(e.target.value as Scenario, controls))}>
                        {Object.entries(scenarioNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                    </select>
                </label>
                <label>
                    <b>Forecast confidence</b>
                    <select aria-label="Forecast confidence" value={controls.confidence} disabled={playing} onChange={e => change({ confidence: Number(e.target.value) as Controls['confidence'] })}>
                        {[90, 95, 99].map(v => <option key={v} value={v}>{v}% · one-sided reserve</option>)}
                    </select>
                </label>
                <button className="grid-primary" onClick={() => start()} disabled={playing}>
                    <Play size={16} /> <b>Run scenario</b>
                </button>
                <button onClick={() => start('drop')} disabled={playing}>
                    <RefreshCw size={15} /> Run renewable variability
                </button>
                <button disabled={!run || step >= 12} onClick={() => setPlaying(p => !p)}>
                    {playing ? 'Pause' : 'Resume'}
                </button>
                <button aria-label="Reset feeder simulation" onClick={() => {
                    setHistory(initialHistory());
                    setControls(initialControls());
                    setStep(0);
                    setRun(null);
                    setPlaying(false);
                    setMessage('');
                    applied.current = false;
                }}>
                    <RotateCcw size={15} /> Reset
                </button>
            </div>

            {/* Expandable Scenario Inputs */}
            <details className="ff-controls">
                <summary>
                    <SlidersHorizontal size={16} /> <b>Scenario inputs & configurable equity weights</b>
                </summary>
                <div className="ff-control-grid">
                    {fields.map(([key, label, min, max, unit]) => (
                        <label key={key}>
                            <span>{label}</span>
                            <b>{String(controls[key])}{unit}</b>
                            <input
                                type="range"
                                aria-label={label}
                                min={min}
                                max={max}
                                step="1"
                                value={controls[key] as number}
                                disabled={playing}
                                onChange={e => change({ [key]: Number(e.target.value) })}
                            />
                        </label>
                    ))}
                    {controls.soc.map((soc, j) => (
                        <label key={j}>
                            <span>{defaultConfig.feeders[j].id} ({defaultConfig.feeders[j].kind}) Battery SOC</span>
                            <b>{fmt(soc)}%</b>
                            <input
                                type="range"
                                aria-label={`F${j + 1} battery SOC`}
                                min={defaultConfig.feeders[j].battery.minSoc}
                                max={defaultConfig.feeders[j].battery.maxSoc}
                                step="1"
                                disabled={playing}
                                value={soc}
                                onChange={e => change({ soc: controls.soc.map((s, k) => k === j ? Number(e.target.value) : s) })}
                            />
                        </label>
                    ))}
                    {(['history', 'critical', 'access'] as const).map(key => (
                        <label key={key}>
                            <span>{key} priority weight</span>
                            <input
                                type="number"
                                aria-label={`${key} priority weight`}
                                min="0"
                                max="2"
                                step=".025"
                                value={controls.weights[key]}
                                disabled={playing}
                                onChange={e => {
                                    const v = Number(e.target.value);
                                    if (Number.isFinite(v) && v >= 0 && v <= 2) {
                                        change({ weights: { ...controls.weights, [key]: v } });
                                    }
                                }}
                            />
                        </label>
                    ))}
                </div>
            </details>

            {/* Execution Step Bar */}
            <div className="ff-progress">
                <div>
                    <Activity size={17} />
                    <strong>{steps[step]}</strong>
                    <span>Step {step}/12</span>
                </div>
                <progress max="12" value={step} />
            </div>

            {message && <p role="status" className="ff-message">{message}</p>}

            {/* SECTION 11: SYSTEM-LEVEL SUMMARY */}
            <div className="ff-system-summary-container">
                <div className="ff-system-status-banner">
                    <div className="ff-status-icon-wrap">
                        {systemStatus === 'FEASIBLE' && <ShieldCheck size={28} className="icon-feasible" />}
                        {systemStatus === 'CONSTRAINED' && <AlertTriangle size={28} className="icon-constrained" />}
                        {systemStatus === 'INFEASIBLE' && <XCircle size={28} className="icon-infeasible" />}
                    </div>
                    <div className="ff-status-details">
                        <div className="ff-status-title-row">
                            <span className="ff-status-label">SYSTEM STATUS:</span>
                            <strong className={`ff-status-tag status-${systemStatus.toLowerCase()}`}>
                                {systemStatus}
                            </strong>
                        </div>
                        <p className="ff-status-desc">
                            {!result.physicalFeasible
                                ? 'Infeasible operation: Physical voltage, branch thermal constraints, or protected loads violated. Execution withheld.'
                                : totals.ens > 0
                                    ? 'Constrained operating point: Local flexibility and available upstream power are insufficient to cover full demand. Non-critical ENS incurred.'
                                    : 'Feasible and balanced: AC power flow converged. Voltage, thermal, and storage constraints fully satisfied.'}
                        </p>
                    </div>
                    <div className="ff-status-sub-stats">
                        <span><b>Residual:</b> {fmt(result.flow.residualKW, 5)} kW</span>
                        <span><b>Iterations:</b> {result.flow.iterations} BFS</span>
                    </div>
                </div>

                {/* System-Level Metrics Grid (10 Key Required Indicators) */}
                <div className="ff-summary-grid">
                    <div className="ff-metric-card">
                        <small><b>TOTAL DEMAND</b></small>
                        <strong className="text-demand">{fmt(totals.demand)} <span className="unit">kW</span></strong>
                        <span className="card-sub">Baseline + trend + dev</span>
                    </div>
                    <div className="ff-metric-card">
                        <small><b>TOTAL RENEWABLE SUPPLY</b></small>
                        <strong className="text-supply">{fmt(totals.supply)} <span className="unit">kW</span></strong>
                        <span className="card-sub">PV + Wind only</span>
                    </div>
                    <div className="ff-metric-card">
                        <small><b>TOTAL DEFICIT</b></small>
                        <strong className={totals.deficit > 0 ? "text-deficit" : "text-supply"}>
                            {fmt(totals.deficit)} <span className="unit">kW</span>
                        </strong>
                        <span className="card-sub">max(0, Demand − Supply)</span>
                    </div>
                    <div className="ff-metric-card">
                        <small><b>TOTAL AVAILABLE FLEXIBILITY</b></small>
                        <strong className="text-flex">{fmt(totalAvailableFlexibility)} <span className="unit">kW</span></strong>
                        <span className="card-sub">DR + BESS + EV + P2P</span>
                    </div>
                    <div className="ff-metric-card">
                        <small><b>TOTAL DISPATCHED FLEXIBILITY</b></small>
                        <strong className="text-dispatch">{fmt(totalDispatchedFlexibility)} <span className="unit">kW</span></strong>
                        <span className="card-sub">Activated flexibility</span>
                    </div>
                    <div className="ff-metric-card">
                        <small><b>REMAINING SHORTFALL</b></small>
                        <strong className={totalRemainingShortfall > 0 ? "text-deficit" : "text-supply"}>
                            {fmt(totalRemainingShortfall)} <span className="unit">kW</span>
                        </strong>
                        <span className="card-sub">Deficit − Dispatched</span>
                    </div>
                    <div className="ff-metric-card">
                        <small><b>EXPECTED ENS</b></small>
                        <strong className={totals.ens > 0 ? "text-deficit" : "text-neutral"}>
                            {fmt(totals.ens)} <span className="unit">kWh</span>
                        </strong>
                        <span className="card-sub">Reliability: <b>{percent(totals.reliability)}</b></span>
                    </div>
                    <div className="ff-metric-card">
                        <small><b>NETWORK LOSSES</b></small>
                        <strong className="text-neutral">{fmt(result.flow.lossKW, 2)} <span className="unit">kW</span></strong>
                        <span className="card-sub">Ohmic I²R dissipation</span>
                    </div>
                    <div className="ff-metric-card">
                        <small><b>MINIMUM VOLTAGE</b></small>
                        <strong className={result.flow.minV < defaultConfig.vmin ? "text-deficit" : "text-supply"}>
                            {fmt(result.flow.minV, 4)} <span className="unit">pu</span>
                        </strong>
                        <span className="card-sub">Limit: [{defaultConfig.vmin}, {defaultConfig.vmax}] pu</span>
                    </div>
                    <div className="ff-metric-card">
                        <small><b>MAXIMUM LOADING</b></small>
                        <strong className={result.flow.maxCurrentLoading > 100 ? "text-deficit" : result.flow.maxCurrentLoading > 80 ? "text-warning" : "text-supply"}>
                            {fmt(result.flow.maxCurrentLoading, 1)} <span className="unit">%</span>
                        </strong>
                        <span className="card-sub">Transformer: <b>{fmt(result.flow.transformerLoading, 1)}%</b></span>
                    </div>
                </div>
            </div>

            {/* SECTION 2: TOPOLOGY BUS DIAGRAM WITH CONTINUOUSLY ANIMATED ARROWS (CLEAN BOTTOM WITHOUT TIES) */}
            <div className="ff-section-block">
                <div className="ff-section-header">
                    <h3><b>REFERENCE SUBSTATION & 5-FEEDER 11-KV NETWORK</b></h3>
                    <span className="ff-live-indicator"><span className="pulse-dot" /> Continuous Power Flow Dynamics · Input Variability Formula Split</span>
                </div>
                <Topology
                    result={result}
                    after={after}
                    onSelect={setSelected}
                    selected={selected}
                    running={playing}
                />
            </div>

            {/* SECTION 2 & 10: 5 FEEDER COMPACT SUMMARY CARDS */}
            <div className="ff-section-block">
                <div className="ff-section-header">
                    <h3><b>FEEDER-BY-FEEDER DEMAND & OPERATING ENVELOPES</b></h3>
                    <span className="ff-section-sub">Select a feeder below to inspect detailed calculations and deficit splitting</span>
                </div>
                <div className="ff-envelope-grid">
                    {result.feeders.map((r, idx) => {
                        const isSelected = selected === r.id;
                        const fDef = defaultConfig.feeders[idx];
                        return (
                            <button
                                key={r.id}
                                className={'ff-envelope ' + (isSelected ? 'selected' : '')}
                                onClick={() => setSelected(r.id)}
                            >
                                <header>
                                    <div>
                                        <strong className="ff-feeder-title">{r.id}</strong>
                                        <span className="ff-feeder-type"> · {fDef.kind}</span>
                                    </div>
                                    <span className={`ff-feeder-badge ${r.deficit > 0 ? 'badge-deficit' : 'badge-surplus'}`}>
                                        <b>{r.deficit > 0 ? 'DEFICIT' : 'SURPLUS'}</b>
                                    </span>
                                </header>
                                <small className="ff-envelope-sub">Forecast ± zσ display · {result.confidence}% one-sided z</small>
                                <Range row={r} />
                                <dl className="ff-envelope-dl">
                                    <dt><b>DEMAND</b></dt>
                                    <dd><b>{fmt(r.demand)} kW</b></dd>
                                    <dt><b>RENEWABLE SUPPLY</b></dt>
                                    <dd className="text-supply"><b>{fmt(r.supply)} kW</b></dd>
                                    <dt><b>DEFICIT</b></dt>
                                    <dd className={r.deficit > 0 ? "text-deficit" : "text-supply"}><b>{fmt(r.deficit)} kW</b></dd>
                                    <dt><b>AVAILABLE FLEX</b></dt>
                                    <dd className="text-flex"><b>{fmt(r.dr + r.battery + r.ev + Math.max(0, r.network))} kW</b></dd>
                                    <dt><b>DISPATCHED FLEX</b></dt>
                                    <dd className="text-dispatch"><b>{fmt(r.used)} kW</b></dd>
                                    <dt><b>REMAINING DEFICIT</b></dt>
                                    <dd className={r.remaining > 0 ? "text-deficit" : "text-supply"}><b>{fmt(r.remaining)} kW</b></dd>
                                    <dt><b>Safe / reserve</b></dt>
                                    <dd>{fmt(r.safe)} / {fmt(r.reserve)} kW</dd>
                                    <dt><b>Gap G</b></dt>
                                    <dd className={r.gap < 0 ? 'negative' : 'positive'}><b>{fmt(r.gap)} kW</b></dd>
                                    <dt><b>Failure / risk</b></dt>
                                    <dd>{percent(r.failure)} · <b>{r.risk}</b></dd>
                                </dl>
                                <footer>
                                    <b>{r.gap < -.01 ? 'INSUFFICIENT — SUPPORT REQUIRED' : Math.abs(r.gap) < .01 ? 'OPERATING BOUNDARY' : 'FEASIBLE WITHIN SAFE CEILING'}</b>
                                </footer>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* SECTIONS 2, 3, 4, 5, 6, 7, 8: DETAILED DEMAND ANALYSIS & DEFICIT SPLIT FOR SELECTED FEEDER */}
            <div className="ff-selected-feeder-card">
                <div className="ff-selected-header">
                    <div className="ff-selected-title">
                        <span className="ff-selected-tag">SELECTED FEEDER ANALYSIS</span>
                        <h2><b>{selected} — {defaultConfig.feeders[i].kind.toUpperCase()}</b> ({defaultConfig.feeders[i].name})</h2>
                    </div>
                    <div className="ff-selected-chips">
                        <span className="ff-chip"><b>Demand:</b> {fmt(row.demand)} kW</span>
                        <span className="ff-chip"><b>Renewables:</b> {fmt(row.supply)} kW</span>
                        <span className={`ff-chip ${row.deficit > 0 ? 'chip-deficit' : 'chip-surplus'}`}>
                            <b>Deficit:</b> {fmt(row.deficit)} kW
                        </span>
                        <span className="ff-chip"><b>Substation Infeed:</b> {fmt(row.gridAfter)} kW</span>
                    </div>
                </div>

                {/* SECTION 2: THE 6-STEP DEMAND & DISPATCH PIPELINE */}
                <div className="ff-pipeline-wrap">
                    <h4 className="ff-subheading"><b>FEEDER DEMAND-TO-DEFICIT CALCULATION PIPELINE</b></h4>
                    <div className="ff-pipeline-steps">
                        <div className="ff-step-box step-demand">
                            <span className="step-num">STEP 1</span>
                            <span className="step-label"><b>DEMAND</b></span>
                            <strong className="step-val">{fmt(row.demand)} kW</strong>
                            <small>Base: {fmt(row.base)} kW</small>
                        </div>
                        <div className="ff-step-arrow"><ArrowDown size={18} /></div>

                        <div className="ff-step-box step-supply">
                            <span className="step-num">STEP 2</span>
                            <span className="step-label"><b>RENEWABLE SUPPLY</b></span>
                            <strong className="step-val">{fmt(row.supply)} kW</strong>
                            <small>PV {fmt(row.solar)} + Wind {fmt(row.wind)}</small>
                        </div>
                        <div className="ff-step-arrow"><ArrowDown size={18} /></div>

                        <div className="ff-step-box step-deficit">
                            <span className="step-num">STEP 3</span>
                            <span className="step-label"><b>DEFICIT</b></span>
                            <strong className="step-val">{fmt(row.deficit)} kW</strong>
                            <small>Margin: {fmt(row.mu)} kW</small>
                        </div>
                        <div className="ff-step-arrow"><ArrowDown size={18} /></div>

                        <div className="ff-step-box step-avail">
                            <span className="step-num">STEP 4</span>
                            <span className="step-label"><b>AVAILABLE FLEXIBILITY</b></span>
                            <strong className="step-val">{fmt(row.dr + row.battery + row.ev + Math.max(0, row.network))} kW</strong>
                            <small>BESS + DR + EV</small>
                        </div>
                        <div className="ff-step-arrow"><ArrowDown size={18} /></div>

                        <div className="ff-step-box step-dispatch">
                            <span className="step-num">STEP 5</span>
                            <span className="step-label"><b>DISPATCH</b></span>
                            <strong className="step-val">{fmt(row.used)} kW</strong>
                            <small>Activated flexibility</small>
                        </div>
                        <div className="ff-step-arrow"><ArrowDown size={18} /></div>

                        <div className="ff-step-box step-remaining">
                            <span className="step-num">STEP 6</span>
                            <span className="step-label"><b>REMAINING DEFICIT</b></span>
                            <strong className="step-val">{fmt(row.remaining)} kW</strong>
                            <small>Grid / ENS: {fmt(row.ens)} kWh</small>
                        </div>
                    </div>
                </div>

                {/* SECTION 4: HOW THE DEFICIT IS BEING SPLIT (VALUES & PERCENTAGES) */}
                <div className="ff-deficit-split-section">
                    <div className="ff-split-header">
                        <div>
                            <h4 className="ff-subheading"><b>DEFICIT ALLOCATION & FLEXIBILITY CONTRIBUTION SPLIT</b></h4>
                            <p>Division of <b>{selected}</b> renewable deficit (<b>{fmt(row.deficit)} kW</b>) across flexibility resources</p>
                        </div>
                        <div className="ff-split-total-badge">
                            <b>INITIAL DEFICIT: {fmt(row.deficit)} kW</b>
                        </div>
                    </div>

                    {/* Proportional Stacked Breakdown Bar */}
                    <div className="ff-stacked-bar-container">
                        <div className="ff-stacked-bar">
                            {bessDispatched > 0 && (
                                <div
                                    className="bar-segment bar-bess"
                                    style={{ width: `${Math.max(3, bessPct)}%` }}
                                    title={`BESS: ${fmt(bessDispatched)} kW (${fmt(bessPct)}%)`}
                                >
                                    <span>BESS {fmt(bessPct)}%</span>
                                </div>
                            )}
                            {drDispatched > 0 && (
                                <div
                                    className="bar-segment bar-dr"
                                    style={{ width: `${Math.max(3, drPct)}%` }}
                                    title={`DR: ${fmt(drDispatched)} kW (${fmt(drPct)}%)`}
                                >
                                    <span>DR {fmt(drPct)}%</span>
                                </div>
                            )}
                            {evDispatched > 0 && (
                                <div
                                    className="bar-segment bar-ev"
                                    style={{ width: `${Math.max(3, evPct)}%` }}
                                    title={`EV: ${fmt(evDispatched)} kW (${fmt(evPct)}%)`}
                                >
                                    <span>EV {fmt(evPct)}%</span>
                                </div>
                            )}
                            {p2pDispatched > 0 && (
                                <div
                                    className="bar-segment bar-p2p"
                                    style={{ width: `${Math.max(3, p2pPct)}%` }}
                                    title={`P2P: ${fmt(p2pDispatched)} kW (${fmt(p2pPct)}%)`}
                                >
                                    <span>P2P {fmt(p2pPct)}%</span>
                                </div>
                            )}
                            {remainingDeficit > 0 && (
                                <div
                                    className="bar-segment bar-remaining"
                                    style={{ width: `${Math.max(3, remainingPct)}%` }}
                                    title={`Remaining: ${fmt(remainingDeficit)} kW (${fmt(remainingPct)}%)`}
                                >
                                    <span>Remaining {fmt(remainingPct)}%</span>
                                </div>
                            )}
                            {deficitTotal <= 0 && (
                                <div className="bar-segment bar-surplus" style={{ width: '100%' }}>
                                    <span>No Deficit · Feeder in Renewable Surplus (+{fmt(row.mu)} kW)</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* 5 Dedicated Resource Split Cards */}
                    <div className="ff-split-cards-grid">
                        {/* 1. BESS */}
                        <div className="ff-split-card card-bess">
                            <div className="ff-split-card-title">
                                <Battery size={18} />
                                <b>BESS (Battery Storage)</b>
                            </div>
                            <div className="ff-split-numbers">
                                <strong>{fmt(bessDispatched)} <span className="unit">kW</span></strong>
                                <span className="ff-pct-badge">{fmt(bessPct)}%</span>
                            </div>
                            <div className="ff-split-meta">
                                <span><b>Available:</b> {fmt(row.battery)} kW</span>
                                <span><b>Capacity:</b> {f.battery.capacity} kWh</span>
                                <span><b>SOC:</b> {fmt(u.soc[i])}% → <b>{fmt(row.socAfter)}%</b></span>
                                <span><b>Max Discharge:</b> {f.battery.maxPower} kW</span>
                                <span><b>Efficiency:</b> {f.battery.efficiency * 100}%</span>
                                <small className="meta-note">✓ Battery discharge excluded from renewable supply</small>
                            </div>
                        </div>

                        {/* 2. DEMAND RESPONSE */}
                        <div className="ff-split-card card-dr">
                            <div className="ff-split-card-title">
                                <Zap size={18} />
                                <b>Demand Response (DR)</b>
                            </div>
                            <div className="ff-split-numbers">
                                <strong>{fmt(drDispatched)} <span className="unit">kW</span></strong>
                                <span className="ff-pct-badge">{fmt(drPct)}%</span>
                            </div>
                            <div className="ff-split-meta">
                                <span><b>Available DR:</b> {fmt(row.dr)} kW</span>
                                <span><b>Participating Load:</b> {fmt(f.dr.reduce((a, b) => a + b.load, 0))} kW</span>
                                <span><b>Flexible Fraction:</b> {f.dr[0]?.flexibleFraction * 100}%</span>
                                <span><b>Remaining DR:</b> {fmt(Math.max(0, row.dr - drDispatched))} kW</span>
                                <span><b>Participation:</b> {f.dr[0]?.participation * 100}%</span>
                                <small className="meta-note">✓ Capped to non-critical, non-EV load headroom</small>
                            </div>
                        </div>

                        {/* 3. EV FLEXIBILITY */}
                        <div className="ff-split-card card-ev">
                            <div className="ff-split-card-title">
                                <Car size={18} />
                                <b>EV Flexibility</b>
                            </div>
                            <div className="ff-split-numbers">
                                <strong>{fmt(evDispatched)} <span className="unit">kW</span></strong>
                                <span className="ff-pct-badge">{fmt(evPct)}%</span>
                            </div>
                            <div className="ff-split-meta">
                                <span><b>Available EV Flex:</b> {fmt(row.ev)} kW</span>
                                <span><b>Current EV Charging:</b> {fmt(row.evCharging)} kW</span>
                                <span><b>Base EV Power:</b> {fmt(row.evBasePower)} kW</span>
                                <span><b>Energy Still Required:</b> {fmt(row.evEnergyRemaining)} kWh</span>
                                <span><b>Interval Minimum:</b> {fmt(row.evMinimum)} kW</span>
                                <small className="meta-note">✓ Guarantees full charge before departure</small>
                            </div>
                        </div>

                        {/* 4. SUBSTATION SPLIT & VARIABILITY */}
                        <div className="ff-split-card card-p2p">
                            <div className="ff-split-card-title">
                                <GitCompare size={18} />
                                <b>Substation Split & Variability</b>
                            </div>
                            <div className="ff-split-numbers">
                                <strong>{fmt(row.gridAfter)} <span className="unit">kW</span></strong>
                                <span className="ff-pct-badge">{fmt(row.demand > 0 ? (row.gridAfter / row.demand) * 100 : 0)}%</span>
                            </div>
                            <div className="ff-split-meta">
                                <span><b>Net Infeed Required:</b> {fmt(nominalPower)} kW</span>
                                <span><b>Variability & Losses:</b> +{fmt(Math.max(0, variabilityPower))} kW</span>
                                <span><b>Reserve Requirement:</b> {fmt(row.reserve)} kW</span>
                                <span><b>Feeder Losses:</b> {fmt(row.loss, 3)} kW</span>
                                <small className="meta-note">✓ Passes formula-adjusted power flow</small>
                            </div>
                        </div>

                        {/* 5. REMAINING DEFICIT */}
                        <div className="ff-split-card card-remaining">
                            <div className="ff-split-card-title">
                                <AlertTriangle size={18} />
                                <b>Remaining Deficit / Shortfall</b>
                            </div>
                            <div className="ff-split-numbers">
                                <strong className={remainingDeficit > 0 ? "text-deficit" : "text-supply"}>
                                    {fmt(remainingDeficit)} <span className="unit">kW</span>
                                </strong>
                                <span className="ff-pct-badge">{fmt(remainingPct)}%</span>
                            </div>
                            <div className="ff-split-meta">
                                <span><b>Grid Support Needed:</b> {fmt(row.gridSupport)} kW</span>
                                <span><b>Realized ENS:</b> {fmt(row.ens)} kWh</span>
                                <span><b>Reliability:</b> {percent(row.reliability)}</span>
                                <span><b>Critical Protected:</b> {row.criticalUnserved < 1e-6 ? '100% Protected ✓' : 'Unmet'}</span>
                                <small className="meta-note">✓ Unserved non-critical demand energy</small>
                            </div>
                        </div>
                    </div>
                </div>

                {/* SECTION 3 & 12: TRANSPARENT MATHEMATICAL CALCULATION STEP-BY-STEP */}
                <div className="ff-calculation-drawer-section">
                    <button
                        className="ff-drawer-toggle"
                        onClick={() => setDrawer(d => !d)}
                        aria-expanded={drawer}
                    >
                        <div className="ff-drawer-title">
                            <CheckCircle2 size={18} />
                            <h3><b>{selected} · Show calculation</b></h3>
                            <span className="ff-calc-badge">Input → Formula → Result</span>
                        </div>
                        {drawer ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
                    </button>

                    {drawer && (
                        <div className="ff-calculations-grid">
                            {calculation.map(([label, value]) => (
                                <div key={label} className="ff-calc-item">
                                    <strong className="ff-calc-label">{label}</strong>
                                    <p className="ff-calc-body">{value}</p>
                                </div>
                            ))}
                            <div className="ff-calc-item ff-calc-summary-item">
                                <strong className="ff-calc-label">Dispatch Heuristic & BFS Validation Summary</strong>
                                <p className="ff-calc-body">
                                    Merit order dispatch selects resources in configured cost order: BESS → DR → EV.
                                    Every candidate state is physically solved and checked against 15-bus voltage limits [0.90, 1.10] pu, branch current limits, and transformer ratings.
                                </p>
                                <p className="ff-calc-body">
                                    <b>Objective Cost:</b> {fmt(result.objective, 2)} units · <b>Repair Iterations:</b> {result.attempts} · <b>Status:</b> {result.flow.feasible ? 'Physically Feasible ✓' : 'Constraints Binding ×'}
                                </p>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* SECTION 9: 15-BUS BFS LOAD FLOW VIEW & BASELINE COMPARISON */}
            <FlowPanel result={result} selected={selected} />

            {/* SECTION 10 & MATRIX: FEEDER FLEXIBILITY MATRIX */}
            <section className="ff-panel">
                <header>
                    <h3><b>Feeder flexibility matrix</b></h3>
                    <span>All power in kW · ENS in kWh · Confidence {result.confidence}%</span>
                </header>
                <div className="ff-table-scroll">
                    <table>
                        <thead>
                            <tr>
                                {['Feeder / Type', 'Demand', 'Renewables', 'Margin', 'Deficit', 'BESS', 'DR', 'EV', 'Dispatched', 'Remaining', 'Safe', 'Reserve', 'ENS', 'Reliability', 'Status'].map(h => (
                                    <th key={h}><b>{h}</b></th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {result.feeders.map((r, j) => {
                                const isSel = r.id === selected;
                                return (
                                    <tr key={r.id} className={isSel ? 'selected' : ''}>
                                        <td>
                                            <button className="ff-row-btn" onClick={() => setSelected(r.id)}>
                                                <b>{r.id}</b> · {defaultConfig.feeders[j].kind}
                                            </button>
                                        </td>
                                        <td><b>{fmt(r.demand)}</b></td>
                                        <td className="text-supply"><b>{fmt(r.supply)}</b></td>
                                        <td className={r.mu < 0 ? 'text-deficit' : 'text-supply'}><b>{fmt(r.mu)}</b></td>
                                        <td className={r.deficit > 0 ? 'text-deficit' : 'text-supply'}><b>{fmt(r.deficit)}</b></td>
                                        <td>{fmt(r.dispatch.battery)}</td>
                                        <td>{fmt(r.dispatch.dr)}</td>
                                        <td>{fmt(r.dispatch.ev)}</td>
                                        <td className="text-dispatch"><b>{fmt(r.used)}</b></td>
                                        <td className={r.remaining > 0 ? 'text-deficit' : 'text-supply'}><b>{fmt(r.remaining)}</b></td>
                                        <td>{fmt(r.safe)}</td>
                                        <td>{fmt(r.reserve)}</td>
                                        <td>{fmt(r.ens)}</td>
                                        <td><b>{percent(r.reliability)}</b></td>
                                        <td>
                                            <span className={`matrix-status-pill ${r.remaining > 0.01 ? 'pill-shortfall' : 'pill-ok'}`}>
                                                {r.remaining > 0.01 ? 'Shortfall' : r.status}
                                            </span>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </section>

            {/* UNCERTAINTY & HISTORICAL FEEDBACK INSPECTOR */}
            <div className="ff-detail-grid">
                <section className="ff-panel">
                    <header>
                        <h3><b>{selected} · uncertainty & feedback</b></h3>
                        <span><b>σM: {fmt(row.sigma, 2)} kW</b></span>
                    </header>
                    <p>Conditional synthetic error history · supply error − demand error · kW</p>
                    <svg viewBox="0 0 600 150" className="ff-chart" role="img" aria-label={`${selected} historical margin forecast errors`}>
                        <line x1="15" y1="75" x2="590" y2="75" stroke="#adb5bd" strokeDasharray="3 3" />
                        {f.errors.map((e, j) => {
                            const v = e.supply * (1 + u.cloud / 45) - e.demand * (1 + Math.abs(u.demand - 100) / 100);
                            const h = v / Math.max(row.sigma * 3, 1) * 60;
                            return (
                                <rect
                                    key={j}
                                    x={20 + j * 23}
                                    y={Math.min(75, 75 - h)}
                                    width="14"
                                    height={Math.max(2, Math.abs(h))}
                                    fill={v < 0 ? '#ff922b' : '#20c997'}
                                    rx="2"
                                >
                                    <title>{`Sample ${j + 1}: ${fmt(v, 3)} kW`}</title>
                                </rect>
                            );
                        })}
                        <text x="15" y="145" fill="#868e96" fontSize="10">Older observations</text>
                        <text x="585" y="145" textAnchor="end" fill="#868e96" fontSize="10">Recent</text>
                    </svg>
                    <div className="ff-sigma-trend">
                        <strong>Recorded σ trend:</strong>
                        {history.sigmaTrend[i].map((v, j) => <span key={j}>{fmt(v, 2)}</span>)}
                    </div>
                    {history.lastActual?.[i] && (
                        <p className="ff-feedback">
                            Last actual margin <b>{fmt(history.lastActual[i].actual)} kW</b> vs forecast <b>{fmt(history.lastActual[i].forecast)} kW</b> · error <b>{fmt(history.lastActual[i].error)} kW</b> · realized ENS <b>{fmt(history.lastActual[i].ens)} kWh</b>.
                        </p>
                    )}
                </section>

                <section className="ff-panel">
                    <header>
                        <h3><b>Feeder Operational Parameters & Limits</b></h3>
                        <span>11 kV Nominal</span>
                    </header>
                    <div className="ff-bus-inspector-box" style={{ marginTop: 0 }}>
                        <dl className="ff-bus-dl" style={{ gridTemplateColumns: '1fr 1fr' }}>
                            <div>
                                <dt><b>Feeder Type:</b></dt>
                                <dd><b>{defaultConfig.feeders[i].kind}</b> ({defaultConfig.feeders[i].name})</dd>
                            </div>
                            <div>
                                <dt><b>Thermal Rating:</b></dt>
                                <dd><b>{f.thermal} kVA</b> ({((f.thermal / (Math.sqrt(3) * 11)).toFixed(1))} A)</dd>
                            </div>
                            <div>
                                <dt><b>BESS Rating:</b></dt>
                                <dd><b>{f.battery.maxPower} kW</b> / {f.battery.capacity} kWh</dd>
                            </div>
                            <div>
                                <dt><b>Critical Load Share:</b></dt>
                                <dd><b>{(f.critical * 100).toFixed(0)}%</b> (Protected)</dd>
                            </div>
                            <div>
                                <dt><b>Solar Installed:</b></dt>
                                <dd><b>{f.solar} kW</b> (Bus 8)</dd>
                            </div>
                            <div>
                                <dt><b>Wind Installed:</b></dt>
                                <dd><b>{f.wind} kW</b></dd>
                            </div>
                        </dl>
                    </div>
                    <p className="ff-note" style={{ margin: '10px 0 0' }}>
                        All parameters derived dynamically through the engineering solver. Unprotected demand is prioritized by equity and historical shortfall weights.
                    </p>
                </section>
            </div>
        </section>
    );
}
