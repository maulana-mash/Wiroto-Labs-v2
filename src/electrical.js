import { mountWorkbench } from './workbench.js';
import { header } from './catalog.js';
import { ElectricalTrainer, electricalJobs } from './core/engineElectrical.js';
import { bindGlobalEnvMenus, renderEnvSelectorMarkup } from './shell.js';
import { bindHoldStart } from './core/ignitionHold.js';
import { workshopAudio } from './audio/workshopAudio.js';

const $ = (id) => document.getElementById(id);
const voltage = (v) => (Math.abs(v) < 0.005 ? '0,00' : v.toFixed(2).replace('.', ','));
const fmtInt = (n) => Math.round(n).toLocaleString('id-ID');

const CAP_CYCLE = ['closed', 'transparent', 'open'];
const EN_CODES = { starter: 'EN02', charging: 'EN03', ignition: 'EN04' };

export function electrical(id, host = document.body, opts = {}) {
  const lab = new ElectricalTrainer(id);
  const { job } = lab;
  const displayTitle = id === 'ignition' ? 'Pengapian & Distributor' : job.title;
  workshopAudio.preload(['solenoid_clack', 'starter_crank', 'alternator_whine', 'spark_arc', 'engine_idle', 'engine_rev', 'engine_stop', 'key_click']);

  const embedded = host !== document.body;
  let view = null;
  let disposed = false;
  let unbindHold = null;
  let unbindEnv = null;
  let rafId = 0;

  const options = {
    focus: -1,
    labels: true,
    explode: false,
    distance: 65,
    viewMode: 'engine', // 'engine' | 'detail'
    capMode: 'closed',  // 'closed' | 'transparent' | 'open'
    xray: id === 'ignition',
  };

  document.title = `${EN_CODES[id] || 'EN'} ${displayTitle} | Wiroto Labs`;

  const extraControlMarkup = id === 'charging'
    ? `<div class="svc-card">
        <div class="svc-row"><h2>Putaran Mesin &amp; Alternator</h2></div>
        <label class="ch-range">Putaran RPM
          <input type="range" id="el-rpm-slider" min="750" max="4500" step="50" value="1500" />
          <output id="el-rpm-out">1.500 RPM</output>
        </label>
        <p class="panel-hint">Naikkan RPM untuk mengamati perubahan tegangan &amp; arus pengisian ke aki.</p>
      </div>`
    : id === 'ignition'
      ? `<div class="svc-card">
          <div class="svc-row">
            <h2>Distributor &amp; Platina</h2>
            <span class="en-sub-meta" id="el-dwell-badge">Dwell 52°</span>
          </div>
          <label class="ch-range">Putaran RPM
            <input type="range" id="el-rpm-slider" min="750" max="4500" step="50" value="1500" />
            <output id="el-rpm-out">1.500 RPM</output>
          </label>
          <span class="el-sub-label">Tutup Distributor</span>
          <div class="cap-seg-row" role="group" aria-label="Posisi tutup distributor">
            <button type="button" data-el-cap="closed" aria-pressed="true">Tutup</button>
            <button type="button" data-el-cap="transparent" aria-pressed="false">Transparan</button>
            <button type="button" data-el-cap="open" aria-pressed="false">Buka</button>
          </div>
          <label class="ch-range">Celah platina
            <input type="range" id="el-gap-slider" min="0" max="0.9" step="0.05" value="0.45" />
            <output id="el-gap-out">0,45 mm</output>
          </label>
          <button type="button" id="el-condenser" class="el-cond-btn" aria-pressed="true">Kondensor: Terpasang</button>
          <span class="el-sub-label">Kabel Busi (Klik 3D / Tombol)</span>
          <div class="plug-wire-grid">
            ${[0, 1, 2, 3].map((i) => `<button type="button" data-el-plug="${i}" aria-pressed="true">S${i + 1}</button>`).join('')}
          </div>
        </div>`
      : '';

  host.insertAdjacentHTML('afterbegin', (embedded ? '' : header('Engine Lab')) + `
    <main class="lab-wrap svc power electric">
      <div class="svc-top"><div><h1>${displayTitle}</h1><small>Kelistrikan mesin · Terpadu 3D</small></div>
      <div>${renderEnvSelectorMarkup()}<button id="demo">Demo</button><button id="fault">Latihan gangguan</button><button id="clear">Reset</button></div></div>
      <div class="svc-layout"><section class="svc-work">
        <div class="svc-visual">
          <div class="svc-modes">
            <div class="view-level-row" style="width:100%">
              <button type="button" data-el-view="engine" aria-pressed="true">Konteks Mesin</button>
              <button type="button" data-el-view="detail" aria-pressed="false">Detail Komponen</button>
            </div>
            ${id === 'ignition' ? '<button type="button" id="el-xray-btn" aria-pressed="true">X-Ray Pembakaran</button>' : ''}
            <button id="explode" type="button" hidden>Terurai</button>
            <button id="labels" type="button" hidden>Penanda</button>
            <button id="home-view" type="button">Reset kamera</button>
          </div>
          <div id="svc-model"><span>Memuat model 3D mesin…</span></div>
          <div id="mode-note">Klik kabel di 3D untuk cabut-pasang · Geser untuk memutar</div>
          <div class="svc-readings"><div><small>Aki</small><strong id="vbat"></strong> V</div>
            <div><small>${job.signal}</small><strong id="speed"></strong> ${job.unit}</div>
            <div><small>Kendali</small><strong id="control"></strong></div>
            <div><small>Keluaran</small><strong id="load"></strong></div>
          </div>
        </div>
        <div class="svc-card el-view" hidden>
          <label>Fokus bagian <select id="part"><option value="-1">Semua</option></select></label>
          <label>Jarak terurai <input type="range" id="distance" min="10" max="100" step="5" value="65"><output id="space">65%</output></label>
        </div>
        <div class="svc-card">
          <div class="view-level-row">
            <button type="button" id="el-quick-engine" aria-pressed="true">Konteks Mesin</button>
            <button type="button" id="el-quick-detail" aria-pressed="false">Detail Komponen</button>
          </div>
          <div class="svc-row el-head-row"><h2>Rangkaian Kabel</h2><span class="el-wire-count" id="el-wire-count">0/5</span></div>
          <button id="key" class="el-main-key" type="button"></button>
          ${id === 'starter' ? '<button id="el-stop-engine" class="el-main-key" type="button" hidden>Matikan Mesin</button>' : ''}
          <p class="panel-hint">Klik pasangan terminal atau langsung kabel 3D.</p>
          <div id="wires">${job.links.map(([a, b], i) => `<button data-wire="${i}"><span>${a}</span><i></i><span>${b}</span><em></em></button>`).join('')}</div>
        </div>
        ${extraControlMarkup}
      </section>
      <aside class="svc-log">
        <div class="svc-card"><h2 id="mode">Praktik bebas</h2><p>${job.note}</p>
        <div class="svc-coach" id="power-note" role="status"></div></div>
        <div class="svc-card">
          <h2>Voltmeter DC</h2>
          <p class="panel-hint">Pilih titik ukur untuk membaca beda tegangan (V).</p>
          ${job.probes.map(([a, b], i) => `<div class="power-probe"><button data-measure="${i}">${a} / ${b}<b>Ukur</b></button>
            <button data-repair="${i}" aria-label="Perbaiki ${a} dan ${b}">Perbaiki</button></div>`).join('')}
          <p id="guide"></p>
        </div>
      </aside></div>
    </main>`);

  const releaseWorkbench = mountWorkbench(host, id);
  const viewBtns = host.querySelectorAll('[data-el-view]');

  const setViewMode = (next) => {
    options.viewMode = next === 'detail' ? 'detail' : 'engine';
    if (options.viewMode === 'engine') {
      options.explode = false;
      options.focus = -1;
    }
    const isDetail = options.viewMode === 'detail';
    viewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.elView === options.viewMode)));
    $('el-quick-engine')?.setAttribute('aria-pressed', String(!isDetail));
    $('el-quick-detail')?.setAttribute('aria-pressed', String(isDetail));
    const elView = host.querySelector('.el-view');
    if (elView) elView.hidden = !(isDetail && id !== 'ignition' && view?.parts?.length);
    $('explode').hidden = !(isDetail && id !== 'ignition' && view?.parts?.length);
    $('labels').hidden = !(isDetail && id !== 'ignition' && view?.parts?.length);
    if ($('el-xray-btn')) $('el-xray-btn').hidden = isDetail;
    $('mode-note').textContent = isDetail
      ? (id === 'ignition' ? 'Klik tutup distributor atau 4 kabel busi langsung di 3D' : 'Mode detail komponen · Gunakan Terurai atau Fokus bagian')
      : (id === 'ignition' ? 'Klik kabel primer, tutup distributor, atau X-Ray ruang bakar' : 'Klik kabel langsung di 3D untuk cabut-pasang · Geser untuk memutar');
    sync();
  };

  const sync = () => {
    const s = lab.solve();
    $('part').value = String(options.focus);
    $('space').textContent = `${options.distance}%`;
    for (const key of ['labels', 'explode']) $(key).setAttribute('aria-pressed', String(options[key]));
    viewBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.elView === options.viewMode)));
    $('el-quick-engine')?.setAttribute('aria-pressed', String(options.viewMode === 'engine'));
    $('el-quick-detail')?.setAttribute('aria-pressed', String(options.viewMode === 'detail'));
    view?.sync(s);

    $('vbat').textContent = voltage(s.battery);
    $('speed').textContent = String(s.signal).replace('.', ',');
    $('control').textContent = s.control ? 'Aktif' : 'Mati';
    $('load').textContent = s.active ? 'Aktif' : (lab.engineRunning ? 'Hidup' : 'Mati');
    $('key').textContent = id === 'starter'
      ? (lab.engineRunning ? 'Mesin Hidup (900 RPM)' : `Kunci START [Tahan] · ${lab.on ? 'CRANK' : 'OFF'}`)
      : `${job.control} · ${lab.on ? 'ON' : 'OFF'}`;
    $('key').setAttribute('aria-pressed', String(lab.on));
    if (id === 'starter') {
      $('key').disabled = lab.engineRunning;
      const stopBtn = $('el-stop-engine');
      if (stopBtn) stopBtn.hidden = !lab.engineRunning;
    }

    const wc = $('el-wire-count');
    if (wc) wc.textContent = `${lab.wires.size}/${job.links.length} terpasang`;
    $('mode').textContent = lab.verified ? 'Perbaikan terverifikasi' : lab.repaired ? 'Uji ulang' : lab.fault ? 'Latihan gangguan' : 'Praktik bebas';
    $('power-note').textContent = lab.message;
    $('guide').textContent = lab.fault ? 'Pilih Perbaiki pada jalur yang dicurigai setelah mengukurnya.'
      : id === 'ignition' ? 'Ubah celah platina (0,00–0,90 mm), lepas kondensor, atau cabut kabel busi S1–S4.'
        : id === 'charging' ? 'Geser RPM (750–4.500) untuk mengamati kenaikan tegangan dan arus pengisian.'
          : 'Terminal 50 mengaktifkan solenoid. Kontak B–M menyalurkan arus ke motor starter.';

    job.links.forEach((_, i) => {
      const button = document.querySelector(`[data-wire="${i}"]`);
      button.disabled = lab.fault || lab.repaired;
      button.setAttribute('aria-pressed', String(lab.wires.has(i)));
      button.querySelector('em').textContent = lab.wires.has(i) ? 'Terpasang' : 'Lepas';
    });
    job.probes.forEach((_, i) => {
      document.querySelector(`[data-measure="${i}"] b`).textContent = lab.results.has(i) ? `${voltage(lab.results.get(i))} V` : 'Ukur';
      const button = document.querySelector(`[data-repair="${i}"]`);
      button.hidden = !lab.fault;
      button.disabled = !lab.results.has(i);
    });

    if ($('el-rpm-slider')) {
      $('el-rpm-slider').value = String(lab.rpm);
      $('el-rpm-out').textContent = `${fmtInt(lab.rpm)} RPM`;
    }
    if (id === 'ignition') {
      host.querySelectorAll('[data-el-cap]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.elCap === options.capMode)));
      $('el-gap-slider').value = String(lab.pointGapMm);
      $('el-gap-out').textContent = `${lab.pointGapMm.toFixed(2).replace('.', ',')} mm`;
      $('el-dwell-badge').textContent = `Dwell ${s.dwellDeg}°`;
      const condBtn = $('el-condenser');
      condBtn.setAttribute('aria-pressed', String(lab.condenserConnected));
      condBtn.textContent = lab.condenserConnected ? 'Kondensor: Terpasang' : 'Kondensor: Lepas (Percik!)';
      host.querySelectorAll('[data-el-plug]').forEach((b) => {
        b.setAttribute('aria-pressed', String(lab.plugWires[Number(b.dataset.elPlug)]));
      });
      $('el-xray-btn')?.setAttribute('aria-pressed', String(options.xray));
    }

    if (id === 'starter') {
      workshopAudio.setElectricalLoop({ starterCrank: s.active });
      workshopAudio.setEngine({ running: lab.engineRunning, rpm: lab.engineRunning ? 900 : 0, load: 0.2 });
    } else if (id === 'charging') {
      workshopAudio.setEngine({ running: lab.on, rpm: lab.on ? lab.rpm : 0, load: 0.25 });
      workshopAudio.setElectricalLoop({ alternator: s.active });
    } else if (id === 'ignition') {
      workshopAudio.setEngine({ running: lab.on && lab.pointGapMm >= 0.15, rpm: lab.on ? lab.rpm : 0, load: 0.22 });
      workshopAudio.setElectricalLoop({ sparkArc: s.active });
    }
  };

  unbindEnv = bindGlobalEnvMenus(host);
  viewBtns.forEach((b) => { b.onclick = () => { setViewMode(b.dataset.elView); workshopAudio.playKeyClick(); }; });
  $('el-quick-engine').onclick = () => { setViewMode('engine'); workshopAudio.playKeyClick(); };
  $('el-quick-detail').onclick = () => { setViewMode('detail'); workshopAudio.playKeyClick(); };

  if (id === 'starter') {
    unbindHold = bindHoldStart($('key'), {
      holdMs: 1100,
      canStart: () => !lab.engineRunning,
      onPressStart: () => {
        lab.on = true;
        lab.results.clear();
        lab.message = 'Kunci ditahan di posisi START. Pinion mengait flywheel...';
        if (lab.solve().control) workshopAudio.playSolenoidClack();
        else workshopAudio.playKeyClick();
        sync();
      },
      onEngaged: () => {
        const s = lab.solve();
        if (s.active) {
          lab.engineRunning = true;
          lab.on = false;
          lab.message = 'Mesin berhasil menyala (900 RPM). Klik Matikan Mesin untuk menguji starter kembali.';
        } else {
          lab.on = false;
          lab.message = lab.fault ? 'Kontak solenoid bermasalah: hanya bunyi clack, motor starter tidak berputar.' : 'Starter belum terhubung penuh. Periksa 5 kabel rangkaian.';
          workshopAudio.playK3Alarm();
        }
        sync();
      },
      onReleaseEarly: () => {
        lab.on = false;
        lab.message = 'Kunci START dilepas terlalu cepat. Tahan sekitar 1,1 detik hingga mesin hidup.';
        sync();
      },
    });
    $('el-stop-engine').onclick = () => {
      lab.engineRunning = false;
      lab.on = false;
      lab.message = 'Mesin dimatikan. Tahan START untuk menguji starter lagi.';
      workshopAudio.playEngineStop();
      sync();
    };
  } else {
    $('key').onclick = () => {
      lab.on = !lab.on;
      lab.results.clear();
      lab.message = lab.on ? 'Kendali aktif. Lakukan pengukuran.' : 'Kendali dimatikan.';
      workshopAudio.playKeyClick();
      sync();
    };
  }

  $('demo').onclick = () => {
    lab.reset();
    lab.demo();
    lab.message = 'Rangkaian normal aktif. Bandingkan hasil ukur saat kendali ON dan OFF.';
    workshopAudio.playKeyClick();
    sync();
  };
  $('fault').onclick = () => { lab.reset(true); workshopAudio.playKeyClick(); sync(); };
  $('clear').onclick = () => {
    lab.reset();
    options.explode = false;
    options.focus = -1;
    options.labels = true;
    options.capMode = 'closed';
    view?.setCapMode?.('closed');
    view?.reset();
    workshopAudio.playKeyClick();
    sync();
  };
  $('home-view').onclick = () => { options.focus = -1; view?.reset(); sync(); };
  $('part').onchange = () => { options.focus = Number($('part').value); sync(); };
  $('distance').oninput = () => { options.distance = Number($('distance').value); options.explode = true; options.focus = -1; sync(); };
  for (const key of ['explode', 'labels']) $(key).onclick = () => { options[key] = !options[key]; options.focus = -1; sync(); };

  if ($('el-rpm-slider')) {
    $('el-rpm-slider').oninput = (e) => {
      lab.setRpm(Number(e.target.value));
      sync();
    };
  }
  if (id === 'ignition') {
    $('el-xray-btn').onclick = () => { options.xray = !options.xray; workshopAudio.playKeyClick(); sync(); };
    host.querySelectorAll('[data-el-cap]').forEach((b) => {
      b.onclick = () => {
        options.capMode = b.dataset.elCap;
        view?.setCapMode?.(options.capMode);
        workshopAudio.playKeyClick();
        sync();
      };
    });
    $('el-gap-slider').oninput = (e) => {
      lab.setPointGap(Number(e.target.value));
      lab.message = `Celah platina ${lab.pointGapMm.toFixed(2).replace('.', ',')} mm (dwell ${lab.solve().dwellDeg}°).`;
      sync();
    };
    $('el-condenser').onclick = () => {
      lab.toggleCondenser();
      lab.message = lab.condenserConnected ? 'Kondensor terpasang: percikan platina teredam.' : 'Kondensor dilepas: loncatan api muncul di platina!';
      workshopAudio.playKeyClick();
      sync();
    };
    host.querySelectorAll('[data-el-plug]').forEach((b) => {
      b.onclick = () => {
        const idx = Number(b.dataset.elPlug);
        lab.togglePlugWire(idx);
        lab.message = lab.plugWires[idx] ? `Kabel busi Sil. ${idx + 1} dipasang.` : `Kabel busi Sil. ${idx + 1} dicabut (misfire).`;
        workshopAudio.playKeyClick();
        sync();
      };
    });
  }

  const toggleWireAndNote = (idx) => {
    if (lab.fault || lab.repaired) {
      lab.message = 'Selesaikan diagnosis gangguan atau klik Reset sebelum melepas kabel.';
      sync();
      return;
    }
    lab.toggleWire(idx);
    lab.message = `${lab.wires.size} dari ${job.links.length} kabel terpasang.${lab.wires.size === job.links.length ? ' Aktifkan kendali untuk menguji sistem.' : ''}`;
    workshopAudio.playKeyClick();
    sync();
  };

  document.querySelectorAll('[data-wire]').forEach((b) => {
    b.onclick = () => toggleWireAndNote(Number(b.dataset.wire));
  });
  for (const key of ['measure', 'repair']) {
    document.querySelectorAll(`[data-${key}]`).forEach((b) => {
      b.onclick = () => { lab[key](Number(b.dataset[key])); workshopAudio.playKeyClick(); sync(); };
    });
  }

  let last = performance.now();
  const loop = (now) => {
    if (disposed) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!document.hidden) lab.tick(dt);
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);
  sync();

  import('./scene/engineElectrical3dScene.js').then(({ engineElectrical3dScene }) => {
    if (disposed) return null;
    return engineElectrical3dScene($('svc-model'), lab, options, {
      onToggleWire: toggleWireAndNote,
      onToggleCap: () => {
        const nextIdx = (CAP_CYCLE.indexOf(options.capMode) + 1) % CAP_CYCLE.length;
        options.capMode = CAP_CYCLE[nextIdx];
        view?.setCapMode?.(options.capMode);
        lab.message = `Tutup distributor: ${options.capMode === 'open' ? 'Terbuka' : options.capMode === 'transparent' ? 'Transparan' : 'Tertutup'}.`;
        workshopAudio.playKeyClick();
        sync();
      },
      onTogglePlug: (idx) => {
        lab.togglePlugWire(idx);
        lab.message = lab.plugWires[idx] ? `Kabel busi Sil. ${idx + 1} dipasang.` : `Kabel busi Sil. ${idx + 1} dicabut.`;
        workshopAudio.playKeyClick();
        sync();
      },
      onSync: sync,
    });
  }).then((ready) => {
    if (!ready) return;
    if (disposed) { ready.dispose?.(); return; }
    view = ready;
    $('svc-model').querySelector('span')?.remove();
    if (view.parts?.length) {
      view.parts.forEach((name, i) => $('part').add(new Option(name, String(i))));
    }
    setViewMode(options.viewMode);
    opts.onReady?.();
  }).catch((error) => {
    if (disposed) return;
    console.warn(error);
    $('svc-model').textContent = '3D tidak tersedia. Periksa WebGL 2. Rangkaian tetap aktif.';
    $('home-view').hidden = true;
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
