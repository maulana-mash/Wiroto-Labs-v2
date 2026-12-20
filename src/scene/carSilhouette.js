import * as T from 'three';
import {roadWheel} from './roadWheel.js';

// Vehicle coordinates in metres. Front is -X, +Z faces the student.
export function createCarSilhouette(systemType,rig){
  const brake=systemType==='brake', group=new T.Group();
  const body=new T.Group(),stand=new T.Group();
  group.add(body,stand);
  const paint=(color,opacity=1)=>new T.MeshStandardMaterial({color,roughness:.38,metalness:.3,
    transparent:opacity<1,opacity,depthWrite:opacity===1,side:T.DoubleSide});
  const glass=paint(0x81b4cd,.09),trim=paint(0x345372,.36),metal=paint(0xbccbd5),black=paint(0x273340);
  const red=paint(0xcb3233),line=paint(brake?0xc33724:0x1552d4),brass=paint(0xefaf39);
  function add(parent,geo,m,x=0,y=0,z=0){
    const mesh=new T.Mesh(geo,m);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  }
  function tube(parent,m,r,...points){
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
    return add(parent,new T.TubeGeometry(curve,Math.max(6,points.length*5),r,8),m);
  }
  function shaft(parent,m,x,y,z,r,len,axis='x',end=r){
    const geo=new T.CylinderGeometry(end,r,len,28);
    if(axis==='x')geo.rotateZ(-Math.PI/2);
    if(axis==='z')geo.rotateX(Math.PI/2);
    return add(parent,geo,m,x,y,z);
  }
  // Taper each transverse section of the cabin, bonnet and bumpers.
  const stations=[[-2.14,.57,.68],[-2.02,.74,.81],[-1.56,.82,.90],[-1.03,.89,.88],
    [-.44,1.314,.748],[-.27,1.38,.72],[.53,1.395,.735],[.82,1.32,.75],
    [1.49,.93,.84],[1.93,.83,.86],[2.1,.71,.77]];
  const positions=[],indices=[];
  for(const [i,[x,y,w]] of stations.entries()){
    const base=i*8;
    for(const [h,z] of [[.23,-.80],[Math.min(.77,y-.1),-.89],[y-.042,-w],[y,-w*.82],[y,w*.82],[y-.042,w],[Math.min(.77,y-.1),.89],[.23,.80]])positions.push(x,h,z);
    if(i)for(let j=0;j<7;j++){
      const a=base+j;
      indices.push(a-8,a,a+1,a-8,a+1,a-7);
    }
  }
  const shell=new T.BufferGeometry();
  shell.setAttribute('position',new T.Float32BufferAttribute(positions,3));shell.setIndex(indices);shell.computeVertexNormals();
  add(body,shell,glass);
  for(const k of [-1,1]){
    tube(body,trim,.009,...stations.map(([x,y,w])=>[x,y-.042,w*k]));
    tube(body,trim,.008,[-2.14,.53,.67*k],[-1.5,.72,.88*k],[.7,.76,.89*k],[2.1,.69,.77*k]);
    tube(body,trim,.009,[.16,.77,.89*k],[.12,1.05,.81*k],[.08,1.36,.73*k]);
    tube(body,trim,.009,[-.96,.25,.8*k],[0,.23,.82*k],[.96,.25,.8*k]);
    for(const x of [-1.32,1.32]){
      const arch=Array.from({length:15},(_,i)=>[x+.372*Math.cos(i*Math.PI/14),.32+.372*Math.sin(i*Math.PI/14),k*.92]);
      tube(body,trim,.012,...arch);
    }
    tube(body,trim,.034,[-2.11,.52,.4*k],[-2.10,.55,.62*k],[-2.02,.59,.76*k]);
    tube(body,paint(0xb72525,.45),.032,[2.09,.57,.48*k],[2.09,.60,.75*k]);
  }
  for(const i of [0,3,5,7,8,10]){
    const [x,y,w]=stations[i];tube(body,trim,.008,[x,y-.04,-w],[x,y+.01,0],[x,y-.04,w]);
  }
  // Optional red workshop frame. Supports meet the axle centres at the hubs.
  for(const x of [-1.32,1.32]){
    shaft(group,metal,x,.32,0,.038,1.68,'z');
    for(const z of [-.58,.58]){
      tube(stand,red,.046,[x,-.57,z],[x,.32,z]);
      shaft(stand,black,x,-.685,z,.09,.05,'z');
      shaft(stand,metal,x,-.685,z,.05,.056,'z');
      shaft(stand,metal,x,-.611,z,.026,.11,'y');
    }
    tube(stand,red,.05,[x,-.56,-.65],[x,-.56,.65]);
    tube(stand,red,.05,[x,.31,-.68],[x,.31,.68]);
  }
  for(const z of [-.55,.55])tube(stand,red,.048,[-1.32,-.56,z],[1.32,-.56,z]);
  for(const z of [-.55,.55]){
    tube(stand,red,.036,[-1.32,.31,z],[1.32,.31,z]);
    tube(stand,red,.031,[-1.32,-.22,z],[-.96,.31,z]);
    tube(stand,red,.031,[1.32,-.22,z],[.96,.31,z]);
  }
  const wheels=[],discs=[],frontPads=[],pistons=[];
  for(const x of [-1.32,1.32])for(const k of [-1,1]){
    shaft(stand,metal,x,.32,k*.735,.043,.209,'z');
    shaft(stand,black,x,.32,k*.654,.068,.063,'z');
    const tire=roadWheel({ghost:true}); tire.scale.setScalar(.32);
    tire.position.set(x,.32,k*.84);body.add(tire);wheels.push(tire);
    const assy=new T.Group();assy.position.copy(tire.position);assy.rotation.y=k<0?Math.PI:0;group.add(assy);
    if(brake && x<0 && rig.root.name==='ch_brake'){
      for(const name of ['rotor','pads','caliper']){
        const part=rig.root.getObjectByName(name).clone(true);
        part.scale.setScalar(.001);assy.add(part);
        if(name==='rotor')discs.push(part);
        if(name==='pads')frontPads.push(part);
        if(name==='caliper')pistons.push(part.getObjectByName('caliper_piston'));
      }
    }else{
      const drum=shaft(assy,brake?black:metal,0,0,0,.146,.085,'z');
      discs.push(drum);
      shaft(assy,metal,0,0,.051,.075,.023,'z');
      for(let i=0;i<5;i++)shaft(drum,metal,.052*Math.sin(i*1.257),.052*Math.cos(i*1.257),.072,.008,.03,'z');
    }
  }
  const pedal=new T.Group();pedal.position.set(-.69,.755,.38);group.add(pedal);
  tube(pedal,black,.018,[0,0,0],[.015,-.17,0],[.108,-.345,0]);
  shaft(pedal,metal,0,0,0,.03,.115,'z');
  for(let j=-2;j<=2;j++)shaft(pedal,black,.108+j*.006,-.345+j*.019,0,.012,.128,'z');
  for(const side of [-1,1]){
    const z=.38+side*.047;
    tube(group,metal,.012,[-.967,.68,z],[-.89,.776,z],[-.69,.755,z]);
    shaft(group,black,-.69,.755,z,.037,.012,'z');
  }
  const rod=shaft(group,brass,-.79,.657,.38,.015,.25);
  if(brake){
    shaft(group,black,-.964,.657,.38,.165,.126);
    shaft(group,metal,-.964,.657,.38,.17,.013);
  }
  tube(stand,red,.034,[-1.32,.31,.38],[-1.32,.56,.38],[-1.05,.60,.38]);
  shaft(group,metal,-1.098,.657,.38,.041,.255);
  shaft(group,metal,-1.037,.657,.38,.069,.021);
  shaft(group,paint(0xf9f6dc,.8),-1.13,.758,.38,.068,.134,'y');
  shaft(group,black,-1.13,.834,.38,.071,.023,'y');
  const clutch=new T.Group(), driven=shaft(group,brass,-.8,.45,0,.022,.52);
  driven.visible=!brake;
  let piston;
  if(brake){
    for(const k of [-1,1]){
      const z=k*.806;
      tube(group,line,.012,[-1.21,.657,.38],[-1.25,.54,k*.52],[-1.32+.108*k,.43,k*.69],[-1.32+.108*k,.378,z]);
      tube(group,line,.012,[-1.146,.653,.38],[-1.11,.53,k*.25],[-.81,.3,k*.33],[1.14,.30,k*.33],[1.29,.38,k*.62],[1.32,.35,k*.81]);
    }
  }else{
    group.add(clutch);
    clutch.position.set(-.94,.45,0);clutch.rotation.y=Math.PI/2;clutch.scale.setScalar(.0016);
    for(const node of rig.items)clutch.add(node.clone(true));
    shaft(group,trim,-1.3,.45,0,.24,.47);
    shaft(group,trim,-.515,.45,0,.222,.51,'x',.117);
    shaft(group,metal,.47,.39,0,.032,1.66).rotation.z=-.082;
    shaft(group,black,1.31,.32,0,.125,.23,'z');
    tube(group,line,.014,[-1.21,.66,.38],[-1.26,.74,.26],[-1.13,.77,.14],[-.81,.72,-.12],[-.686,.412,-.18]);
    shaft(group,metal,-.689,.376,-.175,.046,.196);
    piston=shaft(group,brass,-.81,.376,-.175,.014,.142);
  }
  const hotspotMesh=add(group,new T.SphereGeometry(.345,20,12),new T.MeshBasicMaterial({visible:false}),...(brake?[-1.32,.32,.84]:[-.94,.45,0]));
  const cue=add(group,new T.TorusGeometry(brake?.198:.26,.009,8,60),line);
  cue.position.copy(hotspotMesh.position);
  if(brake)cue.position.z+=.08;else cue.rotation.y=Math.PI/2;
  return {group,hotspotMesh,
    update(sample,force,dt,frame=false){
      body.visible=!frame;stand.visible=frame;
      const amount=Math.min(1,force/(brake?400:100));
      pedal.rotation.z=-amount*.42;
      rod.position.x=-.79-amount*.041;
      const spin=sample.out*dt*Math.PI/(brake?300:1500);
      wheels.forEach(w=>w.rotation.z-=spin);
      discs.forEach((d,i)=>d.rotation.z-=(i%2?1:-1)*spin);
      for(const piston of pistons)piston.position.z=1.4*Math.min(1,sample.pressure/3);
      for(const pair of frontPads)for(const m of pair.children)m.position.z=(m.name.includes('inner')?1:-1)*1.4*Math.min(1,sample.pressure/3);
      if(!brake){
        driven.rotation.x-=spin;
        piston.position.x=-.81-amount*.0176;
        for(const part of clutch.children){
          const src=rig.root.getObjectByName(part.name);
          part.rotation.copy(src.rotation);part.position.copy(src.position);
          for(const [i,m] of part.children.entries()){
            const original=src.children[i];m.position.copy(original.position);m.scale.copy(original.scale);m.rotation.copy(original.rotation);
          }
        }
      }
      line.emissive.setHex(brake?0xcd3912:0x1752f1);
      line.emissiveIntensity=amount*.62;
    },
    setOpacityFactor(alpha){group.visible=alpha>.02},
    dispose(){ /* The owning studio disposes the complete scene, including hidden parts. */ }
  };
}
