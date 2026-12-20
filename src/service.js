import {mountWorkbench} from './workbench.js';
// src/service.js
import { ServiceBench, jobs, steps, actions, tools } from './core/acService.js';
import { header } from './catalog.js';
import { bindGlobalEnvMenus, renderEnvSelectorMarkup } from './shell.js';
import { bindHoldStart } from './core/ignitionHold.js';
import { workshopAudio } from './audio/workshopAudio.js';

const $ = (id) => document.getElementById(id);
const fmt = (value) => Number(value.toFixed(2)).toLocaleString('id-ID');
const options = (items) => Object.entries(items).map(([id, title]) => `<option value="${id}">${title}</option>`).join('');

const HOSE_META = [
  { key: 'blue', label: 'Selang Biru', targets: [['lp', 'Port LP'], ['hp', 'Port HP']] },
  { key: 'red', label: 'Selang Merah', targets: [['lp', 'Port LP'], ['hp', 'Port HP']] },
  { key: 'yellow', label: 'Selang Kuning', targets: Object.entries(tools) },
];

const units = { lp: 'psi', hp: 'psi', temp: '°C', rpm: 'RPM', mass: 'g', recovered: 'g', supply: 'g', mbar: 'mbar' };
const labels = { lp: 'Tekanan LP', hp: 'Tekanan HP', temp: 'Suhu kisi', rpm: 'Poros', mass: 'Sistem', recovered: 'Recovery', supply: 'Timbangan', mbar: 'Vakum abs.' };

function metrics(list) {
  return list.map((k) => `<div><small>${labels[k]}</small><strong id="stat-${k}">—</strong> ${units[k]}</div>`).join('');
}

