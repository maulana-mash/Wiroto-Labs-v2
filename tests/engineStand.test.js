import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EngineStandBench } from '../src/core/engineStand.js';

test('EngineStand • ignition key OFF -> ACC -> ON -> START (abort vs complete)', () => {
  const b = new EngineStandBench();
  assert.equal(b.keyPos, 'OFF');
  assert.equal(b.running, false);

  assert.ok(b.setKeyPosition('ACC'));
  assert.equal(b.keyPos, 'ACC');
  assert.equal(b.running, false);

  assert.ok(b.setKeyPosition('ON'));
  assert.equal(b.keyPos, 'ON');
  assert.equal(b.sample().lamps.battery, true);
  assert.equal(b.sample().lamps.oil, true);

  assert.ok(b.beginCrank());
  assert.equal(b.keyPos, 'START');
  assert.equal(b.cranking, true);
  assert.equal(b.rpm, 240);

  // Release too early
  assert.ok(b.abortCrank('ON'));
  assert.equal(b.keyPos, 'ON');
  assert.equal(b.cranking, false);
  assert.equal(b.running, false);
  assert.equal(b.rpm, 0);

  // Full hold
  assert.ok(b.beginCrank());
  assert.ok(b.completeCrank());
  assert.equal(b.keyPos, 'ON');
  assert.equal(b.running, true);
  assert.equal(b.rpm, 900);
  assert.equal(b.sample().fanRunning, true);
  assert.equal(b.sample().batteryVolt, 14.2);
});

test('EngineStand • 4-stroke 720 deg cycle, valve lift and manual turning at OFF', () => {
  const b = new EngineStandBench();
  assert.equal(b.crankDeg, 0);
  assert.ok(b.turnManual(90));
  assert.equal(b.crankDeg, 90);
  assert.ok(b.turnManual(15));
  assert.equal(b.crankDeg, 105);

  // Intake peak at a = 450, Exhaust peak at a = 270 for cyl 1 (fire = 0)
  b.crankDeg = 270;
  let s = b.sample();
  assert.ok(s.cylinders[0].exhaust > 7);
  assert.equal(s.cylinders[0].intake, 0);
  assert.equal(s.cylinders[0].phase, 'Buang');

  b.crankDeg = 450;
  s = b.sample();
  assert.ok(s.cylinders[0].intake > 7);
  assert.equal(s.cylinders[0].exhaust, 0);
  assert.equal(s.cylinders[0].phase, 'Hisap');

  // Cannot manually turn while running
  b.setKeyPosition('ON');
  b.completeCrank();
  assert.equal(b.turnManual(90), false);
});

test('EngineStand • ignition fault fails to start until repaired', () => {
  const b = new EngineStandBench();
  b.reset('ignition');
  b.setKeyPosition('ON');
  b.beginCrank();
  assert.equal(b.completeCrank(), false);
  assert.equal(b.running, false);
  assert.equal(b.inspectedFault, true);
  assert.ok(b.verify());
  assert.ok(b.repair());
  b.setKeyPosition('ON');
  b.beginCrank();
  assert.equal(b.completeCrank(), true);
  assert.equal(b.running, true);
  assert.ok(b.verify());
  assert.equal(b.complete, true);
});

test('EngineStand • cooling fault stops fan, overheats >103C, blocks repair while running, recovers after repair', () => {
  const b = new EngineStandBench();
  b.reset('cooling');
  b.setKeyPosition('ON');
  b.beginCrank();
  assert.equal(b.completeCrank(), true);
  assert.equal(b.sample().fanRunning, false);

  for (let i = 0; i < 60; i++) b.tick(0.2);
  const hot = b.sample();
  assert.ok(hot.coolantTemp >= 103, `Expected overheat, got ${hot.coolantTemp}`);
  assert.equal(hot.lamps.overheat, true);

  // Repair blocked while running
  assert.equal(b.repair(), false);
  b.setKeyPosition('OFF');
  assert.ok(b.repair());
  b.setKeyPosition('ON');
  b.completeCrank();
  assert.equal(b.sample().fanRunning, true);
});

test('EN01 empat roda menapak dan pusat kipas serta puli segaris dengan pivot X', () => {
  const file = readFileSync(new URL('../assets/models/trainer_bensin.glb',import.meta.url));
  const gltf = JSON.parse(file.subarray(20,20+file.readUInt32LE(12)).toString());
  const find = name => gltf.nodes.find(n=>n.name===name);
  const extent = (node,axis) => {
    const accessors=gltf.meshes[node.mesh].primitives.map(p=>gltf.accessors[p.attributes.POSITION]);
    return [Math.min(...accessors.map(a=>a.min[axis])),Math.max(...accessors.map(a=>a.max[axis]))];
  };
  const wheels = find('roda_utama').children;
  assert.equal(wheels.length,4);
  for(const index of wheels) {
    const n = gltf.nodes[index];
    assert.ok(Math.abs(n.translation[1]+extent(n,1)[0])<1e-5,n.name);
  }
  for(const name of ['kipas_utama','penggerak_sumbu_engkol','penggerak_sumbu_alternator','penggerak_sumbu_pompa']){
    for(const axis of [1,2]){
      const [min,max]=extent(find(name),axis);
      assert.ok(Math.abs((min+max)/2)<1e-4,name+' center '+axis);
    }
  }
});
