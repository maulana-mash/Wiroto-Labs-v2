import {mountWorkbench} from './workbench.js';
// src/chassis.js
import { header } from './catalog.js';
import { Chassis, chassisJobs, ratios } from './core/chassis.js';
import { bindGlobalEnvMenus, renderEnvSelectorMarkup } from './shell.js';
import { bindHoldStart } from './core/ignitionHold.js';
import { outputRotation, GEAR_SPECS, PART_BY_ID, TRANSMISSION_PARTS, evaluateTransmissionFlow } from './core/transmissionFlow.js';
import { workshopAudio } from './audio/workshopAudio.js';

const $ = (id) => document.getElementById(id);
const number = (n) => n.toLocaleString('id-ID', { maximumFractionDigits: 1 });

function gearboxModule(host = document.body) {
  const embedded = host !== document.body;
  const bench = new Chassis('gearbox');
  workshopAudio.preload(['key_click', 'starter_crank', 'engine_idle', 'engine_rev', 'engine_stop', 'clutch_pedal', 'gear_shift_clunk', 'gear_whine_helical', 'gear_whine_reverse', 'gear_grind']);
  let view = null;
  let disposed = false;
  let tab = 'flow'; // 'flow' | 'demo'
  let caseMode = 'xray';
  let showLabels = false;
  let targetGear = '1';
  let sequence = [];
  let runState = 'idle'; // 'idle' | 'running' | 'jammed'
  let lastResult = null;
  let keyPos = 'OFF';
  let preCrankPos = 'ON';
  const attempts = [];

  document.title = 'CH03 Transmisi Manual 3D | Wiroto Labs';
  host.insertAdjacentHTML('afterbegin', (embedded ? '' : header('Chassis Lab')) + `
  <main class="lab-wrap svc power chassis ch03-page">
    <div class="svc-top">
      <div>
        <h1>CH03 · Transmisi Manual 3D</h1>
        <small>5-percepatan + mundur · Rumah transmisi 3-bagian &amp; aliran tenaga interaktif</small>
      </div>
      <div class="svc-top-actions">
        ${renderEnvSelectorMarkup()}
        <button id="ch03-reset" type="button">Reset</button>
      </div>
    </div>

    <div class="ch03-tabs" role="tablist" aria-label="Mode praktik transmisi">
      <button type="button" role="tab" data-ch03-tab="flow" aria-selected="true">Latihan Aliran Tenaga</button>
      <button type="button" role="tab" data-ch03-tab="demo" aria-selected="false">Demo Pindah Gigi</button>
    </div>

    <div class="svc-layout">
      <section class="svc-work">
        <div class="svc-visual">
          <div class="svc-modes">
            <button type="button" data-case="solid" aria-pressed="false">Case Utuh</button>
            <button type="button" data-case="cutaway" aria-pressed="false">Case Belah</button>
            <button type="button" data-case="xray" aria-pressed="true">Case X-Ray</button>
            <button type="button" id="ch03-labels" aria-pressed="false">Penanda</button>
            <button type="button" id="ch03-home">Atur ulang kamera</button>
          </div>
          <div id="svc-model" aria-label="Transmisi Manual 3D"><span>Memuat transmisi manual 3D...</span></div>
          <div id="mode-note">Klik langsung roda gigi di 3D untuk menyusun jalur aliran tenaga</div>
          <div class="svc-readings">
            <div><small>Masukan</small><strong id="gb-in">0</strong> RPM</div>
            <div><small>Rasio</small><strong id="gb-ratio">—</strong></div>
            <div><small>Keluaran</small><strong id="gb-out">0</strong> RPM</div>
            <div><small>Arah Putar</small><strong id="gb-dir">Diam</strong></div>
          </div>
        </div>

        <div class="svc-card" id="panel-flow">
          <div class="svc-row ch03-target-row">
            <h2>Aliran Tenaga</h2>
            <select id="gb-target" aria-label="Target gigi">
              <option value="1">Gigi 1 (3,58 : 1)</option>
              <option value="2">Gigi 2 (2,02 : 1)</option>
              <option value="3">Gigi 3 (1,38 : 1)</option>
              <option value="4">Gigi 4 Direct (1,00 : 1)</option>
              <option value="5">Gigi 5 Overdrive (0,82 : 1)</option>
              <option value="R">Gigi Mundur R (3,45 : 1)</option>
            </select>
          </div>
          <div class="flow-trace-strip" id="gb-trace" aria-live="polite"></div>
          <div class="ch-buttons">
            <button type="button" id="gb-undo">Undo</button>
            <button type="button" id="gb-clear">Hapus</button>
            <button type="button" id="gb-validate" class="recommended">Uji Putar &amp; Validasi</button>
          </div>
          <div id="gb-inline-status" class="svc-coach ch03-inline-status" role="status" hidden></div>
          <p class="ch03-hint">Klik roda gigi di 3D atau pilih komponen:</p>
          <div class="ch03-part-grid">
            ${TRANSMISSION_PARTS.map((p) => `<button type="button" data-part-pick="${p.id}">${p.label}</button>`).join('')}
          </div>
        </div>

        <div class="svc-card" id="panel-demo" hidden>
          <div class="svc-drive svc-ignition-bar ch03-ign-inline">
            <div class="ign-switch" role="group" aria-label="Kunci kontak transmisi">
              <span class="ign-label">Kunci Kontak</span>
              <button type="button" data-gb-ign="OFF" aria-pressed="true">OFF</button>
              <button type="button" data-gb-ign="ACC" aria-pressed="false">ACC</button>
              <button type="button" data-gb-ign="ON" aria-pressed="false">ON</button>
              <button type="button" id="gb-ign-start" class="ign-start-btn" aria-pressed="false">
                <span>START [Tahan]</span>
                <span class="ign-progress" id="gb-ign-progress"></span>
              </button>
            </div>
          </div>
          <label class="ch-range">Putaran mesin <input type="range" id="gb-rpm" min="500" max="3000" value="1500" step="100"><output id="gb-rpm-val">1.500 RPM</output></label>
          <label class="ch-range">Pedal kopling <input type="range" id="gb-pedal" min="0" max="100" value="0" step="5"><output id="gb-pedal-val">0%</output></label>
          <div class="ch-buttons">
            <button type="button" id="gb-release">Lepas pedal</button>
            <button type="button" id="gb-press">Injak penuh</button>
          </div>
          <div class="ch-buttons gears">
            ${['R', 'N', '1', '2', '3', '4', '5'].map((k) => `<button type="button" data-gb-gear="${k}">${k}</button>`).join('')}
          </div>
          <p id="gb-demo-note"></p>
        </div>
      </section>

      <aside class="svc-log">
        <div class="svc-card">
          <h2 id="gb-feedback-title">Status Praktik</h2>
          <div class="svc-coach" id="gb-feedback" role="status">Pilih urutan komponen mulai dari Input Shaft hingga Output Shaft.</div>
          <ul id="gb-diag-list" class="ch03-diag-list" hidden></ul>
        </div>

        <div class="svc-card">
          <h2>Riwayat Percobaan</h2>
          <table class="ch03-history">
            <thead><tr><th>Gigi</th><th>Status</th><th>Detail</th></tr></thead>
            <tbody id="gb-history-body"><tr><td colspan="3">Belum ada percobaan.</td></tr></tbody>
          </table>
        </div>
      </aside>
    </div>
  </main>`);
  const releaseWorkbench = mountWorkbench(host, 'gearbox');

  const unbindEnv = bindGlobalEnvMenus(host);
  const tabBtns = host.querySelectorAll('[data-ch03-tab]');
  const caseBtns = host.querySelectorAll('[data-case]');
  const partBtns = host.querySelectorAll('[data-part-pick]');
  const gearBtns = host.querySelectorAll('[data-gb-gear]');
  const ignBtns = host.querySelectorAll('[data-gb-ign]');
  const startBtn = $('gb-ign-start');
  const startProg = $('gb-ign-progress');

  function getSceneState() {
    if (tab === 'demo') {
      const s = bench.sample();
      const spec = GEAR_SPECS[bench.gear] || GEAR_SPECS.N;
      return {
        sequence: spec.paths[0] || [],
        gear: bench.gear,
        runState: s.input>0 ? 'running' : 'idle',
        inputRpm: s.input,
      };
    }
    return {
      sequence,
      gear: lastResult?.ok ? targetGear : 'N',
      runState,
      inputRpm: runState === 'running' ? 1200 : 0,
    };
  }

  function togglePart(partId) {
    if (tab !== 'flow') return;
    runState = 'idle';
    const idx = sequence.indexOf(partId);
    if (idx === sequence.length - 1 && idx >= 0) {
      sequence.pop();
    } else if (idx >= 0) {
      sequence = sequence.filter((p) => p !== partId);
    } else {
      sequence.push(partId);
    }
    lastResult = null;
    workshopAudio.playKeyClick();
    sync();
  }

  function sync() {
    tabBtns.forEach((b) => b.setAttribute('aria-selected', String(b.dataset.ch03Tab === tab)));
    $('panel-flow').hidden = tab !== 'flow';
    $('panel-demo').hidden = tab !== 'demo';
    caseBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.case === caseMode)));
    $('ch03-labels').setAttribute('aria-pressed', String(showLabels));

    if (tab === 'flow') {
      const spec = GEAR_SPECS[targetGear];
      const traceEl = $('gb-trace');
      if (!sequence.length) {
        traceEl.textContent = 'Belum ada komponen dipilih (mulai dari Input Shaft).';
      } else {
        traceEl.innerHTML = sequence.map((id, i) => `<span><b>${i + 1}</b> ${PART_BY_ID[id]?.label || id}</span>`).join('<i>→</i>');
      }
      partBtns.forEach((btn) => {
        btn.setAttribute('aria-pressed', String(sequence.includes(btn.dataset.partPick)));
      });
      $('gb-in').textContent = runState === 'running' ? '1.200' : '0';
      $('gb-ratio').textContent = lastResult?.ok ? spec.ratioText : '—';
      const outRpm = Math.round(Math.abs(outputRotation(targetGear, runState === 'running' ? 1200 : 0)));
      $('gb-out').textContent = number(outRpm);
      $('gb-dir').textContent = runState === 'running' ? (targetGear === 'R' ? 'Mundur' : 'Maju') : (runState === 'jammed' ? 'Macet' : 'Diam');
      $('mode-note').textContent = 'Klik langsung roda gigi di 3D untuk menyusun jalur aliran tenaga';
      workshopAudio.setEngine({ running: runState === 'running', cranking: false, rpm: runState === 'running' ? 1200 : 0, load: 0.35 });
      workshopAudio.setTransmission({ active: runState === 'running', outputRpm: outRpm, reverse: targetGear === 'R' });
    } else {
      const s = bench.sample();
      const spec = GEAR_SPECS[bench.gear] || GEAR_SPECS.N;
      ignBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gbIgn === keyPos)));
      startBtn.disabled = bench.running;
      $('gb-rpm').value = String(bench.rpm);
      $('gb-rpm-val').textContent = `${number(bench.rpm)} RPM`;
      $('gb-pedal').value = String(bench.pedal);
      $('gb-pedal-val').textContent = `${bench.pedal}%`;
      gearBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gbGear === bench.gear)));
      const inputRpm = Math.round(s.input);
      const outRpm = Math.round(Math.abs(outputRotation(bench.gear, s.input)));
      const dirText = outRpm === 0 ? 'Diam' : bench.gear === 'R' ? 'Mundur' : 'Maju';
      $('gb-in').textContent = number(inputRpm);
      $('gb-ratio').textContent = spec.ratio > 0 ? spec.ratioText : '—';
      $('gb-out').textContent = number(outRpm);
      $('gb-dir').textContent = dirText;
      $('gb-demo-note').textContent = bench.message;
      $('mode-note').textContent = 'Tahan START, injak kopling, pilih gigi, lalu lepas pedal. Garis kuning mengikuti poros keluar (1:1).';
      workshopAudio.setEngine({
        running: bench.running,
        cranking: keyPos === 'START' && !bench.running,
        rpm: bench.rpm,
        load: bench.gear !== 'N' && bench.pedal < 50 ? 0.55 : 0.15,
      });
      workshopAudio.setTransmission({
        active: bench.running && bench.gear !== 'N' && outRpm > 0,
        outputRpm: outRpm,
        reverse: bench.gear === 'R',
      });
    }

    const tbody = $('gb-history-body');
    if (!attempts.length) {
      tbody.innerHTML = '<tr><td colspan="3">Belum ada percobaan.</td></tr>';
    } else {
      tbody.innerHTML = attempts.slice(-6).reverse().map((a) => `<tr><td>${a.gear}</td><td class="${a.ok ? 'is-ok' : 'is-err'}">${a.ok ? 'Benar' : 'Salah'}</td><td>${a.detail}</td></tr>`).join('');
    }
    view?.sync?.();
  }

  tabBtns.forEach((b) => {
    b.onclick = () => {
      tab = b.dataset.ch03Tab;
      if (tab === 'flow') {
        caseMode = 'xray';
        view?.setCaseMode('xray');
      }
      sync();
    };
  });

  caseBtns.forEach((b) => {
    b.onclick = () => {
      caseMode = b.dataset.case;
      view?.setCaseMode(caseMode);
      sync();
    };
  });

  partBtns.forEach((b) => {
    b.onclick = () => togglePart(b.dataset.partPick);
  });

  function syncInlineResult() {
    const box = $('gb-inline-status');
    if (!box) return;
    if (!lastResult) {
      box.hidden = true;
      box.textContent = '';
      box.classList.remove('is-ok', 'is-err');
      return;
    }
    box.hidden = false;
    box.classList.toggle('is-ok', Boolean(lastResult.ok));
    box.classList.toggle('is-err', !lastResult.ok);
    const tip = !lastResult.ok && lastResult.diagnostics?.[0] ? ' ' + lastResult.diagnostics[0] : '';
    box.textContent = lastResult.feedback + tip;
  }

  $('gb-target').onchange = (e) => {
    targetGear = e.target.value;
    sequence = [];
    runState = 'idle';
    lastResult = null;
    $('gb-feedback').textContent = `Target: ${GEAR_SPECS[targetGear].label}. ${GEAR_SPECS[targetGear].summary}`;
    $('gb-diag-list').innerHTML = '';
    $('gb-diag-list').hidden = true;
    syncInlineResult();
    sync();
  };

  $('gb-undo').onclick = () => {
    sequence.pop();
    runState = 'idle';
    lastResult = null;
    workshopAudio.playKeyClick();
    syncInlineResult();
    sync();
  };

  $('gb-clear').onclick = () => {
    sequence = [];
    runState = 'idle';
    lastResult = null;
    $('gb-diag-list').innerHTML = '';
    $('gb-diag-list').hidden = true;
    syncInlineResult();
    sync();
  };

  $('gb-validate').onclick = () => {
    const res = evaluateTransmissionFlow(targetGear, sequence);
    lastResult = res;
    runState = res.ok ? 'running' : 'jammed';
    if (res.ok) workshopAudio.playGearShift();
    else workshopAudio.playGearGrind();
    $('gb-feedback-title').textContent = res.ok ? 'Validasi Berhasil' : 'Validasi Ditolak';
    $('gb-feedback').textContent = res.feedback;
    const diags = res.diagnostics || [];
    $('gb-diag-list').innerHTML = diags.map((d) => `<li>${d}</li>`).join('');
    $('gb-diag-list').hidden = !diags.length;
    attempts.push({
      gear: GEAR_SPECS[targetGear].label,
      ok: res.ok,
      detail: `${res.matched}/${res.total} tahap`,
    });
    syncInlineResult();
    sync();
  };

  ignBtns.forEach((b) => {
    b.onclick = () => {
      const next = b.dataset.gbIgn;
      const wasRunning = bench.running;
      keyPos = next;
      if (next !== 'ON' && bench.running) bench.start();
      if (wasRunning && !bench.running) workshopAudio.playEngineStop();
      else workshopAudio.playKeyClick();
      sync();
    };
  });

  const unbindHold = bindHoldStart(startBtn, {
    holdMs: 1100,
    canStart: () => !bench.running,
    onPressStart: () => {
      preCrankPos = keyPos === 'OFF' ? 'ACC' : keyPos;
      keyPos = 'START';
      bench.message = 'Memutar motor starter... tahan START hingga mesin menyala.';
      sync();
    },
    onProgress: (ratio) => {
      if (startProg) startProg.style.width = `${Math.round(ratio * 100)}%`;
    },
    onEngaged: () => {
      if (startProg) startProg.style.width = '0%';
      keyPos = 'ON';
      if (!bench.running) bench.start();
      sync();
    },
    onReleaseEarly: () => {
      if (startProg) startProg.style.width = '0%';
      keyPos = preCrankPos;
      bench.message = 'Tahan tombol START hingga mesin menyala.';
      sync();
    },
  });

  $('gb-rpm').oninput = (e) => { bench.rpm = Number(e.target.value); sync(); };
  $('gb-pedal').oninput = (e) => { bench.pedal = Number(e.target.value); sync(); };
  $('gb-release').onclick = () => { bench.pedal = 0; workshopAudio.playClutchPedal(); sync(); };
  $('gb-press').onclick = () => { bench.pedal = 100; workshopAudio.playClutchPedal(); sync(); };
  gearBtns.forEach((b) => {
    b.onclick = () => {
      if (bench.shift(b.dataset.gbGear)) workshopAudio.playGearShift();
      else workshopAudio.playGearGrind();
      $('gb-feedback').textContent = bench.message;
      sync();
    };
  });

  $('ch03-labels').onclick = () => {
    showLabels = !showLabels;
    view?.setLabels(showLabels);
    sync();
  };
  $('ch03-home').onclick = () => view?.reset();
  $('ch03-reset').onclick = () => {
    sequence = [];
    runState = 'idle';
    lastResult = null;
    keyPos = 'OFF';
    bench.reset(false);
    $('gb-diag-list').innerHTML = '';
    $('gb-diag-list').hidden = true;
    $('gb-feedback-title').textContent = 'Status Praktik';
    $('gb-feedback').textContent = 'Pilih urutan komponen mulai dari Input Shaft hingga Output Shaft.';
    syncInlineResult();
    view?.reset();
    sync();
  };

  sync();

  import('./scene/transmission3dScene.js').then(({ transmission3dScene }) => {
    if (disposed) return null;
    return transmission3dScene($('svc-model'), getSceneState, {
      onPartClick: (partId) => togglePart(partId),
    });
  }).then((ready) => {
    if (!ready) return;
    if (disposed) { ready.dispose?.(); return; }
    view = ready;
    $('svc-model').querySelector('span')?.remove();
    view.setCaseMode(caseMode);
    sync();
  }).catch((err) => {
    if (disposed) return;
    console.error(err);
    $('svc-model').textContent = 'Transmisi 3D tidak tersedia. Tombol susun aliran tetap aktif.';
  });

  return () => {
    disposed = true;
    workshopAudio.stopAllLoops();
    unbindHold?.();
    releaseWorkbench();
    unbindEnv?.();
    view?.dispose?.();
    view = null;
  };
}