function comparison(bench) {
  return `<table><thead><tr><th>Pengukuran</th><th>Awal</th><th>Akhir</th></tr></thead><tbody>${['mass', 'lp', 'hp', 'temp', 'rpm'].map((k) => `<tr><td>${labels[k]} (${units[k]})</td>${[bench.before, bench.after].map((s) => `<td>${s ? fmt(s[k]) : '—'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function hoseCardMarkup(meta) {
  return `<div class="hose-card ${meta.key}" data-hose-card="${meta.key}">
    <div class="hose-card-head">
      <span class="hose-dot"></span>
      <strong>${meta.label}</strong>
      <span class="hose-status" id="hose-status-${meta.key}">Lepas</span>
    </div>
    <div class="hose-actions">
      ${meta.targets.map(([id, title]) => `<button type="button" data-connect="${meta.key}:${id}" aria-pressed="false">${title}</button>`).join('')}
      <button type="button" data-connect="${meta.key}:" class="hose-detach" title="Lepas selang">Lepas</button>
    </div>
  </div>`;
}

export function service(host = document.body, opts = {}) {
  const embedded = host !== document.body;
  let bench = new ServiceBench();
  workshopAudio.preload(['key_click', 'starter_crank', 'engine_idle', 'engine_stop', 'coupler_snap', 'valve_turn', 'vacuum_pump', 'recovery_unit', 'gas_hiss', 'ac_fan', 'solenoid_clack', 'k3_alarm']);
  let prevError = bench.error;
  let prevClutchRpm = 0;
  let scene = null;
  let disposed = false;
  let keyPos = 'OFF'; // OFF | ACC | ON | START
  let preCrankPos = 'ACC';
  let selectedSource = null;
  let display = 'real';
  let explodePct = 65;
  let showLabels = false;
  let focusedPart = -1;
  let timer = 0;

  document.title = 'AC05 Simulator Servis AC 3D | Wiroto Labs';
  host.insertAdjacentHTML('afterbegin', (embedded ? '' : header('Air Conditioning Lab')) + `
    <main class="lab-wrap svc">
      <div class="svc-top">
        <div>
          <h1>AC05 Simulator Servis AC 3D</h1>
          <small>R-134a · Selang kaku port-ke-port · SOP LP/HP &amp; K3</small>
        </div>
        <div class="svc-top-actions">
          ${renderEnvSelectorMarkup()}
          <label class="svc-job-pick">Lembar kerja
            <select id="job">${options(Object.fromEntries(jobs.map((j, i) => [j.id, (i + 1).toString().padStart(2, '0') + ' · ' + j.title])))}</select>
          </label>
          <button id="restart" type="button">Ulangi</button>
        </div>
      </div>
      <div class="svc-layout">
        <section class="svc-work">
          <div class="svc-drive svc-ignition-bar">
            <div class="ign-switch" role="group" aria-label="Kunci kontak 4 posisi">
              <span class="ign-label">Kunci Kontak</span>
              <button type="button" data-ign="OFF" aria-pressed="true">OFF</button>
              <button type="button" data-ign="ACC" aria-pressed="false">ACC</button>
              <button type="button" data-ign="ON" aria-pressed="false">ON</button>
              <button type="button" id="btn-ign-start" class="ign-start-btn" aria-pressed="false">
                <span>START [Tahan]</span>
                <span class="ign-progress" id="ign-progress"></span>
              </button>
            </div>
            <button id="ac" type="button" aria-pressed="false">A/C OFF</button>
            <span id="transmission"></span>
          </div>

          <div class="svc-visual">
            <div class="svc-modes">
              ${Object.entries({ real: '3D', flow: 'Aliran', thermal: 'Termal', xray: 'X-Ray', explode: 'Terurai' }).map(([id, t]) => `<button type="button" data-mode="${id}" aria-pressed="${id === 'real'}">${t}</button>`).join('')}
              <button id="svc-labels" type="button" aria-pressed="false">Penanda</button>
              <button id="home-view" type="button">Atur ulang kamera</button>
            </div>
            <div class="svc-inspect-bar">
              <label>Jarak terurai
                <input id="svc-explode-range" type="range" min="0" max="100" step="5" value="0" />
                <output id="svc-explode-val">0%</output>
              </label>
              <label>Fokus bagian
                <select id="svc-part-focus"><option value="-1">Semua bagian</option></select>
              </label>
            </div>
            <div id="svc-model" aria-label="Rakitan servis AC 3D"><span>Memuat model 3D trainer AC…</span></div>
            <div id="mode-note">Klik nepel manifold lalu klik port tujuan untuk memasang selang kaku · Geser untuk memutar</div>
            <div class="svc-readings">${metrics(['lp', 'hp', 'temp', 'rpm'])}</div>
          </div>

          <div class="svc-mass">${metrics(['mass', 'recovered', 'supply', 'mbar'])}</div>

          <div class="svc-card">
            <div class="svc-row svc-manifold-head">
              <h2>Manifold &amp; Selang</h2>
              <button type="button" id="btn-flip-cylinder" class="cylinder-btn" aria-pressed="false">
                Tabung: Tegak (LP)
              </button>
            </div>
            <div class="hose-cards-grid">
              ${HOSE_META.map(hoseCardMarkup).join('')}
            </div>
            <div class="svc-grid svc-valves-row">
              <button class="blue" id="lp" type="button"></button>
              <button class="red" id="hp" type="button"></button>
              <label class="svc-dose">Dosis (g)<input id="dose" type="number" value="500" step="1" min="1" max="750"></label>
            </div>
            <div class="svc-ops">${['read', 'recover', 'pump', 'hold', 'charge', 'check', 'scan', 'fix'].map((k) => `<button type="button" data-op="${k}">${actions[k]}</button>`).join('')}</div>
          </div>
        </section>

        <aside class="svc-log">
          <div class="svc-card">
            <div class="svc-row"><h2>Progres servis</h2><b id="score"></b></div>
            <p id="goal"></p>
            <ol id="step-list">${steps.map((name, i) => `<li><span>${i + 1}</span>${name}</li>`).join('')}</ol>
            <div class="svc-coach"><b id="upnext"></b><p id="advice"></p></div>
            <div id="svc-status" role="status"></div>
            <div id="in-progress" hidden><progress id="transfer" max="1"></progress><button id="stop" type="button">Hentikan</button></div>
            <div id="trace" hidden></div>
            <details><summary>Target, SOP LP/HP &amp; aturan K3</summary>
              <p>Isi 500 ± 5 g, LP 26–36 psi, HP 155–195 psi, suhu kisi ≤ 10 °C, poros 1.500 RPM, kipas aktif, dan kenaikan uji tahan &lt; 1 mbar.</p>
              <p>Pengisian sisi <strong>LP</strong>: tabung tegak (fase gas). Pengisian sisi <strong>HP</strong>: mesin wajib mati dan tabung terbalik (fase cair). Pelanggaran K3 (<em>backflow</em> / <em>liquid slugging</em>) memotong nilai 5 poin.</p>
            </details>
          </div>
          <div class="svc-card">
            <h2>Bukti pengukuran</h2>
            <div id="compare"></div>
            <button id="report" type="button">Unduh laporan JSON</button>
            <details><summary>Riwayat tindakan</summary><ol id="events"></ol></details>
          </div>
        </aside>
      </div>
    </main>`);
  const releaseWorkbench = mountWorkbench(host, 'service');

  const unbindEnv = bindGlobalEnvMenus(host);
  const ignButtons = host.querySelectorAll('[data-ign]');
  const startBtn = $('btn-ign-start');
  const startProg = $('ign-progress');
  const modeButtons = host.querySelectorAll('[data-mode]');
  const opButtons = host.querySelectorAll('.svc-ops button');
  const connectButtons = host.querySelectorAll('[data-connect]');
  const checkSvg = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="3 8.5 6.5 12 13 4.5"/></svg>';

  function telemetry() {
    const s = bench.snapshot();
    $('transmission').textContent = !s.driveRpm
      ? (keyPos === 'ACC' ? 'ACC aktif · Mesin mati' : keyPos === 'ON' ? 'Kontak ON · Mesin mati' : 'Mesin mati · Poros diam')
      : s.rpm
        ? 'Kopling terhubung · 1.500 RPM'
        : 'Puli bebas · Poros diam';
    for (const k in units) {
      const v = (k === 'lp' || k === 'hp') && !bench.connected ? null : s[k];
      const text = v === null ? '—' : fmt(v);
      if ($('stat-' + k).textContent !== text) $('stat-' + k).textContent = text;
    }
    if (bench.busy) $('transfer').value = bench.busy.elapsed / bench.busy.duration;
    const note = {
      real: selectedSource
        ? `Sumber selang ${selectedSource.toUpperCase()} dipilih · klik port tujuan yang berdenyut.`
        : 'Klik nepel manifold lalu klik port tujuan untuk memasang selang kaku · Geser untuk memutar',
      flow: s.rpm ? 'Titik bergerak menandai arah aliran refrigeran simulasi.' : 'Aliran berhenti saat poros diam.',
      thermal: s.rpm ? 'Merah · sisi panas / Biru · sisi dingin / Kisi ' + fmt(s.temp) + ' °C' : 'Penggerak berhenti · suhu kisi ' + fmt(s.temp) + ' °C',
      xray: 'Rangka, pelindung sabuk, & rumah kompresor transparan · putar untuk inspeksi',
      explode: 'Tampilan terurai · geser slider jarak atau pilih Fokus bagian',
    }[display];
    if ($('mode-note').textContent !== note) $('mode-note').textContent = note;
    if (bench.error && bench.error !== prevError) workshopAudio.playK3Alarm();
    prevError = bench.error;
    if (bench.running && s.rpm !== prevClutchRpm) workshopAudio.playSolenoidClack();
    prevClutchRpm = s.rpm;
    const busyKey = bench.busy?.key;
    workshopAudio.setEngine({
      running: bench.running,
      cranking: keyPos === 'START' && !bench.running,
      rpm: s.driveRpm || (bench.running ? 1500 : 0),
      load: bench.acOn ? 0.45 : 0.2,
    });
    workshopAudio.setCoolingFan(s.fan, s.driveRpm || 1500);
    workshopAudio.setAcTools({
      vacuum: busyKey === 'pump',
      recovery: busyKey === 'recover',
      charging: busyKey === 'charge',
    });
    $('trace').hidden = !bench.holdTrace.length;
    if (bench.holdTrace.length) {
      const arr = bench.holdTrace;
      const path = arr.map((v, i) => [i * 250 / Math.max(1, arr.length - 1), 42 - Math.min(40, v)].join(',')).join(' ');
      $('trace').innerHTML = `<small>Uji tahan · ${fmt(arr[0])} → ${fmt(arr.at(-1))} mbar</small><svg viewBox="0 0 250 46"><path d="M0 42H250" stroke="#bccbd9"/><polyline points="${path}" fill="none" stroke="#127c86" stroke-width="2"/></svg>`;
    }
  }

  function sync() {
    if (bench.running && keyPos !== 'ON') keyPos = 'ON';
    if (!bench.running && keyPos === 'START') keyPos = 'ON';

    ignButtons.forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.ign === keyPos));
      b.disabled = Boolean(bench.busy);
    });
    if (startBtn) {
      startBtn.disabled = Boolean(bench.busy || bench.running);
      startBtn.setAttribute('aria-pressed', String(keyPos === 'START'));
    }
    $('ac').textContent = bench.acOn ? 'A/C ON' : 'A/C OFF';
    $('ac').setAttribute('aria-pressed', String(bench.acOn));
    $('ac').disabled = Boolean(bench.busy || !bench.running);

    const flipBtn = $('btn-flip-cylinder');
    flipBtn.textContent = bench.cylinderInverted ? 'Tabung: Terbalik (HP)' : 'Tabung: Tegak (LP)';
    flipBtn.setAttribute('aria-pressed', String(bench.cylinderInverted));
    flipBtn.disabled = Boolean(bench.busy || bench.complete);

    for (const meta of HOSE_META) {
      const connectedTo = bench.ports[meta.key];
      const statusEl = $('hose-status-' + meta.key);
      if (statusEl) {
        statusEl.textContent = connectedTo ? (tools[connectedTo] || connectedTo.toUpperCase()) : 'Lepas';
      }
      const card = host.querySelector(`[data-hose-card="${meta.key}"]`);
      if (card) card.classList.toggle('is-selected', selectedSource === meta.key);
    }
    connectButtons.forEach((btn) => {
      const [hoseKey, targetPort] = btn.dataset.connect.split(':');
      const active = bench.ports[hoseKey] === targetPort && targetPort !== '';
      btn.setAttribute('aria-pressed', String(active));
      btn.disabled = Boolean(bench.busy || bench.complete);
    });

    for (const k in bench.valves) {
      $(k).textContent = 'Katup ' + k.toUpperCase() + ' · ' + (bench.valves[k] ? 'Buka' : 'Tutup');
      $(k).setAttribute('aria-pressed', String(bench.valves[k]));
      $(k).disabled = Boolean(bench.busy || bench.complete);
    }
    $('dose').disabled = Boolean(bench.busy || bench.complete);

    $('goal').textContent = bench.job.goal;
    $('score').textContent = bench.points + '/100';
    const flags = bench.progress;
    Array.from($('step-list').children).forEach((li, i) => {
      li.className = flags[i] ? 'passed' : i === flags.indexOf(false) ? 'current' : '';
      li.firstChild.innerHTML = flags[i] ? checkSvg : String(i + 1);
    });
    $('upnext').textContent = bench.complete ? 'Servis terverifikasi' : bench.busy ? actions[bench.busy.key] + ' berlangsung' : 'Berikutnya · ' + actions[bench.next];
    $('advice').textContent = bench.advice;
    $('advice').hidden = bench.message === bench.advice;
    $('svc-status').textContent = bench.message;
    $('svc-status').className = bench.error ? 'warning' : '';
    $('events').replaceChildren(...bench.history.slice().reverse().map((e) => {
      const li = document.createElement('li');
      li.textContent = e.message;
      return li;
    }));
    $('compare').innerHTML = comparison(bench);
    $('report').disabled = !bench.before || Boolean(bench.busy);
    $('in-progress').hidden = !bench.busy;
    opButtons.forEach((el) => {
      el.disabled = Boolean(bench.busy || bench.complete);
      el.classList.toggle('recommended', el.dataset.op === bench.next);
    });
    $('svc-labels').setAttribute('aria-pressed', String(showLabels));
    $('svc-part-focus').value = String(focusedPart);
    telemetry();
  }

  function reset(id) {
    if (bench.history.length && !bench.complete && !confirm('Mulai ulang dan hapus catatan percobaan ini?')) {
      $('job').value = bench.job.id;
      return;
    }
    clearInterval(timer);
    bench = new ServiceBench(id);
    prevError = bench.error;
    prevClutchRpm = 0;
    keyPos = 'OFF';
    selectedSource = null;
    $('dose').value = 500;
    sync();
  }

  $('job').onchange = (e) => reset(e.target.value);
  $('restart').onclick = () => reset(bench.job.id);
  $('btn-flip-cylinder').onclick = () => {
    if (bench.toggleCylinder()) workshopAudio.playKeyClick();
    sync();
  };

  ignButtons.forEach((btn) => {
    btn.onclick = () => {
      const next = btn.dataset.ign;
      const wasRunning = bench.running;
      if (next === 'OFF') {
        bench.setEngineRunning(false);
        keyPos = 'OFF';
      } else {
        if (bench.running && next === 'ACC') bench.setEngineRunning(false);
        keyPos = next;
        bench.note(`Kunci kontak pada posisi ${next}. Tahan START untuk menghidupkan mesin.`);
      }
      if (wasRunning && !bench.running) workshopAudio.playEngineStop();
      else workshopAudio.playKeyClick();
      sync();
    };
  });

  const unbindHold = bindHoldStart(startBtn, {
    holdMs: 1100,
    canStart: () => !bench.busy && !bench.running,
    onPressStart: () => {
      preCrankPos = keyPos === 'ON' ? 'ON' : 'ACC';
      keyPos = 'START';
      bench.note('Memutar motor starter... tahan kunci di posisi START hingga mesin menyala.');
      sync();
    },
    onProgress: (ratio) => {
      if (startProg) startProg.style.width = `${Math.round(ratio * 100)}%`;
    },
    onEngaged: () => {
      if (startProg) startProg.style.width = '0%';
      const ok = bench.setEngineRunning(true);
      keyPos = ok ? 'ON' : preCrankPos;
      sync();
    },
    onReleaseEarly: () => {
      if (startProg) startProg.style.width = '0%';
      keyPos = preCrankPos;
      bench.note('Tahan kunci di posisi START hingga mesin menyala.', true);
      sync();
    },
  });

  $('ac').onclick = () => {
    bench.power('ac');
    sync();
  };

  connectButtons.forEach((btn) => {
    btn.onclick = () => {
      const [hoseKey, targetPort] = btn.dataset.connect.split(':');
      if (bench.connect(hoseKey, targetPort)) workshopAudio.playCouplerSnap();
      selectedSource = null;
      sync();
    };
  });

  for (const key in bench.valves) {
    $(key).onclick = () => {
      if (bench.toggle(key)) workshopAudio.playValveTurn();
      sync();
    };
  }
  $('stop').onclick = () => {
    bench.stop();
    sync();
  };

  opButtons.forEach((el) => {
    el.onclick = () => {
      bench.dose = Number($('dose').value);
      bench.start(el.dataset.op);
      sync();
      if (bench.busy) {
        clearInterval(timer);
        let last = performance.now();
        timer = setInterval(() => {
          if (disposed) return;
          const now = performance.now();
          bench.tick((now - last) / 1000);
          last = now;
          if (!bench.busy) {
            clearInterval(timer);
            sync();
          } else {
            telemetry();
          }
        }, 100);
      }
    };
  });

  $('report').onclick = () => {
    const result = {
      job: bench.job.title,
      complete: bench.complete,
      score: bench.points,
      cylinderInverted: bench.cylinderInverted,
      before: bench.before,
      after: bench.after,
      units,
      history: bench.history,
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
    a.download = 'Wiroto-AC-' + bench.job.id + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };

  function show(mode) {
    display = mode;
    modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    if (mode === 'explode') {
      if (Number($('svc-explode-range').value) === 0) {
        $('svc-explode-range').value = String(explodePct);
        $('svc-explode-val').textContent = `${explodePct}%`;
      }
      scene?.setExplode(Number($('svc-explode-range').value));
      scene?.view('real');
    } else {
      $('svc-explode-range').value = '0';
      $('svc-explode-val').textContent = '0%';
      scene?.setExplode(0);
      scene?.view(mode);
    }
    telemetry();
  }
  modeButtons.forEach((b) => { b.onclick = () => show(b.dataset.mode); });

  $('svc-explode-range').oninput = (e) => {
    const val = Number(e.target.value);
    explodePct = val || explodePct;
    $('svc-explode-val').textContent = `${val}%`;
    if (val > 0 && display !== 'explode') {
      display = 'explode';
      modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === 'explode')));
    } else if (val === 0 && display === 'explode') {
      display = 'real';
      modeButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === 'real')));
    }
    scene?.setExplode(val);
    telemetry();
  };

  $('svc-part-focus').onchange = (e) => {
    focusedPart = Number(e.target.value);
    scene?.focusPart(focusedPart);
  };

  $('svc-labels').onclick = () => {
    showLabels = !showLabels;
    $('svc-labels').setAttribute('aria-pressed', String(showLabels));
    scene?.setLabels(showLabels);
  };

  $('home-view').onclick = () => {
    focusedPart = -1;
    $('svc-part-focus').value = '-1';
    scene?.reset();
  };

  $('job').value = bench.job.id;
  $('dose').value = bench.dose;
  sync();

  import('./scene/serviceScene.js').then(({ mountBench }) => {
    if (disposed) return null;
    return mountBench($('svc-model'), () => bench, {
      onPortConnect: (hoseKey, targetPort) => {
        if (bench.connect(hoseKey, targetPort)) workshopAudio.playCouplerSnap();
        selectedSource = null;
        sync();
      },
      onSelectionChange: (hoseKey) => {
        selectedSource = hoseKey;
        sync();
      },
      onFocusChange: (idx) => {
        focusedPart = idx;
        $('svc-part-focus').value = String(idx);
      },
    });
  }).then((view) => {
    if (!view) return;
    if (disposed) {
      view.dispose?.();
      return;
    }
    scene = view;
    $('svc-model').querySelector('span')?.remove();
    const sel = $('svc-part-focus');
    (view.parts || []).forEach((name, i) => sel.add(new Option(`${i + 1} · ${name}`, String(i))));
    show(display);
    opts.onReady?.();
  }).catch((error) => {
    if (disposed) return;
    console.warn(error);
    $('svc-model').textContent = 'Model 3D tidak tersedia. Periksa WebGL 2. Alat dan lembar kerja tetap bisa digunakan.';
    host.querySelector('.svc-modes').hidden = true;
    host.querySelector('.svc-inspect-bar').hidden = true;
    $('mode-note').hidden = true;
    opts.onReady?.();
  });

  return () => {
    disposed = true;
    clearInterval(timer);
    workshopAudio.stopAllLoops();
    unbindHold?.();
    releaseWorkbench();
    unbindEnv?.();
    scene?.dispose?.();
    scene = null;
  };
}
