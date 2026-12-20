import * as T from 'three';
import {mountStudio,materialBank,mm} from './studio.js';
import {PartMarkers} from './partMarkers.js';
import {assemblies,loadAssembly,separateParts} from './scultaModels.js';
import {ratios} from '../core/chassis.js';
import {createCarSilhouette} from './carSilhouette.js';

// All translations below are in mm. Keep the decoded GLB buffers immutable:
// loadAssembly clones transforms, but shares geometry between scenes.
function scultaRig(lab,root){
  const spec=assemblies[root.name];
  root.scale.setScalar(mm(1));
  const items=root.children;
  for(const g of items)g.userData.label=spec.parts[g.name][0];
  const part=name=>{
    const node=root.getObjectByName(name);
    if(!node)throw new Error('Bagian model tidak ditemukan: '+name);
    return node;
  };
  let drive;
  if(lab.brake){
    const stem=part('master_stem'),rotor=part('rotor'),piston=part('caliper_piston');
    const inner=['pads_innerBack','pads_innerFace'].map(part);
    const outer=['pads_outerBack','pads_outerFace'].map(part);
    drive=(s,dt)=>{
      stem.position.x=lab.pedal*.07;
      rotor.rotation.z-=s.out*dt*Math.PI/300;
      const travel=1.4*Math.min(1,s.pressure/3);
      piston.position.z=travel;
      for(const m of inner)m.position.z=travel;
      for(const m of outer)m.position.z=-travel;
    };
  }else if(!lab.gearbox){
    const wheel=part('wheel'),plate=part('plate'),pressure=part('pressure'),bearing=part('bearing');
    const disc=part('pressure_disc'),fingers=part('pressure_fingers');
    drive=(s,dt)=>{
      wheel.rotation.z-=s.rpm*dt*Math.PI/1500;
      pressure.rotation.z=wheel.rotation.z;
      plate.rotation.z-=s.out*dt*Math.PI/1500;
      const release=lab.pedal/100;
      // The cover stays bolted to the wheel. Flatten the fingers about the
      // seat at Z=17 while the bearing pushes in and the pressure ring lifts.
      bearing.position.z-=11*release;
      fingers.scale.z=1-.84*release;
      fingers.position.z=17*(1-fingers.scale.z);
      disc.position.z=6*release;
      plate.position.z+=3*release;
    };
  }else{
    // Place a local axis at each shaft, compensating the baked GLB offset.
    function shaft(name,x){
      const g=part(name);
      g.position.x=x;
      for(const m of g.children)m.position.x=-x;
      return g;
    }
    const input=shaft('input',-112),counter=shaft('counter',-40);
    const output=shaft('output',112),hub=shaft('hub',112);
    const sleeves=['hub_sleeve','hub_teeth','hub_band','hub_index'].map(part);
    const pairs=new Map();
    for(const [gear,pair] of Object.entries(ratios)){
      if(pair)pairs.set(gear,[part('input_g'+pair[0]),part('output_g'+pair[1])]);
    }
    const gears=new Set([...pairs.values()].flat());
    let shown;
    drive=(s,dt)=>{
      const selected=lab.gear==='N'?'1':String(lab.gear);
      const reverse=selected==='R';
      if(shown!==selected){
        const active=pairs.get(selected);
        for(const gear of gears)gear.visible=active.includes(gear);
        input.userData.variant=output.userData.variant=shown=selected;
      }
      const [n,m]=ratios[selected];
      input.rotation.z-=s.input*dt*Math.PI/2250;
      const angle=input.rotation.z;
      counter.visible=reverse;
      counter.rotation.z=Math.PI/6-angle*n/6;
      // Even driven wheels have a tooth on the -X axis. Index half a
      // pitch for the mesh. Reverse has two meshes, so the phases cancel.
      const phase=reverse || m%2 ? 0 : Math.PI/m;
      output.rotation.z=(reverse?1:-1)*angle*n/m+phase;
      if(s.locked)hub.rotation.z=output.rotation.z;
      for(const mesh of sleeves)mesh.position.z=s.locked?0:27;
      hub.userData.variant=s.locked;
    };
  }
  return {root,items,update(s,dt,gap){
    separateParts(root,gap,spec);
    drive(s,dt);
  }};
}

