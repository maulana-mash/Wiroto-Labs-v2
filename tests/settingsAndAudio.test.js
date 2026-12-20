import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { workshopAudio, LOFI_PRESETS } from '../src/audio/workshopAudio.js';
import { SoundEngine } from '../src/audio/soundEngine.js';
import { listCustomTracks, MAX_CUSTOM_AUDIO_BYTES } from '../src/audio/customAudioStore.js';
import { APP_META, GENERAL_GUIDES, MODULE_INSTRUCTIONS, getModuleInstruction } from '../src/core/instructionsData.js';

const ROOT = process.cwd();

test('workshopAudio menyediakan 5 preset Lofi, pengatur volume SFX/Lofi, dan aman di Node.js', () => {
  assert.equal(LOFI_PRESETS.length, 5);
  assert.equal(typeof workshopAudio.setSfxVolume, 'function');
  assert.equal(typeof workshopAudio.setLofiVolume, 'function');
  assert.equal(typeof workshopAudio.setLofiTrack, 'function');
  assert.equal(typeof workshopAudio.getSettings, 'function');
  assert.equal(typeof workshopAudio.playTestTone, 'function');

  workshopAudio.setSfxVolume(1.5);
  assert.equal(workshopAudio.getSettings().sfxVolume, 1);
  workshopAudio.setSfxVolume(-0.2);
  assert.equal(workshopAudio.getSettings().sfxVolume, 0);
  workshopAudio.setSfxVolume(0.85);

  workshopAudio.setLofiVolume(0.75);
  assert.equal(workshopAudio.getSettings().lofiVolume, 0.75);

  workshopAudio.setLofiTrack('workshop_rain');
  assert.equal(workshopAudio.getSettings().lofiTrack, 'workshop_rain');
  workshopAudio.setLofiTrack('custom:usr_test_1');
  assert.equal(workshopAudio.getSettings().lofiTrack, 'custom:usr_test_1');
  workshopAudio.setLofiTrack('invalid_preset');
  assert.equal(workshopAudio.getSettings().lofiTrack, 'warm_rhodes');

  const se = new SoundEngine();
  assert.equal(typeof se.setSfxVolume, 'function');
  se.setSfxVolume(0.92);
  assert.equal(se.sfxVolume, 0.92);
});

test('customAudioStore aman dipanggil di luar browser dan menjaga batas ukuran 25 MB', async () => {
  assert.equal(MAX_CUSTOM_AUDIO_BYTES, 25 * 1024 * 1024);
  const tracks = await listCustomTracks();
  assert.deepEqual(tracks, []);
});

test('instructionsData memuat seluruh 19 modul sidebar, 4 panduan umum, dan metadata Mash Maulana / Mash Project v2.4.0', async () => {
  assert.equal(APP_META.version, 'v2.4.0');
  assert.equal(APP_META.developer, 'Mash Maulana');
  assert.equal(APP_META.umbrella, 'Mash Project');
  assert.equal(GENERAL_GUIDES.length, 4);

  const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const { imports } = JSON.parse(page.match(/<script type="importmap">([\s\S]+?)<\/script>/)[1]);
  const hook = registerHooks({
    resolve(id, ctx, next) {
      return Object.hasOwn(imports, id)
        ? { url: new URL('../' + imports[id], import.meta.url).href, shortCircuit: true }
        : next(id, ctx);
    },
  });
  try {
    const { ALL_NAV_ITEMS, renderEnvSelectorMarkup } = await import('../src/shell.js');
    assert.equal(ALL_NAV_ITEMS.length, 19);
    for (const item of ALL_NAV_ITEMS) {
      const info = MODULE_INSTRUCTIONS[item.id];
      assert.ok(info, `Instruksi hilang untuk modul: ${item.id}`);
      assert.ok(info.steps.length >= 3, `Langkah instruksi minimal 3 untuk: ${item.id}`);
      assert.ok(info.target.length > 10, `Target capaian kosong untuk: ${item.id}`);
    }
    assert.equal(renderEnvSelectorMarkup(), '', 'Pemilih suasana dipindahkan dari topbar ke Pengaturan');
  } finally {
    hook.deregister();
  }

  const fallback = getModuleInstruction('k5');
  assert.equal(fallback.code, 'K5');
});

test('index.html dan modul pengaturan v2.4.0 bebas emoji, bebas CDN, dan tombol Lofi/Suasana topbar sudah digantikan', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const settingsJs = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'settingsModal.js'), 'utf8');
  const settingsCss = fs.readFileSync(path.join(ROOT, 'src', 'styles', 'settings.css'), 'utf8');
  const storeJs = fs.readFileSync(path.join(ROOT, 'src', 'audio', 'customAudioStore.js'), 'utf8');
  const instrJs = fs.readFileSync(path.join(ROOT, 'src', 'core', 'instructionsData.js'), 'utf8');

  assert.ok(html.includes('id="btn-open-settings"'), 'index.html harus memuat #btn-open-settings');
  assert.ok(html.includes('./src/styles/settings.css'), 'index.html harus memuat ./src/styles/settings.css');
  assert.ok(html.includes('v2.4.0'), 'index.html harus menampilkan versi v2.4.0');
  assert.equal(html.includes('id="btn-toggle-lofi"'), false, '#btn-toggle-lofi harus diganti #btn-open-settings');
  assert.equal(html.includes('id="btn-env-toggle"'), false, '#btn-env-toggle harus dipindah ke Pengaturan');

  const combined = settingsJs + settingsCss + storeJs + instrJs;
  assert.equal(/\p{Extended_Pictographic}/u.test(combined), false, 'Modul pengaturan bebas emoji Unicode');
  assert.doesNotMatch(combined, /https?:\/\//i, 'Modul pengaturan bebas URL eksternal');
});
