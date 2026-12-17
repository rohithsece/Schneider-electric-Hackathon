export type GridNode = {
 id:string; name:string; layer:string; type:string; region:string; state:string; longitude:number; latitude:number;
 estimated:boolean; source:string; offline:boolean; max_release_MW:number|null; min_stable_MW:number|null;
 ramp_rate_MW_per_min:number|null; max_absorb_MW:number|null; min_absorb_MW:number|null;
 capacity_MWh:number|null; state_of_charge_pct:number|null; round_trip_efficiency:number|null;
 voltage_kV_range:[number,number]; losses_pct:number|null; rated_MVA:number|null; power_factor:number|null;
 mode:'release'|'charge'|'idle'; requested_MW:number|null;
};
export type GridConfig={schema_version:1; title:string; description:string; layers:{id:string;name:string;color:string}[];nodes:GridNode[];media:Record<string,{url:string;credit:string;source:string;kind:'photo'|'snapshot';captured_at:string|null}>};
export type Reading={input:number;output:number;loss:number;release:number;absorb:number;loading:number|null;status:'normal'|'warning'|'overload'|'offline';issues:string[]};
export type Result={nodes:Record<string,Reading>;layers:Record<string,Reading>;generation:number;served:number;demand:number;loss:number;stored:number;curtailed:number;unserved:number;residual:number;feasible:boolean;nextNodes:GridNode[]};
const sum=(a:number[])=>a.reduce((x,y)=>x+y,0);
export function validateConfig(x:unknown):asserts x is GridConfig {
 const c=x as GridConfig;if(!c||c.schema_version!==1||!Array.isArray(c.nodes)||!Array.isArray(c.layers)||!c.media)throw Error('Expected schema_version 1 with nodes, layers and media.');
 if(c.nodes.length>250||c.layers.length!==9)throw Error('Expected eight power layers and one control layer; maximum 250 nodes.');
 const expected=['generation','gsu','national','state','subtransmission','distribution','transformers','consumers','control'];
 if(c.layers.some((l,i)=>l.id!==expected[i]||typeof l.name!=='string'||!/^#[0-9a-f]{6}$/i.test(l.color)))throw Error('Keep the nine layer IDs in their original order and use hex colors.');
 const ids=new Set<string>();
 for(const n of c.nodes){if(!n||typeof n.id!=='string'||!n.id||ids.has(n.id)||!expected.includes(n.layer))throw Error('Node IDs must be unique and use an existing layer.');ids.add(n.id);
  for(const k of ['name','type','state','region','source'] as const)if(typeof n[k]!=='string')throw Error(`${n.id}: ${k} must be text.`);
  if(n.mode==='charge'&&!['bess','pumped'].includes(n.type))throw Error(`${n.id}: charge mode is only supported for storage.`);
  if(typeof n.estimated!=='boolean'||typeof n.offline!=='boolean'||!['release','charge','idle'].includes(n.mode))throw Error(`${n.id}: invalid status or mode.`);
  for(const k of ['max_release_MW','min_stable_MW','ramp_rate_MW_per_min','max_absorb_MW','min_absorb_MW','capacity_MWh','state_of_charge_pct','round_trip_efficiency','losses_pct','rated_MVA','power_factor','requested_MW'] as const){const v=n[k];if(v!==null&&(typeof v!=='number'||!Number.isFinite(v)||v<0))throw Error(`${n.id}: ${k} must be a nonnegative number or null.`)}
  if(!Number.isFinite(n.longitude)||!Number.isFinite(n.latitude)||n.longitude<65||n.longitude>100||n.latitude<5||n.latitude>38)throw Error(`${n.id}: coordinates must be within the India viewing extent.`);
  if(!Array.isArray(n.voltage_kV_range)||n.voltage_kV_range.length!==2||n.voltage_kV_range.some(v=>!Number.isFinite(v)||v<0)||n.voltage_kV_range[0]>n.voltage_kV_range[1])throw Error(`${n.id}: invalid voltage range.`);
  if((n.losses_pct??0)>=100||(n.state_of_charge_pct??0)>100||(n.round_trip_efficiency??1)>1||(n.round_trip_efficiency!==null&&n.round_trip_efficiency<=0)||(n.power_factor??1)>1||(n.power_factor!==null&&n.power_factor<=0))throw Error(`${n.id}: invalid percentage/efficiency/power factor.`);
  if(n.min_stable_MW!==null&&n.max_release_MW!==null&&n.min_stable_MW>n.max_release_MW)throw Error(`${n.id}: minimum release exceeds maximum.`);
  if(n.min_absorb_MW!==null&&n.max_absorb_MW!==null&&n.min_absorb_MW>n.max_absorb_MW)throw Error(`${n.id}: minimum absorption exceeds maximum.`);
 }
 for(const m of Object.values(c.media)){if(!m||typeof m.url!=='string'||!['photo','snapshot'].includes(m.kind)||(!m.url.startsWith('/images/')&&!m.url.startsWith('https://')))throw Error('Media needs a local /images/ path or HTTPS URL and photo/snapshot kind.');if(m.kind==='snapshot'&&(!m.captured_at||!Number.isFinite(Date.parse(m.captured_at))))throw Error('Camera snapshots require a valid captured_at timestamp.');}
}
export function solve(c:GridConfig,minutes=1,previous:Record<string,Reading>={}):Result {
 if(!Number.isFinite(minutes)||minutes<=0)throw Error('Time step must be positive.');
 const unknown=(n:GridNode)=>n.layer!=='control'&&[n.max_release_MW,n.max_absorb_MW,n.losses_pct,n.rated_MVA,n.power_factor,n.ramp_rate_MW_per_min,n.requested_MW,n.min_absorb_MW,n.min_stable_MW].some(v=>v===null);
 const storage=(n:GridNode)=>(n.type==='bess'||n.type==='pumped');
 const eta=(n:GridNode)=>storage(n)?Math.sqrt(n.round_trip_efficiency??0):1;
 const ready=(n:GridNode)=>!n.offline&&n.mode!=='idle'&&!unknown(n)&&(!storage(n)||[n.capacity_MWh,n.state_of_charge_pct,n.round_trip_efficiency].every(v=>v!==null));
 const rating=(n:GridNode)=>(n.rated_MVA??0)*(n.power_factor??0);
 const eff=(n:GridNode)=>1-(n.losses_pct??0)/100;
 const releaseCap=(n:GridNode)=>!ready(n)?0:Math.max(0,Math.min(n.max_release_MW??0,rating(n),n.requested_MW??0,(previous[n.id]?.release??0)+(n.ramp_rate_MW_per_min??0)*minutes,storage(n)?(n.capacity_MWh??0)*(n.state_of_charge_pct??0)/100*eta(n)*60/minutes:Infinity));
 const absorbCap=(n:GridNode)=>!ready(n)?0:Math.max(0,Math.min(n.max_absorb_MW??0,rating(n),storage(n)?(n.capacity_MWh??0)*(1-(n.state_of_charge_pct??0)/100)/eta(n)*60/minutes:Infinity));
 const groups=c.layers.slice(0,8).map(l=>c.nodes.filter(n=>n.layer===l.id));
 const generators=groups[0].filter(n=>n.mode==='release'),chargers=groups[0].filter(n=>n.mode==='charge'&&storage(n));
 const gcaps=generators.map(releaseCap),chargeCaps=chargers.map(n=>Math.min(absorbCap(n),n.requested_MW??0));
 const consumerCaps=groups[7].map(n=>Math.min(absorbCap(n),n.requested_MW??0));
 const demand=sum(groups[7].filter(n=>!n.offline).map(n=>n.requested_MW??0));
 const tcaps=groups.slice(1,7).map(g=>g.map(n=>Math.min(absorbCap(n),releaseCap(n)/eff(n))));
 function distribute(total:number,caps:number[]){const max=sum(caps);return caps.map(v=>max?Math.min(total,max)*v/max:0)}
 function flow(supply:number){const charge=Math.min(supply,sum(chargeCaps));let p=supply-charge,clipped=false;const arrays:number[][]=[];
  tcaps.forEach((caps,i)=>{if(p>sum(caps)+1e-7)clipped=true;const a=distribute(p,caps);arrays.push(a);p=sum(a.map((v,j)=>v*eff(groups[i+1][j])))});
  if(p>sum(consumerCaps)+1e-7)clipped=true;
  return {charge,arrays,loads:distribute(p,consumerCaps),clipped};
 }
 // Back-pressure: reduce source dispatch until every downstream layer can accept it.
 let lo=0,hi=sum(gcaps);for(let i=0;i<70;i++){const mid=(lo+hi)/2;if(flow(mid).clipped)hi=mid;else lo=mid}
 let active=[...gcaps],dispatch=distribute(lo,active);
 for(let i=0;i<generators.length;i++){let changed=false;dispatch.forEach((v,j)=>{if(v>0&&v<(generators[j].min_stable_MW??0)){active[j]=0;changed=true}});if(!changed)break;dispatch=distribute(lo,active)}
 const supply=sum(dispatch),f=flow(supply);const readings:Record<string,Reading>={};
 for(const n of c.nodes)readings[n.id]={input:0,output:0,loss:0,release:0,absorb:0,loading:0,status:n.offline?'offline':'normal',issues:unknown(n)?['Unknown rating: node excluded until configured.']:[]};
 let gross=0,stored=0;
 generators.forEach((n,i)=>{const r=readings[n.id];r.release=r.output=dispatch[i];r.input=r.output/(storage(n)?eta(n)||1:eff(n));r.loss=r.input-r.output;gross+=r.input});
 distribute(f.charge,chargeCaps).forEach((v,i)=>{const n=chargers[i],r=readings[n.id];r.input=r.absorb=v;r.output=v*eta(n);r.loss=v-r.output;stored+=r.output});
 f.arrays.forEach((a,i)=>a.forEach((v,j)=>{const r=readings[groups[i+1][j].id];r.input=r.absorb=v;r.output=r.release=v*eff(groups[i+1][j]);r.loss=v-r.output}));
 f.loads.forEach((v,i)=>{const r=readings[groups[7][i].id];r.input=r.absorb=r.output=v});
 for(const n of c.nodes){const r=readings[n.id];if(n.layer==='control')continue;const apparent=rating(n);r.loading=apparent>0?100*Math.max(r.release,r.absorb)/apparent:null;
  if(storage(n)&&[n.capacity_MWh,n.state_of_charge_pct,n.round_trip_efficiency].some(v=>v===null))r.issues.push('Unknown storage settings: node excluded.');
  if(r.release>1e-7&&r.release+1e-6<(n.min_stable_MW??0))r.issues.push('Below minimum stable output.');
  if(r.absorb>1e-7&&r.absorb+1e-6<(n.min_absorb_MW??0))r.issues.push('Below minimum absorption.');
  if(previous[n.id]&&!n.offline&&previous[n.id].release-r.release>(n.ramp_rate_MW_per_min??0)*minutes+1e-6)r.issues.push('Ramp-down limit exceeded by downstream constraint; redispatch required.');
  const requested=n.requested_MW??0;if(!n.offline&&requested>apparent&&apparent>0)r.issues.push('Requested setpoint exceeds MVA × power factor.');
  r.status=n.offline?'offline':((r.loading??0)>100+1e-6?'overload':(r.loading??0)>80||r.issues.length?'warning':'normal');
 }
 const layers:Record<string,Reading>={};for(const l of c.layers){const ns=c.nodes.filter(n=>n.layer===l.id),rs=ns.map(n=>readings[n.id]);const totalRating=sum(ns.filter(n=>!n.offline).map(rating));const input=sum(rs.map(r=>r.input)),output=sum(rs.map(r=>r.output)),loss=sum(rs.map(r=>r.loss));const loading=totalRating?100*sum(rs.map(r=>Math.max(r.release,r.absorb)))/totalRating:null;layers[l.id]={input,output,loss,release:sum(rs.map(r=>r.release)),absorb:sum(rs.map(r=>r.absorb)),loading,status:ns.every(n=>n.offline)?'offline':rs.some(r=>r.status==='overload')?'overload':rs.some(r=>r.status==='warning')?'warning':'normal',issues:rs.flatMap(r=>r.issues)};}
 // Generation bus has internal charging transfers; count each transfer only once.
 layers.generation.input=gross;layers.generation.output=supply-f.charge+stored;
 const loss=sum(Object.values(readings).map(r=>r.loss)),served=sum(f.loads),residual=gross-served-stored-loss;
 const nextNodes=c.nodes.map(n=>{if(!storage(n)||!ready(n)||(n.capacity_MWh??0)<=0)return {...n};const r=readings[n.id];const delta=(n.mode==='charge'?r.output:n.mode==='release'?-r.input:0)*minutes/60;return {...n,state_of_charge_pct:Math.min(100,Math.max(0,(n.state_of_charge_pct??0)+100*delta/n.capacity_MWh!))}});
 return {nodes:readings,layers,generation:supply,served,demand,stored,loss,curtailed:Math.max(0,sum(gcaps)-supply),unserved:Math.max(0,demand-served),residual,feasible:Math.abs(residual)<1e-5&&!Object.values(readings).some(r=>r.issues.length)&&demand-served<1e-5,nextNodes};
}
