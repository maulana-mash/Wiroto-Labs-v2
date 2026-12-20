import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {Vector3} from '../vendor/three.module.min.js';
import {decodeModel} from '../src/scene/scultaModels.js';
import {EngineBench,engineJobs,strokeOf,pistonOffsetMm} from '../src/core/engine.js';
const hook=registerHooks({resolve(id,ctx,next){
  const file={'three':'three.module.min.js','three/addons/controls/OrbitControls.js':'OrbitControls.js'}[id];
  return file?{shortCircuit:true,url:new URL('../vendor/'+file,import.meta.url).href}:next(id,ctx);
}});
const {engineRig}=await import('../src/scene/engineScene.js');
hook.deregister();

test('Engine: firing order, four strokes and return after two turns',()=>{
  assert.deepEqual([0,180,360,540,720].map(a=>[1,2,3,4].find(n=>strokeOf(a,n-1)==='Usaha')),[1,3,4,2,1]);
  assert.deepEqual([0,180,360,540].map(a=>strokeOf(a,0)),['Usaha','Buang','Hisap','Kompresi']);
  assert.equal(strokeOf(-1,0),'Kompresi');
  assert.equal(pistonOffsetMm(0,74,120),0);
  assert.equal(pistonOffsetMm(180,74,120),74);
  assert.ok(pistonOffsetMm(90,74,120)>37);
});

for(const {id,stroke,rod} of engineJobs){
  test(id+' stopped, running and normal reference measurement',()=>{
    const b=new EngineBench(id);
    assert.equal(b.record(),false);
    b.tick(1);assert.equal(b.crankDeg,0);
    if(id==='diesel2l'){assert.ok(b.preheat());b.tick(1.3);}
    b.start();b.tick(.5);
    assert.equal(b.sample().cam,b.crankDeg/2);
    assert.equal(b.turn(15),false);
    b.load+=5;assert.equal(b.record(),false);
    b.load-=5;b.tick(.5);
    assert.ok(b.record());assert.ok(b.complete);
    b.start();b.tick(6);const stop=b.sample();b.tick(.2);
    assert.deepEqual(b.sample(),stop);
    assert.ok(stop.cylinders.every(c=>!c.injection&&!c.spark));
  });
  test(id+' GLB: rod and crankpin coincide throughout cycle, X-Ray, focus, separation and reset',()=>{
    const b=new EngineBench(id);
    const name=b.job.asset||'en_'+id;
    const root=decodeModel(name,new Uint8Array(readFileSync(new URL('../assets/models/'+name+'.glb',import.meta.url))).buffer);
    const rig=engineRig(b,root);
    const node=n=>root.getObjectByName(n);
    for(let a=0;a<=720;a+=15){
      b.crankDeg=a;
      const s=b.sample();
      rig.pose(s);root.updateMatrixWorld(true);
      for(let i=0;i<4;i++){
        const v=new Vector3(-135+90*i,70-rod-(i===1||i===2?stroke:0),0);
        const pin=node('crank_pin'+i).localToWorld(v.clone());
        const end=node('pistons_rod'+i).localToWorld(v.clone());
        assert.ok(pin.distanceTo(end)<1e-6);
        const wrist=v.clone();wrist.y+=rod;
        const top=node('pistons_rod'+i).localToWorld(wrist.clone());
        const pinMesh=node('pistons_pin'+i);
        pinMesh.geometry.computeBoundingBox();
        const center=pinMesh.localToWorld(pinMesh.geometry.boundingBox.getCenter(new Vector3()));
        // GLB coordinates round to float32 in metres before conversion to mm.
        assert.ok(top.distanceTo(center)<.00003,[a,i,top.toArray(),center.toArray(),top.distanceTo(center)].join(' / '));
        assert.equal(node('train_valvein'+i).position.y,-s.cylinders[i].intake);
        assert.ok(s.cylinders[i].drop>=-1e-8&&s.cylinders[i].drop<=stroke+.001);
      }
    }
    b.crankDeg=450;rig.pose(b.sample(),0,true);
    assert.equal(node('train_valvein0').position.y,-8);
    if(b.ohv)assert.ok(node('train_pushin0').position.y>0);
    assert.ok(rig.shells.every(m=>m.material.transparent&&!m.material.depthWrite));
    rig.pose(b.sample(),1);assert.ok(!rig.chain.visible);
    assert.ok(root.children.some(m=>m.position.y!==0));
    rig.pose(b.sample(),0,false,2);
    assert.deepEqual(root.children.filter(m=>m.visible).map(m=>m.name),['pistons']);
    rig.pose(b.sample());
    assert.ok(root.children.every(m=>m.visible===(id!=='diesel2l'||m.name!=='turbo')&&m.position.y===0));
    assert.ok(rig.shells.every(m=>!m.material.transparent&&m.material.depthWrite));
    assert.ok(rig.chain.visible);
  });
}

test('5K: proof, ignition reference, TDC on both compression strokes and repeat measurement',()=>{
  const b=new EngineBench('k5');b.reset(true);
  assert.equal(b.fix(.25),false);b.start();
  b.tuning.timing=0;assert.equal(b.record(),false);
  b.tuning.timing=8;assert.ok(b.record());assert.equal(b.fix(.25),false);
  b.start();assert.equal(b.fix(.05),false);assert.ok(b.fix(.25));assert.ok(b.fault);
  b.turn(90);b.turn(90);assert.equal(b.fix(.25),false);
  b.turn(90);b.turn(90);assert.equal(b.tdc,3);
  assert.ok(b.fix(.25));assert.ok(!b.complete);
  b.start();assert.ok(b.record());assert.ok(b.repaired&&b.complete);
  for(const i of [0,3])assert.ok(b.after.cylinders[i].compression>b.before.cylinders[i].compression);
});

