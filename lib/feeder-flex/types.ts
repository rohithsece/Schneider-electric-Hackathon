import type { Flow } from './bfs';
export type Scenario = 'normal' | 'drop' | 'stress';
export interface EV {
    power: number;
    maxPower: number;
    energyRequired: number;
    hoursRemaining: number;
    energyDelivered: number;
    available: number;
}
export interface Feeder {
    id: string;
    kind: 'Rural' | 'Semi-Rural' | 'Peri-Urban';
    name: string;
    base: number;
    grid: number;
    solar: number;
    wind: number;
    trend: number;
    weatherSensitivity: number;
    eveningPeak: number;
    loadProfile: number[];
    battery: {
        capacity: number;
        soc: number;
        minSoc: number;
        maxSoc: number;
        maxPower: number;
        chargeMax: number;
        efficiency: number;
        chargeEfficiency: number;
    };
    ev: EV[];
    dr: {
        load: number;
        flexibleFraction: number;
        participation: number;
        available: number;
    }[];
    critical: number;
    vulnerability: number;
    curtailments: number[];
    thermal: number;
    transformer: number;
    transfer: number;
    errors: {
        supply: number;
        demand: number;
        margin: number;
    }[];
}
export interface Config {
    feeders: Feeder[];
    ties: {
        id: string;
        from: string;
        to: string;
        limit: number;
        enabled: boolean;
        r: number;
        x: number;
    }[];
    transformer: number;
    gridAvailable: number;
    nominalKV: number;
    pf: number;
    vmin: number;
    vmax: number;
    dt: number;
    historyWindow: number;
    weights: {
        history: number;
        critical: number;
        access: number;
    };
    costs: {
        battery: number;
        dr: number;
        ev: number;
        network: number;
        switch: number;
        ens: number;
        lambda: number;
    };
}
export interface Controls {
    scenario: Scenario;
    confidence: 90 | 95 | 99;
    cloud: number;
    demand: number;
    meter: number;
    temperature: number;
    wind: number;
    hour: number;
    soc: number[];
    ties: boolean;
    weights: Config['weights'];
    gridAvailable: number;
}
export interface TiePlan {
    id: string;
    from: number;
    to: number;
    cap: number;
    checks: {
        label: string;
        passed: boolean;
    }[];
    selected: boolean;
    flow: number;
    received: number;
    loss: number;
}
export interface FeederResult {
    id: string;
    supply: number;
    demand: number;
    base: number;
    trend: number;
    weather: number;
    grid: number;
    solar: number;
    wind: number;
    baselineBattery: number;
    mu: number;
    deficit: number;
    sigma: number;
    sigmaSupply: number;
    sigmaDemand: number;
    rangeSupply: [
        number,
        number
    ];
    rangeDemand: [
        number,
        number
    ];
    lolp: number;
    dr: number;
    ev: number;
    battery: number;
    batteryTotal: number;
    pvFlex: number;
    network: number;
    potential: number;
    safe: number;
    failure: number;
    reserve: number;
    gap: number;
    priority: number;
    history: number;
    status: string;
    risk: 'LOW' | 'MEDIUM' | 'HIGH';
    remainingCapacity: number;
    dispatch: {
        battery: number;
        charge: number;
        dr: number;
        ev: number;
        network: number;
    };
    used: number;
    utilization: number;
    remaining: number;
    reserveShortfall: number;
    ens: number;
    reliability: number;
    allocation: number;
    gridAfter: number;
    spill: number;
    voltage: number;
    loading: number;
    criticalUnserved: number;
    socAfter: number;
    loss: number;
    maxVoltage: number;
    gridSupport: number;
    evMinimum: number;
    evBasePower: number;
    evCharging: number;
    evEnergyRemaining: number;
}
export interface Result {
    feeders: FeederResult[];
    ties: TiePlan[];
    confidence: number;
    z: number;
    strictFeasible: boolean;
    physicalFeasible: boolean;
    objective: number;
    solver: string;
    totals: {
        supply: number;
        demand: number;
        deficit: number;
        surplus: number;
        safe: number;
        reserve: number;
        ens: number;
        reliability: number;
        support: number;
        criticalSupport: number;
        grid: number;
        gridAfter: number;
    };
    internalBalance: boolean;
    overallRisk: 'LOW' | 'MEDIUM' | 'HIGH';
    upstream: boolean;
    flow: Flow;
    baseline: Flow;
    baselineENS: number;
    baselineReliability: number;
    attempts: number;
}
export interface History {
    step: number;
    feeders: Feeder[];
    sigmaTrend: number[][];
    cumulativeENS: number;
    cumulativeDemandEnergy: number;
    lastActual?: {
        id: string;
        forecast: number;
        actual: number;
        error: number;
        ens: number;
        criticalUnserved: number;
    }[];
}
