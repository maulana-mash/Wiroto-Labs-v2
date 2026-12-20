import * as T from 'three';
import { mountStudio, materialBank, mm } from './studio.js';

import {assemblies,loadAssembly,separateParts} from './scultaModels.js';
import {PartMarkers} from './partMarkers.js';

export const electricalAssets={starter:'el_starter',charging:'el_alternator',ignition:'el_ignition'};

export function electricalRig(root){
  const pinion=root.getObjectByName('pinion'),rotor=root.getObjectByName('rotor');
  const plug=root.getObjectByName('plug');
  let spark=null;
  if(plug){
    const points=[[55,-71,0],[53,-74,1],[57,-77,0],[55,-82,0]].map(p=>new T.Vector3(...p));
    spark=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points),14,1.35,6),
      new T.MeshBasicMaterial({color:0x70ffff}));
    spark.name='plug_arc';spark.visible=false;plug.add(spark);
  }
  function pose(state,dt,now,gap){
    separateParts(root,gap);
    if(pinion){
      pinion.position.z+=state.control?14:0;
      if(state.active)pinion.rotation.z-=dt*5;
    }
    if(rotor&&state.control)rotor.rotation.z-=dt*5;
    if(spark)spark.visible=!!state.active&&now%590<110;
  }
  return {pose,spark};
}

export async function electricalScene(host,job,options,notify){
  let root;
  try{root=await loadAssembly(electricalAssets[job.id]);}
  catch(error){
    console.warn('Model Sculta tidak tersedia, memakai model prosedural.',error);
    return proceduralScene(host,job);
  }
  host.replaceChildren();host.dataset.model=root.name;
  const rig=electricalRig(root);
  const parts=Object.values(assemblies[root.name].parts).map(p=>p[0]);
  root.scale.setScalar(mm(1));
  const starter=job.id==='starter',plug=job.id==='ignition';
  if(!host.isConnected)return null;
  const studio=mountStudio(host,(camera,controls)=>{
    const selection=root.children[options.focus];
    let d=Math.max(plug?4.65:starter?4.35:3.9,(starter?6.4:4.8)/camera.aspect);
    controls.minDistance=1.25;
    controls.target.y=starter ? .16:plug ? .10:0;
    if(selection){
      root.updateMatrixWorld(true);
      const box=new T.Box3().setFromObject(selection,true),extent=box.getSize(new T.Vector3());
      box.getCenter(controls.target);
      d=Math.max(1.9,2.4*Math.max(extent.x/camera.aspect,extent.y,extent.z/camera.aspect));
    }
    camera.position.set(plug ? .23:starter?-1.65:-.85,plug ? .12:.42,1).setLength(d).add(controls.target);
  });
  const fill=new T.DirectionalLight(0xe1efff,1.8);
  fill.position.set(-5,2,4);
  studio.scene.add(root,fill);
  const markers=new PartMarkers(host,root,parts,i=>{
    options.focus=options.focus===i?-1:i;
    notify();
  });
  let state={},gap=0,focus=-1,settle=0;
  studio.start((dt,now,dirty)=>{
    const target=options.explode&&options.focus<0?options.distance/100:0;
    if(dirty||gap!==target||state.control||state.active)settle=now+130;
    if(now>settle)return false;
    gap+=(target-gap)*Math.min(1,dt*11);
    if(Math.abs(gap-target)<.002||options.focus>=0)gap=target;
    root.scale.setScalar(mm(1)/(1+gap*(plug ? .88:starter ? .38:.23)));
    rig.pose(state,dt,now,gap);
    root.children.forEach((g,i)=>g.visible=options.focus<0||i===options.focus);
    if(focus!==options.focus){focus=options.focus;studio.reset();}
    markers.update(studio.camera,options.labels,false);
    return true;
  });
  return {parts,reset:studio.reset,sync(next){state=next;studio.invalidate();},dispose(){markers?.dispose?.();studio.dispose();}};
}

