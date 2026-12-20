import test from 'node:test';
import assert from 'node:assert/strict';
import { CableManager } from '../src/core/cableEngine.js';
import { getModuleById } from '../src/core/modulesData.js';
import { CircuitSolver } from '../src/core/circuitSolver.js';
import { MultimeterEngine } from '../src/core/multimeterEngine.js';
import { cases, points, Diagnosis } from '../src/core/diagnosis.js';

const mod = getModuleById('ac04');
const contact = id => points.find(p => p.id === id);
function bench(fault, start = true) {
  const manager = new CableManager(mod.pins);
  for (const wire of mod.demoWires) assert.ok(manager.addCable(wire).ok);
  const solver = new CircuitSolver(mod);
  const meter = new MultimeterEngine();
  const run = new Diagnosis(solver, cases.findIndex(c => c.fault === fault));
  if (start) run.setRunning(true);
  return {run, meter, solver, cables: manager.getCables()};
}

for (const {fault} of cases) {
  test('AC04 diagnosis through DC probes, repair and verification: ' + fault, () => {
    const {run, solver, cables, meter} = bench(fault);
    const r = solver.step(cables, 0.1).refrigeration;
    assert.equal(r.blowerSpeed, fault === 'blower' ? 0 : 2);
    assert.equal(r.compressorPumping, fault === 'fan');
    assert.equal(run.repair(), false);
    assert.equal(run.verify(meter, cables), false);
    const point = contact(fault);
    const value = run.measure(point, meter, cables);
    assert.deepEqual([meter.redPin, meter.blackPin], point.pins);
    assert.ok(value > 11 && value < 13);
    if (point.relay) {
      assert.ok(run.coil.energized && run.coil.voltage > 11);
      assert.equal(run.coil.relayClosed, false);
    }
    assert.ok(run.repair());
    assert.equal(run.phase, 'verify');
    assert.equal(run.repair(), false);
    assert.ok(run.verify(meter, cables));
    assert.equal(run.phase, 'done');
    assert.equal(run.score, 100);
    assert.equal(run.readings.get(fault), value);
    assert.ok(run.after < 0.2);
    const after = solver.step(cables, 0.1).refrigeration;
    assert.ok(after.fanRunning && after.compressorPumping);
    assert.equal(after.compressorRpm, 1500);
    assert.equal(after.blowerSpeed, 2);
    assert.equal(run.verify(meter, cables), false);
  });
}

test('AC04 control fault leaves both relay contacts open with no coil supply', () => {
  const {run, meter, cables} = bench('thermostat');
  for (const id of ['clutch','fan']) {
    assert.ok(run.measure(contact(id), meter, cables) > 11);
    assert.ok(!run.coil.energized && run.coil.voltage < 0.2);
    assert.equal(run.repair(), false);
    assert.equal(run.repair(), false);
  }
  run.hintUsed = true;
  assert.equal(run.score, 70);
  assert.equal(run.phase, 'test');
  run.measure(contact('thermostat'), meter, cables);
  assert.ok(run.repair() && run.verify(meter, cables));
  assert.equal(run.score, 70);
});

test('AC04 cannot verify a repaired contact while the drive is off', () => {
  const {run, meter, cables, solver} = bench('fan');
  run.measure(contact('fan'), meter, cables);
  run.repair();
  solver.setSwitchState('MOTOR_DRIVE_AC', 'OFF');
  assert.equal(run.verify(meter, cables), false);
  assert.equal(run.phase, 'verify');
});

test('AC04 faults never carry over to AC03', () => {
  const {solver, cables} = bench('fan');
  solver.step(cables, 0.5);
  solver.setModule(getModuleById('ac03'));
  assert.equal(solver.openContact, null);
  assert.equal(solver.refrigState, null);
  assert.throws(() => solver.setOpenContact(contact('fan').pins), /AC04/);
});

test('reusing a meter between equal solver versions does not retain a stale reading', () => {
  const a = bench('clutch');
  const b = bench('fan');
  assert.ok(a.run.measure(contact('clutch'), a.meter, a.cables) > 11);
  a.meter.clearProbes();
  assert.ok(b.run.measure(contact('clutch'), a.meter, b.cables) < 0.2);
});

test('AC04 starts stationary, needs explicit power and resets on each new case', () => {
  const {run, solver, meter, cables} = bench('fan', false);
  const rpm = () => {
    const r = solver.step(cables, .1).refrigeration;
    return [r.driveMotorRpm, r.compressorRpm];
  };
  assert.deepEqual(rpm(), [0, 0]);
  assert.equal(run.measure(contact('fan'), meter, cables), null);
  run.setRunning(true);
  assert.deepEqual(rpm(), [1500, 1500]);
  run.setRunning(false);
  assert.deepEqual(rpm(), [0, 0]);
  run.setRunning(true);
  new Diagnosis(solver, 0);
  assert.deepEqual(rpm(), [0, 0]);
});
