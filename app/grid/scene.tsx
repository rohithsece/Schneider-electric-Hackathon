'use client';
import {useEffect,useRef,useState} from 'react';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import type {NetworkConfig as GridConfig,FlowResult as Result} from '@/lib/grid/network';
import {Line2} from 'three/addons/lines/Line2.js';
import {LineGeometry} from 'three/addons/lines/LineGeometry.js';
import {LineMaterial} from 'three/addons/lines/LineMaterial.js';
import capacity from '@/lib/capacity.json';
import statePaths from '@/lib/map-paths.json';
import renewableSites from '@/lib/renewable-sites.json';

export const nodeColors:Record<string,string>={coal:'#636b7c',gas:'#ff9f43',nuclear:'#bd80ff',hydro:'#4a9fff',pumped:'#f5d34e',solar:'#e8a838',wind:'#26c485',biomass:'#88bf42','small-hydro':'#4a9fff',bess:'#f5d34e',control:'#afc7ed'};
export const typeIcons:Record<string,string>={solar:'☀️',wind:'💨',hydro:'💧',biomass:'🌿','small-hydro':'💧',pumped:'⚡'};

const project=(lon:number,lat:number)=>new T.Vector3((lon-82)*1.8,0,(23-lat)*1.8);

export interface HoverInfo {
 name: string;
 type: string;
 district?: string;
 state?: string;
 capacity_MW?: number;
 operator?: string;
 source?: string;
 description?: string;
 text: string;
 x: number;
 y: number;
}

