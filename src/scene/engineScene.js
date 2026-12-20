import * as T from 'three';
import {mountStudio,materialBank,mm} from './studio.js';
import {loadAssembly,assemblies,separateParts} from './scultaModels.js';
import {PartMarkers} from './partMarkers.js';
import {firingAngles} from '../core/engine.js';

const rad=Math.PI/180;
// GLB vertices are in the assembly frame. Rotate around an X-axis through
// (y,z) without mutating the geometry shared by loadAssembly clones.
function pivot(m,y,z,a,dy=0){
  m.rotation.x=a;
  m.position.y=dy+y*(1-Math.cos(a))+z*Math.sin(a);
  m.position.z=z*(1-Math.cos(a))-y*Math.sin(a);
}

// External tangents and circular wraps in the YZ plane. The crank drives
// the timing chain; intake phasing changes only the cam behind its sprocket.
function timingChain(ohv,single,diesel){
  const wheels=ohv?[[-87,0,16],[-3,-76,32]]:single?[[-87,0,12],[177,0,24]]:[[-87,0,12],[177,-28,24],[177,28,24]];
  const path=new T.CurvePath();
  const normals=wheels.map(([y,z,r],i)=>{
    const [v,w,t]=wheels[(i+1)%wheels.length];
    return Math.atan2(w-z,v-y)-Math.acos((r-t)/Math.hypot(v-y,w-z));
  });
  const point=([y,z,r],a)=>new T.Vector3(204,y+r*Math.cos(a),z+r*Math.sin(a));
  wheels.forEach((wheel,i)=>{
    const a=normals[(i+wheels.length-1)%wheels.length];
    const arc=(normals[i]-a+2*Math.PI)%(2*Math.PI);
    for(let k=0;k<18;k++)path.add(new T.LineCurve3(point(wheel,a+arc*k/18),point(wheel,a+arc*(k+1)/18)));
    path.add(new T.LineCurve3(point(wheel,normals[i]),point(wheels[(i+1)%wheels.length],normals[i])));
  });
  const length=path.getLength(),count=Math.round(length/(ohv?6.28:4.71));
  const bank=materialBank(),group=new T.Group();
  group.add(new T.Mesh(new T.TubeGeometry(path,count*2,2.3,6,true),bank('dark')));
  if(diesel){
    // A dark timing belt instead of the exposed chain links.
    group.add(new T.Mesh(new T.TubeGeometry(path,count*2,3.3,8,true),bank('rubber')));
    return {group,pose(){}};
  }
  const pins=new T.InstancedMesh(new T.CylinderGeometry(1.8,11,8).rotateZ(Math.PI/2),bank('alloy'),count);
  group.add(pins);
  const mat=new T.Matrix4();
  return {group,pose(deg){
    for(let i=0;i<count;i++){
      const p=path.getPoint(((i+deg*16/360)%count)/count);
      pins.setMatrixAt(i,mat.makeTranslation(p.x,p.y,p.z));
    }
    pins.instanceMatrix.needsUpdate=true;
  }};
}

