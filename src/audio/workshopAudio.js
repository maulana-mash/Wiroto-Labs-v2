// src/audio/workshopAudio.js
const STORAGE_KEY = 'wiroto.audio.v2';

export const AUDIO_MANIFEST = [
  'key_click',
  'starter_crank',
  'engine_idle',
  'engine_rev',
  'engine_stop',
  'k3_alarm',
  'ratchet_click',
  'solenoid_clack',
  'alternator_whine',
  'spark_arc',
  'coupler_snap',
  'valve_turn',
  'vacuum_pump',
  'recovery_unit',
  'gas_hiss',
  'ac_fan',
  'brake_pedal_hiss',
  'wheel_spin',
  'brake_friction',
  'clutch_pedal',
  'clutch_slip',
  'gear_shift_clunk',
  'gear_whine_helical',
  'gear_whine_reverse',
  'gear_grind',
];

function readPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        sfx: parsed.sfx !== false,
        lofi: Boolean(parsed.lofi),
      };
    }
  } catch {}
  return { sfx: true, lofi: false };
}

function savePrefs(sfx, lofi) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ sfx: Boolean(sfx), lofi: Boolean(lofi) }));
  } catch {}
}

class WorkshopAudioBus {
  constructor() {
    const prefs = readPrefs();
    this.sfxEnabled = prefs.sfx;
    this.lofiEnabled = prefs.lofi;
    this.ctx = null;
    this.masterGain = null;
    this.buffers = new Map();
    this.loading = new Map();
    this.bankData = null;
    this.bankPromise = null;
    this.loops = new Map(); // key -> { src, gain, filter }
    this.lofiTimer = null;
    this.lofiStep = 0;
    this._hidden = false;
    this._boundSidebar = false;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        this._hidden = document.hidden;
        if (this._hidden) {
          this.stopAllLoops(true);
          this._stopLofi();
        } else if (this.lofiEnabled) {
          this._startLofi();
        }
      });
    }
  }

  _ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.sfxEnabled ? 0.78 : 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this._ensureCtx();
  }

  _base64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes.buffer;
  }

  async _ensureBank() {
    if (this.bankData) return this.bankData;
    if (this.bankPromise) return this.bankPromise;
    // Muat 1 paket JSON agar ekstensi download manager (IDM/ByteConnect/MDM) tidak mencegat file .ogg
    const url = new URL('../../assets/audio/soundbank.json', import.meta.url).href;
    this.bankPromise = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`Audio bank HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        this.bankData = data;
        this.bankPromise = null;
        return data;
      })
      .catch(() => {
        this.bankPromise = null;
        return null;
      });
    return this.bankPromise;
  }

  async _loadBuffer(name) {
    if (this.buffers.has(name)) return this.buffers.get(name);
    if (this.loading.has(name)) return this.loading.get(name);
    const ctx = this._ensureCtx();
    if (!ctx) return null;

    const p = this._ensureBank()
      .then((bank) => {
        const encoded = bank?.[name];
        if (!encoded) throw new Error(`Audio tidak ditemukan di soundbank: ${name}`);
        return ctx.decodeAudioData(this._base64ToArrayBuffer(encoded));
      })
      .then((decoded) => {
        this.buffers.set(name, decoded);
        this.loading.delete(name);
        return decoded;
      })
      .catch(() => {
        this.loading.delete(name);
        return null;
      });
    this.loading.set(name, p);
    return p;
  }

  preload(names = []) {
    if (typeof window === 'undefined') return;
    for (const name of names) {
      if (!this.buffers.has(name) && !this.loading.has(name)) {
        this._loadBuffer(name);
      }
    }
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = Boolean(enabled);
    savePrefs(this.sfxEnabled, this.lofiEnabled);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.sfxEnabled ? 0.78 : 0.0001, this.ctx.currentTime, 0.03);
    }
    if (!this.sfxEnabled) this.stopAllLoops(true);
    this._syncSidebarButtons();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('wiroto:audio-change', {
        detail: { sfx: this.sfxEnabled, lofi: this.lofiEnabled },
      }));
    }
  }

  setLofiEnabled(enabled) {
    this.lofiEnabled = Boolean(enabled);
    savePrefs(this.sfxEnabled, this.lofiEnabled);
    if (this.lofiEnabled && !this._hidden) this._startLofi();
    else this._stopLofi();
    this._syncSidebarButtons();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('wiroto:audio-change', {
        detail: { sfx: this.sfxEnabled, lofi: this.lofiEnabled },
      }));
    }
  }

  _syncSidebarButtons() {
    if (typeof document === 'undefined') return;
    const btnSfx = document.getElementById('btn-toggle-sfx');
    const btnLofi = document.getElementById('btn-toggle-lofi');
    if (btnSfx) {
      btnSfx.classList.toggle('is-active', this.sfxEnabled);
      btnSfx.setAttribute('aria-pressed', String(this.sfxEnabled));
    }
    if (btnLofi) {
      btnLofi.classList.toggle('is-active', this.lofiEnabled);
      btnLofi.setAttribute('aria-pressed', String(this.lofiEnabled));
    }
  }

  bindGlobalSidebar() {
    if (this._boundSidebar || typeof document === 'undefined') return;
    this._boundSidebar = true;
    this._syncSidebarButtons();

    const btnSfx = document.getElementById('btn-toggle-sfx');
    const btnLofi = document.getElementById('btn-toggle-lofi');
    btnSfx?.addEventListener('click', () => {
      this.unlock();
      this.setSfxEnabled(!this.sfxEnabled);
    });
    btnLofi?.addEventListener('click', () => {
      this.unlock();
      this.setLofiEnabled(!this.lofiEnabled);
    });

    // Unlock AudioContext pada interaksi pengguna pertama
    const firstTouch = () => {
      this.unlock();
      if (this.lofiEnabled && !this.lofiTimer && !this._hidden) this._startLofi();
      window.removeEventListener('pointerdown', firstTouch);
      window.removeEventListener('keydown', firstTouch);
    };
    window.addEventListener('pointerdown', firstTouch, { passive: true });
    window.addEventListener('keydown', firstTouch, { passive: true });
  }

  playOneShot(name, { gain = 0.65, rate = 1.0 } = {}) {
    if (!this.sfxEnabled || this._hidden) return;
    const ctx = this._ensureCtx();
    if (!ctx || !this.masterGain) return;

    this._loadBuffer(name).then((buf) => {
      if (!buf || !this.sfxEnabled || this._hidden) return;
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.4, Math.min(2.5, rate));
      g.gain.value = Math.max(0, Math.min(1.2, gain));
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
    });
  }

  setLoop(slotKey, assetName, { active = false, gain = 0.3, rate = 1.0, lowpassHz = 4800 } = {}) {
    if (!this.sfxEnabled || this._hidden || !active || gain <= 0.002) {
      this.stopLoop(slotKey);
      return;
    }
    const ctx = this._ensureCtx();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const existing = this.loops.get(slotKey);
    if (existing && existing.assetName === assetName && existing.started) {
      existing.gain.gain.setTargetAtTime(Math.min(1.0, gain), now, 0.06);
      existing.src.playbackRate.setTargetAtTime(Math.max(0.35, Math.min(2.4, rate)), now, 0.06);
      existing.filter.frequency.setTargetAtTime(Math.max(120, Math.min(12000, lowpassHz)), now, 0.08);
      return;
    }

    if (existing && existing.assetName !== assetName) {
      this.stopLoop(slotKey, true);
    }

    if (existing && existing.pending) {
      existing.target = { gain, rate, lowpassHz };
      return;
    }

    const token = { assetName, pending: true, started: false, target: { gain, rate, lowpassHz } };
    this.loops.set(slotKey, token);

    this._loadBuffer(assetName).then((buf) => {
      const cur = this.loops.get(slotKey);
      if (cur !== token || !buf || !this.sfxEnabled || this._hidden) {
        if (cur === token) this.loops.delete(slotKey);
        return;
      }
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = Math.max(0.35, Math.min(2.4, token.target.rate));
      filter.type = 'lowpass';
      filter.frequency.value = Math.max(120, Math.min(12000, token.target.lowpassHz));
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.setTargetAtTime(Math.min(1.0, token.target.gain), ctx.currentTime, 0.06);
      src.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      src.start();

      token.pending = false;
      token.started = true;
      token.src = src;
      token.filter = filter;
      token.gain = g;
    });
  }

  stopLoop(slotKey, immediate = false) {
    const entry = this.loops.get(slotKey);
    if (!entry) return;
    this.loops.delete(slotKey);
    if (!entry.started || !entry.src) return;
    try {
      const ctx = this.ctx;
      if (!immediate && ctx && entry.gain) {
        const now = ctx.currentTime;
        entry.gain.gain.cancelScheduledValues(now);
        entry.gain.gain.setTargetAtTime(0.0001, now, 0.04);
        const src = entry.src;
        const g = entry.gain;
        const f = entry.filter;
        setTimeout(() => {
          try { src.stop(); src.disconnect(); f.disconnect(); g.disconnect(); } catch {}
        }, 140);
      } else {
        entry.src.stop();
        entry.src.disconnect();
        entry.filter?.disconnect();
        entry.gain?.disconnect();
      }
    } catch {}
  }

  stopAllLoops(immediate = false) {
    for (const key of [...this.loops.keys()]) {
      this.stopLoop(key, immediate);
    }
  }

  // ==================== MODULATOR DOMAIN OTOMOTIF ====================

  /**
   * Mesin bensin 4-silinder 2-lapis (dipakai bersama di EN01, AC05, CH02, CH03, EL02).
   */
  setEngine({ running = false, cranking = false, rpm = 0, load = 0.2 } = {}) {
    this.setLoop('crank', 'starter_crank', {
      active: cranking && !running,
      gain: 0.42,
      rate: 1.0,
      lowpassHz: 2200,
    });

    if (!running || rpm < 200) {
      this.stopLoop('engine_idle');
      this.stopLoop('engine_rev');
      return;
    }

    const clampedRpm = Math.max(600, Math.min(4800, rpm));
    const blend = Math.max(0, Math.min(1, (clampedRpm - 900) / 1900));
    const idleGain = (1 - blend * 0.78) * (0.28 + load * 0.08);
    const revGain = blend * (0.34 + load * 0.14);

    const idleRate = Math.max(0.75, Math.min(1.65, clampedRpm / 900));
    const revRate = Math.max(0.60, Math.min(1.55, clampedRpm / 3000));
    const cutoff = 520 + clampedRpm * 0.62 + load * 450;

    this.setLoop('engine_idle', 'engine_idle', { active: true, gain: idleGain, rate: idleRate, lowpassHz: cutoff });
    this.setLoop('engine_rev', 'engine_rev', { active: blend > 0.04, gain: revGain, rate: revRate, lowpassHz: cutoff + 600 });
  }

  /**
   * Transmisi manual (CH03): desing gigi helikal (1–5) vs gigi lurus spur (Mundur R).
   */
  setTransmission({ active = false, outputRpm = 0, reverse = false } = {}) {
    const absRpm = Math.abs(outputRpm || 0);
    if (!active || absRpm < 25) {
      this.stopLoop('gear_whine');
      return;
    }
    const norm = Math.min(1, absRpm / 1800);
    const asset = reverse ? 'gear_whine_reverse' : 'gear_whine_helical';
    this.setLoop('gear_whine', asset, {
      active: true,
      gain: reverse ? 0.14 + norm * 0.16 : 0.08 + norm * 0.12,
      rate: 0.65 + norm * 1.15,
      lowpassHz: reverse ? 2800 : 1900,
    });
  }

  /**
   * Rem hidraulis (CH01): putaran cakram/roda + gesekan kampas yang melambat alami ke 0 RPM.
   */
  setBrake({ wheelRpm = 0, pressure = 0 } = {}) {
    const spinNorm = Math.min(1, Math.max(0, wheelRpm) / 480);
    this.setLoop('wheel_spin', 'wheel_spin', {
      active: wheelRpm > 8,
      gain: 0.08 + spinNorm * 0.22,
      rate: 0.55 + spinNorm * 0.95,
      lowpassHz: 700 + spinNorm * 650,
    });

    const clampNorm = Math.min(1, Math.max(0, pressure) / 28);
    this.setLoop('brake_friction', 'brake_friction', {
      active: wheelRpm > 8 && pressure > 1.2,
      gain: Math.min(0.42, (0.08 + clampNorm * 0.30) * Math.max(0.25, spinNorm)),
      rate: 0.52 + spinNorm * 0.72,
      lowpassHz: 1100 + clampNorm * 1400,
    });
  }

  /**
   * Kopling manual (CH02): gesekan slip kampas aus.
   */
  setClutchSlip({ slipRpm = 0, active = false } = {}) {
    const norm = Math.min(1, Math.abs(slipRpm) / 900);
    this.setLoop('clutch_slip', 'clutch_slip', {
      active: active && Math.abs(slipRpm) > 40,
      gain: 0.08 + norm * 0.22,
      rate: 0.75 + norm * 0.65,
      lowpassHz: 2400,
    });
  }

  /**
   * Sistem AC (AC05) & Kipas Radiator (EN01).
   */
  setCoolingFan(active, rpm = 1500) {
    const norm = Math.min(1, Math.max(0.4, rpm / 3000));
    this.setLoop('cooling_fan', 'ac_fan', {
      active: Boolean(active),
      gain: 0.14 + norm * 0.14,
      rate: 0.78 + norm * 0.55,
      lowpassHz: 1200 + norm * 900,
    });
  }

  setAcTools({ vacuum = false, recovery = false, charging = false } = {}) {
    this.setLoop('vacuum_pump', 'vacuum_pump', { active: vacuum, gain: 0.34, rate: 1.0, lowpassHz: 1400 });
    this.setLoop('recovery_unit', 'recovery_unit', { active: recovery, gain: 0.30, rate: 1.0, lowpassHz: 1600 });
    this.setLoop('gas_hiss', 'gas_hiss', { active: charging, gain: 0.26, rate: 1.0, lowpassHz: 6000 });
  }

  setElectricalLoop({ starterCrank = false, alternator = false, sparkArc = false } = {}) {
    this.setLoop('el_crank', 'starter_crank', { active: starterCrank, gain: 0.42, rate: 1.08, lowpassHz: 2300 });
    this.setLoop('el_alt', 'alternator_whine', { active: alternator, gain: 0.18, rate: 1.0, lowpassHz: 2800 });
    this.setLoop('el_spark', 'spark_arc', { active: sparkArc, gain: 0.26, rate: 1.0, lowpassHz: 6500 });
  }

  // ==================== ONE-SHOT HELPERS ====================
  playKeyClick() { this.playOneShot('key_click', { gain: 0.55 }); }
  playEngineStop() { this.playOneShot('engine_stop', { gain: 0.52 }); }
  playK3Alarm() { this.playOneShot('k3_alarm', { gain: 0.55 }); }
  playRatchetClick() { this.playOneShot('ratchet_click', { gain: 0.52 }); }
  playSolenoidClack() { this.playOneShot('solenoid_clack', { gain: 0.65 }); }
  playCouplerSnap() { this.playOneShot('coupler_snap', { gain: 0.60 }); }
  playValveTurn() { this.playOneShot('valve_turn', { gain: 0.50 }); }
  playBrakePedal() { this.playOneShot('brake_pedal_hiss', { gain: 0.48 }); }
  playClutchPedal() { this.playOneShot('clutch_pedal', { gain: 0.48 }); }
  playGearShift() { this.playOneShot('gear_shift_clunk', { gain: 0.62 }); }
  playGearGrind() { this.playOneShot('gear_grind', { gain: 0.60 }); }

  // Lofi ambient ringan global (identik nuansa V1)
  _startLofi() {
    this._stopLofi();
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const chords = [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 349.23],
    ];
    const tick = () => {
      if (!this.lofiEnabled || this._hidden || !this.ctx) return;
      const now = this.ctx.currentTime;
      const chord = chords[this.lofiStep++ % chords.length];
      for (const freq of chord) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0005, now);
        g.gain.linearRampToValueAtTime(0.014, now + 0.22);
        g.gain.exponentialRampToValueAtTime(0.0006, now + 2.3);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 2.38);
      }
    };
    tick();
    this.lofiTimer = setInterval(tick, 2400);
  }

  _stopLofi() {
    if (this.lofiTimer) {
      clearInterval(this.lofiTimer);
      this.lofiTimer = null;
    }
  }
}

export const workshopAudio = new WorkshopAudioBus();
