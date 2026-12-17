import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
const port=5191,base=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{stdio:['ignore','pipe','pipe']});let log='';child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);
try{let ready=false;for(let i=0;i<80;i++){try{if((await fetch(base+'/grid')).ok){ready=true;break}}catch{}await new Promise(r=>setTimeout(r,200))}assert(ready,log);for(const route of ['/','/grid','/weather','/wind','/clouds','/demand','/demand/substation'])assert.equal((await fetch(base+route)).status,200,route);
const html=await(await fetch(base+'/grid')).text();assert(!html.includes('Grid explorer is disabled'),'Build with pnpm run build:feeder');const scripts=[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m=>m[1]).filter(s=>s.startsWith('/_next/'));const chunks=await Promise.all(scripts.map(async s=>{const r=await fetch(base+s);assert(r.ok,s);return r.text()}));assert(chunks.join('\n').includes('33-bus load-flow view'),'Corrected feature bundle is served');console.log('PASS HTTP: existing pages respond and the corrected feeder bundle is served. Browser interaction is a separate check.');
}finally{child.kill();if(child.exitCode===null)await new Promise(resolve=>child.once('exit',resolve))}