export default function GridScene({config,result,visible,mode,layout,selected,focus,onSelect}:{config:GridConfig;result:Result;visible:string[];mode:string;layout:string;selected:string;focus:{key:string;tick:number};onSelect:(id:string)=>void}){
 const host=useRef<HTMLDivElement>(null),api=useRef<any>(null),select=useRef(onSelect);select.current=onSelect;
 const [hover,setHover]=useState<HoverInfo|null>(null),[error,setError]=useState('');

 useEffect(()=>{
  if(!host.current)return;
  const mount=host.current;
  let alive=true,frame=0;
  setError('');
  let renderer:T.WebGLRenderer;
  try{
    renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});
  }catch{
    setError('3D rendering is unavailable. Enable browser hardware acceleration; all nodes remain accessible in the layer list.');
    return;
  }
  renderer.setPixelRatio(Math.min(typeof window!=='undefined'?window.devicePixelRatio:1,2));
  renderer.setClearColor('#ffffff');
  mount.appendChild(renderer.domElement);

  const scene=new T.Scene();
  const camera=new T.PerspectiveCamera(45,1,.1,700);
  const controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true;
  controls.dampingFactor=.08;
  controls.minDistance=3.5;
  controls.maxDistance=180;
  controls.maxPolarAngle=Math.PI*.88;

  scene.add(new T.AmbientLight(0xd5e8ff,2.2));
  const light=new T.DirectionalLight(0xffffff,3.2);
  light.position.set(24,50,20);
  scene.add(light);
  const fillLight=new T.DirectionalLight(0x75aee0,1.4);
  fillLight.position.set(-20,20,-20);
  scene.add(fillLight);

  const all=new T.Group();
  scene.add(all);
  const hits:T.Object3D[]=[],objects=new Map<string,T.Group>(),anchors=new Map<string,T.Vector3>(),rotors:T.Group[]=[];

  const material=(color:string,opacity=1,metalness=.3,roughness=.45)=>new T.MeshStandardMaterial({color,roughness,metalness,transparent:opacity<1,opacity});

  function box(w:number,h:number,d:number,color:string,pos:T.Vector3,group:T.Object3D,opacity=1){
    const o=new T.Mesh(new T.BoxGeometry(w,h,d),material(color,opacity));
    o.position.copy(pos);
    group.add(o);
    return o;
  }

  function textLabel(text:string,pos:T.Vector3,size=4.3,bgColor='rgba(255,255,255,.94)',textColor='#243e4a'){
    const c=document.createElement('canvas');
    c.width=768;c.height=100;
    const ctx=c.getContext('2d')!;
    ctx.fillStyle=bgColor;
    ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle=textColor;
    ctx.font='600 32px Arial, sans-serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(text,384,50,744);
    const tex=new T.CanvasTexture(c);
    const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false}));
    s.position.copy(pos);
    s.scale.set(size,size/7.68,1);
    s.renderOrder=4;
    all.add(s);
    return s;
  }

  function wire(points:T.Vector3[],color:string,dashed=false){
    const geom=new T.BufferGeometry().setFromPoints(points);
    const mat=dashed?new T.LineDashedMaterial({color,dashSize:.35,gapSize:.25,transparent:true,opacity:.55}):new T.LineBasicMaterial({color,transparent:true,opacity:.72});
    const line=new T.Line(geom,mat);
    line.computeLineDistances();
    all.add(line);
  }

  // High-detail 3D procedural models for all renewable and traditional power types
  function model(type:string,color:string,isRealSite=false,siteDetails?:any){
    const g=new T.Group();
    const scale=isRealSite?0.88:1;
    g.scale.setScalar(scale);

    // Foundation Base
    const baseColor=type==='solar'?'#1b3a4b':type==='wind'?'#194d3e':type==='hydro'?'#113257':type==='biomass'?'#34431e':'#192b3d';
    const base=box(1.5,.22,1.25,baseColor,new T.Vector3(0,.11,0),g,.85);
    base.material=material(baseColor,.8,.2,.5);

    if(type==='solar'){
      const isFloating=siteDetails?.description?.toLowerCase().includes('floating');
      if(isFloating){
        // Pontoon water bed
        box(1.8,.08,1.4,'#19789b',new T.Vector3(0,.05,0),g,.7);
      }
      // Multi-row angled Photovoltaic Arrays
      for(let i=0;i<3;i++){
        const rowX=(i-1)*.48;
        // Metal rack stand
        box(.04,.42,.04,'#8ba3b5',new T.Vector3(rowX,.22,-.15),g);
        box(.04,.22,.04,'#8ba3b5',new T.Vector3(rowX,.12,.15),g);
        // Silicon solar PV panel with glossy sheen
        const panel=box(.43,.06,1.05,'#0d416b',new T.Vector3(rowX,.45,0),g);
        panel.rotation.x=-.32;
        panel.material=material('#0b3961',1,.6,.25);
        // PV panel grid border
        const frame=box(.45,.02,1.07,'#a5c4d4',new T.Vector3(rowX,.45,0),g,.6);
        frame.rotation.x=-.32;
      }
      // Central Inverter / Step-up Box
      box(.32,.35,.35,'#e0b354',new T.Vector3(.55,.25,.35),g);
    }
    else if(type==='wind'){
      // Wind Turbine Tower - Tapered Mast
      const tower=new T.Mesh(new T.CylinderGeometry(.045,.095,2.3,12),material('#eef7ff',1,.2,.3));
      tower.position.y=1.25;
      g.add(tower);

      // Nacelle Housing
      const nacelle=box(.22,.2,.42,'#ffffff',new T.Vector3(0,2.42,.02),g);
      nacelle.material=material('#f5f9fc',1,.2,.4);

      // Red Beacon Warning Light on top
      const beacon=new T.Mesh(new T.SphereGeometry(.035,8,8),new T.MeshBasicMaterial({color:'#ff3b56'}));
      beacon.position.set(0,2.56,0);
      g.add(beacon);

      // Rotating Rotor Hub & 3 Aerodynamic Blades
      const hub=new T.Group();
      hub.position.set(0,2.42,.24);
      const noseCone=new T.Mesh(new T.ConeGeometry(.065,.18,12),material('#e4eff8',1,.3,.3));
      noseCone.rotation.x=Math.PI/2;
      hub.add(noseCone);

      for(let i=0;i<3;i++){
        const bladeAssembly=new T.Group();
        // Aerodynamic tapered blade
        const blade=new T.Mesh(new T.BoxGeometry(.07,1.08,.03),material('#ffffff',1,.2,.35));
        blade.position.set(0,.55,0);
        // Red tip on turbine blade
        const tip=new T.Mesh(new T.BoxGeometry(.074,.18,.034),new T.MeshBasicMaterial({color:'#ff4757'}));
        tip.position.set(0,.99,0);
        bladeAssembly.add(blade);
        bladeAssembly.add(tip);
        bladeAssembly.rotation.z=i*Math.PI*2/3;
        hub.add(bladeAssembly);
      }
      g.add(hub);
      rotors.push(hub);
    }
    else if(type==='hydro'||type==='small-hydro'||type==='pumped'){
      // Dam wall barrier structure
      const damWall=box(1.4,.95,.42,'#9eb4c7',new T.Vector3(0,.6,-.15),g);
      damWall.material=material('#879fb5',1,.1,.6);
      // Reservoir water behind dam
      const water=box(1.38,.15,.65,'#1867b3',new T.Vector3(0,.4,-.5),g,.85);
      water.material=material('#1663b0',.88,.5,.15);
      // Spillway chutes
      for(let s=-1;s<=1;s+=2){
        const chute=box(.22,.8,.32,'#c0d3e0',new T.Vector3(s*.35,.5,.1),g);
        chute.rotation.x=.4;
      }
      // Powerhouse generator hall at base
      box(.85,.45,.4,'#3e658a',new T.Vector3(0,.28,.35),g);
      // Penstock pipes
      for(let p=-1;p<=1;p++){
        const pipe=new T.Mesh(new T.CylinderGeometry(.04,.04,.7,8),material('#233e57'));
        pipe.position.set(p*.25,.48,.12);
        pipe.rotation.x=.5;
        g.add(pipe);
      }
    }
    else if(type==='biomass'){
      // Bio-digester spherical dome
      const dome=new T.Mesh(new T.SphereGeometry(.48,16,12,0,Math.PI*2,0,Math.PI*0.55),material('#d9b86c',1,.1,.5));
      dome.position.set(-.32,.35,-.1);
      g.add(dome);
      const domeBase=new T.Mesh(new T.CylinderGeometry(.48,.48,.35,16),material('#9c8145',1,.1,.6));
      domeBase.position.set(-.32,.2,-.1);
      g.add(domeBase);

      // Boiler / processing turbine house
      box(.6,.55,.55,'#5c6e43',new T.Vector3(.35,.35,.1),g);

      // Industrial chimney stack with emission rings
      const chimney=new T.Mesh(new T.CylinderGeometry(.055,.085,1.5,12),material('#c7cfd6',1,.4,.3));
      chimney.position.set(.45,.95,-.25);
      g.add(chimney);
      // Chimney top stripe
      const cRing=new T.Mesh(new T.CylinderGeometry(.06,.06,.15,12),new T.MeshBasicMaterial({color:'#e74c3c'}));
      cRing.position.set(.45,1.6,-.25);
      g.add(cRing);
    }
    else if(type==='line'||type==='hvdc'||type==='feeder'){
      const tower=new T.Mesh(new T.ConeGeometry(.62,2,4),new T.MeshBasicMaterial({color,wireframe:true}));
      tower.position.y=1.2;
      g.add(tower);
      box(1.6,.1,.13,color,new T.Vector3(0,1.65,0),g);
      box(1.25,.1,.13,color,new T.Vector3(0,2,0),g);
    }
    else if(type==='transformer'){
      box(1,.75,.85,color,new T.Vector3(0,.6,0),g);
      for(let i=0;i<3;i++){
        const coil=new T.Mesh(new T.CylinderGeometry(.12,.12,.6,8),material('#a3d5e0'));
        coil.position.set((i-1)*.35,1.25,0);
        g.add(coil);
      }
    }
    else if(type==='bess'){
      for(let i=0;i<3;i++)box(.36,.95,.7,color,new T.Vector3((i-1)*.45,.7,0),g);
    }
    else if(type==='coal'||type==='gas'||type==='nuclear'){
      box(1,.65,.8,color,new T.Vector3(0,.5,0),g);
      const tower=new T.Mesh(new T.CylinderGeometry(type==='nuclear'?.3:.1,.3,1.35,12),material(color));
      tower.position.set(.3,1.05,-.2);
      g.add(tower);
    }
    else{
      box(.65,type==='industrial'?1.3:.9,.75,color,new T.Vector3(-.3,.65,0),g);
      box(.45,.6,.6,color,new T.Vector3(.45,.4,.05),g);
    }
    return g;
  }

  const power=config.layers.slice(0,8);

  // Render Network Layers
  for(const [i,l] of config.layers.entries()){
   if(!visible.includes(l.id))continue;
   const ns=config.nodes.filter(n=>n.layer===l.id);
   let anchor:T.Vector3;
   if(mode==='geographic')anchor=new T.Vector3(0,l.id==='control'?16:0,0);
   else if(layout==='horizontal')anchor=new T.Vector3(l.id==='control'?0:(i-3.5)*9,l.id==='control'?12:0,0);
   else anchor=new T.Vector3(0,l.id==='control'?36:(7-i)*4,0);
   anchors.set(l.id,anchor);

   if(mode!=='geographic'){
     const plate=box(layout==='horizontal'&&l.id!=='control'?7.5:35,.07,layout==='horizontal'&&l.id!=='control'?25:7,l.color,anchor,all,.07);
     plate.userData={id:'layer:'+l.id,label:l.name};
     hits.push(plate);
     textLabel(l.name,new T.Vector3(anchor.x,anchor.y+2.9,anchor.z-3.5),layout==='horizontal'?7:10);
   }

   ns.forEach((n,j)=>{
    const color=nodeColors[n.type]||l.color;
    const g=model(n.type,color,false);
    let pos:T.Vector3;
    if(mode==='geographic'){
      pos=project(n.longitude,n.latitude);
      pos.y=l.id==='control'?12+(n.id==='nldc'?5:0):.6+i*.25;
    }
    else if(layout==='horizontal'&&l.id!=='control')pos=anchor.clone().add(new T.Vector3((j%2-0.5)*3,0,(Math.floor(j/2)-(Math.ceil(ns.length/2)-1)/2)*4));
    else pos=anchor.clone().add(new T.Vector3((j-(ns.length-1)/2)*3,0,0));
    
    g.position.copy(pos);
    const uData={
      id:n.id,
      name:n.name,
      type:n.type,
      state:n.state,
      region:n.region,
      capacity_MW:n.max_release_MW,
      source:n.source,
      label:`${n.name} · ${n.state} (${n.max_release_MW?n.max_release_MW+' MW':n.type})`
    };
    g.userData=uData;
    g.traverse(o=>{
      o.userData=uData;
      if(o instanceof T.Mesh)hits.push(o);
    });
    all.add(g);
    objects.set(n.id,g);
    if(mode!=='geographic'||l.id==='control')textLabel(n.name.length>28?n.name.slice(0,26)+'…':n.name,pos.clone().add(new T.Vector3(0,-.55,1)),2.9);
    if(!config.network&&mode!=='geographic'&&l.id!=='control'){
      const p=anchor.clone();p.z=layout==='horizontal'?-12:-3;
      wire([pos.clone().add(new T.Vector3(0,.15,0)),new T.Vector3(pos.x,anchor.y+.15,p.z),p.clone().add(new T.Vector3(0,.15,0))],color);
    }
   });
  }

  // Render Nationwide Real Renewable Energy Sites in Geographic 3D Mode
  if(mode==='geographic'){
    renewableSites.forEach(site=>{
      const color=nodeColors[site.type]||'#26c485';
      const g=model(site.type,color,true,site);
      const pos=project(site.longitude,site.latitude);
      pos.y=0.45;
      g.position.copy(pos);

      const uData={
        id:site.id,
        name:site.name,
        type:site.type,
        district:site.district,
        state:site.state,
        region:site.region,
        capacity_MW:site.capacity_MW,
        operator:site.operator,
        source:site.source,
        description:site.description,
        label:`${typeIcons[site.type]||'⚡'} ${site.name} · ${site.district}, ${site.state} — ${site.capacity_MW.toLocaleString('en-IN')} MW (${(site.capacity_MW/1000).toFixed(2)} GW)`
      };
      g.userData=uData;
      g.traverse(o=>{
        o.userData=uData;
        if(o instanceof T.Mesh)hits.push(o);
      });

      // Beacon ring under renewable installation
      const ringGeom=new T.RingGeometry(.5,.62,18);
      const ringMat=new T.MeshBasicMaterial({color,side:T.DoubleSide,transparent:true,opacity:.55});
      const ring=new T.Mesh(ringGeom,ringMat);
      ring.rotation.x=Math.PI/2;
      ring.position.y=.05;
      g.add(ring);

      all.add(g);
      objects.set(site.id,g);
    });
  }

  // Circuit flow paths
  if(!config.network&&mode!=='geographic')for(let i=0;i<7;i++){
    const a=anchors.get(power[i].id),b=anchors.get(power[i+1].id);
    if(a&&b){const p=a.clone(),q=b.clone();p.z=q.z=layout==='horizontal'?-12:-3;wire([p,q],power[i].color)}
  }

  const flowPaths:{curve:T.CurvePath<T.Vector3>;speed:number;color:T.Color}[]=[],lineMaterials:LineMaterial[]=[];
  for(const l of config.network?.lines||[]){
    const a=objects.get(l.from),b=objects.get(l.to);
    if(!a||!b)continue;
    const f=result.lines.find(f=>f.id===l.id);
    const color=f?.status==='overload'?'#ff426d':f?.status==='offline'?'#3b4756':(f?.storage_fraction??0)>.5?'#f5d34e':(f?.renewable_fraction??0)>.5?'#087f5b':'#007caa';
    const points=mode==='geographic'?l.geometry.map(([lon,lat],i)=>{const p=project(lon,lat);p.y=1.2;return i===0?a.position.clone():i===l.geometry.length-1?b.position.clone():p}):[a.position.clone(),b.position.clone()];
    const geom=new LineGeometry();geom.setPositions(points.flatMap(p=>p.toArray()));
    const mat=new LineMaterial({color,linewidth:Math.max(.8,l.voltage_kV/240),transparent:true,opacity:.65});
    lineMaterials.push(mat);
    all.add(new Line2(geom,mat));
    const curve=new T.CurvePath<T.Vector3>();
    for(let i=1;i<points.length;i++)curve.add(new T.LineCurve3(points[i-1],points[i]));
    flowPaths.push({curve,speed:(f?.mw??0)*.0001,color:new T.Color(color)});
  }

  const particles=new T.InstancedMesh(new T.SphereGeometry(.085,6,4),new T.MeshBasicMaterial({color:'#ffffff'}),flowPaths.length*3);
  particles.frustumCulled=false;
  all.add(particles);
  const dummy=new T.Object3D();
  flowPaths.forEach((p,i)=>{for(let j=0;j<3;j++)particles.setColorAt(i*3+j,p.color)});

  const controlNodes=config.nodes.filter(n=>n.layer==='control');
  for(const n of controlNodes){
    const target=n.id.startsWith('rldc')?'nldc':n.id.startsWith('sldc')?'rldc-'+n.id.split('-')[1]:'';
    const a=objects.get(n.id),b=objects.get(target);
    if(a&&b)wire([a.position,b.position],'#a0b9de',true);
  }

  // Extrude India state borders
  if(mode==='geographic')fetch('/data/india-states.geojson').then(r=>r.json()).then((data:any)=>{
    if(!alive)return;
    const max=Math.max(...capacity.states.map(s=>s.solar+s.wind+s.hydro+s.biomass));
    for(const f of data.features){
      const v=capacity.states.find(s=>s.name===f.properties.name);
      const total=v?v.solar+v.wind+v.hydro+v.biomass:0;
      const color=total/max>.6?'#d4b957':total/max>.25?'#238e85':'#d9eae8';
      const polys=f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates;
      for(const rings of polys){
        const shape=new T.Shape();
        rings[0].forEach(([lon,lat]:number[],i:number)=>{
          const p=project(lon,lat);
          if(i===0)shape.moveTo(p.x,-p.z);else shape.lineTo(p.x,-p.z);
        });
        for(const ring of rings.slice(1)){
          const hole=new T.Path();
          ring.forEach(([lon,lat]:number[],i:number)=>{
            const p=project(lon,lat);
            if(!i)hole.moveTo(p.x,-p.z);else hole.lineTo(p.x,-p.z);
          });
          shape.holes.push(hole);
        }
        const mesh=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.2,bevelEnabled:false}),material(color));
        mesh.rotation.x=-Math.PI/2;
        mesh.position.y=-.3;
        mesh.userData={id:'state:'+f.properties.name,name:f.properties.name,label:`${f.properties.name} · ${total.toLocaleString('en-IN')} MW total renewable capacity`};
        all.add(mesh);
        hits.push(mesh);
        const outline=new T.LineSegments(new T.EdgesGeometry(mesh.geometry),new T.LineBasicMaterial({color:'#46758b',transparent:true,opacity:.35}));
        mesh.add(outline);
      }
    }
  }).catch(()=>setError('India boundaries could not load. Check public/data/india-states.geojson.'));

  const resetTarget=mode==='geographic'?new T.Vector3(0,0,0):layout==='horizontal'?new T.Vector3(0,6,0):new T.Vector3(0,17,0);
  const resetPos=mode==='geographic'?new T.Vector3(18,54,48):layout==='horizontal'?new T.Vector3(44,54,70):new T.Vector3(40,32,52);
  camera.position.copy(resetPos);
  controls.target.copy(resetTarget);
  controls.update();

  let destination:T.Vector3|null=null,target:T.Vector3|null=null;
  function fly(key:string){
    if(key==='reset'){destination=resetPos.clone();target=resetTarget.clone();return;}
    let p:T.Vector3|undefined;
    if(key.startsWith('layer:'))p=anchors.get(key.slice(6));
    else if(objects.has(key))p=objects.get(key)!.position;
    else {
      const ns=config.nodes.filter(n=>n.state===key||n.region===key);
      const points=ns.map(n=>objects.get(n.id)?.position).filter(Boolean) as T.Vector3[];
      if(points.length)p=points.reduce((a,b)=>a.add(b),new T.Vector3()).divideScalar(points.length);
    }
    if(!p&&mode==='geographic'){
      const site=renewableSites.find(s=>s.id===key||s.name===key||s.district===key);
      if(site)p=project(site.longitude,site.latitude);
      else{
        const state=statePaths.find(s=>s.name===key);
        if(state)p=project(state.center[0],state.center[1]);
      }
    }
    if(p){
      target=p.clone();
      destination=p.clone().add(new T.Vector3(8,9,14));
    }
  }
  api.current={objects,fly};

  const ray=new T.Raycaster(),pointer=new T.Vector2();
  let down=[0,0];
  const pick=(e:PointerEvent)=>{
    const r=renderer.domElement.getBoundingClientRect();
    pointer.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);
    ray.setFromCamera(pointer,camera);
    return ray.intersectObjects(hits,false)[0];
  };

  const move=(e:PointerEvent)=>{
    const hit=pick(e);
    renderer.domElement.style.cursor=hit?'pointer':'grab';
    const r=mount.getBoundingClientRect();
    if(hit){
      const ud=hit.object.userData;
      setHover({
        name: ud.name||ud.label||'Energy Node',
        type: ud.type||'',
        district: ud.district,
        state: ud.state,
        capacity_MW: ud.capacity_MW,
        operator: ud.operator,
        source: ud.source,
        description: ud.description,
        text: ud.label||ud.name||'',
        x: Math.min(e.clientX-r.left+12,r.width-280),
        y: Math.max(8,e.clientY-r.top-60)
      });
    }else{
      setHover(null);
    }
  };

  const pd=(e:PointerEvent)=>{down=[e.clientX,e.clientY];destination=target=null;};
  const pu=(e:PointerEvent)=>{
    if(Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;
    const hit=pick(e);
    if(hit){
      const id=hit.object.userData.id;
      if(id&&!id.startsWith('state:')){
        select.current(id);
        fly(id);
      }
    }
  };
  const leave=()=>setHover(null);

  renderer.domElement.addEventListener('pointermove',move);
  renderer.domElement.addEventListener('pointerdown',pd);
  renderer.domElement.addEventListener('pointerup',pu);
  renderer.domElement.addEventListener('pointerleave',leave);

  const resize=new ResizeObserver(()=>{
    const w=mount.clientWidth,h=mount.clientHeight;
    renderer.setSize(w,h);
    lineMaterials.forEach(m=>m.resolution.set(w,h));
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
  });
  resize.observe(mount);

  const exportPNG=()=>{
    renderer.render(scene,camera);
    const output=document.createElement('canvas');
    output.width=renderer.domElement.width;
    output.height=renderer.domElement.height;
    const ctx=output.getContext('2d')!;
    ctx.drawImage(renderer.domElement,0,0);
    ctx.fillStyle='#ffffff';
    ctx.fillRect(0,output.height-38,output.width,38);
    ctx.fillStyle='#17685d';
    ctx.font='14px sans-serif';
    ctx.fillText('India Grid & Renewable Atlas · 3D Real Installations & Simulated Grid Flows',12,output.height-14);
    output.toBlob(blob=>{
      if(!blob)return;
      const url=URL.createObjectURL(blob),a=document.createElement('a');
      a.href=url;
      a.download='india-renewable-3d-map.png';
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
  };
  window.addEventListener('grid-export-png',exportPNG);

  const started=performance.now();
  const reduced=typeof window!=='undefined'&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function animate(){
    if(!alive)return;
    frame=requestAnimationFrame(animate);
    if(destination&&target){
      camera.position.lerp(destination,reduced?1:.075);
      controls.target.lerp(target,reduced?1:.075);
      if(camera.position.distanceTo(destination)<.01)destination=target=null;
    }
    // Continuous smooth rotor rotation for all wind turbines across the country
    if(!reduced){
      rotors.forEach(r=>{r.rotation.z+=.022;});
    }
    const t=reduced?0:(performance.now()-started)/1000;
    flowPaths.forEach((p,i)=>{
      for(let j=0;j<3;j++){
        const phase=((j/3+t*p.speed)%1+1)%1;
        dummy.position.copy(p.curve.getPoint(phase));
        dummy.scale.setScalar(Math.abs(p.speed)<1e-8?0:1);
        dummy.updateMatrix();
        particles.setMatrixAt(i*3+j,dummy.matrix);
      }
    });
    particles.instanceMatrix.needsUpdate=true;
    controls.update();
    renderer.render(scene,camera);
  }
  animate();

  return()=>{
    alive=false;
    window.removeEventListener('grid-export-png',exportPNG);
    cancelAnimationFrame(frame);
    resize.disconnect();
    controls.dispose();
    scene.traverse((o:any)=>{
      o.geometry?.dispose();
      if(o.material){
        for(const m of Array.isArray(o.material)?o.material:[o.material]){
          m.map?.dispose();
          m.dispose();
        }
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
    api.current=null;
  };
 },[config,result,visible,mode,layout]);

 useEffect(()=>{api.current?.fly(focus.key)},[focus,mode,layout,config,visible]);

 useEffect(()=>{
  api.current?.objects.forEach((g:T.Group,id:string)=>{
    g.scale.setScalar(selected===id?1.3:1);
    g.traverse((o:any)=>{
      if(o.material?.emissive){
        o.material.emissive.set(result.nodes[id]?.status==='overload'?'#ff3344':selected===id?'#2cdcb2':'#000000');
        o.material.emissiveIntensity=.65;
        o.material.opacity=result.nodes[id]?.status==='offline'?.25:1;
        o.material.transparent=true;
      }
    });
  });
 },[selected,result,config,visible,mode,layout]);

 return (
  <div className="grid-stage" ref={host} role="img" aria-label="Interactive 3D Renewable Grid Map of India with Animated Wind Turbines, Solar Parks, Hydro Dams, and Biomass Complexes">
   {hover && (
    <div className="grid-tooltip-card" style={{left:Math.max(6,hover.x),top:hover.y}}>
     <div className="tooltip-header">
      <strong>{hover.name}</strong>
      {hover.type && <span className={`tooltip-badge badge-${hover.type}`}>{typeIcons[hover.type]||'⚡'} {hover.type.toUpperCase()}</span>}
     </div>
     {(hover.district||hover.state) && (
      <div className="tooltip-location">
       📍 {hover.district ? `${hover.district}, ` : ''}{hover.state}
      </div>
     )}
     {hover.capacity_MW && (
      <div className="tooltip-stat">
       <span>Installed Capacity:</span>
       <strong>{hover.capacity_MW.toLocaleString('en-IN')} MW {hover.capacity_MW>=1000?`(${(hover.capacity_MW/1000).toFixed(2)} GW)`:''}</strong>
      </div>
     )}
     {hover.operator && <div className="tooltip-meta"><b>Operator:</b> {hover.operator}</div>}
     {hover.source && <div className="tooltip-source">🏛️ {hover.source}</div>}
     {hover.description && <p className="tooltip-desc">{hover.description}</p>}
    </div>
   )}
   {error && <p className="grid-scene-error" role="alert">{error}</p>}
   <div className="scene-help">
    Drag to orbit · Right-drag to pan · Scroll to zoom<br/>
    <b>3D Edits:</b> Continuous rotating wind turbines across Gujarat, TN, Rajasthan, Maharashtra & Karnataka · 3D Solar Parks, Hydro Dams & Biomass Hubs nationwide.<br/>
    {mode==='geographic'?'Official Indian Renewable & Grid Infrastructure (MNRE / CEA verified). Click any 3D asset to inspect & fly-to.':'Rotor motion is illustrative; it does not represent measured wind speed.'}
   </div>
  </div>
 );
}