export function makeRig(lab, asset = null) {
  if(asset)return scultaRig(lab,asset);
  const material=materialBank(), root=new T.Group(), items=[];
  root.name=lab.job.id;root.scale.setScalar(mm(1));
  const cube=new T.BoxGeometry();
  function group(name,offset){
    const g=new T.Group();g.name=name;g.userData.offset=offset;items.push(g);root.add(g);return g;
  }
  function solid(g,geo,key,x,y,z){
    const m=new T.Mesh(geo,material(key));m.position.set(x,y,z);g.add(m);return m;
  }
  function box(g,key,x,y,z,w,h,d){
    const m=solid(g,cube,key,x,y,z);m.scale.set(w,h,d);return m;
  }
  function disc(g,key,r,d,z,x=0,y=0){
    return solid(g,new T.CylinderGeometry(r,r,d,56).rotateX(Math.PI/2),key,x,y,z);
  }
  function ring(g,key,r,inner,d,z){
    const shape=new T.Shape();shape.absarc(0,0,r,0,2*Math.PI,false);
    const hole=new T.Path();hole.absarc(0,0,inner,0,2*Math.PI,true);shape.holes.push(hole);
    return solid(g,new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:40}),key,0,0,z-d/2);
  }
  function radial(g,key,n,r,z,w,h,d){
    const inst=new T.InstancedMesh(cube,material(key),n);
    const helper=new T.Object3D();
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n;
      helper.position.set(r*Math.cos(a),r*Math.sin(a),z);
      helper.rotation.z=a;helper.scale.set(w,h,d);helper.updateMatrix();inst.setMatrixAt(i,helper.matrix);
    }
    g.add(inst);
    return inst;
  }
  let drive;
  if(lab.brake){
    const line=group('Master silinder',-160),rotor=group('Cakram',-45),pads=group('Kampas',50),caliper=group('Kaliper',135);
    box(line,'steel',-172,22,-22,98,32,37);
    box(line,'glass',-175,56,-22,68,40,32);
    box(line,'dark',-175,79,-22,73,8,38);
    const stem=box(line,'input',-243,22,-22,50,10,12);
    const path=new T.CatmullRomCurve3([[-125,22,-22],[-96,120,-40],[40,142,-44],[120,54,-33]].map(a=>new T.Vector3(...a)));
    solid(line,new T.TubeGeometry(path,40,4,10),'rubber',0,0,0);
    ring(rotor,'steel',119,49,14,0);disc(rotor,'dark',55,37,4);disc(rotor,'alloy',25,45,6);
    radial(rotor,'copper',5,39,28,8,8,15);radial(rotor,'dark',24,102,7,4,6,1);
    box(rotor,'input',0,83,7.5,4,41,1);
    const pair=[-1,1].map(sign=>box(pads,'friction',97,0,sign*17,36,95,9));
    box(caliper,'paint',125,0,0,23,120,65);
    for(const sign of [-1,1]){
      box(caliper,'paint',99,0,sign*33,62,110,17);
      disc(caliper,'dark',17,15,sign*43,100,0);
    }
    drive=(s,dt)=>{
      stem.position.x=-243+lab.pedal*.07;
      rotor.rotation.z-=s.out*dt*Math.PI/300;
      pair.forEach((m,i)=>m.position.z=(i?1:-1)*(18-6.5*Math.min(1,s.pressure/3)));
    };
  }else if(!lab.gearbox){
    const wheel=group('Roda gila',-165),plate=group('Pelat gesek',-65),pressure=group('Pelat tekan',50),bearing=group('Bantalan',155);
    disc(wheel,'steel',122,20,-35);radial(wheel,'dark',74,124,-35,8,5,15);
    radial(wheel,'copper',6,42,-21,10,10,9);
    disc(plate,'dark',98,5,-20);
    ring(plate,'friction',105,69,10,-20);radial(plate,'copper',6,47,-12,15,36,10);
    disc(plate,'input',24,34,-12);disc(plate,'driven',13,128,52);
    ring(pressure,'steel',109,63,14,-8);
    ring(pressure,'plastic',111,81,18,5);
    radial(pressure,'alloy',18,61,13,70,10,5);
    ring(bearing,'dark',39,19,20,47);ring(bearing,'steel',34,20,7,35);
    box(bearing,'input',56,0,46,50,13,11);
    drive=(s,dt)=>{
      wheel.rotation.z-=s.rpm*dt*Math.PI/1500;
      pressure.rotation.z=wheel.rotation.z;
      plate.rotation.z-=s.out*dt*Math.PI/1500;
      pressure.position.y=0;
      pressure.position.z+=lab.pedal*.076;
      bearing.position.z-=lab.pedal*.14;
    };
  }else{
    const input=group('Gigi masukan',-66),counter=group('Perantara',0),output=group('Gigi keluaran',66),hub=group('Pengunci',128);
    const pitch=9, left=-126,right=126;
    function gear(parent,n,key,x){
      const g=new T.Group();parent.add(g);g.position.x=x;
      const r=n*pitch/2;
      disc(g,key,r-5,32,0);
      radial(g,key,n,r-1,0,12,12,31);
      disc(g,'dark',Math.min(30,r*.62),42,0);
      disc(g,'alloy',10,70,0);
      box(g,'alloy',0,r*.64,16,5,r*.49,2);
      return g;
    }
    const pairs={};
    for(const [k,pair] of Object.entries(ratios))if(pair){
      pairs[k]=[gear(input,pair[0],'input',left),gear(output,pair[1],'driven',right)];
    }
    const idle=gear(counter,6,'steel',-45);
    const hubShaft=new T.Group();hub.add(hubShaft);hubShaft.position.x=right;
    disc(hubShaft,'dark',17,86,66);
    radial(hubShaft,'alloy',10,24,50,16,8,16);
    let angle=0,spin=0;
    drive=(s,dt)=>{
      const selected=lab.gear==='N'?'1':lab.gear;
      angle-=s.input*dt*Math.PI/2250;
      spin+=s.out*dt*Math.PI/2250;
      for(const [k,[a,b]] of Object.entries(pairs)){
        a.visible=b.visible=k===selected;
        if(!a.visible)continue;
        a.rotation.z=angle;
        const [n,m]=ratios[k];
        b.rotation.z=(k==='R'?1:-1)*angle*n/m+(k==='R'||m%2?0:Math.PI/m);
      }
      idle.visible=counter.visible=lab.gear==='R';
      idle.rotation.z=-angle*2+Math.PI/6;
      hub.position.z+=s.locked?0:29;
      hubShaft.rotation.z=spin;
    };
  }
  function update(s,dt,gap){
    items.forEach(g=>g.position.z=g.userData.offset*gap);
    drive(s,dt);
  }
  return {root,items,update};
}

