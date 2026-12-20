import test from 'node:test';
import assert from 'node:assert/strict';
import { outputRotation, GEAR_SPECS, evaluateTransmissionFlow } from '../src/core/transmissionFlow.js';

test('TransmissionFlow • validates all 6 gears (1, 2, 3, 4, 5, R) including variants', () => {
  const validCases = [
    ['1', ['input_shaft', 'main_drive_gear', 'counter_gear', 'gear_1', 'clutch_hub_sleeve', 'output_shaft']],
    ['2', ['input_shaft', 'main_drive_gear', 'counter_gear', 'gear_2', 'clutch_hub_sleeve', 'output_shaft']],
    ['3', ['input_shaft', 'main_drive_gear', 'counter_gear', 'gear_3', 'clutch_hub_sleeve', 'output_shaft']],
    ['4', ['input_shaft', 'main_drive_gear', 'clutch_hub_sleeve', 'output_shaft']],
    ['5', ['input_shaft', 'main_drive_gear', 'counter_gear', 'gear_5', 'clutch_hub_sleeve', 'output_shaft']],
    ['5', ['input_shaft', 'main_drive_gear', 'counter_gear', 'clutch_hub_sleeve', 'gear_5', 'output_shaft']],
    ['R', ['input_shaft', 'main_drive_gear', 'counter_gear', 'reverse_idler', 'reverse_gear', 'output_shaft']],
    ['R', ['input_shaft', 'main_drive_gear', 'counter_gear', 'reverse_idler', 'reverse_gear', 'clutch_hub_sleeve', 'output_shaft']],
    ['R', ['input_shaft', 'main_drive_gear', 'counter_gear', 'reverse_idler', 'clutch_hub_sleeve', 'output_shaft']],
  ];

  for (const [gear, seq] of validCases) {
    const res = evaluateTransmissionFlow(gear, seq);
    assert.equal(res.ok, true, `Expected valid for gear ${gear}: ${res.feedback}`);
    assert.equal(res.matched, res.total);
    assert.deepEqual(res.diagnostics, []);
  }
});

test('TransmissionFlow • produces accurate diagnostics for common mistakes', () => {
  // Missing clutch_hub_sleeve in gear 1
  const missingSleeve = evaluateTransmissionFlow('1', ['input_shaft', 'main_drive_gear', 'counter_gear', 'gear_1', 'output_shaft']);
  assert.equal(missingSleeve.ok, false);
  assert.ok(missingSleeve.diagnostics.some((d) => /Clutch Hub Sleeve/i.test(d)));

  // Using counter_gear in direct drive gear 4
  const wrongCounter = evaluateTransmissionFlow('4', ['input_shaft', 'main_drive_gear', 'counter_gear', 'clutch_hub_sleeve', 'output_shaft']);
  assert.equal(wrongCounter.ok, false);
  assert.ok(wrongCounter.diagnostics.some((d) => /counter gear/i.test(d)));

  // Missing reverse_idler in R
  const missingIdler = evaluateTransmissionFlow('R', ['input_shaft', 'main_drive_gear', 'counter_gear', 'reverse_gear', 'output_shaft']);
  assert.equal(missingIdler.ok, false);
  assert.ok(missingIdler.diagnostics.some((d) => /Reverse Idler/i.test(d)));

  // Wrong start shaft
  const wrongStart = evaluateTransmissionFlow('2', ['counter_gear', 'gear_2', 'clutch_hub_sleeve', 'output_shaft']);
  assert.equal(wrongStart.ok, false);
  assert.ok(wrongStart.diagnostics.some((d) => /Input Shaft/i.test(d)));
});

test('TransmissionFlow • GEAR_SPECS output RPM consistency at 1500 RPM', () => {
  const inputRpm = 1500;
  const calc = (g) => Math.round(inputRpm / GEAR_SPECS[g].ratio);
  assert.equal(calc('1'), 419);
  assert.equal(calc('4'), 1500);
  assert.equal(calc('5'), 1829);
  assert.equal(calc('R'), 435);
});

test('CH03 roda trainer mengikuti poros keluaran, termasuk netral dan mundur', () => {
  const expected = {1:419, 2:743, 3:1087, 4:1500, 5:1829, R:-435, N:0};
  for (const [gear, rpm] of Object.entries(expected)) {
    assert.equal(outputRotation(gear, 0), 0);
    assert.equal(Math.round(outputRotation(gear, 1500)), rpm);
    const delta = outputRotation(gear, Math.PI / 3);
    assert.equal(Math.sign(delta), Math.sign(rpm));
    assert.ok(Math.abs(delta * 3 / Math.PI * 1500 - rpm) < .51);
  }
});