function proceduralScene(host,job) {
  host.replaceChildren();
  if(!host.isConnected)return null;
  const studio=mountStudio(host,camera=>camera.position.set(3.6,2.1,Math.max(6.8,7/camera.aspect)));
  const {scene,reset}=studio;
  const block=new T.BoxGeometry(),drum=new T.CylinderGeometry(1,1,1,48);
  const metal=0x8fa8b6,carbon=0x1c2c42,copper=0xd17738,ivory=0xf1f4ed,red=0xe3423b;
  const model=new T.Group(),shaft=new T.Group();model.add(shaft);scene.add(model);
  model.rotation.y=-.56;
  const material=materialBank();
  function mesh(parent,geo,color,x,y,z,w,h,d) {
    const m=new T.Mesh(geo,material(color));parent.add(m);m.position.set(x,y,z);m.scale.set(w,h,d);
    return m;
  }
  const box=(...v)=>mesh(model,block,...v);
  function cylinder(color,x,y,z,r,len,parent=model,vertical=false){
    const m=mesh(parent,drum,color,x,y,z,r,len,r);
    if(!vertical)m.rotation.x=Math.PI/2;
    return m;
  }
  function around(n,fn){for(let i=0;i<n;i++){const a=i*2*Math.PI/n;fn(Math.cos(a),Math.sin(a),a);}}
  function line(color,points,r=.05){
    const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    return mesh(model,new T.TubeGeometry(path,36,r,10),color,0,0,0,1,1,1);
  }
  let spark;
  if(job.id==='starter'){
    cylinder(carbon,0,-.2,-.44,.93,2.45);
    for(const z of [-1.6,.66,.91])cylinder(metal,0,-.2,z,.98,.22);
    cylinder(metal,0,-.2,1.18,.62,.48);
    cylinder(carbon,0,-.2,1.51,.25,.54);
    cylinder(metal,0,1,-.46,.44,1.9);
    cylinder(copper,0,1,-1.46,.38,.24);
    cylinder(carbon,0,1,.43,.46,.12);
    for(const x of [-.23,.23])cylinder(copper,x,1,-1.74,.085,.39);
    around(6,(x,y)=>cylinder(0x64788c,x*.86,y*.86-.2,-.24,.05,2.73));
    shaft.position.y=-.2;
    cylinder(copper,0,0,1.72,.32,.48,shaft);
    around(11,(x,y,a)=>{mesh(shaft,block,copper,x*.335,y*.335,1.72,.135,.125,.48).rotation.z=a;});
    cylinder(metal,0,0,2,.15,.09,shaft);
  } else if(job.id==='charging'){
    cylinder(copper,0,0,-.1,1.19,1.47);
    for(const z of [-.86,.15,.72])cylinder(metal,0,0,z,1.3,.17);
    cylinder(carbon,0,0,-1,1.04,.31);
    around(24,(x,y,a)=>{
      box(metal,x*1.244,y*1.244,-.12,.12,.15,1.57).rotation.z=a;
      mesh(shaft,block,carbon,x*.8,y*.8,.82,.53,.11,.08).rotation.z=a+.32;
    });
    for(let i=0;i<5;i++)cylinder(i%2?metal:carbon,0,0,.97+.1*i,.51,.1,shaft);
    cylinder(metal,0,0,1.45,.26,.19,shaft);
    cylinder(ivory,0,.33,1.44,.055,.05,shaft);
    box(metal,1.31,0,0,.39,.45,1.15);
    cylinder(copper,-1.34,.51,-.4,.12,.49);
  } else {
    model.rotation.y=.06;
    const upright=(col,x,y,r,h)=>cylinder(col,x,y,0,r,h,model,true);
    upright(carbon,-1,-.15,.64,2.19);
    upright(metal,-1,-1.26,.68,.12);
    upright(metal,-1,.94,.67,.16);
    for(let i=0;i<17;i++)upright(copper,-1,-.89+.09*i,.65,.052);
    upright(carbon,-1,1.17,.33,.43);
    upright(red,-1,1.45,.15,.23);
    line(0x2474bd,[[-1,1.52,0],[-.68,1.84,0],[.84,1.73,0],[1.37,1.23,0]],.074);
    upright(ivory,1.37,.58,.17,1.2);
    for(let i=0;i<6;i++)upright(ivory,1.37,.52+i*.096,.215,.054);
    upright(metal,1.37,0,.34,.34);
    upright(metal,1.37,-.48,.225,.69);
    for(let i=0;i<8;i++)upright(0x526679,1.37,-.24-i*.074,.25,.034);
    upright(ivory,1.37,-.91,.1,.27);
    box(metal,1.16,-1.04,0,.08,.54,.09);
    box(metal,1.28,-1.28,0,.3,.08,.09);
    spark=line(0x6affff,[[1.37,-1,0],[1.31,-1.12,0],[1.4,-1.16,0],[1.37,-1.27,0]],.034);
    spark.material=new T.MeshBasicMaterial({color:0x8dfeff});
  }
  let state={};
  studio.start((dt,now,dirty)=>{
    const rotate=job.id==='charging'?state.control:state.active;
    if(!dirty && !rotate)return false;
    if(rotate)shaft.rotation.z-=dt*5;
    if(spark)spark.visible=!!state.active && now%590<110;
    if(job.id==='starter')shaft.position.z=state.control ? .2 : 0;
    return true;
  });
  return {reset,sync(next){state=next;studio.invalidate();},dispose(){studio.dispose();}};
}
