'use client';
import { useState } from 'react';
import type { Result } from '@/lib/feeder-flex/types';
import { CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';

const n = (v: number, d = 2) => Number.isFinite(v) ? v.toFixed(d) : '0.00';

// 15-Bus Radial Distribution System Coordinates
const bus15Points: Record<number, [number, number]> = {
    1: [40, 160],   // Substation / 11 kV Bus Infeed
    2: [115, 160],  // Main Feeder
    3: [195, 160],
    4: [275, 160],
    5: [355, 160],
    6: [435, 160],
    7: [515, 160],
    8: [595, 160],  // Feeder End / DER Hub
    9: [115, 85],   // Lateral from Bus 2
    10: [185, 85],
    11: [195, 235], // Lateral from Bus 3
    12: [265, 235],
    13: [335, 235],
    14: [435, 85],  // Lateral from Bus 6
    15: [505, 85]
};

// 14 Radial Branches in the 15-bus network
const branches15: [number, number][] = [
    [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8],
    [2, 9], [9, 10],
    [3, 11], [11, 12], [12, 13],
    [6, 14], [14, 15]
];

export default function FlowPanel({ result, selected }: {
    result: Result;
    selected: string;
}) {
    const [bus, setBus] = useState(8);
    const flow = result.flow;
    const index = result.feeders.findIndex(f => f.id === selected);
    const key = bus === 1 ? 'S' : selected + '-' + bus;
    const node = flow.buses.find(b => b.id === key);
    const incoming = flow.branches.find(b => b.to === key);

    return (
        <div className="ff-detail-grid">
            {/* 15-Bus Radial Topology & Bus Voltage Inspection */}
            <section className="ff-panel">
                <header>
                    <div>
                        <h3><b>{selected} · 15-bus load-flow view</b></h3>
                        <p className="ff-panel-sub">15-bus radial distribution network · Click any bus to inspect voltage and load state</p>
                    </div>
                    <span className={`ff-convergence-badge ${flow.converged ? 'converged' : 'not-converged'}`}>
                        {flow.converged ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
                        <b>{flow.converged ? 'BFS Converged' : 'Not Converged'}</b> · {flow.iterations} iters
                    </span>
                </header>

                <div style={{ overflowX: 'auto' }} className="ff-bus-svg-wrap">
                    <svg viewBox="0 0 660 310" style={{ width: '100%', minWidth: 520 }} aria-label={`${selected} 15-bus radial network`}>
                        {/* 14 Branches */}
                        {branches15.map(([fromId, toId]) => {
                            const pFrom = bus15Points[fromId];
                            const pTo = bus15Points[toId];
                            const branchId = `${selected}-${fromId}-${toId}`;
                            const branch = flow.branches.find(b => b.id === branchId || (fromId === 1 && b.id === `${selected}-1-2`));
                            const loading = branch?.loading || 0;
                            const isOverloaded = loading > 100;

                            return (
                                <g key={`${fromId}-${toId}`}>
                                    <path
                                        d={`M${pFrom[0]} ${pFrom[1]} L${pTo[0]} ${pTo[1]}`}
                                        stroke={isOverloaded ? '#ff6b6b' : '#339af0'}
                                        strokeWidth={fromId === 1 ? 3.5 : 2.5}
                                    />
                                    <title>{`Branch ${fromId}→${toId}: ${branch ? `${n(branch.amps)} A / ${n(branch.maxA)} A (${n(branch.loading)}%), ${n(branch.loss, 4)} kW loss` : 'Nominal branch'}`}</title>
                                </g>
                            );
                        })}

                        {/* 15 Buses */}
                        {Array.from({ length: 15 }, (_, i) => i + 1).map(id => {
                            const p = bus15Points[id] || [50 + id * 35, 160];
                            const busKey = id === 1 ? 'S' : `${selected}-${id}`;
                            const busNode = flow.buses.find(b => b.id === busKey);
                            const v = busNode?.pu || (id === 1 ? 1.0 : 0.99);
                            const isSelectedBus = id === bus;
                            const isVoltageIssue = v < 0.90 || v > 1.10;

                            return (
                                <g
                                    key={id}
                                    role="button"
                                    tabIndex={0}
                                    aria-label={`Inspect bus ${id}`}
                                    onClick={() => setBus(id)}
                                    onKeyDown={e => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            setBus(id);
                                        }
                                    }}
                                    style={{ cursor: 'pointer' }}
                                >
                                    <circle
                                        cx={p[0]}
                                        cy={p[1]}
                                        r={isSelectedBus ? 11 : 8}
                                        fill={isVoltageIssue ? '#ff6b6b' : isSelectedBus ? '#087f5b' : '#20c997'}
                                        stroke={isSelectedBus ? '#05513c' : '#1864ab'}
                                        strokeWidth={isSelectedBus ? '2.5' : '1.5'}
                                    />
                                    <text
                                        x={p[0]}
                                        y={id === 9 || id === 10 || id === 14 || id === 15 ? p[1] - 13 : p[1] + 20}
                                        textAnchor="middle"
                                        fill="#334155"
                                        fontSize="11"
                                        fontWeight="800"
                                    >
                                        {id === 1 ? '1 (Sub)' : id}
                                    </text>
                                    <text
                                        x={p[0]}
                                        y={id === 9 || id === 10 || id === 14 || id === 15 ? p[1] + 22 : p[1] - 12}
                                        textAnchor="middle"
                                        fill="#64748b"
                                        fontSize="9"
                                        fontWeight="600"
                                    >
                                        {v.toFixed(3)} pu
                                    </text>
                                </g>
                            );
                        })}

                        <text x="10" y="295" fill="#868e96" fontSize="11">
                            15-Bus Distribution Feeder · Bus 1 is 11-kV Substation Source · Bus 8 is Renewable Generation Node.
                        </text>
                    </svg>
                </div>

                {node && (
                    <div className="ff-bus-inspector-box">
                        <div className="ff-bus-inspector-header">
                            <span className="bus-tag">BUS INSPECTION: <b>Bus {bus}</b> ({key})</span>
                            <span className={`bus-voltage-status ${node.pu >= 0.95 && node.pu <= 1.05 ? 'status-good' : 'status-warn'}`}>
                                <b>{node.pu.toFixed(4)} pu</b> ({(node.pu * 11).toFixed(2)} kV)
                            </span>
                        </div>
                        <dl className="ff-bus-dl">
                            <div>
                                <dt><b>Bus Voltage:</b></dt>
                                <dd><b>{n(node.pu, 5)} pu</b></dd>
                            </div>
                            <div>
                                <dt><b>Net P / Q Demand:</b></dt>
                                <dd><b>{n(node.p)} kW</b> / <b>{n(node.q)} kVAr</b></dd>
                            </div>
                            <div>
                                <dt><b>Incoming Branch:</b></dt>
                                <dd>{incoming ? <b>{incoming.id}</b> : 'Substation Infeed'}</dd>
                            </div>
                            <div>
                                <dt><b>Branch Current:</b></dt>
                                <dd>{incoming ? <b>{n(incoming.amps)} A ({n(incoming.loading)}%)</b> : 'Source Transformer'}</dd>
                            </div>
                            <div>
                                <dt><b>Thermal Rating:</b></dt>
                                <dd>{incoming ? `${n(incoming.maxA)} A / ${n(incoming.maxKVA)} kVA` : '2200 kVA'}</dd>
                            </div>
                            <div>
                                <dt><b>Branch Losses:</b></dt>
                                <dd>{incoming ? `${n(incoming.loss, 4)} kW` : '0.0 kW'}</dd>
                            </div>
                        </dl>
                    </div>
                )}
            </section>

            {/* Baseline vs Proposed Dispatch Comparison Table */}
            <section className="ff-panel">
                <header>
                    <div>
                        <h3><b>Baseline → Proposed Case Comparison</b></h3>
                        <p className="ff-panel-sub">Same weather forecast, demand level, and upstream power budget</p>
                    </div>
                    <span className="ff-case-badge">
                        <ShieldCheck size={14} /> <b>BFS Checked</b>
                    </span>
                </header>

                <div className="ff-table-scroll">
                    <table>
                        <thead>
                            <tr>
                                <th><b>Physical Metric</b></th>
                                <th><b>Baseline (No Flex)</b></th>
                                <th><b>Proposed (Dispatched)</b></th>
                                <th><b>Impact / Change</b></th>
                            </tr>
                        </thead>
                        <tbody>
                            {[
                                ['Signed upstream grid flow', result.baseline.sourceP, flow.sourceP, 'kW', 2],
                                ['Expected ENS', result.baselineENS, result.totals.ens, 'kWh', 1],
                                ['System Reliability', result.baselineReliability * 100, result.totals.reliability * 100, '%', 1],
                                ['Network Real Losses', result.baseline.lossKW, flow.lossKW, 'kW', 2],
                                ['Minimum Bus Voltage', result.baseline.minV, flow.minV, 'pu', 4],
                                ['Worst Branch Loading', result.baseline.maxCurrentLoading, flow.maxCurrentLoading, '%', 1],
                                ['Transformer Loading', result.baseline.transformerLoading, flow.transformerLoading, '%', 1]
                            ].map(([label, a, b, unit, digits]) => {
                                const numA = Number(a);
                                const numB = Number(b);
                                const diff = numB - numA;
                                const isBetter = label === 'System Reliability' || label === 'Minimum Bus Voltage' ? diff >= 0 : diff <= 0;
                                return (
                                    <tr key={String(label)}>
                                        <td><b>{String(label)}</b></td>
                                        <td>{n(numA, Number(digits))} {String(unit)}</td>
                                        <td><b>{n(numB, Number(digits))} {String(unit)}</b></td>
                                        <td className={Math.abs(diff) < 1e-4 ? 'text-neutral' : isBetter ? 'text-supply' : 'text-deficit'}>
                                            <b>{diff > 0 ? '+' : ''}{n(diff, Number(digits))} {String(unit)}</b>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                <div className="ff-validation-summary-box">
                    <div className="validation-row">
                        <span><b>Power Balance Residual:</b></span>
                        <code>{n(flow.residualKW, 7)} kW</code>
                    </div>
                    <div className="validation-row">
                        <span><b>Proposed Network Feasibility:</b></span>
                        <strong className={flow.feasible ? 'text-supply' : 'text-deficit'}>
                            {flow.feasible ? 'All Voltage, Current, Branch & Transformer Checks Satisfied ✓' : flow.issues.join('; ')}
                        </strong>
                    </div>
                    <div className="validation-row">
                        <span><b>Baseline Unmanaged Network:</b></span>
                        <span>{result.baseline.feasible ? 'Satisfies limits' : 'Constraint violations: ' + result.baseline.issues.join('; ')}</span>
                    </div>
                </div>
            </section>
        </div>
    );
}
