import test from 'node:test';
import assert from 'node:assert/strict';
import {jobs, ServiceBench} from '../src/core/acService.js';

function wired(id){
  const b=new ServiceBench(id);
  b.connect('blue','lp'); b.connect('red','hp'); b.power('engine');b.power('ac');b.start('read');
  return b;
}
function equipment(b,tool){
  assert.ok(b.connect('yellow',tool));
  b.toggle('lp');
  if(tool!=='charge') b.toggle('hp');
}
function run(b,op){
  if(op==='check'){b.power('engine');b.power('ac');}
  if(['recover','pump','charge'].includes(op)) equipment(b,op);
  assert.ok(b.start(op),b.message);
  for(let i=0;i<60 && b.busy;i++){
    b.tick(.1);
    assert.equal(b.mass+b.recovered+b.supply,b.job.mass+2000);
  }
  assert.equal(b.busy,null);
  for(const side of ['lp','hp']) if(b.valves[side]) b.toggle(side);
}
for(const job of jobs){
  test('Servis AC • '+job.id+' • evidence, closed mass balance and final readings',()=>{
    const b=wired(job.id);
    for(let i=0;i<13 && !b.complete;i++) run(b,b.next);
    assert.ok(b.complete,b.message);
    assert.equal(b.points,100);
    assert.equal(b.before.mass,job.mass);
    assert.equal(b.recovered,job.mass);
    assert.equal(b.after.mass,500);
    assert.equal(b.after.rpm,1500);
    assert.ok(b.progress.every(Boolean));
    assert.equal(Boolean(b.failedHold),job.id==='leak');
    assert.equal(b.start('recover'),false);
  });
}
test('Servis AC • crossed hoses and invalid valve paths block flow',()=>{
  const b=new ServiceBench();
  assert.equal(b.connect('blue','hp'),false);
  b.connect('red','lp');
  assert.equal(b.start('read'),false);
  b.connect('blue','lp');b.connect('red','hp');b.power('engine');b.power('ac');b.start('read');
  b.connect('yellow','pump');
  assert.equal(b.start('recover'),false);
  b.toggle('lp');b.toggle('hp');
  assert.equal(b.connect('yellow','charge'),false);
  assert.equal(b.start('pump'),false);
  assert.equal(b.mass,500);
  assert.equal(b.supply,2000);
});
test('Servis AC • stopping a transfer and correcting a partial dose',()=>{
  const b=wired('normal'); equipment(b,'recover');
  b.start('recover');b.tick(2);b.stop();
  assert.equal(b.mass,250);
  assert.equal(b.recovered,250);
  b.toggle('lp'); b.toggle('hp');
  run(b,'recover');run(b,'pump');run(b,'hold');
  b.dose=250;run(b,'charge');run(b,'check');
  assert.equal(b.complete,false);
  run(b,'charge');run(b,'check');
  assert.equal(b.complete,true);
});
test('Servis AC • a failed hold test prevents charging and requires a new vacuum',()=>{
  const b=wired('leak');run(b,'recover');run(b,'pump');run(b,'hold');
  assert.ok(b.holdTrace.at(-1)>30);
  assert.match(b.message,/0,40 → 38,40 mbar/);
  equipment(b,'charge');assert.equal(b.start('charge'),false);
  b.toggle('lp');run(b,'scan');run(b,'fix');
  assert.deepEqual(b.holdTrace,[]);
  assert.equal(b.start('hold'),false);
  assert.equal(b.next,'pump');
});

test('Compressor • startup, free pulley, coupled shaft and shutdown',()=>{
  for(const job of jobs){
    const b=new ServiceBench(job.id);
    const speeds=()=>[b.snapshot().driveRpm,b.snapshot().rpm];
    assert.deepEqual(speeds(),[0,0]);
    assert.equal(b.power('ac'),false);
    assert.equal(b.start('read'),false);
    b.power('engine');assert.deepEqual(speeds(),[1500,0]);
    b.power('ac');assert.deepEqual(speeds(),[1500,job.id==='clutch'?0:1500]);
    b.power('ac');assert.deepEqual(speeds(),[1500,0]);
    b.power('ac');b.power('engine');
    assert.deepEqual(speeds(),[0,0]);assert.equal(b.acOn,false);
  }
});

test('Servis AC • HP liquid charge (engine off + inverted tank) reaches 500 g', () => {
  const b = wired('normal');
  run(b, 'recover');
  run(b, 'pump');
  run(b, 'hold');
  assert.ok(b.connect('yellow', 'charge'));
  assert.ok(b.toggle('hp'));
  // Upright tank must block HP liquid charge
  assert.equal(b.start('charge'), false);
  b.toggleCylinder();
  assert.equal(b.cylinderInverted, true);
  // Start fresh points check via clean bench
  const c = wired('normal');
  run(c, 'recover');
  run(c, 'pump');
  run(c, 'hold');
  assert.ok(c.connect('yellow', 'charge'));
  c.toggleCylinder();
  assert.ok(c.toggle('hp'));
  assert.ok(c.start('charge'), c.message);
  for (let i = 0; i < 60 && c.busy; i++) c.tick(0.1);
  assert.equal(c.mass, 500);
  assert.equal(c.points, 100);
});

test('Servis AC • LP gas charge (engine running + A/C ON + upright tank) succeeds', () => {
  const b = wired('normal');
  run(b, 'recover');
  run(b, 'pump');
  run(b, 'hold');
  assert.ok(b.connect('yellow', 'charge'));
  assert.equal(b.cylinderInverted, false);
  assert.ok(b.setEngineRunning(true));
  assert.ok(b.power('ac'));
  assert.ok(b.toggle('lp'));
  assert.ok(b.start('charge'), b.message);
  for (let i = 0; i < 60 && b.busy; i++) b.tick(0.1);
  assert.equal(b.mass, 500);
  assert.equal(b.points, 100);
});

test('Servis AC • K3 backflow blocks starting engine with HP open or opening HP while running (-5 penalty)', () => {
  const a = wired('normal');
  assert.ok(a.connect('yellow', 'charge'));
  assert.ok(a.toggle('hp'));
  assert.equal(a.setEngineRunning(true), false);
  assert.equal(a.running, false);
  assert.equal(a.points, 95);

  const b = wired('normal');
  assert.ok(b.connect('yellow', 'charge'));
  assert.ok(b.setEngineRunning(true));
  assert.equal(b.toggle('hp'), false);
  assert.equal(b.valves.hp, false);
  assert.equal(b.points, 95);
});

test('Servis AC • K3 liquid slugging blocks LP charge while engine running with inverted tank (-5 penalty)', () => {
  const b = wired('normal');
  run(b, 'recover');
  run(b, 'pump');
  run(b, 'hold');
  assert.ok(b.connect('yellow', 'charge'));
  b.toggleCylinder();
  assert.ok(b.setEngineRunning(true));
  // Opening LP with inverted tank while running is blocked, or starting charge with inverted tank while running is blocked
  const c = wired('normal');
  run(c, 'recover');
  run(c, 'pump');
  run(c, 'hold');
  assert.ok(c.connect('yellow', 'charge'));
  assert.ok(c.toggle('lp'));
  assert.ok(c.setEngineRunning(true));
  c.toggleCylinder();
  assert.equal(c.start('charge'), false);
  assert.match(c.message, /Liquid slugging/i);
  assert.equal(c.points, 95);
  assert.equal(b.toggle('lp'), false);
  assert.equal(b.running, true);
});
