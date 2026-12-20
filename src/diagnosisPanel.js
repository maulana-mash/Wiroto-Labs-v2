import { cases, points, Diagnosis } from './core/diagnosis.js';

const progressKey = 'wiroto.ac04.scores.v1';
const fmt = value => value.toFixed(2).replace('.', ',') + ' V';
const number = i => String(i + 1).padStart(2, '0');

export class DiagnosisPanel {
  constructor(app) {
    this.app = app;
    this.el = document.getElementById('diagnosis-panel');
    this.status = document.getElementById('diagnosis-status');
    this.best = {};
    try {
      const scores = JSON.parse(localStorage.getItem(progressKey) || '{}');
      for (const {fault} of cases) {
        if (Number.isInteger(scores[fault]) && scores[fault] > 0 && scores[fault] <= 100) {
          this.best[fault] = scores[fault];
        }
      }
    } catch { /* Local storage is optional. */ }
    this._onClick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      const { action, index, point } = button.dataset;
      if (action === 'scores') {
        this.scoresOpen = !this.scoresOpen;
        this.render();
        this.el.querySelector('[data-action="scores"]').focus({preventScroll:true});
      }
      if (action === 'power') {
        this.run.setRunning(!this.run.running);
        app.multimeter.clearProbes();
        this.syncMeter();
        this.render();
        this.el.querySelector('[data-action="power"]')?.focus({preventScroll:true});
      }
      if (action === 'exit') { const nav=document.querySelector('.nav-item[data-module-id=ac03]'); if(nav) nav.click(); else app.selectModule('ac03'); }
      if (index !== undefined && Number(index) !== this.run.index) this.start(Number(index));
      if (point) this.measure(points.find(p => p.id === point));
      if (action === 'hint') {
        this.run.hintUsed = true;
        this.render();
      }
      if (action === 'repair') {
        this.run.repair();
        this.render();
        this.el.querySelector('[data-action="verify"]')?.focus();
      }
      if (action === 'verify') {
        const verified = this.run.verify(app.multimeter, app.cableManager.getCables());
        this.syncMeter();
        if (verified) {
          const id = this.run.exercise.fault;
          this.best[id] = Math.max(this.run.score, this.best[id] || 0);
          try { localStorage.setItem(progressKey, JSON.stringify(this.best)); }
          catch { this.sessionOnly = true; }
          this.showResults = Object.keys(this.best).length === cases.length;
        }
        this.render();
        this.el.querySelector('[data-action="next"], [data-action="retry"]')?.focus();
      }
      if (action === 'next') this.start(cases.findIndex(c => !this.best[c.fault]));
      if (action === 'retry') this.start(this.run.index);
    };
    this.el.addEventListener('click', this._onClick);
  }

  dispose() {
    if (this._onClick && this.el) {
      this.el.removeEventListener('click', this._onClick);
      this._onClick = null;
    }
  }

  start(index) {
    const { solver, multimeter, activeModule, cableManager } = this.app;
    if (index == null || index < 0) index = Math.max(0, cases.findIndex(c => !this.best[c.fault]));
    this.showResults = false;
    this.scoresOpen = false;
    multimeter.clearProbes();
    multimeter.setMode('V_DC');
    this.syncMeter();
    solver.refrigState = null;
    this.run = new Diagnosis(solver, index);
    if (!cableManager.getCables().length) {
      for (const cable of activeModule.demoWires) cableManager.addCable(cable);
      this.app._syncAfterWireChange();
    }
    this.app.hideToast();
    this.render();
    this.el.scrollTop = 0;
  }

  syncMeter() {
    this.app.activeProbePicking = null;
    this.app._syncProbeButtons();
    document.querySelectorAll('[data-dmm-mode]').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.dmmMode === 'V_DC');
    });
  }

  measure(point) {
    if (this.run.phase !== 'test') return;
    this.run.measure(point, this.app.multimeter, this.app.cableManager.getCables());
    this.syncMeter();
    this.app.hideToast();
    this.render();
    this.el.querySelector('[data-action="repair"]')?.scrollIntoView({block: 'nearest'});
  }

  telemetry(r) {
    const text = [r.compressorRpm + ' RPM', r.fanRunning ? 'Kipas hidup' : 'Kipas mati',
      'LP ' + Math.round(r.lowPressurePsi) + ' psi', 'HP ' + Math.round(r.highPressurePsi) + ' psi'];
    text.forEach((v,i) => {
      const entry = this.status.children[i];
      if (entry.textContent !== v) entry.textContent = v;
    });
  }

  render() {
    const run = this.run;
    const {index, exercise, selected, phase} = run;
    const done = Object.keys(this.best).length;
    const average = done ? Math.round(Object.values(this.best).reduce((a,b) => a+b,0) / done) : null;
    const scores = this.scoresOpen ? `
      <div class="dx-scores">
        <h3>Nilai terbaik</h3>
        ${cases.map(({fault,title},i) => '<div><span>' + number(i) + ' &nbsp;' + title + '</span><b>' +
          (this.best[fault] ? this.best[fault] + '/100' : 'Belum') + '</b></div>').join('')}
        <p>${done ? 'Rata-rata kasus selesai ' + average + '/100' : 'Nilai dicatat setelah verifikasi.'}</p>
      </div>` : '';
    const tested = !!selected;
    const wrong = tested && run.mistakes.has(selected.id);
    const drop = tested ? run.readings.get(selected.id) : null;
    const hadFocus = this.el.contains(document.activeElement) ? document.activeElement.dataset.point : null;
    let feedback = '';
    if (wrong) {
      feedback = drop > 8
        ? 'Tegangan besar juga muncul bila koil tidak mendapat perintah. Telusuri saklar sebelum relay.'
        : 'Beda tegangan kecil. Bandingkan dengan kontak lain di jalur ini.';
    }
    const overview = cases.map(({fault},i) =>
      '<button data-index="' + i + '" aria-label="Kasus ' + (i+1) + '" aria-pressed="' + (index===i) +
      '" class="' + (this.best[fault] ? 'passed' : '') + '">' + number(i) + '</button>').join('');
    const rows = points.map(p => {
      const value = run.readings.get(p.id);
      return '<button class="dx-test" data-point="' + p.id + '" aria-pressed="' + (selected===p) +
        '"><span>' + p.label + '</span><small>' + p.terminals + '</small><b>' +
        (value === undefined ? 'Ukur' : fmt(value)) + '</b></button>';
    }).join('');
    const action = !run.running && phase !== 'done' ?
      '<div class="dx-task"><h3>Mesin mati</h3><p>Nyalakan mesin dan A/C untuk mengukur tegangan pada kondisi uji.</p></div>' : phase === 'test' ? `
      <div class="dx-task">
        <h3>Ukur beda tegangan <small>DC V</small></h3>
        <p>Pilih kontak untuk memasang probe. Bandingkan hasil ukur, lalu pilih kontak yang perlu diperbaiki.</p>
        <div class="dx-tests">${rows}</div>
      </div>
      <div class="dx-outcome">
        ${run.coil && !wrong ? '<p class="dx-clue">Koil 85&ndash;86 <b>' + fmt(run.coil.voltage) + '</b>. ' +
          (run.coil.energized ? 'Koil aktif. Kontak 30&ndash;87 seharusnya menutup.' :
          'Koil belum aktif. Periksa jalur kendali sebelum menyimpulkan relay rusak.') + '</p>' : ''}
        ${feedback ? '<p role="status" class="dx-warning">' + feedback + '</p>' : ''}
        ${run.hintUsed ? '<p class="dx-clue">' + exercise.hint + '</p>' : ''}
        <button class="dx-primary" data-action="repair" ${!tested || wrong ? 'disabled' : ''}>
          ${tested ? 'Perbaiki ' + selected.label.toLowerCase().replace('a/c', 'A/C') : 'Pilih kontak dahulu'}
        </button>
        <div class="dx-meta">
          <button data-action="hint" ${run.hintUsed ? 'disabled' : ''}>${run.hintUsed ? 'Petunjuk dipakai' : 'Petunjuk (−10)'}</button>
          <span>Nilai sementara <b>${run.score}</b></span>
        </div>
      </div>` : `
      <div class="dx-result" aria-live="polite">
        <h3>${phase === 'verify' ? 'Kontak sudah diperbaiki' : 'Perbaikan terverifikasi'}</h3>
        <p>${exercise.reason}</p>
        ${phase === 'verify' && run.after !== undefined ? '<p role="alert" class="dx-warning">Sistem belum pulih. Ulangi pengukuran.</p>' : ''}
        <div class="dx-compare">
          <span>Sebelum<b>${fmt(drop)}</b></span>
          <span>Sesudah<b>${phase === 'verify' ? 'Belum diuji' : fmt(run.after)}</b></span>
        </div>
        ${phase === 'verify' ? '<p>Ukur ulang kontak yang sama dan pastikan kipas serta poros kembali berputar.</p><button data-action="verify" class="dx-primary">Ukur ulang dan verifikasi</button>' :
          '<p>Saat verifikasi, blower 2, kipas aktif, poros 1.500 RPM. Nilai kasus ini <strong>' + run.score + '/100</strong>.</p>' +
          (this.showResults ? '<h3>Enam kasus selesai</h3><p>Rata-rata nilai terbaik <b>' +
            average +
            '/100</b>. Pilih nomor kasus untuk berlatih lagi.</p>' :
            '<button class="dx-primary" data-action="next">Kasus berikutnya</button>') +
          '<button data-action="retry" class="dx-retry">Ulangi kasus ini</button>'}
      </div>`;
    this.el.innerHTML = `
      <div class="dx-intro">
      <header class="dx-head">
        <div><button data-action="exit">Ke AC03</button><button data-action="scores" aria-expanded="${!!this.scoresOpen}">Nilai &middot; ${done}/${cases.length} selesai ${this.scoresOpen ? '&uarr;' : '&darr;'}</button></div>
        ${scores}
        <nav aria-label="Pilih kasus diagnosis">${overview}</nav>
      </header>
      <div class="dx-case">
        <div class="dx-kicker">Kasus ${number(index)} &nbsp; / &nbsp; ${phase==='test'?'Cari gangguan':phase==='verify'?'Uji ulang':'Selesai'}</div>
        <h2>${exercise.title}</h2>
        <p>${exercise.symptom}</p>
        <small>${run.running ? 'A/C ON &middot; Blower 2 &middot; Motor 1.500 RPM' : 'A/C OFF &middot; Motor 0 RPM'}</small>
        <button class="dx-primary" data-action="power">${run.running ? 'Matikan mesin dan A/C' : 'Nyalakan mesin dan A/C'}</button>
      </div>
      </div>
      ${action}
      <footer>${phase === 'test' ? 'Satu kontak terbuka. Salah diagnosis mengurangi 10 poin per kontak.' : ''}
      ${this.best[exercise.fault] ? ' Nilai terbaik ' + this.best[exercise.fault] + '/100.' : ''}
      ${this.sessionOnly ? ' Progres hanya tersedia selama sesi ini.' : ''}</footer>`;
    if (hadFocus) this.el.querySelector('[data-point="'+hadFocus+'"]')?.focus({preventScroll:true});
  }
}
