import assert from 'node:assert/strict';
import fs from 'node:fs';
import {solve,validateConfig} from '../../lib/grid/model.ts';
const base=JSON.parse(fs.readFileSync(new URL('../../public/data/grid-config.json',import.meta.url),'utf8'));
validateConfig(base);
function verify(c,minutes=1,prev={}){const r=solve(c,minutes,prev);assert(Math.abs(r.residual)<1e-5,`global conservation ${r.residual}`);for(const x of [...Object.values(r.nodes),...Object.values(r.layers)]){assert(Math.abs(x.input-x.output-x.loss)<1e-5);for(const k of ['input','output','loss','release','absorb'])assert(Number.isFinite(x[k])&&x[k]>=-1e-7)}for(const n of r.nextNodes)if(n.state_of_charge_pct!==null)assert(n.state_of_charge_pct>=0&&n.state_of_charge_pct<=100);return r;}
const first=verify(base);assert(first.served>0);console.log('Default dispatch:',first.generation,'MW; served:',first.served,'MW; residual:',first.residual);
const bottleneck=structuredClone(base);bottleneck.nodes.filter(n=>n.layer==='distribution').forEach(n=>n.rated_MVA=.01);const limited=verify(bottleneck);assert(limited.served<first.served);assert(limited.unserved>0);
const offline=structuredClone(base);offline.nodes.filter(n=>n.layer==='national').forEach(n=>n.offline=true);assert(verify(offline).served===0);
const unknown=structuredClone(base);unknown.nodes.find(n=>n.id==='solar').rated_MVA=null;assert(verify(unknown).nodes.solar.release===0);
for(const mode of ['charge','release'])for(const soc of [0,100]){const c=structuredClone(base),b=c.nodes.find(n=>n.id==='bess');b.mode=mode;b.state_of_charge_pct=soc;const r=verify(c,60);if(mode==='charge'&&soc===100)assert(r.nodes.bess.absorb===0);if(mode==='release'&&soc===0)assert(r.nodes.bess.release===0)}
const c=structuredClone(base),b=c.nodes.find(n=>n.id==='bess');b.mode='charge';const r=verify(c,60);const expected=b.state_of_charge_pct+r.nodes.bess.output/b.capacity_MWh*100;assert(Math.abs(r.nextNodes.find(n=>n.id==='bess').state_of_charge_pct-expected)<1e-7);
let seed=43;const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
for(let i=0;i<100;i++){const c=structuredClone(base);c.nodes.filter(n=>n.layer!=='control').forEach(n=>{n.rated_MVA*=random();n.losses_pct=random()*15;n.offline=random()<.05;if(n.capacity_MWh)n.state_of_charge_pct=random()*100});verify(c,random()*59+.1)}
const invalid=structuredClone(base);invalid.nodes[0].power_factor=2;assert.throws(()=>validateConfig(invalid));
console.log('PASS: 100 variable scenarios, layer/node conservation, bottlenecks, outages, unknown ratings, storage bounds and charging energy accounting.');
