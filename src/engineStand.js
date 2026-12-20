import {mountWorkbench} from './workbench.js';
// src/engineStand.js
import { EngineStandBench, ENGINE_STAND_FAULTS } from './core/engineStand.js';
import { header } from './catalog.js';
import { bindGlobalEnvMenus, renderEnvSelectorMarkup } from './shell.js';
import { bindHoldStart } from './core/ignitionHold.js';
import { workshopAudio } from './audio/workshopAudio.js';

const $ = (id) => document.getElementById(id);
const fmt = (n, d = 0) => Number(n).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });

export function engineStand(host = document.body, opts = {}) {
  const embedded = host !== document.body;
  const bench = new EngineStandBench();
  workshopAudio.preload(['key_click', 'starter_crank', 'engine_idle', 'engine_rev', 'engine_stop', 'ac_fan', 'ratchet_click', 'k3_alarm']);
  let view = null;
  let disposed = false;
  let rafId = 0;
  let mode = 'normal';
  let explodePct = 65;
  let showLabels = false;
  let focusedPart = -1;
  let preCrankPos = 'ON';

  document.title = 'EN01 Trainer Mesin Bensin | Wiroto Labs';
  host.insertAdjacentHTML('afterbegin', (embedded ? '' : header('Engine Lab')) + `
  <main class="lab-wrap svc power chassis engine engine-stand">
    <div class="svc-top">
      <div>
        <h1>EN01 · Trainer Mesin Bensin</h1>
        <small>4-silinder inline · Urutan pengapian 1-3-4-2 · X-Ray piston &amp; katup</small>
      </div>
      <div class="svc-top-actions">
        ${renderEnvSelectorMarkup()}
        <label class="svc-job-pick">Latihan
          <select id="en-fault-pick">
            <option value="">Normal</option>
            <option value="ignition">Koil pengapian putus</option>
            <option value="cooling">Kipas radiator mati</option>
          </select>
        </label>
        <button id="en-demo" type="button">Demo</button>
        <button id="en-reset" type="button">Reset</button>
      </div>
    </div>

    <div class="svc-layout">
      <section class="svc-work">
        <div class="svc-drive svc-ignition-bar">
          <div class="ign-switch" role="group" aria-label="Kunci kontak 4 posisi">
            <span class="ign-label">Kunci Kontak</span>
            <button type="button" data-en-ign="OFF" aria-pressed="true">OFF</button>
            <button type="button" data-en-ign="ACC" aria-pressed="false">ACC</button>
            <button type="button" data-en-ign="ON" aria-pressed="false">ON</button>
            <button type="button" id="en-ign-start" class="ign-start-btn" aria-pressed="false">
              <span>START [Tahan]</span>
              <span class="ign-progress" id="en-ign-progress"></span>
            </button>
          </div>
          <span id="en-state-note">Kunci OFF · Mesin diam</span>
        </div>

        <div class="svc-visual">
          <div class="svc-modes">
            <button type="button" data-en-mode="normal" aria-pressed="true">Normal</button>
            <button type="button" data-en-mode="xray" aria-pressed="false">X-Ray Piston &amp; Katup</button>
            <button type="button" data-en-mode="explode" aria-pressed="false">Terurai</button>
            <button type="button" id="en-focus-dist">Fokus Distributor</button>
            <button type="button" id="en-labels" aria-pressed="false">Penanda</button>
            <button type="button" id="en-home-view">Atur ulang kamera</button>
          </div>
          <div class="svc-inspect-bar">
            <label>Jarak terurai
              <input id="en-explode-range" type="range" min="0" max="100" step="5" value="0" />
              <output id="en-explode-val">0%</output>
            </label>
            <label>Fokus bagian
              <select id="en-part-focus"><option value="-1">Semua bagian</option></select>
            </label>
          </div>
          <div id="svc-model" aria-label="Model 3D Trainer Mesin Bensin"><span>Memuat model 3D trainer bensin...</span></div>
          <div id="mode-note">Geser untuk memutar · Aktifkan X-Ray untuk membedah gerak piston &amp; katup</div>
          <div class="svc-readings">
            <div><small>Putaran</small><strong id="en-rpm">0</strong> RPM</div>
            <div><small>Suhu Air</small><strong id="en-temp">32,0</strong> °C</div>
            <div><small>Tekanan Oli</small><strong id="en-oil">0,0</strong> bar</div>
            <div><small>Tegangan Aki</small><strong id="en-volt">12,6</strong> V</div>
          </div>
        </div>

        <div class="svc-card">
          <div class="svc-row en-speed-row">
            <h2>Putaran &amp; Engkol</h2>
            <label class="en-speed-label">Visual
              <select id="en-speed">
                <option value="0.02">0,02x</option>
                <option value="0.08" selected>0,08x</option>
                <option value="0.25">0,25x</option>
                <option value="1">1x</option>
              </select>
            </label>
          </div>
          <label class="ch-range">Putaran mesin
            <input id="en-rpm-slider" type="range" min="750" max="4500" step="50" value="900" />
            <output id="en-rpm-out">900 RPM</output>
          </label>
          <div class="ch-buttons">
            <button type="button" id="en-turn-15">Engkol +15°</button>
            <button type="button" id="en-turn-90">Engkol +90°</button>
          </div>
        </div>

        <div class="svc-card">
          <div class="svc-row">
            <h2>Distributor &amp; Pengapian</h2>
            <span class="en-sub-meta" id="en-dwell-badge">Dwell 52°</span>
          </div>
          <span class="el-sub-label">Tutup Distributor</span>
          <div class="cap-seg-row" role="group" aria-label="Posisi tutup distributor">
            <button type="button" data-en-cap="closed" aria-pressed="true">Tertutup</button>
            <button type="button" data-en-cap="transparent" aria-pressed="false">Transparan</button>
            <button type="button" data-en-cap="open" aria-pressed="false">Terbuka</button>
          </div>
          <label class="ch-range">Celah platina
            <input id="en-gap-slider" type="range" min="0" max="0.9" step="0.05" value="0.45" />
            <output id="en-gap-out">0,45 mm</output>
          </label>
          <button type="button" id="en-condenser" class="el-cond-btn" aria-pressed="true">Kondensor: Terpasang</button>
          <span class="el-sub-label">Kabel Busi (Uji Misfire)</span>
          <div class="plug-wire-grid">
            ${[0, 1, 2, 3].map((i) => `<button type="button" data-en-plug="${i}" aria-pressed="true">S${i + 1}</button>`).join('')}
          </div>
        </div>
      </section>

      <aside class="svc-log">
        <div class="svc-card">
          <h2 id="en-mode-heading">Praktik terbimbing</h2>
          <div class="en-lamps" aria-label="Lampu indikator panel instrumen">
            <span id="lamp-battery">AKI</span>
            <span id="lamp-oil">OLI</span>
            <span id="lamp-mil">MIL</span>
            <span id="lamp-temp">TEMP</span>
          </div>
          <div class="svc-coach" id="en-coach" role="status"></div>
          <div class="ch-buttons">
            <button type="button" id="en-verify" class="recommended">Catat / Verifikasi</button>
            <button type="button" id="en-repair" hidden>Perbaiki</button>
          </div>
        </div>

        <div class="svc-card">
          <h2>Siklus 4 Langkah (1 → 3 → 4 → 2)</h2>
          <p id="en-angles">Poros engkol 0° · Poros nok 0°</p>
          <div class="en-cycle">
            ${[1, 2, 3, 4].map((n) => `<div><small>Sil. ${n}</small><b id="en-phase-${n}">—</b><span id="en-valve-${n}">In 0 · Ex 0</span></div>`).join('')}
          </div>
        </div>
      </aside>
    </div>
  </main>`);
  const releaseWorkbench = mountWorkbench(host, 'engine_stand');

  const unbindEnv = bindGlobalEnvMenus(host);
  const ignBtns = host.querySelectorAll('[data-en-ign]');
  const startBtn = $('en-ign-start');
  const startProg = $('en-ign-progress');
  const modeBtns = host.querySelectorAll('[data-en-mode]');
  const capBtns = host.querySelectorAll('[data-en-cap]');
  const plugBtns = host.querySelectorAll('[data-en-plug]');
  let capMode = 'closed';

  function telemetry() {
    const s = bench.sample();
    $('en-rpm').textContent = fmt(s.rpm);
    $('en-temp').textContent = fmt(s.coolantTemp, 1);
    $('en-oil').textContent = fmt(s.oilPressure, 1);
    $('en-volt').textContent = fmt(s.batteryVolt, 1);
    $('en-angles').textContent = `Poros engkol ${fmt(s.crankDeg, 1)}° · Poros nok ${fmt(s.camDeg, 1)}°`;
    $('en-state-note').textContent = s.running
      ? (s.fanRunning ? 'Mesin menyala · Kipas radiator aktif' : 'Mesin menyala · PERINGATAN: Kipas mati')
      : s.cranking
        ? 'Cranking motor starter...'
        : `Kunci ${s.keyPos} · Mesin diam`;
    $('lamp-battery').classList.toggle('is-on-red', s.lamps.battery);
    $('lamp-oil').classList.toggle('is-on-red', s.lamps.oil);
    $('lamp-mil').classList.toggle('is-on-amber', s.lamps.checkEngine);
    $('lamp-temp').classList.toggle('is-on-red', s.lamps.overheat);

    s.cylinders.forEach((c) => {
      const ph = $('en-phase-' + c.index);
      ph.textContent = c.phase;
      ph.dataset.phase = c.phase;
      $('en-valve-' + c.index).textContent = `In ${fmt(c.intake, 1)} · Ex ${fmt(c.exhaust, 1)}`;
    });
    workshopAudio.setEngine({
      running: s.running,
      cranking: s.cranking,
      rpm: s.rpm,
      load: Math.max(0, Math.min(1, (s.rpm - 750) / 3750)),
    });
    workshopAudio.setCoolingFan(s.fanRunning, s.rpm);
  }

  function sync() {
    const s = bench.sample();
    ignBtns.forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.enIgn === bench.keyPos));
    });
    startBtn.disabled = bench.running;
    startBtn.setAttribute('aria-pressed', String(bench.cranking));
    $('en-turn-15').disabled = bench.running || bench.cranking;
    $('en-turn-90').disabled = bench.running || bench.cranking;
    $('en-rpm-slider').value = String(bench.targetRpm);
    $('en-rpm-out').textContent = `${fmt(bench.targetRpm)} RPM`;
    $('en-speed').value = String(bench.speed);
    $('en-mode-heading').textContent = bench.complete
      ? 'Pengujian terverifikasi'
      : bench.fault
        ? 'Latihan gangguan'
        : bench.repaired
          ? 'Verifikasi perbaikan'
          : 'Praktik terbimbing';
    $('en-coach').textContent = bench.message;
    const repairBtn = $('en-repair');
    repairBtn.hidden = !bench.fault;
    if (bench.fault) repairBtn.textContent = ENGINE_STAND_FAULTS[bench.fault].fixLabel;
    $('en-labels').setAttribute('aria-pressed', String(showLabels));
    $('en-part-focus').value = String(focusedPart);
    modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.enMode === mode)));
    capBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.enCap === capMode)));
    $('en-gap-slider').value = String(bench.pointGapMm);
    $('en-gap-out').textContent = `${bench.pointGapMm.toFixed(2).replace('.', ',')} mm`;
    $('en-dwell-badge').textContent = `Dwell ${s.dwellDeg}°`;
    const condBtn = $('en-condenser');
    condBtn.setAttribute('aria-pressed', String(bench.condenserConnected));
    condBtn.textContent = bench.condenserConnected ? 'Kondensor: Terpasang' : 'Kondensor: Lepas (Percik!)';
    plugBtns.forEach((b) => {
      const idx = Number(b.dataset.enPlug);
      b.setAttribute('aria-pressed', String(bench.plugWires[idx]));
    });
    telemetry();
  }

  function applyMode(nextMode) {
    mode = nextMode;
    if (mode === 'explode') {
      if (Number($('en-explode-range').value) === 0) {
        $('en-explode-range').value = String(explodePct);
        $('en-explode-val').textContent = `${explodePct}%`;
      }
      view?.setExplode(Number($('en-explode-range').value));
      view?.view('normal');
    } else {
      $('en-explode-range').value = '0';
      $('en-explode-val').textContent = '0%';
      view?.setExplode(0);
      view?.view(mode);
    }
    const noteMap = {
      normal: 'Geser untuk memutar · Aktifkan X-Ray untuk membedah gerak piston & katup',
      xray: 'Mode X-Ray aktif: blok, kepala silinder, manifold & selang transparan',
      explode: 'Tampilan terurai · geser slider jarak atau pilih Fokus bagian',
    };
    $('mode-note').textContent = noteMap[mode];
    sync();
  }

  ignBtns.forEach((b) => {
    b.onclick = () => {
      const wasRunning = bench.running;
      bench.setKeyPosition(b.dataset.enIgn);
      if (wasRunning && !bench.running) workshopAudio.playEngineStop();
      else workshopAudio.playKeyClick();
      sync();
    };
  });

  const unbindHold = bindHoldStart(startBtn, {
    holdMs: 1100,
    canStart: () => !bench.running,
    onPressStart: () => {
      preCrankPos = bench.keyPos === 'OFF' ? 'ACC' : bench.keyPos;
      bench.beginCrank();
      sync();
    },
    onProgress: (ratio) => {
      if (startProg) startProg.style.width = `${Math.round(ratio * 100)}%`;
    },
    onEngaged: () => {
      if (startProg) startProg.style.width = '0%';
      const started = bench.completeCrank();
      if (!started) workshopAudio.playK3Alarm();
      sync();
    },
    onReleaseEarly: () => {
      if (startProg) startProg.style.width = '0%';
      bench.abortCrank(preCrankPos);
      sync();
    },
  });

  $('en-fault-pick').onchange = (e) => {
    bench.reset(e.target.value || null);
    sync();
  };
  $('en-demo').onclick = () => {
    $('en-fault-pick').value = '';
    bench.reset(null);
    bench.setKeyPosition('ON');
    bench.completeCrank();
    applyMode('xray');
  };
  $('en-reset').onclick = () => {
    bench.reset($('en-fault-pick').value || null);
    focusedPart = -1;
    capMode = 'closed';
    view?.setDistributorCap?.('closed');
    view?.reset();
    applyMode('normal');
  };
  capBtns.forEach((b) => {
    b.onclick = () => {
      capMode = b.dataset.enCap;
      view?.setDistributorCap?.(capMode);
      workshopAudio.playKeyClick();
      sync();
    };
  });
  $('en-gap-slider').oninput = (e) => {
    bench.setPointGap(Number(e.target.value));
    sync();
  };
  $('en-condenser').onclick = () => {
    bench.toggleCondenser();
    workshopAudio.playKeyClick();
    sync();
  };
  plugBtns.forEach((b) => {
    b.onclick = () => {
      bench.togglePlugWire(Number(b.dataset.enPlug));
      workshopAudio.playKeyClick();
      sync();
    };
  });
  $('en-focus-dist').onclick = () => {
    if (capMode === 'closed') {
      capMode = 'open';
      view?.setDistributorCap?.('open');
    }
    view?.focusSubsystem?.('distributor');
    workshopAudio.playKeyClick();
    sync();
  };
  $('en-rpm-slider').oninput = (e) => {
    bench.setThrottleRpm(e.target.value);
    sync();
  };
  $('en-speed').onchange = (e) => {
    bench.speed = Number(e.target.value);
    sync();
  };
  $('en-turn-15').onclick = () => { bench.turnManual(15); workshopAudio.playRatchetClick(); sync(); };
  $('en-turn-90').onclick = () => { bench.turnManual(90); workshopAudio.playRatchetClick(); sync(); };
  $('en-verify').onclick = () => { bench.verify(); sync(); };
  $('en-repair').onclick = () => { bench.repair(); sync(); };
  modeBtns.forEach((b) => { b.onclick = () => applyMode(b.dataset.enMode); });

  $('en-explode-range').oninput = (e) => {
    const val = Number(e.target.value);
    explodePct = val || explodePct;
    $('en-explode-val').textContent = `${val}%`;
    if (val > 0 && mode !== 'explode') {
      mode = 'explode';
      modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.enMode === 'explode')));
    } else if (val === 0 && mode === 'explode') {
      mode = 'normal';
      modeBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.enMode === 'normal')));
    }
    view?.setExplode(val);
    sync();
  };

  $('en-part-focus').onchange = (e) => {
    focusedPart = Number(e.target.value);
    view?.focusPart(focusedPart);
  };

  $('en-labels').onclick = () => {
    showLabels = !showLabels;
    $('en-labels').setAttribute('aria-pressed', String(showLabels));
    view?.setLabels(showLabels);
  };

  $('en-home-view').onclick = () => {
    focusedPart = -1;
    $('en-part-focus').value = '-1';
    view?.reset();
  };

  let last = performance.now();
  let lastUi = 0;
  function tick(now) {
    if (disposed) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!document.hidden) {
      bench.tick(dt);
      if (now - lastUi >= 90) {
        lastUi = now;
        telemetry();
      }
    }
    rafId = requestAnimationFrame(tick);
  }
  rafId = requestAnimationFrame(tick);
  sync();

  import('./scene/engineStandScene.js').then(({ engineStandScene }) => {
    if (disposed) return null;
    return engineStandScene($('svc-model'), () => bench, {
      onFocusChange: (idx) => {
        focusedPart = idx;
        $('en-part-focus').value = String(idx);
      },
    });
  }).then((ready) => {
    if (!ready) return;
    if (disposed) { ready.dispose?.(); return; }
    view = ready;
    $('svc-model').querySelector('span')?.remove();
    const sel = $('en-part-focus');
    (view.parts || []).forEach((name, i) => sel.add(new Option(`${i + 1} · ${name}`, String(i))));
    applyMode(mode);
    opts.onReady?.();
  }).catch((error) => {
    if (disposed) return;
    console.error(error);
    $('svc-model').textContent = 'Model 3D tidak tersedia. Pengukuran & kunci kontak tetap aktif.';
    host.querySelector('.svc-modes').hidden = true;
    host.querySelector('.svc-inspect-bar').hidden = true;
    opts.onReady?.();
  });

  return () => {
    disposed = true;
    if (rafId) cancelAnimationFrame(rafId);
    workshopAudio.stopAllLoops();
    unbindHold?.();
    releaseWorkbench();
    unbindEnv?.();
    view?.dispose?.();
    view = null;
  };
}
