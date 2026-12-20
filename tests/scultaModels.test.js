import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Vector3 } from '../vendor/three.module.min.js';
import { advanceDrive, assemblies, decodeModel, separateParts } from '../src/scene/scultaModels.js';
import { getModuleById } from '../src/core/modulesData.js';
import { CircuitSolver } from '../src/core/circuitSolver.js';
import { CableManager } from '../src/core/cableEngine.js';

function model(id) {
  const file = new URL('../assets/models/' + id + '.glb', import.meta.url);
  return decodeModel(id, new Uint8Array(readFileSync(file)).buffer);
}

const dimensions = {
  el_starter:[134.098,142,216.5],
  el_alternator:[176.134,135,171],
  el_ignition:[166,193.533,70],
  en_2l: [526.69,373.967,257],
  en_2kd: [526.69,365,257],
  en_k5: [440.5,345,212],
  en_k3ve: [440.5,362.5,197],
  ac_compressor: [144.5, 227.5, 235],
  ac_drier: [102, 167.5, 71.5],
  ac_expansion: [86, 66, 42.2],
  ac_pressure: [34, 72, 30],
  ch_brake: [420, 263.2, 89],
  ch_clutch: [274.392, 274.392, 138],
  ch_gearbox: [531.576, 351.4, 135],
};

for (const [id, expected] of Object.entries(dimensions)) {
  test(id + ' GLB matches scene axes and separates without overlapping assemblies', () => {
    const asset = model(id);
    const original = new Box3().setFromObject(asset);
    original.getSize(new Vector3()).toArray().forEach((v, i) =>
      assert.ok(Math.abs(v - expected[i]) < 0.01));
    let triangles=0;
    asset.traverse(mesh => {
      if (!mesh.isMesh) return;
      assert.ok(mesh.material.isMeshStandardMaterial);
      const { attributes: {position, normal}, index } = mesh.geometry;
      triangles+=index.count/3;
      assert.equal(position.count, normal.count);
      assert.ok(position.array.every(Number.isFinite));
      assert.ok(normal.array.every(Number.isFinite));
      assert.ok(index.count > 0 && index.count % 3 === 0);
      assert.ok(index.array.every(v => v < position.count));
    });
    if(/^(ch|en|el)_/.test(id)){
      const groups=id.startsWith('el_')?(id==='el_starter'?3:2):id.startsWith('en_2')?7:id.startsWith('en_')?5:4;
      assert.equal(asset.children.length,groups);
      assert.ok(triangles<=35000);
      assert.ok(readFileSync(new URL('../assets/models/'+id+'.glb',import.meta.url)).length<=1536*1024);
    }
    separateParts(asset, 1);
    const axis = assemblies[id].axis;
    const boxes = asset.children.map(group => new Box3().setFromObject(group));
    boxes.sort((a, b) => a.min[axis] - b.min[axis]);
    for (let i = 1; i < boxes.length; ++i) {
      assert.ok(boxes[i - 1].max[axis] < boxes[i].min[axis]);
    }
    separateParts(asset, 0);
    assert.ok(new Box3().setFromObject(asset).equals(original));
  });
}

test('AC03 free pulley, coupled drive, pressure trip and motor stop use separate rotations', () => {
  const mod = getModuleById('ac03');
  const cables = new CableManager(mod.pins);
  mod.demoWires.forEach(wire => assert.ok(cables.addCable(wire).ok));
  const solver = new CircuitSolver(mod);
  const assembly = model('ac_compressor');
  const wheel = assembly.getObjectByName('wheel');
  const plate = assembly.getObjectByName('plate');
  const tick = () => {
    const { refrigeration: r } = solver.step(cables.getCables(), 0.05);
    const oldWheel = wheel.rotation.z, oldPlate = plate.rotation.z;
    advanceDrive(wheel, plate, r.driveMotorRpm, r.clutchEngaged, 0.05);
    return [wheel.rotation.z - oldWheel, plate.rotation.z - oldPlate];
  };
  assert.deepEqual(tick(), [0, 0]);
  solver.setSwitchState('MOTOR_DRIVE_AC', 'MED_1500');
  const [free, idle] = tick();
  assert.ok(free < 0);
  assert.equal(idle, 0);
  assert.equal(plate.position.z, 0);
  for (const [key, value] of Object.entries({
    IGN_SW: 'IG', SW_AC_PUSH: 'ON', THERMOSTAT_AC: 'ON',
    SW_BLOWER: 'SPEED_2', PRESSURE_SWITCH: 'CLOSED',
  })) solver.setSwitchState(key, value);
  const [belt, shaft] = tick();
  assert.ok(shaft < 0 && Math.abs(belt - shaft) < 1e-9);
  assert.equal(plate.position.z, -4);
  solver.setSwitchState('PRESSURE_SWITCH', 'OPEN');
  const [running, disconnected] = tick();
  assert.ok(running < 0);
  assert.equal(disconnected, 0);
  assert.equal(plate.position.z, 0);
  solver.setSwitchState('MOTOR_DRIVE_AC', 'OFF');
  assert.deepEqual(tick(), [0, 0]);
});

test('A non-GLB server response is rejected', () => {
  assert.throws(() => decodeModel('ac_drier', new ArrayBuffer(32)), /GLB/);
});

test('CH01 kedua pin dan selubung pemandu berada di luar lintasan cakram', () => {
  const brake=model('ch_brake');
  brake.updateMatrixWorld(true);
  const radius=new Box3().setFromObject(brake.getObjectByName('rotor_disc')).max.x;
  const pos=new Vector3();
  for (const name of ['caliper_pins','caliper_boots']) {
    const mesh=brake.getObjectByName(name);
    const vertices=mesh.geometry.attributes.position;
    const sides=new Set();
    let closest=Infinity;
    for(let i=0;i<vertices.count;i++) {
      pos.fromBufferAttribute(vertices,i).applyMatrix4(mesh.matrixWorld);
      closest=Math.min(closest,Math.hypot(pos.x,pos.y));
      sides.add(Math.sign(pos.y));
    }
    assert.deepEqual(sides,new Set([-1,1]));
    assert.ok(closest > radius+0.5, name+' clearance '+(closest-radius)+' mm');
  }
});
