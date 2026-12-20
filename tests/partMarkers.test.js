import test from 'node:test';
import assert from 'node:assert/strict';
import { InstancedMesh, Matrix4, Mesh, PlaneGeometry, RingGeometry, OrthographicCamera } from '../vendor/three.module.min.js';
import { pack, surfaceMap } from '../src/scene/partMarkers.js';

const camera = new OrthographicCamera(-2, 2, 2, -2, 0.1, 20);
camera.position.set(0,0,5);
camera.updateMatrixWorld();

test('Pointers distinguish the pulley from the surface seen through its bore', () => {
  const ring = new Mesh(new RingGeometry(0.5, 1.5, 32));
  const plate = new Mesh(new PlaneGeometry(2.5, 2.5));
  ring.position.z = 1;
  ring.updateMatrixWorld();
  const map = surfaceMap([ring,plate], camera, 120,120);
  assert.equal(map[60*120+60], 2);
  assert.equal(map[60*120+90], 1);
  assert.equal(map[0], 0);
  plate.visible = false;
  assert.equal(surfaceMap([ring,plate],camera,120,120)[60*120+60], 0);
});

test('Occluded parts cannot receive an anchor, regardless of traversal order', () => {
  const cover = new Mesh(new PlaneGeometry(3,3));
  const hidden = new Mesh(new PlaneGeometry(1,1));
  cover.position.z = 0.8;
  cover.updateMatrixWorld();
  assert.ok(!surfaceMap([cover,hidden],camera,96,96).includes(2));
  assert.ok(!surfaceMap([hidden,cover],camera,96,96).includes(1));
  cover.position.x = 2;
  cover.updateMatrixWorld();
  assert.ok(surfaceMap([cover,hidden],camera,96,96).includes(2));
});

test('Label rails preserve order and spacing even near the viewport edges', () => {
  for (const mid of [0, 175, 350]) {
    const items = [100, 75, 113].map(size => ({mid, size}));
    pack(items, 10, 340, 6);
    assert.ok(items[0].start >= 10);
    assert.ok(items[2].start + items[2].size <= 340);
    for (let i = 1; i < items.length; i++) {
      assert.ok(items[i].start >= items[i-1].start + items[i-1].size + 6);
    }
  }
});

test('Each visible instance provides a marker surface at its actual offset', () => {
  const teeth = new InstancedMesh(new PlaneGeometry(.5,.5), undefined, 2);
  teeth.setMatrixAt(0, new Matrix4().makeTranslation(-1,0,0));
  teeth.setMatrixAt(1, new Matrix4().makeTranslation(1,0,0));
  teeth.updateMatrixWorld();
  const map = surfaceMap([teeth], camera, 120, 120);
  assert.deepEqual([30,60,90].map(x => map[60*120+x]), [1,0,1]);
});
