import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chassis,chassisJobs,ratios} from '../src/core/chassis.js';
import {decodeModel} from '../src/scene/scultaModels.js';
import {registerHooks} from 'node:module';
import {Box3} from '../vendor/three.module.min.js';
const hook=registerHooks({resolve(id,ctx,next){
  const path={'three':'three.module.min.js','three/addons/controls/OrbitControls.js':'OrbitControls.js'}[id];
  if(path)return {shortCircuit:true,url:new URL('../vendor/'+path,import.meta.url).href};
  return next(id,ctx);
}});
const {makeRig}=await import('../src/scene/chassisScene.js');
hook.deregister();

for(const {id} of chassisJobs){
  test('Chassis '+id+' • compare fault and repaired state',()=>{
    const lab=new Chassis(id);
    lab.reset(true);lab.fix();assert.ok(lab.fault);
    for(const failed of [true,false]){
      assert.equal(lab.record(),false);
      lab.start();
      if(lab.brake){
        lab.pedal=200;
        assert.equal(lab.record(),false);
        for(let i=0;i<200;i++)lab.tick(.05);
        assert.equal(lab.wheel,0);
      }else{
        lab.pedal=100;
        if(lab.gearbox)lab.shift('1');
        else assert.ok(lab.record());
        lab.pedal=0;
      }
      assert.ok(lab.record());
      if(failed){
        assert.ok(lab.before && !lab.complete);
        lab.fix();assert.ok(lab.repaired && !lab.fault);
      }else{
        if(lab.gearbox){
          lab.pedal=100;lab.shift('3');lab.pedal=0;
          assert.ok(lab.record());assert.ok(lab.third.out>lab.after.out);
        }
        assert.ok(lab.complete);
        assert.notEqual(lab.before.metric,lab.after.metric);
      }
    }
    lab.reset();assert.ok(!lab.before && !lab.after && !lab.complete && !lab.running);
  });
  test('Chassis '+id+' • static pose, separation, reassembly and rotation',()=>{
    const lab=new Chassis(id),rig=makeRig(lab);
    rig.update(lab.sample(),.1,0);rig.root.updateMatrixWorld(true);
    const original=new Box3().setFromObject(rig.root);
    assert.ok(!original.isEmpty());
    rig.update(lab.sample(),.1,1);rig.root.updateMatrixWorld(true);
    assert.ok(!new Box3().setFromObject(rig.root).equals(original));
    rig.update(lab.sample(),.1,0);rig.root.updateMatrixWorld(true);
    assert.ok(new Box3().setFromObject(rig.root).equals(original));
    lab.start();
    rig.update(lab.sample(),.1,.5);rig.root.updateMatrixWorld(true);
    rig.root.traverse(o=>assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
  });
}
test('Gearbox interlock, neutral, five forward speeds and reverse',()=>{
  const b=new Chassis('gearbox');b.start();
  assert.equal(b.shift('1'),false);assert.equal(b.sample().out,0);
  for(const [k,pair] of Object.entries(ratios)){
    b.pedal=100;assert.ok(b.shift(k));assert.equal(b.sample().out,0);
    b.pedal=0;
    const expected=pair?1500*pair[0]/pair[1]*(k==='R'?-1:1):0;
    assert.ok(Math.abs(b.sample().out-expected)<1e-6);
  }
});
test('Brake force and clutch release are monotonic',()=>{
  const b=new Chassis('brake'),c=new Chassis('clutch');
  c.start();b.pedal=100;const pressure=b.sample().pressure;
  b.pedal=200;assert.equal(b.sample().pressure,pressure*2);
  assert.equal(c.sample().out,1500);c.pedal=70;
  assert.ok(c.sample().out>0 && c.sample().out<1500);
  c.pedal=100;assert.equal(c.sample().out,0);
});
test('Chassis brake Sculta GLB • static pose, separation, reassembly, pushrod and pad clamp',()=>{
  const lab=new Chassis('brake');
  const file=new URL('../assets/models/ch_brake.glb',import.meta.url);
  const asset=decodeModel('ch_brake',new Uint8Array(readFileSync(file)).buffer);
  const rig=makeRig(lab,asset);
  assert.deepEqual(rig.items.map(g=>g.userData.label),['Master silinder','Cakram','Kampas','Kaliper']);
  rig.update(lab.sample(),.1,0);rig.root.updateMatrixWorld(true);
  const original=new Box3().setFromObject(rig.root);
  rig.update(lab.sample(),.1,1);rig.root.updateMatrixWorld(true);
  assert.ok(!new Box3().setFromObject(rig.root).equals(original));
  rig.update(lab.sample(),.1,0);rig.root.updateMatrixWorld(true);
  assert.ok(new Box3().setFromObject(rig.root).equals(original));
  lab.start();lab.pedal=200;
  rig.update(lab.sample(),.1,0);
  assert.ok(rig.root.getObjectByName('rotor').rotation.z<0);
  assert.ok(rig.root.getObjectByName('master_stem').position.x>0);
  assert.ok(rig.root.getObjectByName('pads_innerFace').position.z>0);
  assert.ok(rig.root.getObjectByName('pads_outerFace').position.z<0);
});

function chassisAsset(id){
  const lab=new Chassis(id);
  const file=new URL('../assets/models/ch_'+id+'.glb',import.meta.url);
  const rig=makeRig(lab,decodeModel('ch_'+id,new Uint8Array(readFileSync(file)).buffer));
  const part=name=>rig.root.getObjectByName(name);
  const step=(gap=0)=>rig.update(lab.sample(),.1,gap);
  step();
  return {lab,rig,part,step};
}

test('Sculta clutch: wheel and cover drive together, bearing releases disc without drift',()=>{
  const {lab,rig,part,step}=chassisAsset('clutch');
  const [wheel,plate,pressure,bearing]=rig.items;
  assert.deepEqual(rig.items.map(m=>m.name),['wheel','plate','pressure','bearing']);
  assert.equal(wheel.rotation.z,0);
  lab.start();step();
  assert.ok(wheel.rotation.z<0);
  assert.equal(wheel.rotation.z,plate.rotation.z);
  const coupled=plate.rotation.z;
  lab.pedal=100;step();
  assert.equal(wheel.rotation.z,pressure.rotation.z);
  assert.equal(plate.rotation.z,coupled);
  assert.ok(pressure.rotation.z<coupled);
  assert.equal(part('pressure_cover').position.z,0);
  assert.equal(part('pressure_disc').position.z,6);
  assert.ok(part('pressure_fingers').scale.z<1);
  assert.equal(bearing.position.z,-11);
  for(const gap of [.1,.5,1,1,0]) {
    step(gap);
    assert.equal(bearing.position.z,165*gap-11);
    assert.equal(plate.position.z,-85*gap+3);
  }
  lab.pedal=0;lab.fault=true;
  const before=wheel.rotation.z;
  step();
  assert.ok(Math.abs((plate.rotation.z-coupled)/(wheel.rotation.z-before)-.6)<1e-8);
  assert.equal(part('pressure_fingers').scale.z,1);
  assert.equal(part('pressure_disc').position.z,0);
  lab.start();
  const stopped=rig.items.map(m=>m.rotation.z);
  step();
  assert.deepEqual(rig.items.map(m=>m.rotation.z),stopped);
});

// Count distinct tip arcs directly on the GLB, independent of the mesh name.
function toothCount(mesh,cx){
  const pos=mesh.geometry.attributes.position;
  const polar=Array.from({length:pos.count},(_,i)=>{
    const x=pos.getX(i)-cx,y=pos.getY(i);
    return [Math.hypot(x,y),Math.atan2(y,x)];
  });
  const radius=Math.max(...polar.map(p=>p[0]));
  const angles=polar.filter(([r])=>r>radius-0.1).map(p=>p[1]).sort((a,b)=>a-b);
  const pitch=2*Math.PI*4/(radius-8);
  return angles.filter((a,i)=>(angles[i+1]??angles[0]+2*Math.PI)-a>pitch*.5).length;
}

test('Sculta gearbox: tooth counts, shaft centres, direction, free wheel and R idler',()=>{
  const {lab,rig,part,step}=chassisAsset('gearbox');
  const [input,counter,output,hub]=rig.items;
  assert.deepEqual(rig.items.map(m=>m.name),['input','counter','output','hub']);
  assert.equal(toothCount(part('counter_gear'),counter.position.x),6);
  const visible=g=>g.children.filter(m=>m.visible && /_g[0-9]+$/.test(m.name));
  lab.start();
  step();
  assert.equal(hub.rotation.z,0);
  assert.equal(part('hub_sleeve').position.z,27);
  for(const [gear,pair] of Object.entries(ratios)){
    lab.pedal=100;assert.ok(lab.shift(gear));step();
    const previous=rig.items.map(g=>g.rotation.z);
    const [n,m]=pair||ratios[1];
    assert.equal(counter.visible,gear==='R');
    assert.equal(visible(input).length,1);
    assert.equal(visible(output).length,1);
    assert.equal(toothCount(visible(input)[0],input.position.x),n);
    assert.equal(toothCount(visible(output)[0],output.position.x),m);
    assert.equal(output.position.x-input.position.x,(n+m+(gear==='R'?12:0))*4);
    assert.equal(part('hub_sleeve').position.z,pair?0:27);
    assert.equal(part('hub_shaft').position.z,0);
    lab.pedal=0;step();
    const [di,dc,dout,dh]=rig.items.map((g,i)=>g.rotation.z-previous[i]);
    assert.ok(di<0);
    assert.ok(Math.abs(dout/di-(gear==='R'?1:-1)*n/m)<1e-8);
    assert.equal(dh,pair?dout:0);
    if(gear==='R')assert.ok(Math.abs(dc/di+2)<1e-8);
    for(const gap of [.1,.5,1,0]) {
      step(gap);
      assert.equal(hub.position.z,133*gap);
      assert.equal(part('hub_teeth').position.z,pair?0:27);
    }
  }
});

test('Sculta gearbox: first gear fault uncouples the sleeve without stopping its gear',()=>{
  const {lab,part,step}=chassisAsset('gearbox');
  lab.reset(true);lab.start();lab.pedal=100;lab.shift('1');lab.pedal=0;
  step();
  const old=part('output').rotation.z;
  step();
  assert.notEqual(old,part('output').rotation.z);
  assert.equal(part('hub').rotation.z,0);
  assert.equal(part('hub_sleeve').position.z,27);
  lab.record();lab.fix();lab.start();lab.pedal=100;lab.shift('1');lab.pedal=0;
  step();
  assert.equal(part('hub_sleeve').position.z,0);
  assert.equal(part('hub').rotation.z,part('output').rotation.z);
});
