import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { EngineStandBench, evaluatePointGap } from '../src/core/engineStand.js';
import { ElectricalTrainer } from '../src/core/engineElectrical.js';

test('EngineStand • evaluatePointGap handles closed, optimal, marginal, and wide gaps', () => {
  assert.equal(evaluatePointGap(0.05).status, 'closed');
  assert.equal(evaluatePointGap(0.05).sparkFactor, 0);
  assert.equal(evaluatePointGap(0.05).dwellDeg, 90);
  assert.equal(evaluatePointGap(0.45).status, 'optimal');
  assert.equal(evaluatePointGap(0.45).sparkFactor, 1);
  assert.equal(evaluatePointGap(0.85).status, 'wide');
  assert.equal(evaluatePointGap(0.85).dwellDeg, 24);
});

test('EngineStand • point gap, condenser arcing, plug wires misfire, and dynamic charging voltage', () => {
  const b = new EngineStandBench();
  b.setKeyPosition('ON');
  b.completeCrank();
  assert.equal(b.sample().batteryVolt, 14.2);

  // Rises gently to 14.5 V at 4500 RPM
  b.setThrottleRpm(4500);
  assert.equal(b.sample().batteryVolt, 14.5);

  // Disconnect plug wire 1 -> cyl 0 cannot combust, others still connected
  b.togglePlugWire(0);
  b.crankDeg = 20;
  const sMisfire = b.sample();
  assert.equal(sMisfire.cylinders[0].plugConnected, false);
  assert.equal(sMisfire.cylinders[0].combusting, false);
  assert.equal(sMisfire.cylinders[1].plugConnected, true);

  // Condenser disconnected triggers pointArcing during open phase
  b.toggleCondenser();
  b.crankDeg = 2; // camMod90 = 1 -> inside open angle
  assert.equal(b.sample().pointArcing, true);

  // Tight point gap (< 0.15 mm) stalls running engine and blocks restart
  b.setPointGap(0.05);
  assert.equal(b.running, false);
  assert.equal(b.completeCrank(), false);
  assert.ok(b.sample().cylinders.every((c) => !c.combusting));

  // Restore gap & unplug 3 wires -> fails to run
  b.setPointGap(0.45);
  b.togglePlugWire(1);
  b.togglePlugWire(2);
  assert.equal(b.completeCrank(), false);
});

test('ElectricalTrainer • charging RPM curve, ignition point gap, condenser, and plug wires', () => {
  const ch = new ElectricalTrainer('charging');
  ch.demo();
  ch.setRpm(750);
  const low = ch.solve();
  ch.setRpm(1500);
  const mid = ch.solve();
  ch.setRpm(4000);
  const high = ch.solve();
  assert.ok(low.battery < mid.battery && mid.battery < high.battery, 'Voltage must rise monotonically with RPM');
  assert.ok(low.signal < mid.signal && mid.signal < high.signal, 'Current must rise monotonically with RPM');

  const ig = new ElectricalTrainer('ignition');
  ig.demo();
  const base = ig.solve();
  assert.equal(base.active, true);
  assert.ok(base.signal > 30 && base.signal < 40);
  assert.deepEqual(base.cylinderBurn, [true, true, true, true]);

  ig.togglePlugWire(0);
  assert.deepEqual(ig.solve().cylinderBurn, [false, true, true, true]);

  ig.toggleCondenser();
  ig.crankDeg = 2;
  const noCond = ig.solve();
  assert.ok(noCond.signal < base.signal);
  assert.equal(noCond.pointArcing, true);

  ig.setPointGap(0.05);
  const closed = ig.solve();
  assert.equal(closed.active, false);
  assert.equal(closed.signal, 0);
  assert.deepEqual(closed.cylinderBurn, [false, false, false, false]);

  const st = new ElectricalTrainer('starter');
  st.demo();
  st.tick(0.2);
  assert.ok(st.crankDeg > 0);
});

test('Offline imports & lifecycle • distributorRig and engineElectrical3dScene', async () => {
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const { imports } = JSON.parse(page.match(/<script type="importmap">([\s\S]+?)<\/script>/)[1]);
  const hook = registerHooks({
    resolve(id, ctx, next) {
      return Object.hasOwn(imports, id)
        ? { url: new URL(`../${imports[id]}`, import.meta.url).href, shortCircuit: true }
        : next(id, ctx);
    },
  });
  try {
    const { createDistributorRig } = await import('../src/scene/distributorRig.js');
    const { engineElectrical3dScene } = await import('../src/scene/engineElectrical3dScene.js');
    assert.equal(typeof createDistributorRig, 'function');
    assert.equal(typeof engineElectrical3dScene, 'function');

    const rig = createDistributorRig({ includeCoilAndPlugs: true });
    assert.ok(rig.getPickTargets().length >= 5, 'Should include distributor cap + 4 plug wires');
    rig.setCapMode('transparent');
    assert.equal(rig.getCapMode(), 'transparent');
    rig.setCapMode('open');
    rig.update({ crankDeg: 90, pointGapMm: 0.45, pointsOpen: true, pointArcing: true, condenserConnected: false, plugWires: [true, false, true, true], cylinderBurn: [true, false, true, true] }, 0.1);
    assert.ok(rig.capGroup.position.y > 0, 'Open cap should lift upward');
    rig.dispose();
  } finally {
    hook.deregister();
  }
});