export async function chassisScene(host,lab,options,notify,callbacks={}) {
  const id='ch_'+lab.job.id;
  let rig;
  try{
    rig=makeRig(lab,await loadAssembly(id));
  }catch(error){
    console.warn('Model Sculta '+id+' tidak tersedia, memakai model standar.',error);
    rig=makeRig(lab);
  }
  const hasVehicleView = Boolean(lab.brake || !lab.gearbox);
  const car = hasVehicleView ? createCarSilhouette(lab.brake ? 'brake' : 'clutch',rig) : null;
  host.dataset.model=rig.root.name;
  // Looking from -X keeps the +Z explosion moving to the right, away
  // from the master cylinder and the reverse idler. Frame only visible teeth.
  if(!host.isConnected)return null;
  const studio=mountStudio(host,(camera,controls)=>{
    if(car && options.viewMode!=='detail'){
      controls.minDistance=3.2;
      controls.target.set(0,options.viewMode==='stand'?0:.6,0);
      const dist=options.viewMode==='stand' ? Math.max(3.72,6.38/camera.aspect) : Math.max(4.85,8.55/camera.aspect);
      camera.position.set(-dist*0.58,dist*.55,dist*0.82);
      return;
    }
    const focused=rig.items[options.focus];
    controls.minDistance=focused ? .65 : 3;
    let distance;
    if(focused){
      const bounds=new T.Box3();
      rig.root.updateMatrixWorld(true);
      focused.traverseVisible(m=>{if(m.isMesh)bounds.expandByObject(m,true);});
      bounds.getCenter(controls.target);
      const size=bounds.getSize(new T.Vector3());
      distance=Math.max(1.6,2.5*Math.max(size.y,size.z,size.x/Math.min(1,camera.aspect)));
    }else{
      controls.target.x=lab.brake?-.45:0;
      distance=Math.max(lab.gearbox?10:8,(lab.gearbox?14:11)/camera.aspect);
    }
    const x=focused?-.5:lab.gearbox?-.65:lab.brake?-.84:-1.25;
    camera.position.set(x,.32,1).setLength(distance).add(controls.target);
  });
  const {scene,camera,controls}=studio;
  const fill=new T.DirectionalLight(0xd4e8ff,1.65);
  fill.position.set(-5,2,4);
  scene.add(rig.root,fill);
  if(car) scene.add(car.group);
  const tools=new T.Group();
  scene.add(tools);
  const mat=materialBank();
  function cylinder(x,y,z,r,len,key,steps=32){
    const m=new T.Mesh(new T.CylinderGeometry(r,r,len,steps).rotateX(Math.PI/2),mat(key));
    m.position.set(x,y,z);tools.add(m);return m;
  }
  let shaft,slaveRod;
  if(!lab.brake && !lab.gearbox){
    // The GLB plate_shaft already reaches Z=84 mm. Only extend its end.
    shaft=cylinder(0,0,1.105,.111,.53,'steel');
    for(let i=0;i<14;i++){
      const a=i*Math.PI/7;
      const rib=new T.Mesh(new T.CylinderGeometry(.013,.013,.48,6).rotateX(Math.PI/2),mat('dark'));
      rib.position.set(.109*Math.sin(a),.109*Math.cos(a),.005);
      shaft.add(rib);
    }
    cylinder(0,0,1.39,.094,.14,'dark');
    cylinder(1.096,-.465,1.18,.156,.53,'alloy');
    cylinder(1.096,-.465,.94,.16,.09,'dark');
    cylinder(1.096,-.465,1.39,.173,.054,'dark',8);
    slaveRod=cylinder(1.096,-.465,.735,.046,.43,'steel');
  }
  const dom=controls.domElement;
  const raycaster=new T.Raycaster();
  const ndc=new T.Vector2();
  let pointerDown=null;
  const onDown=e=>{if(e.button===0)pointerDown={x:e.clientX,y:e.clientY};};
  const onUp=e=>{
    if(!pointerDown || e.button!==0)return;
    const moved=Math.hypot(e.clientX-pointerDown.x,e.clientY-pointerDown.y);
    pointerDown=null;
    if(moved>=6 || !car || options.viewMode==='detail')return;
    const rect=dom.getBoundingClientRect();
    ndc.x=((e.clientX-rect.left)/rect.width)*2-1;
    ndc.y=-((e.clientY-rect.top)/rect.height)*2+1;
    raycaster.setFromCamera(ndc,camera);
    if(car.hotspotMesh && raycaster.intersectObject(car.hotspotMesh,false).length){
      callbacks.onZoomDetail?.();
    }
  };
  if(car){
    dom.addEventListener('pointerdown',onDown);
    dom.addEventListener('pointerup',onUp);
  }
  const partNames=rig.items.map(g=>g.userData.label||g.name);
  const markers=new PartMarkers(host,rig.root,partNames,i=>{
    options.focus=options.focus===i?-1:i;
    notify();studio.invalidate();
  });
  let gap=0,settle=0,lastFocus=-1,lastMode=options.viewMode||'detail';
  studio.start((dt,now,dirty)=>{
    const mode=car ? (options.viewMode||'vehicle') : 'detail';
    if(lastMode!==mode){
      lastMode=mode;
      studio.reset();
    }
    const s=lab.sample();
    if(car && mode!=='detail'){
      rig.root.visible=tools.visible=false;
      rig.update(s,dt,0);
      car.setOpacityFactor(1);
      car.update(s,lab.pedal,dt,mode==='stand');
      markers.update(camera,false,true);
      return true;
    }
    rig.root.visible=true;
    tools.visible=options.focus<0&&!options.explode&&gap<.02;
    if(shaft){
      shaft.rotation.z-=s.out*dt*Math.PI/1500;
      const travel=.03*lab.pedal/100;
      shaft.position.z=1.105+travel/2;
      shaft.scale.z=1-travel/.53;
      slaveRod.position.z=.735-.11*lab.pedal/100;
    }
    if(car) car.setOpacityFactor(0);
    const target=options.explode&&options.focus<0?options.distance/100:0;
    const moving=gap!==target;
    if(dirty || moving)settle=now+120;
    if(!dirty && now>settle && !s.rpm && !moving)return false;
    gap+=(target-gap)*Math.min(1,dt*10);
    if(Math.abs(gap-target)<.002) gap=target;
    rig.items.forEach((g,i)=>{g.visible=options.focus<0 || i===options.focus;});
    rig.update(s,dt,options.focus<0?gap:0);
    if(options.focus>=0)rig.items.forEach((g,i)=>{g.visible=i===options.focus && g.visible;});
    if(lastFocus!==options.focus){
      lastFocus=options.focus;
      studio.reset();
    }
    markers.update(camera,options.labels,true);
    return true;
  });
  return {reset:studio.reset,sync:studio.invalidate,parts:partNames,dispose(){
    if(car){
      dom.removeEventListener('pointerdown',onDown);
      dom.removeEventListener('pointerup',onUp);
      car.dispose();
    }
    markers?.dispose?.();
    studio.dispose();
  }};
}
