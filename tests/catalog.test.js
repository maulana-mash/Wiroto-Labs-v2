import {engineJobs} from '../src/core/engine.js';
import {chassisJobs} from '../src/core/chassis.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {plans} from '../src/catalog.js';
import {MODULES} from '../src/core/modulesData.js';
import {electricalJobs} from '../src/core/engineElectrical.js';

test('Catalog • each of 21 trainers is listed once and planned labs have no active links',()=>{
  const ids=plans.flatMap(lab=>lab[2].map(m=>m.id));
  assert.equal(plans.length,4);
  assert.deepEqual(plans.map(lab=>lab[2].length),[10,4,4,3]);
  assert.equal(new Set(ids).size,21);
  assert.deepEqual(ids.sort(),[...MODULES,...electricalJobs,...engineJobs,...chassisJobs].map(m=>m.id).sort());
  assert.deepEqual(plans[2][2].map(m=>m.code),['EN01','EN02','EN03','EN04']);
  assert.ok(!plans[2][3]?.length);
  assert.ok(plans[3][3].length>0);
});
test('Unified shell • 4 ordered categories (Kelistrikan -> Sistem AC -> Mesin -> Chasis)', async () => {
  const page=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const {imports}=JSON.parse(page.match(/<script type="importmap">([\s\S]+?)<\/script>/)[1]);
  const hook=registerHooks({resolve(id,ctx,next){
    return Object.hasOwn(imports,id)?{url:new URL('../'+imports[id],import.meta.url).href,shortCircuit:true}:next(id,ctx);
  }});
  try {
    const { LAB_SECTIONS, resolveModuleItem } = await import('../src/shell.js');
    assert.deepEqual(LAB_SECTIONS.map((s) => s.title), ['1. Kelistrikan', '2. Sistem AC', '3. Mesin', '4. Chasis']);
    assert.deepEqual(LAB_SECTIONS.map((s) => s.items.length), [7, 5, 4, 3]);
    assert.equal(LAB_SECTIONS[1].items.some((i) => i.id === 'service' && i.code === 'AC05'), true);
    assert.deepEqual(LAB_SECTIONS[2].items.map((i) => i.id), ['engine_stand', 'starter', 'charging', 'ignition']);
    assert.deepEqual(LAB_SECTIONS[2].items.map((i) => i.code), ['EN01', 'EN02', 'EN03', 'EN04']);
    assert.equal(resolveModuleItem('k5').kind, 'engine');
    for(const [p,api] of [['shell','renderUnifiedNav'],['scene/glbLoader','loadStandardGlb'],['core/environment','setGlobalEnv'],['core/ignitionHold','bindHoldStart'],['scene/rigidHose','buildRigidHoseMesh'],['core/engineStand','EngineStandBench'],['engineStand','engineStand'],['scene/engineStandScene','engineStandScene'],['scene/distributorRig','createDistributorRig'],['scene/engineElectrical3dScene','engineElectrical3dScene'],['core/transmissionFlow','evaluateTransmissionFlow'],['scene/transmission3dScene','transmission3dScene'],['scene/carSilhouette','createCarSilhouette']]){
      const mod=await import('../src/'+p+'.js');
      assert.equal(typeof mod[api],'function');
    }
  } finally { hook.deregister(); }
});
test('Offline imports • trainer, service station and engine electrical renderers', async()=>{
  const page=readFileSync(new URL('../index.html',import.meta.url),'utf8');
  const {imports}=JSON.parse(page.match(/<script type="importmap">([\s\S]+?)<\/script>/)[1]);
  const hook=registerHooks({resolve(id,ctx,next){
    return Object.hasOwn(imports,id)?{url:new URL('../'+imports[id],import.meta.url).href,shortCircuit:true}:next(id,ctx);
  }});
  try {
    for(const [p,api] of [['app','AutomotiveBenchApp'],['service','service'],['scene/serviceScene','mountBench'],
      ['engine','engine'],['scene/engineScene','engineScene'],['chassis','chassis'],['scene/chassisScene','chassisScene'],['electrical','electrical'],['scene/electricalScene','electricalScene']]){
      const mod=await import('../src/'+p+'.js');
      assert.equal(typeof mod[api],'function');
    }
  } finally { hook.deregister(); }
});
