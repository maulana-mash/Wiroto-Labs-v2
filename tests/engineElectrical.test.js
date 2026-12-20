import test from 'node:test';
import assert from 'node:assert/strict';
import {electricalJobs,ElectricalTrainer} from '../src/core/engineElectrical.js';

for(const job of electricalJobs) {
  test(job.title+' · normal, OFF and every disconnected cable',()=>{
    const trainer=new ElectricalTrainer(job.id);
    assert.ok(!trainer.solve().active);
    trainer.demo();
    assert.ok(trainer.solve().active);
    trainer.on=false;
    assert.ok(!trainer.solve().active);
    trainer.on=true;
    for(let i=0;i<job.links.length;i++){
      trainer.toggleWire(i);
      assert.equal(trainer.solve().active,false,job.links[i].join(' / '));
      trainer.toggleWire(i);
      assert.ok(trainer.solve().active);
    }
  });
  test(job.title+' · proof of repair requires an independent measurement',()=>{
    const t=new ElectricalTrainer(job.id);
    t.reset(true);
    assert.equal(t.solve().active,false);
    t.repair(job.fault);
    assert.ok(t.fault);
    t.measure(0);t.repair(0);
    assert.ok(t.fault);
    t.measure(job.fault);
    assert.ok(t.results.get(job.fault)>1);
    t.repair(job.fault);
    assert.ok(t.solve().active);
    assert.equal(t.verified,false);
    t.measure(job.fault);
    assert.ok(t.verified);
    assert.match(t.message,/turun dari \d+,\d{2} ke \d+,\d{2} V/);
    t.reset();
    assert.ok(!t.verified && !t.fault && !t.repaired && !t.wires.size);
  });
}
test('Starter zero-voltage measurement avoids negative zero and uses comma decimal',()=>{
  const t=new ElectricalTrainer('starter');
  t.reset(true);
  t.measure(2);
  assert.equal(t.message,'Motor + / Massa · 0,00 V');
});
test('Charging direction, battery sag and primary energy',()=>{
  const values=electricalJobs.map(j=>{const t=new ElectricalTrainer(j.id);t.demo();return t.solve();});
  assert.ok(values[0].battery<11);
  assert.ok(values[1].battery>12.6 && values[1].signal>0);
  assert.ok(values[2].signal>30 && values[2].signal<40);
});

import {registerHooks} from 'node:module';
import {readFileSync} from 'node:fs';
import {decodeModel} from '../src/scene/scultaModels.js';
const hooks=registerHooks({resolve(id,ctx,next){
  const file={'three':'three.module.min.js','three/addons/controls/OrbitControls.js':'OrbitControls.js'}[id];
  return file?{shortCircuit:true,url:new URL('../vendor/'+file,import.meta.url).href}:next(id,ctx);
}});
const {electricalAssets,electricalRig}=await import('../src/scene/electricalScene.js');
hooks.deregister();

for(const {id,fault} of electricalJobs){
  test('Electrical GLB matches control and output in normal, fault and off states: '+id,()=>{
    const name=electricalAssets[id];
    const t=new ElectricalTrainer(id);
    const root=decodeModel(name,new Uint8Array(readFileSync(new URL('../assets/models/'+name+'.glb',import.meta.url))).buffer);
    const {pose,spark}=electricalRig(root);
    const shaft=root.getObjectByName(id==='starter'?'pinion':'rotor');
    pose(t.solve(),.1,0,0);
    if(spark)assert.ok(!spark.visible);
    else assert.equal(shaft.rotation.z,0);
    t.reset(true);pose(t.solve(),.1,0,0);
    if(id==='starter'){
      assert.equal(shaft.position.z,14);
      assert.equal(shaft.rotation.z,0);
    }else if(id==='charging')assert.ok(shaft.rotation.z<0);
    else assert.equal(spark.visible,false);
    t.measure(fault);t.repair(fault);
    pose(t.solve(),.1,0,1);
    if(spark){
      assert.equal(spark.visible,true);
      pose(t.solve(),.1,200,1);assert.equal(spark.visible,false);
    }else assert.ok(shaft.rotation.z<0);
    const angle=shaft?.rotation.z;
    t.on=false;pose(t.solve(),.1,0,0);
    if(spark)assert.equal(spark.visible,false);
    else assert.equal(shaft.rotation.z,angle);
    assert.ok(root.children.every(g=>g.position.length()===0));
  });
}
