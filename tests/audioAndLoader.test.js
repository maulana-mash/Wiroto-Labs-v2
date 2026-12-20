import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { AUDIO_MANIFEST, workshopAudio } from '../src/audio/workshopAudio.js';
import { createLoadingController } from '../src/ui/loadingScreen.js';

const ROOT = process.cwd();
const AUDIO_DIR = path.join(ROOT, 'assets', 'audio');

test('Seluruh 25 berkas audio bengkel (.ogg) tersedia dan tidak kosong (> 200 byte)', () => {
  assert.equal(AUDIO_MANIFEST.length, 25, 'Manifest audio harus memuat tepat 25 aset');
  let totalBytes = 0;
  for (const name of AUDIO_MANIFEST) {
    const filePath = path.join(AUDIO_DIR, `${name}.ogg`);
    assert.ok(fs.existsSync(filePath), `Berkas audio hilang: assets/audio/${name}.ogg`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 200, `Berkas audio terlalu kecil (${stat.size} B): ${name}.ogg`);
    totalBytes += stat.size;
  }
  assert.ok(totalBytes < 512 * 1024, `Total ukuran audio terlalu besar: ${totalBytes} B`);
});

test('workshopAudio dan loadingScreen dapat diimpor offline dengan API lengkap', () => {
  assert.equal(typeof workshopAudio.bindGlobalSidebar, 'function');
  assert.equal(typeof workshopAudio.preload, 'function');
  assert.equal(typeof workshopAudio.setEngine, 'function');
  assert.equal(typeof workshopAudio.setTransmission, 'function');
  assert.equal(typeof workshopAudio.setBrake, 'function');
  assert.equal(typeof workshopAudio.setClutchSlip, 'function');
  assert.equal(typeof workshopAudio.setCoolingFan, 'function');
  assert.equal(typeof workshopAudio.setAcTools, 'function');
  assert.equal(typeof workshopAudio.setElectricalLoop, 'function');
  assert.equal(typeof workshopAudio.stopAllLoops, 'function');
  assert.equal(typeof workshopAudio.setSfxEnabled, 'function');
  assert.equal(typeof workshopAudio.setLofiEnabled, 'function');
  assert.equal(typeof createLoadingController, 'function');

  // Aman dipanggil di lingkungan non-DOM (Node.js)
  workshopAudio.preload(['key_click']);
  workshopAudio.stopAllLoops();
});

test('index.html dan loader.css memuat boot loader, stage veil, reduced-motion, tanpa emoji maupun CDN', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'loader.css'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'loadingScreen.js'), 'utf8');
  const audioJs = fs.readFileSync(path.join(ROOT, 'src', 'audio', 'workshopAudio.js'), 'utf8');

  assert.ok(html.includes('./src/styles/loader.css'), 'index.html harus memuat ./src/styles/loader.css');
  assert.ok(html.includes('id="wl-boot-loader"'), 'index.html harus memiliki #wl-boot-loader');
  assert.ok(html.includes('id="wl-stage-veil"'), 'index.html harus memiliki #wl-stage-veil');
  assert.ok(css.includes('prefers-reduced-motion'), 'loader.css harus mendukung prefers-reduced-motion');
  assert.ok(css.includes('pointer-events: none'), 'loader.css harus menonaktifkan pointer-events saat keluar/tersembunyi');

  const emojiRegex = /\p{Extended_Pictographic}/u;
  assert.equal(emojiRegex.test(html), false, 'index.html bebas emoji Unicode');
  assert.equal(emojiRegex.test(css), false, 'loader.css bebas emoji Unicode');
  assert.equal(emojiRegex.test(js), false, 'loadingScreen.js bebas emoji Unicode');
  assert.equal(emojiRegex.test(audioJs), false, 'workshopAudio.js bebas emoji Unicode');
  assert.doesNotMatch(css + js + audioJs, /https?:\/\//i, 'Tidak boleh ada URL eksternal di modul audio/loader');
});

test('soundbank.json memuat 25 aset audio valid (header OggS) dan workshopAudio tidak mengambil .ogg langsung', () => {
  const bankPath = path.join(AUDIO_DIR, 'soundbank.json');
  assert.ok(fs.existsSync(bankPath), 'assets/audio/soundbank.json harus tersedia');
  const bank = JSON.parse(fs.readFileSync(bankPath, 'utf8'));
  for (const name of AUDIO_MANIFEST) {
    assert.equal(typeof bank[name], 'string', `Entri soundbank hilang: ${name}`);
    const bytes = Buffer.from(bank[name], 'base64');
    assert.equal(bytes.subarray(0, 4).toString('ascii'), 'OggS', `Header OggS tidak valid: ${name}`);
  }
  const audioJs = fs.readFileSync(path.join(ROOT, 'src', 'audio', 'workshopAudio.js'), 'utf8');
  assert.match(audioJs, /soundbank\.json/, 'workshopAudio.js harus memuat soundbank.json');
  assert.doesNotMatch(audioJs, /\.ogg['"`]/, 'workshopAudio.js tidak boleh melakukan fetch langsung ke .ogg');
});

test('src/app.js tidak lagi mengikat listener ganda tombol SFX/Lofi global', () => {
  const appJs = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.doesNotMatch(appJs, /btn-toggle-sfx/, 'app.js tidak boleh mengikat ulang #btn-toggle-sfx');
  assert.doesNotMatch(appJs, /btn-toggle-lofi/, 'app.js tidak boleh mengikat ulang #btn-toggle-lofi');
  assert.match(appJs, /wiroto:audio-change/, 'app.js harus mendengarkan wiroto:audio-change');
});