test('K3-VE: stuck OCV, no repair while running, independent intake phasing and sensor data',()=>{
  const b=new EngineBench('k3ve');b.reset(true);
  assert.equal(b.turn(90),false);assert.equal(b.fix(),false);
  b.start();b.tick(1);assert.ok(b.record());
  assert.equal(b.before.dtc,'VVT-01');assert.equal(b.before.advance,0);
  assert.equal(b.fix(),false);b.start();assert.ok(b.fix());
  b.start();assert.equal(b.record(),false);
  b.tick(1);assert.ok(b.record());assert.ok(b.complete);
  assert.equal(b.after.advance,20);assert.equal(b.after.dtc,'Normal');
  assert.equal(b.after.cmp*2,b.after.ckp);
  assert.ok(b.after.torque>b.before.torque&&b.after.pulse<b.before.pulse);
  b.crankDeg=430;assert.equal(b.sample().cylinders[0].intake,8);
  b.crankDeg=270;assert.equal(b.sample().cylinders[0].exhaust,8);
  b.crankDeg=350;assert.ok(b.sample().cylinders[0].injection);
});

for(const [id,variant,action,wrong] of [
  ['diesel2l','2L','nozzle','wastegate'],['diesel2l','2L-T','wastegate','nozzle'],
  ['2kd','A','scv','return'],['2kd','B','return','scv']
]){
  test('Diesel diagnosis '+variant+' / '+action+' requires proof and same-condition verification',()=>{
    const b=new EngineBench(id);
    assert.ok(b.selectVariant(variant));
    b.reset(true);
    assert.equal(b.fix(action),false);
    if(!b.rail){
      assert.equal(b.start(),false);
      assert.ok(b.preheat());
      assert.equal(b.sample().glow,true);
      assert.equal(b.selectVariant('2L-T'),false);
      b.tick(.6);assert.equal(b.start(),false);b.tick(.7);
      assert.equal(b.sample().glow,false);
    }
    b.start();b.rpm=1900;assert.equal(b.record(),false);b.rpm=2500;
    assert.ok(b.record());
    assert.equal(b.fix(action),false);
    b.start();
    assert.equal(b.selectVariant(variant),false);
    if(b.rail){
      assert.equal(b.before.targetMPa,90);
      assert.equal(b.before.limp,true);
      assert.ok(b.before.railMPa<60);
      assert.equal(b.before.returnRate,action==='return'?70:16);
      assert.equal(b.confirmZero(),false);
      assert.equal(b.fix(action),false);
      b.tick(6);
      assert.equal(b.sample().railMPa,0);
      assert.equal(b.fix(action),false);
      assert.ok(b.confirmZero());
      b.start();assert.equal(b.confirmed,false);b.start();b.tick(6);assert.ok(b.confirmZero());
    }else{
      assert.equal(b.before.nozzle,action==='nozzle'?95:145);
      assert.equal(b.before.boost,variant==='2L'?0:.18);
      assert.equal(b.before.smoke,'Pekat');
    }
    assert.equal(b.fix(wrong),false);assert.ok(b.fault);
    assert.ok(b.fix(action));assert.ok(!b.complete);
    b.start();b.load=30;assert.equal(b.record(),false);
    b.load=60;assert.ok(b.record());assert.ok(b.complete);
    assert.equal(b.after.variant,variant);
    assert.ok(b.after.torque>b.before.torque);
    if(b.rail){
      assert.equal(b.after.railMPa,b.after.targetMPa);
      assert.equal(b.after.returnRate,16);assert.equal(b.after.limp,false);
    }else{
      assert.equal(b.after.boost,variant==='2L'?0:.72);
      assert.equal(b.after.nozzle,145);
    }
    b.reset();assert.equal(b.before,null);assert.equal(b.after,null);
    assert.equal(b.residual,0);assert.equal(b.running,false);
  });
}
test('Diesel timing: pilot on common rail only, main near TDC, no spark or fuel at rest',()=>{
  for(const id of ['diesel2l','2kd']){
    const b=new EngineBench(id);b.preheat();b.tick(2);b.start();
    for(const [a,expected] of [[0,'Utama'],[300,''],[700,b.rail?'Pilot':''],[709,''],[718,'Utama']]){
      b.crankDeg=a;
      const s=b.sample();
      assert.ok(s.cylinders.every(c=>!c.spark));
      assert.equal(s.cylinders[0].stage,expected);
      assert.equal(s.cylinders[0].injection,!!expected);
    }
    b.start();assert.ok(b.sample().cylinders.every(c=>!c.injection));
  }
});
test('2L/2L-T GLB: turbo variant, pump drive, glow and stopped rotor',()=>{
  const root=decodeModel('en_2l',new Uint8Array(readFileSync(new URL('../assets/models/en_2l.glb',import.meta.url))).buffer);
  const b=new EngineBench('diesel2l'),rig=engineRig(b,root);
  const get=n=>root.getObjectByName(n);
  rig.pose(b.sample());assert.equal(get('turbo').visible,false);
  assert.ok(b.selectVariant('2L-T'));
  b.preheat();rig.pose(b.sample());assert.ok(get('fuel_glow').material.emissive.getHex()>0);
  b.tick(2);b.start();b.tick(.13);rig.pose(b.sample());
  assert.equal(get('turbo').visible,true);
  assert.ok(get('fuel_drive').rotation.z>0);
  const spin=get('turbo_rotor').rotation.z;
  assert.ok(spin>0);b.start();b.tick(1);rig.pose(b.sample());
  assert.equal(get('turbo_rotor').rotation.z,spin);
});
