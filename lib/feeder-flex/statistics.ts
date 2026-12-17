export const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** Sample standard deviation (n-1); seeded historical errors are observations. */
export function std(a: number[]) {
    if (a.length < 2)
        return 0;
    const mean = sum(a) / a.length;
    return Math.sqrt(sum(a.map(v => (v - mean) ** 2)) / (a.length - 1));
}
/** Normal CDF numerical approximation, absolute error approximately 1e-7. */
export function phi(x: number) {
    if (x === Infinity)
        return 1;
    if (x === -Infinity)
        return 0;
    const t = 1 / (1 + .2316419 * Math.abs(x));
    const tail = Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI) * t * (.319381530 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    return x >= 0 ? 1 - tail : tail;
}
export const quantile = { 90: 1.2815515655446004, 95: 1.6448536269514722, 99: 2.3263478740408408 };
/** At zero variance, strict shortfall event probability is 0 when margin is exactly zero. */
export function risk(margin: number, sigma: number) { return sigma < 1e-10 ? (margin < 0 ? 1 : 0) : phi(-margin / sigma); }