export function engineRig(bench,root){
  const spec=assemblies[root.name],ohv=bench.ohv;
  const get=name=>root.getObjectByName(name);
  const single=bench.diesel&&!bench.rail;
  const crank=get('crank'),chain=timingChain(ohv,single,bench.diesel);
  const glow=get('fuel_glow');
  if(glow)glow.material=glow.material.clone();
  const turbo=get('turbo'),impeller=get('turbo_rotor'),drive=get('fuel_drive');
  const phaser=get('train_phaser');
  function spinFront(m,x,y,a){
    m.rotation.z=a;
    m.position.x=x*(1-Math.cos(a))+y*Math.sin(a);
    m.position.y=y*(1-Math.cos(a))-x*Math.sin(a);
  }
  const shells=[];
  for(const name of ['block','head'])get(name).traverse(m=>{
    if(!m.isMesh)return;
    m.material=m.material.clone();
    shells.push(m);
  });
  const cylinders=firingAngles.map((fire,i)=>{
    const piston=['crown','ring','pin'].map(name=>get('pistons_'+name+i));
    const rod=get('pistons_rod'+i);
    const valves=['in','ex'].map(side=>{
      const mesh=key=>get('train_'+key+side+i);
      return {valve:mesh('valve'),spring:mesh('spring'),lobe:mesh('lobe'),rock:mesh('rock'),push:mesh('push')};
    });
    const spark=new T.Mesh(new T.SphereGeometry(8,10,8),new T.MeshBasicMaterial({color:0xffca46}));
    spark.position.set(-135+i*90,94,15);
    const mist=new T.Mesh(new T.ConeGeometry(9,28,10),new T.MeshBasicMaterial({color:0x6cfff4,transparent:true,opacity:.8}));
    mist.position.set(-135+i*90,bench.diesel?99:108,bench.diesel?(single?35:0):-52);
    if(bench.diesel)mist.scale.set(.85,.62,.85);
    get('head').add(spark,mist);
    return {piston,rod,valves,spark,mist,fire};
  });
  let prevXray;
  function pose(s,gap=0,xray=false,focus=-1){
    separateParts(root,gap);
    root.children.forEach((g,i)=>g.visible=focus<0||i===focus);
    if(bench.diesel){
      turbo.visible=turbo.visible&&s.turbo;
      spinFront(impeller,-248,51,s.rotor);
      spinFront(drive,-135,44,s.cam*rad);
      if(glow)glow.material.emissive.setHex(s.glow?0xff5300:0);
      get('fuel').userData.variant=s.glow;
    }
    if(xray!==prevXray){
      for(const m of shells){
        m.material.transparent=xray;
        m.material.opacity=xray ? .14 : 1;
        m.material.depthWrite=!xray;
        m.material.needsUpdate=true;
      }
      prevXray=xray;
    }
    // Explode on Y. The crank group itself stays in the assembly frame.
    for(const mesh of crank.children)pivot(mesh,-87,0,s.deg*rad);
    for(const side of ohv?['']:single?['in']:['in','ex']){
      const y=ohv?-3:177,z=ohv?-76:single?0:side==='in'?-28:28;
      pivot(get('train_sprocket'+side),y,z,s.cam*rad);
      if(side==='in'&&phaser)pivot(phaser,y,z,(s.cam+s.advance/2)*rad);
    }
    cylinders.forEach(({piston,rod,valves,spark,mist,fire},i)=>{
      const c=s.cylinders[i];
      // The exported GLB itself is posed at firing TDC of cylinder 1.
      const rest=70-(fire%360?bench.job.stroke:0);
      for(const m of piston)m.position.y=70-c.drop-rest;
      pivot(rod,rest,0,-c.tilt,70-c.drop-rest);
      spark.visible=c.spark;mist.visible=c.injection;
      if(bench.diesel&&c.injection){
        mist.material.color.setHex(c.stage==='Pilot'?0x8deaff:0xffb43d);
        mist.scale.y=c.stage==='Pilot' ? .25 : .62;
      }
      valves.forEach(({valve,spring,lobe,rock,push},j)=>{
        const lift=j?c.exhaust:c.intake;
        valve.position.y=-lift;
        spring.scale.y=1-lift/31;
        spring.position.y=127*(1-spring.scale.y);
        const phase=(s.deg-fire-(j?270:450)+(j?0:s.advance))/2;
        pivot(lobe,ohv?-3:177,ohv?-76:single?0:j?28:-28,phase*rad);
        if(ohv){
          push.position.y=lift*46/38;
          pivot(rock,169,-30,Math.asin(lift/38));
        }
      });
    });
    chain.group.visible=gap<.01&&focus<0;
    if(chain.group.visible)chain.pose(s.deg);

  }
  return {root,chain:chain.group,pose,shells};
}

export async function engineScene(host,bench,options,notify){
  const root=await loadAssembly(bench.job.asset||'en_'+bench.job.id);
  const rig=engineRig(bench,root);
  const names=Object.values(assemblies[root.name].parts).map(p=>p[0]);
  let gap=0,focus=-1;
  root.scale.setScalar(mm(1));rig.chain.scale.copy(root.scale);
  rig.pose(bench.sample());
  const studio=mountStudio(host,(camera,controls)=>{
    const focused=root.children[options.focus];
    let dist=Math.max(9.6,12/camera.aspect);
    if(bench.diesel&&!focused){
      dist=Math.max(10.6,13.7/camera.aspect);
      controls.target.x=-.23;
    }
    if(focused){
      root.updateMatrixWorld(true);
      const bounds=new T.Box3().setFromObject(focused,true);
      bounds.getCenter(controls.target);
      const size=bounds.getSize(new T.Vector3());
      dist=Math.max(5,size.y*2.55,size.x*2.35/camera.aspect,size.z*2.6);
    }
    camera.position.set(.53,.29,1).setLength(dist).add(controls.target);
  });
  const fill=new T.DirectionalLight(0xd9edff,1.7);
  fill.position.set(-4,2,5);
  studio.scene.add(root,rig.chain,fill);
  const markers=new PartMarkers(host,root,names,i=>{
    options.focus=options.focus===i?-1:i;
    notify();
  });
  host.dataset.model=root.name;
  let settle=0;
  studio.start((dt,now,dirty)=>{
    const target=options.mode==='explode'&&options.focus<0?options.distance/100:0;
    if(dirty||gap!==target||bench.running||bench.heating)settle=now+140;
    if(now>settle)return false;
    if(options.focus>=0)gap=0;
    gap+=(target-gap)*Math.min(1,dt*11);
    if(Math.abs(gap-target)<.002)gap=target;
    root.scale.setScalar(mm(1)/(1+(bench.diesel?1.85:1.53)*gap));
    if(bench.diesel)root.position.y=-75*gap*root.scale.y;
    rig.pose(bench.sample(),gap,options.mode==='xray',options.focus);
    if(focus!==options.focus){focus=options.focus;studio.reset();}
    root.children[0].userData.variant=bench.crankDeg;
    markers.update(studio.camera,options.labels,false);
    return true;
  });
  return {parts:names,sync:studio.invalidate,reset:studio.reset,dispose(){markers?.dispose?.();studio.dispose();}};
}
