import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from '../vendor/three.module.min.js';
import { assemblies, decodeModel } from '../src/scene/scultaModels.js';

process.chdir(fileURLToPath(new URL('../', import.meta.url)));

const requested = process.argv.slice(2);
const targets = requested.length ? requested : Object.keys(assemblies);
for (const id of targets) {
  if (!Object.hasOwn(assemblies, id)) {
    console.error('Model tidak terdaftar di assemblies:', id);
    process.exit(1);
  }
}

for (const id of targets) {
  const out = 'assets/models/' + id + '.glb';
  execFileSync('sculta', ['eval', '--scene', '--strict', '--smooth', '35', '-u', 'mm',
    '-o', out, 'models/' + id + '.sculta'], { stdio: 'inherit' });
  const bytes = readFileSync(out);
  const model = decodeModel(id, new Uint8Array(bytes).buffer);
  let count = 0;
  model.traverse(mesh => { if (mesh.isMesh) count += mesh.geometry.index.count / 3; });
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const dims = size.toArray().map(v => v.toFixed(1)).join('×');
  const kb = (bytes.byteLength / 1024).toFixed(1);
  console.log(`${id}: ${model.children.length} grup, ${count} segitiga, ${kb} KB, ${dims} mm`);
  if (count > 35000 || bytes.byteLength > 1536 * 1024) {
    console.warn(`PERINGATAN anggaran aset ${id}: ${count} segitiga, ${kb} KB`);
  }
}