export function chassis(id, host = document.body) {
  if (id === 'gearbox') return gearboxModule(host);

  const bench = new Chassis(id);
  const { job, brake, gearbox } = bench;
  workshopAudio.preload(brake
    ? ['brake_pedal_hiss', 'wheel_spin', 'brake_friction', 'key_click']
    : ['key_click', 'starter_crank', 'engine_idle', 'engine_rev', 'engine_stop', 'clutch_pedal', 'clutch_slip']);
  let prevPedal = 0;
  const embedded = host !== document.body;
  const hasVehicle = Boolean(brake || !gearbox);
  const options = { focus: -1, labels: true, explode: false, distance: 65, viewMode: hasVehicle ? 'vehicle' : 'detail' };
  const metrics = brake
    ? [['wheel', 'Putaran', 'RPM'], ['pressure', 'Tekanan', 'bar'], ['clamp', 'Gaya jepit', 'N'], ['torque', 'Torsi rem', 'Nm']]
    : [['rpm', 'Mesin', 'RPM'], ['out', 'Keluaran', 'RPM'], ['slip', 'Selisih', 'RPM'], ['capacity', 'Kapasitas', 'Nm']];

  let view = null;
  let disposed = false;
  let timer = 0;
  let unbindEnv = null;
  let unbindHold = null;
  let keyPos = 'OFF';
  let preCrankPos = 'ON';

  document.title = job.title + ' | Wiroto Labs';
  host.insertAdjacentHTML('afterbegin', (embedded ? '' : header('Chassis Lab')) + `
  <main class="lab-wrap svc power chassis">
    <div class="svc-top">
      <div><h1>${job.title}</h1><small>${job.note}</small></div>
      <div class="svc-top-actions">${renderEnvSelectorMarkup()}<button id="demo" type="button">Demo</button><button id="fault" type="button">Latihan gangguan</button><button id="clear" type="button">Reset</button></div>
    </div>
    <div class="svc-layout">
      <section class="svc-work">
        <div class="svc-visual">
          <div class="svc-modes">
            ${hasVehicle ? `<button type="button" data-ch-view="vehicle" aria-pressed="true">Konteks Mobil</button>${brake?'<button type="button" data-ch-view="stand" aria-pressed="false">Rangka praktik</button>':''}<button type="button" data-ch-view="detail" aria-pressed="false">Detail Rakitan</button>` : ''}
            <button id="explode" type="button" aria-pressed="false">Terurai</button>
            <button id="labels" type="button" aria-pressed="true">Penanda</button>
            <button id="home-view" type="button">Atur ulang kamera</button>
          </div>
          <div id="svc-model"><span>Memuat model...</span></div>
          <div id="mode-note">Klik lingkaran pada rakitan untuk melihat detail atau buka Tampilan</div>
          <div class="svc-readings">${metrics.map(([key, label, unit]) => `<div><small>${label}</small><strong id="ch-${key}"></strong> ${unit}</div>`).join('')}</div>
        </div>
        <div class="svc-card">
          ${brake
            ? `<div class="svc-row"><h2>Kontrol trainer</h2><button id="key" type="button"></button></div>`
            : `<div class="svc-drive svc-ignition-bar ch03-ign-inline">
                <div class="ign-switch" role="group" aria-label="Kunci kontak kopling">
                  <span class="ign-label">Kunci Kontak</span>
                  <button type="button" data-cl-ign="OFF" aria-pressed="true">OFF</button>
                  <button type="button" data-cl-ign="ACC" aria-pressed="false">ACC</button>
                  <button type="button" data-cl-ign="ON" aria-pressed="false">ON</button>
                  <button type="button" id="cl-ign-start" class="ign-start-btn" aria-pressed="false">
                    <span>START [Tahan]</span>
                    <span class="ign-progress" id="cl-ign-progress"></span>
                  </button>
                </div>
              </div>`}
          ${brake ? '' : `<label class="ch-range">Putaran mesin <input type="range" id="rpm" min="500" max="3000" value="1500" step="100"><output id="rpm-value"></output></label>`}
          <label class="ch-range">${brake ? 'Gaya pedal' : 'Pedal kopling'}<input id="pedal" type="range" min="0" max="${brake ? 400 : 100}" value="0" step="${brake ? 10 : 5}"><output id="pedal-value"></output></label>
          <div class="ch-buttons">
            <button id="release" type="button">Lepas pedal</button>
            <button id="press" type="button">${brake ? 'Tekan 200 N' : 'Injak penuh'}</button>
          </div>
          ${hasVehicle ? `<button id="btn-zoom-detail" type="button" class="recommended ch-zoom-btn">Zoom Detail Rakitan</button>` : ''}
          <p id="explain"></p>
          <div class="svc-row ch-options">
            <label>Fokus bagian <select id="part"><option value="-1">Semua</option></select></label>
            <label>Jarak terurai <input type="range" id="distance" min="10" max="100" value="65" step="5"> <output id="space">65%</output></label>
          </div>
        </div>
      </section>
      <aside class="svc-log">
        <div class="svc-card">
          <h2 id="mode"></h2>
          <p id="ch-goal" class="ch-goal">${job.goal}</p>
          <div class="svc-coach" id="power-note" role="status"></div>
          <div class="ch-buttons"><button id="record" type="button" class="recommended">Catat pengukuran</button><button id="fix" type="button" hidden>Perbaiki</button></div>
        </div>
        <div class="svc-card">
          <div class="svc-row"><h2>Bukti pengukuran</h2><span class="el-wire-count">${job.metric} (${job.unit})</span></div>
          <div class="dx-compare"><span>Gangguan<b id="before"></b></span><span>Normal<b id="after"></b></span></div>
        </div>
      </aside>
    </div>
  </main>`);
  const releaseWorkbench = mountWorkbench(host, id);

  const chViewBtns = host.querySelectorAll('[data-ch-view]');

  function telemetry() {
    const s = bench.sample();
    const values = { ...s, wheel: s.out, direction: s.out === 0 ? 'Diam' : s.out < 0 ? 'Mundur' : 'Maju' };
    for (const [k] of metrics) {
      const value = values[k];
      $('ch-' + k).textContent = k === 'ratio' && !value ? '—' : typeof value === 'number' ? number(value) : value;
    }
    if (brake) {
      workshopAudio.setBrake({ wheelRpm: s.out, pressure: s.pressure });
    } else {
      workshopAudio.setEngine({
        running: bench.running,
        cranking: keyPos === 'START' && !bench.running,
        rpm: bench.rpm,
        load: bench.pedal < 50 ? 0.42 : 0.15,
      });
      workshopAudio.setClutchSlip({ active: bench.running && bench.pedal < 80, slipRpm: s.slip });
    }
  }

  function setViewMode(next) {
    options.viewMode = next;
    if(next!=='detail'){
      options.focus=-1;options.explode=false;
      $('part').value='-1';$('explode').setAttribute('aria-pressed','false');
    }
    chViewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.chView === next)));
    const zoomBtn = $('btn-zoom-detail');
    if (zoomBtn) zoomBtn.hidden = next === 'detail';
    $('mode-note').textContent = next !== 'detail'
      ? 'Klik lingkaran pada rakitan untuk melihat detail atau buka Tampilan'
      : 'Geser untuk memutar · Pilih penanda untuk fokus bagian';
    view?.sync();
  }

  function sync() {
    if (brake) {
      $('key').textContent = bench.running ? 'Hentikan' : 'Putar cakram';
      $('key').setAttribute('aria-pressed', String(bench.running));
    } else {
      if (bench.running && keyPos !== 'ON') keyPos = 'ON';
      host.querySelectorAll('[data-cl-ign]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.clIgn === keyPos)));
      const clStart = $('cl-ign-start');
      if (clStart) clStart.disabled = bench.running;
      $('rpm').value = bench.rpm;
      $('rpm-value').textContent = number(bench.rpm) + ' RPM';
    }
    $('pedal').value = bench.pedal;
    $('pedal-value').textContent = bench.pedal + (brake ? ' N' : '%');
    $('mode').textContent = bench.complete ? 'Pengukuran terverifikasi' : bench.fault ? 'Latihan gangguan' : bench.repaired ? 'Verifikasi perbaikan' : 'Praktik terbimbing';
    $('power-note').textContent = bench.message;
    const goalEl = $('ch-goal');
    if (goalEl) goalEl.hidden = bench.message === job.goal;
    $('fix').hidden = !bench.fault || !bench.before;
    $('record').disabled = bench.complete;
    for (const k of ['before', 'after']) $(k).textContent = bench[k] ? number(bench[k].metric) : '—';
    const pair = ratios[bench.gear];
    $('explain').textContent = brake
      ? 'Rasio pedal 4:1 · Diameter piston master 20 mm · Piston kaliper 40 mm.'
      : (pair ? '' : 'Beban acuan 90 Nm. Saat kapasitas kopling kurang dari beban, putaran poros turun.');
    $('part').value = String(options.focus);
    $('space').textContent = options.distance + '%';
    for (const k of ['explode', 'labels']) $(k).setAttribute('aria-pressed', String(options[k]));
    chViewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.chView === options.viewMode)));
    const zoomBtn = $('btn-zoom-detail');
    if (zoomBtn) zoomBtn.hidden = options.viewMode === 'detail';
    telemetry();
    view?.sync();
  }

  function reset(fault = false) {
    bench.reset(fault);
    keyPos = 'OFF';
    options.focus = -1;
    options.explode = false;
    sync();
  }

  $('clear').onclick = () => reset();
  $('fault').onclick = () => reset(true);
  $('demo').onclick = () => {
    reset();
    bench.start();
    if (!brake) keyPos = 'ON';
    if (brake) bench.pedal = 200;
    bench.message = 'Demo normal aktif. Ubah posisi pedal dan amati hasilnya.';
    sync();
  };
  if (brake) {
    $('key').onclick = () => { bench.start(); workshopAudio.playKeyClick(); sync(); };
  } else {
    host.querySelectorAll('[data-cl-ign]').forEach((b) => {
      b.onclick = () => {
        const wasRunning = bench.running;
        keyPos = b.dataset.clIgn;
        if (keyPos !== 'ON' && bench.running) bench.start();
        if (wasRunning && !bench.running) workshopAudio.playEngineStop();
        else workshopAudio.playKeyClick();
        sync();
      };
    });
    const clStart = $('cl-ign-start');
    const clProg = $('cl-ign-progress');
    unbindHold = bindHoldStart(clStart, {
      holdMs: 1100,
      canStart: () => !bench.running,
      onPressStart: () => {
        preCrankPos = keyPos === 'OFF' ? 'ACC' : keyPos;
        keyPos = 'START';
        bench.message = 'Memutar motor starter... tahan START hingga mesin menyala.';
        sync();
      },
      onProgress: (ratio) => {
        if (clProg) clProg.style.width = `${Math.round(ratio * 100)}%`;
      },
      onEngaged: () => {
        if (clProg) clProg.style.width = '0%';
        keyPos = 'ON';
        if (!bench.running) bench.start();
        sync();
      },
      onReleaseEarly: () => {
        if (clProg) clProg.style.width = '0%';
        keyPos = preCrankPos;
        bench.message = 'Tahan tombol START hingga mesin menyala.';
        sync();
      },
    });
  }

  chViewBtns.forEach((b) => { b.onclick = () => setViewMode(b.dataset.chView); });
  $('btn-zoom-detail')?.addEventListener('click', () => setViewMode('detail'));

  $('fix').onclick = () => { bench.fix(); sync(); };
  $('record').onclick = () => { bench.record(); sync(); };
  $('press').onclick = () => {
    bench.pedal = brake ? 200 : 100;
    if (brake) workshopAudio.playBrakePedal();
    else workshopAudio.playClutchPedal();
    prevPedal = bench.pedal;
    sync();
  };
  $('release').onclick = () => {
    bench.pedal = 0;
    if (!brake) workshopAudio.playClutchPedal();
    prevPedal = 0;
    sync();
  };
  for (const k of ['pedal', 'rpm']) if ($(k)) $(k).oninput = () => {
    const nextVal = Number($(k).value);
    if (k === 'pedal') {
      if (brake && prevPedal === 0 && nextVal > 0) workshopAudio.playBrakePedal();
      if (!brake && ((prevPedal === 0 && nextVal > 0) || (prevPedal === 100 && nextVal < 100))) workshopAudio.playClutchPedal();
      prevPedal = nextVal;
    }
    bench[k] = nextVal;
    sync();
  };
  $('labels').onclick = () => { options.labels = !options.labels; sync(); };
  $('explode').onclick = () => {
    options.explode = !options.explode;
    if (options.explode && options.viewMode !== 'detail') setViewMode('detail');
    options.focus = -1;
    sync();
  };
  $('distance').oninput = () => {
    options.distance = Number($('distance').value);
    options.explode = true;
    if (options.viewMode !== 'detail') setViewMode('detail');
    sync();
  };
  $('part').onchange = () => {
    options.focus = Number($('part').value);
    if (options.focus >= 0 && options.viewMode !== 'detail') setViewMode('detail');
    sync();
  };
  $('home-view').onclick = () => { options.focus = -1; view?.reset(); sync(); };

  unbindEnv = bindGlobalEnvMenus(host);
  sync();
  if (brake) {
    let last = performance.now();
    timer = setInterval(() => {
      if (disposed) return;
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (!document.hidden && bench.wheel > 0 && bench.pedal > 0) {
        bench.tick(Math.min(0.15, dt));
        telemetry();
        view?.sync();
      }
    }, 50);
  }
  import('./scene/chassisScene.js').then(({ chassisScene }) => {
    if (disposed) return null;
    return chassisScene($('svc-model'), bench, options, sync, {
      onZoomDetail: () => setViewMode('detail'),
    });
  }).then((ready) => {
    if (!ready) return;
    if (disposed) { ready.dispose?.(); return; }
    view = ready;
    $('svc-model').querySelector('span')?.remove();
    view.parts.forEach((name, i) => $('part').add(new Option(name, String(i))));
    sync();
  }).catch((error) => {
    if (disposed) return;
    console.error(error);
    $('svc-model').textContent = 'Modul 3D tidak tersedia. Periksa WebGL 2. Pengukuran tetap aktif.';
    for (const el of host.querySelectorAll('.svc-modes,.ch-options,#mode-note')) el.hidden = true;
  });
  return () => {
    disposed = true;
    if (timer) clearInterval(timer);
    workshopAudio.stopAllLoops();
    unbindHold?.();
    releaseWorkbench();
    unbindEnv?.();
    view?.dispose?.();
    view = null;
  };
}
