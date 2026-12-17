/** Balanced three-phase constant-PQ backward/forward sweep in SI units.
 * P/Q inputs are total three-phase kW/kVAr. Branch impedances are per-phase ohms.
 * Slack phase voltage = V_LL / sqrt(3). No meshed-network or dynamic-stability claim.
 */
export type Complex = {
    re: number;
    im: number;
};
export interface Bus {
    id: string;
    p: number;
    q: number;
    feeder: number;
}
export interface Branch {
    id: string;
    from: string;
    to: string;
    r: number;
    x: number;
    maxA: number;
    maxKVA: number;
    feeder: number;
    tie?: string;
}
export interface Network {
    buses: Bus[];
    branches: Branch[];
    slack: string;
    kv: number;
    vmin: number;
    vmax: number;
    transformer: number;
}
export interface Flow {
    converged: boolean;
    feasible: boolean;
    iterations: number;
    residualKW: number;
    sourceP: number;
    sourceQ: number;
    transformerLoading: number;
    lossKW: number;
    minV: number;
    maxV: number;
    maxCurrentLoading: number;
    issues: string[];
    buses: {
        id: string;
        pu: number;
        p: number;
        q: number;
        feeder: number;
    }[];
    branches: (Branch & {
        amps: number;
        loading: number;
        pFrom: number;
        pTo: number;
        qFrom: number;
        loss: number;
    })[];
}
const add = (a: Complex, b: Complex) => ({ re: a.re + b.re, im: a.im + b.im });
const sub = (a: Complex, b: Complex) => ({ re: a.re - b.re, im: a.im - b.im });
const mul = (a: Complex, b: Complex) => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
const abs = (a: Complex) => Math.hypot(a.re, a.im);
export function bfs(net: Network): Flow {
    const ids = net.buses.map(b => b.id), index = new Map(ids.map((id, i) => [id, i])), root = index.get(net.slack);
    if (root === undefined || new Set(ids).size !== ids.length)
        throw Error('Invalid buses');
    if (net.branches.length !== ids.length - 1)
        throw Error('BFS requires a radial connected tree');
    const children = ids.map(() => [] as {
        to: number;
        edge: number;
    }[]), parent = ids.map(() => -1);
    net.branches.forEach((b, j) => { const a = index.get(b.from), c = index.get(b.to); if (a === undefined || c === undefined || c === root || parent[c] !== -1 || b.r < 0 || b.x < 0)
        throw Error('Invalid radial branch'); parent[c] = a; children[a].push({ to: c, edge: j }); });
    const order = [root], edgeTo = ids.map(() => -1);
    for (let k = 0; k < order.length; k++)
        for (const x of children[order[k]]) {
            if (order.includes(x.to))
                throw Error('Cyclic topology');
            order.push(x.to);
            edgeTo[x.to] = x.edge;
        }
    if (order.length !== ids.length)
        throw Error('Disconnected topology');
    const base = net.kv * 1000 / Math.sqrt(3);
    let V = ids.map(() => ({ re: base, im: 0 })), curr = net.branches.map(() => ({ re: 0, im: 0 })), node = ids.map(() => ({ re: 0, im: 0 })), converged = false, iterations = 0;
    for (let iter = 0; iter < 150; iter++) {
        iterations = iter + 1;
        node = net.buses.map((b, i) => { const d = V[i].re ** 2 + V[i].im ** 2; if (d < base * base * .04)
            return { re: 1e12, im: 1e12 }; return { re: (b.p * V[i].re + b.q * V[i].im) * 1000 / 3 / d, im: (b.p * V[i].im - b.q * V[i].re) * 1000 / 3 / d }; });
        for (let k = order.length - 1; k > 0; k--) {
            const id = order[k];
            curr[edgeTo[id]] = { ...node[id] };
            node[parent[id]] = add(node[parent[id]], node[id]);
        }
        const next = V.map(v => ({ ...v }));
        next[root] = { re: base, im: 0 };
        for (let k = 1; k < order.length; k++) {
            const id = order[k], branch = net.branches[edgeTo[id]];
            next[id] = sub(next[parent[id]], mul({ re: branch.r, im: branch.x }, curr[edgeTo[id]]));
        }
        const change = Math.max(...next.map((v, i) => abs(sub(v, V[i])))) / base;
        V = next;
        if (!V.every(v => Number.isFinite(v.re) && Number.isFinite(v.im) && abs(v) < base * 3))
            break;
        if (change < 1e-10) {
            converged = true;
            break;
        }
    }
    const branches = net.branches.map((b, j) => { const a = index.get(b.from)!, t = index.get(b.to)!, conj = { re: curr[j].re, im: -curr[j].im }, start = mul(V[a], conj), end = mul(V[t], conj), amps = abs(curr[j]), pFrom = start.re * 3 / 1000, qFrom = start.im * 3 / 1000; return { ...b, amps, pFrom, pTo: end.re * 3 / 1000, qFrom, loss: 3 * amps * amps * b.r / 1000, loading: Math.max(amps / b.maxA, Math.hypot(pFrom, qFrom) / b.maxKVA) * 100 }; });
    const head = children[root].map(c => branches[c.edge]), sourceP = head.reduce((s, b) => s + b.pFrom, 0), sourceQ = head.reduce((s, b) => s + b.qFrom, 0), lossKW = branches.reduce((s, b) => s + b.loss, 0), residualKW = sourceP - net.buses.reduce((s, b) => s + b.p, 0) - lossKW, buses = net.buses.map((b, i) => ({ ...b, pu: abs(V[i]) / base }));
    const minV = Math.min(...buses.map(b => b.pu)), maxV = Math.max(...buses.map(b => b.pu)), transformerLoading = Math.hypot(sourceP, sourceQ) / net.transformer * 100, maxCurrentLoading = Math.max(0, ...branches.map(b => b.loading));
    const issues: string[] = [];
    if (!converged)
        issues.push('BFS did not converge');
    if (!Number.isFinite(residualKW) || Math.abs(residualKW) > 1e-4)
        issues.push('Power-balance residual exceeds tolerance');
    if (minV < net.vmin - 1e-7 || maxV > net.vmax + 1e-7)
        issues.push('Bus voltage limit');
    if (maxCurrentLoading > 100 + 1e-6)
        issues.push('Branch current / thermal limit');
    if (transformerLoading > 100 + 1e-6)
        issues.push('Substation transformer limit');
    return { converged, feasible: issues.length === 0, iterations, residualKW, sourceP, sourceQ, transformerLoading, lossKW, minV, maxV, maxCurrentLoading, issues, buses, branches };
}
