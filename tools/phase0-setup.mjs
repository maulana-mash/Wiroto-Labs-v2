// tools/phase0-setup.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const DOWNLOADS = 'C:\\Users\\Mash_Maulana\\Downloads';
const ARCHIVE_DIR = path.join(ROOT, '_archive', 'engine-legacy-v2');

const LEGACY_FILES = [
  'assets/models/en_k5.glb',
  'assets/models/en_k3ve.glb',
  'assets/models/en_2l.glb',
  'assets/models/en_2kd.glb',
  'models/en_k5.sculta',
  'models/en_k3ve.sculta',
  'models/en_2l.sculta',
  'models/en_2kd.sculta',
  'src/core/engine.js',
  'src/core/diesel.js',
  'src/engine.js',
  'src/dieselPanel.js',
  'src/scene/engineScene.js',
];

const GLB_SOURCES = [
  { src: path.join(DOWNLOADS, 'Trainer-AC.glb'), dest: path.join(ROOT, 'assets/models/trainer_ac.glb') },
  { src: path.join(DOWNLOADS, 'Trainer-Bensin.glb'), dest: path.join(ROOT, 'assets/models/trainer_bensin.glb') },
];

function copySafe(src, dest) {
  if (!fs.existsSync(src)) return false;
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  return true;
}

function inspectGlbHeader(filePath) {
  const buf = fs.readFileSync(filePath);
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('Bukan GLB valid: ' + filePath);
  const jsonLen = dv.getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(new Uint8Array(buf.buffer, buf.byteOffset + 20, jsonLen)));
  const sceneIdx = doc.scene ?? 0;
  const rootNodes = doc.scenes?.[sceneIdx]?.nodes || [];
  const groups = rootNodes.map((idx) => {
    const n = doc.nodes[idx];
    return {
      index: idx,
      name: n.name || `node_${idx}`,
      childrenCount: n.children?.length || 0,
      hasMesh: n.mesh !== undefined,
      translation: n.translation || [0, 0, 0],
    };
  });
  return {
    bytes: buf.byteLength,
    kb: Number((buf.byteLength / 1024).toFixed(1)),
    extensionsUsed: doc.extensionsUsed || [],
    extensionsRequired: doc.extensionsRequired || [],
    nodeCount: doc.nodes?.length || 0,
    meshCount: doc.meshes?.length || 0,
    materialCount: doc.materials?.length || 0,
    topGroups: groups,
    allNamedNodes: (doc.nodes || []).map((n, i) => `${i}:${n.name || '(unnamed)'}`),
  };
}

const backedUp = [];
for (const rel of LEGACY_FILES) {
  if (copySafe(path.join(ROOT, rel), path.join(ARCHIVE_DIR, rel))) backedUp.push(rel);
}

const logContent = [
  '# Arsip Model & Logika Mesin Lama (Wiroto Web V2)',
  '',
  `- Tanggal arsip: ${new Date().toISOString()}`,
  '- Alasan: Peleburan sementara Lab Mesin menjadi 1 trainer utama (`EN01 Trainer Mesin Bensin` berbasis `trainer_bensin.glb` + mode X-Ray piston & katup).',
  '- Status: Seluruh berkas asli disalin utuh agar sewaktu-waktu modul `en_k5`, `en_k3ve`, `en_2l`, dan `en_2kd` dapat diaktifkan/disempurnakan kembali.',
  '',
  '## Daftar Berkas Tersimpan',
  ...backedUp.map((f) => `- \`${f}\``),
  '',
].join('\n');

fs.mkdirSync(ARCHIVE_DIR, { recursive: true });
fs.writeFileSync(path.join(ARCHIVE_DIR, 'ARCHIVE_LOG.md'), logContent, 'utf8');

const report = {};
for (const item of GLB_SOURCES) {
  if (!copySafe(item.src, item.dest)) {
    throw new Error(`File sumber tidak ditemukan: ${item.src}`);
  }
  report[path.basename(item.dest)] = inspectGlbHeader(item.dest);
}

fs.writeFileSync(
  path.join(ARCHIVE_DIR, 'glb_inspection.json'),
  JSON.stringify(report, null, 2),
  'utf8',
);

console.log('Backup selesai:', backedUp.length, 'berkas -> _archive/engine-legacy-v2/');
for (const [k, info] of Object.entries(report)) {
  console.log(`\n=== ${k} (${info.kb} KB) ===`);
  console.log('Extensions:', info.extensionsUsed.join(', ') || 'none');
  console.log('Nodes:', info.nodeCount, '| Meshes:', info.meshCount, '| Materials:', info.materialCount);
  console.log('Top groups:', info.topGroups.map((g) => g.name).join(', '));
}
