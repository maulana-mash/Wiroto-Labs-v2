// src/audio/workshopAudio.js
import { getCustomTrackRecord } from './customAudioStore.js';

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

export const LOFI_PRESETS = [
  {
    id: 'warm_rhodes',
    label: 'Lofi Warm Rhodes',
    desc: 'Akor piano elektrik hangat ramah speaker HP',
  },
  {
    id: 'workshop_rain',
    label: 'Hujan di Bengkel',
    desc: 'Derai hujan halus berpadu rintik lembut',
  },
  {
    id: 'study_pad',
    label: 'Chill Study Pad',
    desc: 'Pad ambient tenang dan arpeggio fokus',
  },
  {
    id: 'night_garage',
    label: 'Bengkel Malam',
    desc: 'Atmosfer ruangan lembut dan akor minor santai',
  },
  {
    id: 'focus_brown',
    label: 'Fokus Brown Noise',
    desc: 'Derau hangat meredam bising sekitar',
  },
];

const BUILTIN_IDS = new Set(LOFI_PRESETS.map((p) => p.id));

function clampUnit(val, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function readPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const track = typeof parsed.lofiTrack === 'string' && (BUILTIN_IDS.has(parsed.lofiTrack) || parsed.lofiTrack.startsWith('custom:'))
        ? parsed.lofiTrack
        : 'warm_rhodes';
      return {
        sfx: parsed.sfx !== false,
        lofi: Boolean(parsed.lofi),
        sfxVolume: clampUnit(parsed.sfxVolume, 0.85),
        lofiVolume: clampUnit(parsed.lofiVolume, 0.70),
        lofiTrack: track,
      };
    }
  } catch {}
  return {
    sfx: true,
    lofi: false,
    sfxVolume: 0.85,
    lofiVolume: 0.70,
    lofiTrack: 'warm_rhodes',
  };
}

function savePrefs(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      sfx: Boolean(state.sfxEnabled),
      lofi: Boolean(state.lofiEnabled),
      sfxVolume: Number(state.sfxVolume.toFixed(3)),
      lofiVolume: Number(state.lofiVolume.toFixed(3)),
      lofiTrack: state.lofiTrack,
    }));
  } catch {}
}

class WorkshopAudioBus {
  constructor() {
    const prefs = readPrefs();
    this.sfxEnabled = prefs.sfx;
    this.lofiEnabled = prefs.lofi;
    this.sfxVolume = prefs.sfxVolume;
    this.lofiVolume = prefs.lofiVolume;
    this.lofiTrack = prefs.lofiTrack;

    this.ctx = null;
    this.compressor = null;
    this.masterGain = null;
    this.lofiGain = null;
    this.buffers = new Map();
    this.loading = new Map();
    this.bankData = null;
    this.bankPromise = null;
    this.loops = new Map();

    this.lofiTimer = null;
    this.lofiStep = 0;
    this._lofiNodes = [];
    this._customAudioEl = null;
    this._customAudioUrl = null;
    this._lofiSession = 0;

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

  _calcSfxGain() {
    if (!this.sfxEnabled || this.sfxVolume <= 0.001) return 0.0001;
    return Math.pow(this.sfxVolume, 1.15) * 1.95;
  }

  _calcLofiGain() {
    if (!this.lofiEnabled || this.lofiVolume <= 0.001) return 0.0001;
    return Math.pow(this.lofiVolume, 1.2) * 0.42;
  }

  _ensureCtx() {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 12;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.14;
      this.compressor.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this._calcSfxGain();
      this.masterGain.connect(this.compressor);

      this.lofiGain = this.ctx.createGain();
      this.lofiGain.gain.value = this._calcLofiGain();
      this.lofiGain.connect(this.compressor);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock() {
    this._ensureCtx();
  }

  _emitChange() {
    this._syncSidebarButtons();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('wiroto:audio-change', {
        detail: this.getSettings(),
      }));
    }
  }

  getSettings() {
    return {
      sfx: this.sfxEnabled,
      lofi: this.lofiEnabled,
      sfxVolume: this.sfxVolume,
      lofiVolume: this.lofiVolume,
      lofiTrack: this.lofiTrack,
    };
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
    // Muat 1 paket JSON agar ekstensi download manager tidak mencegat file audio individu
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
    savePrefs(this);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this._calcSfxGain(), this.ctx.currentTime, 0.03);
    }
    if (!this.sfxEnabled) this.stopAllLoops(true);
    this._emitChange();
  }

  setSfxVolume(vol) {
    this.sfxVolume = clampUnit(vol, 0.85);
    savePrefs(this);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this._calcSfxGain(), this.ctx.currentTime, 0.03);
    }
    this._emitChange();
  }

  setLofiEnabled(enabled) {
    this.lofiEnabled = Boolean(enabled);
    savePrefs(this);
    if (this.lofiGain && this.ctx) {
      this.lofiGain.gain.setTargetAtTime(this._calcLofiGain(), this.ctx.currentTime, 0.04);
    }
    if (this.lofiEnabled && !this._hidden) this._startLofi();
    else this._stopLofi();
    this._emitChange();
  }

  setLofiVolume(vol) {
    this.lofiVolume = clampUnit(vol, 0.70);
    savePrefs(this);
    if (this.lofiGain && this.ctx) {
      this.lofiGain.gain.setTargetAtTime(this._calcLofiGain(), this.ctx.currentTime, 0.04);
    }
    if (this._customAudioEl) {
      this._customAudioEl.volume = this.lofiEnabled ? Math.min(1, Math.pow(this.lofiVolume, 1.15) * 0.95) : 0;
    }
    this._emitChange();
  }

  setLofiTrack(trackId) {
    const valid = typeof trackId === 'string' && (BUILTIN_IDS.has(trackId) || trackId.startsWith('custom:'));
    this.lofiTrack = valid ? trackId : 'warm_rhodes';
    savePrefs(this);
    if (this.lofiEnabled && !this._hidden) {
      this._startLofi();
    }
    this._emitChange();
  }

  playTestTone() {
    const ctx = this._ensureCtx();
    if (!ctx || !this.compressor) return;
    const now = ctx.currentTime;
    const level = Math.max(0.08, Math.pow(this.sfxVolume, 1.15) * 0.42);
    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(level, start + 0.014);
      g.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(g);
      g.connect(this.compressor);
      osc.start(start);
      osc.stop(start + 0.24);
    });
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
      if (this.lofiEnabled && !this._isLofiPlaying() && !this._hidden) {
        this._startLofi();
      }
      window.removeEventListener('pointerdown', firstTouch);
      window.removeEventListener('keydown', firstTouch);
    };
    window.addEventListener('pointerdown', firstTouch, { passive: true });
    window.addEventListener('keydown', firstTouch, { passive: true });
  }

  _isLofiPlaying() {
    return Boolean(this.lofiTimer || this._lofiNodes.length > 0 || (this._customAudioEl && !this._customAudioEl.paused));
  }

  playOneShot(name, { gain = 0.72, rate = 1.0 } = {}) {
    if (!this.sfxEnabled || this._hidden) return;
    const ctx = this._ensureCtx();
    if (!ctx || !this.masterGain) return;

    this._loadBuffer(name).then((buf) => {
      if (!buf || !this.sfxEnabled || this._hidden) return;
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.4, Math.min(2.5, rate));
      g.gain.value = Math.max(0, Math.min(1.5, gain));
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
    });
  }

  setLoop(slotKey, assetName, { active = false, gain = 0.35, rate = 1.0, lowpassHz = 5200 } = {}) {
    if (!this.sfxEnabled || this._hidden || !active || gain <= 0.002) {
      this.stopLoop(slotKey);
      return;
    }
    const ctx = this._ensureCtx();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const existing = this.loops.get(slotKey);
    if (existing && existing.assetName === assetName && existing.started) {
      existing.gain.gain.setTargetAtTime(Math.min(1.35, gain), now, 0.06);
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
      g.gain.setTargetAtTime(Math.min(1.35, token.target.gain), ctx.currentTime, 0.06);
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

  setEngine({ running = false, cranking = false, rpm = 0, load = 0.2 } = {}) {
    this.setLoop('crank', 'starter_crank', {
      active: cranking && !running,
      gain: 0.56,
      rate: 1.0,
      lowpassHz: 2600,
    });

    if (!running || rpm < 200) {
      this.stopLoop('engine_idle');
      this.stopLoop('engine_rev');
      return;
    }

    const clampedRpm = Math.max(600, Math.min(4800, rpm));
    const blend = Math.max(0, Math.min(1, (clampedRpm - 900) / 1900));
    const idleGain = (1 - blend * 0.78) * (0.42 + load * 0.12);
    const revGain = blend * (0.48 + load * 0.18);

    const idleRate = Math.max(0.75, Math.min(1.65, clampedRpm / 900));
    const revRate = Math.max(0.60, Math.min(1.55, clampedRpm / 3000));
    const cutoff = 680 + clampedRpm * 0.68 + load * 500;

    this.setLoop('engine_idle', 'engine_idle', { active: true, gain: idleGain, rate: idleRate, lowpassHz: cutoff });
    this.setLoop('engine_rev', 'engine_rev', { active: blend > 0.04, gain: revGain, rate: revRate, lowpassHz: cutoff + 700 });
  }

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
      gain: reverse ? 0.22 + norm * 0.24 : 0.15 + norm * 0.18,
      rate: 0.65 + norm * 1.15,
      lowpassHz: reverse ? 3200 : 2300,
    });
  }

  setBrake({ wheelRpm = 0, pressure = 0 } = {}) {
    const spinNorm = Math.min(1, Math.max(0, wheelRpm) / 480);
    this.setLoop('wheel_spin', 'wheel_spin', {
      active: wheelRpm > 8,
      gain: 0.14 + spinNorm * 0.30,
      rate: 0.55 + spinNorm * 0.95,
      lowpassHz: 900 + spinNorm * 800,
    });

    const clampNorm = Math.min(1, Math.max(0, pressure) / 28);
    this.setLoop('brake_friction', 'brake_friction', {
      active: wheelRpm > 8 && pressure > 1.2,
      gain: Math.min(0.55, (0.14 + clampNorm * 0.38) * Math.max(0.3, spinNorm)),
      rate: 0.52 + spinNorm * 0.72,
      lowpassHz: 1400 + clampNorm * 1600,
    });
  }

  setClutchSlip({ slipRpm = 0, active = false } = {}) {
    const norm = Math.min(1, Math.abs(slipRpm) / 900);
    this.setLoop('clutch_slip', 'clutch_slip', {
      active: active && Math.abs(slipRpm) > 40,
      gain: 0.15 + norm * 0.30,
      rate: 0.75 + norm * 0.65,
      lowpassHz: 2800,
    });
  }

  setCoolingFan(active, rpm = 1500) {
    const norm = Math.min(1, Math.max(0.4, rpm / 3000));
    this.setLoop('cooling_fan', 'ac_fan', {
      active: Boolean(active),
      gain: 0.22 + norm * 0.20,
      rate: 0.78 + norm * 0.55,
      lowpassHz: 1500 + norm * 1100,
    });
  }

  setAcTools({ vacuum = false, recovery = false, charging = false } = {}) {
    this.setLoop('vacuum_pump', 'vacuum_pump', { active: vacuum, gain: 0.45, rate: 1.0, lowpassHz: 1800 });
    this.setLoop('recovery_unit', 'recovery_unit', { active: recovery, gain: 0.40, rate: 1.0, lowpassHz: 2000 });
    this.setLoop('gas_hiss', 'gas_hiss', { active: charging, gain: 0.38, rate: 1.0, lowpassHz: 6500 });
  }

  setElectricalLoop({ starterCrank = false, alternator = false, sparkArc = false } = {}) {
    this.setLoop('el_crank', 'starter_crank', { active: starterCrank, gain: 0.56, rate: 1.08, lowpassHz: 2600 });
    this.setLoop('el_alt', 'alternator_whine', { active: alternator, gain: 0.28, rate: 1.0, lowpassHz: 3200 });
    this.setLoop('el_spark', 'spark_arc', { active: sparkArc, gain: 0.38, rate: 1.0, lowpassHz: 6800 });
  }

  // ==================== ONE-SHOT HELPERS ====================
  playKeyClick() { this.playOneShot('key_click', { gain: 0.75 }); }
  playEngineStop() { this.playOneShot('engine_stop', { gain: 0.72 }); }
  playK3Alarm() { this.playOneShot('k3_alarm', { gain: 0.78 }); }
  playRatchetClick() { this.playOneShot('ratchet_click', { gain: 0.72 }); }
  playSolenoidClack() { this.playOneShot('solenoid_clack', { gain: 0.85 }); }
  playCouplerSnap() { this.playOneShot('coupler_snap', { gain: 0.80 }); }
  playValveTurn() { this.playOneShot('valve_turn', { gain: 0.70 }); }
  playBrakePedal() { this.playOneShot('brake_pedal_hiss', { gain: 0.68 }); }
  playClutchPedal() { this.playOneShot('clutch_pedal', { gain: 0.68 }); }
  playGearShift() { this.playOneShot('gear_shift_clunk', { gain: 0.82 }); }
  playGearGrind() { this.playOneShot('gear_grind', { gain: 0.80 }); }

  // ==================== LOFI & AMBIENT ENGINE (5 PRESET + KUSTOM INDEXEDDB) ====================

  _createNoiseBuffer(ctx, color = 'pink', seconds = 3) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    if (color === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.03 * white) / 1.03;
        data[i] = last * 2.8;
      }
    } else {
      let b0 = 0; let b1 = 0; let b2 = 0;
      for (let i = 0; i < len; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.018) * 1.45;
      }
    }
    return buf;
  }

  _startNoiseLayer(ctx, color, { lowpassHz = 1400, highpassHz = 160, gain = 0.30 } = {}) {
    const src = ctx.createBufferSource();
    src.buffer = this._createNoiseBuffer(ctx, color, 3);
    src.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = highpassHz;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = lowpassHz;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.linearRampToValueAtTime(gain, ctx.currentTime + 0.45);

    src.connect(hp);
    hp.connect(lp);
    lp.connect(g);
    g.connect(this.lofiGain);
    src.start();

    this._lofiNodes.push(src, hp, lp, g);
  }

  _playChordPulse(ctx, freqs, { type = 'triangle', peak = 0.16, duration = 2.5, cutoffHz = 1900, detuneCents = 0 } = {}) {
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    filter.connect(this.lofiGain);

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (detuneCents) osc.detune.setValueAtTime(detuneCents, now);
      g.gain.setValueAtTime(0.0005, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0008, now + duration);
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + duration + 0.08);
    }
  }

  async _startCustomLofi(trackId, sessionId) {
    const rawId = trackId.slice('custom:'.length);
    const rec = await getCustomTrackRecord(rawId);
    if (sessionId !== this._lofiSession || !this.lofiEnabled || this._hidden) return;
    if (!rec || !rec.blob) {
      // Fallback aman bila audio kustom sudah dihapus
      this.lofiTrack = 'warm_rhodes';
      savePrefs(this);
      this._emitChange();
      this._startBuiltinLofi('warm_rhodes');
      return;
    }

    const url = URL.createObjectURL(rec.blob);
    const audioEl = new Audio(url);
    audioEl.loop = true;
    audioEl.preload = 'auto';
    audioEl.volume = Math.min(1, Math.pow(this.lofiVolume, 1.15) * 0.95);
    this._customAudioUrl = url;
    this._customAudioEl = audioEl;
    audioEl.play().catch(() => {});
  }

  _startBuiltinLofi(presetId) {
    const ctx = this._ensureCtx();
    if (!ctx || !this.lofiGain) return;
    this.lofiGain.gain.setTargetAtTime(this._calcLofiGain(), ctx.currentTime, 0.04);

    if (presetId === 'workshop_rain') {
      this._startNoiseLayer(ctx, 'pink', { highpassHz: 320, lowpassHz: 2400, gain: 0.42 });
      const dropNotes = [587.33, 659.25, 783.99, 880.0, 1046.5];
      const tick = () => {
        if (!this.lofiEnabled || this._hidden || !this.ctx) return;
        const note = dropNotes[this.lofiStep++ % dropNotes.length];
        this._playChordPulse(this.ctx, [note], { type: 'sine', peak: 0.08, duration: 0.85, cutoffHz: 2200 });
      };
      tick();
      this.lofiTimer = setInterval(tick, 1900);
      return;
    }

    if (presetId === 'focus_brown') {
      this._startNoiseLayer(ctx, 'brown', { highpassHz: 180, lowpassHz: 1350, gain: 0.56 });
      return;
    }

    if (presetId === 'study_pad') {
      const chords = [
        [293.66, 369.99, 440.0, 554.37], // Dmaj7
        [246.94, 293.66, 369.99, 440.0], // Bm7
        [196.0, 246.94, 293.66, 369.99], // Gmaj7
        [220.0, 277.18, 329.63, 440.0],  // Aadd9
      ];
      const tick = () => {
        if (!this.lofiEnabled || this._hidden || !this.ctx) return;
        const chord = chords[this.lofiStep++ % chords.length];
        this._playChordPulse(this.ctx, chord, { type: 'triangle', peak: 0.14, duration: 3.1, cutoffHz: 1650, detuneCents: -6 });
        this._playChordPulse(this.ctx, chord, { type: 'sine', peak: 0.10, duration: 3.1, cutoffHz: 1650, detuneCents: 6 });
      };
      tick();
      this.lofiTimer = setInterval(tick, 3000);
      return;
    }

    if (presetId === 'night_garage') {
      this._startNoiseLayer(ctx, 'brown', { highpassHz: 200, lowpassHz: 900, gain: 0.16 });
      const chords = [
        [220.0, 261.63, 329.63, 392.0],  // Am7
        [174.61, 220.0, 261.63, 329.63], // Fmaj7
        [293.66, 349.23, 440.0, 523.25], // Dm7
        [164.81, 246.94, 329.63, 392.0], // Em7
      ];
      const tick = () => {
        if (!this.lofiEnabled || this._hidden || !this.ctx) return;
        const chord = chords[this.lofiStep++ % chords.length];
        this._playChordPulse(this.ctx, chord, { type: 'triangle', peak: 0.15, duration: 2.7, cutoffHz: 1500 });
      };
      tick();
      this.lofiTimer = setInterval(tick, 2800);
      return;
    }

    // Default: warm_rhodes (harmonik kaya di mid-range agar terdengar jelas di HP)
    this._startNoiseLayer(ctx, 'pink', { highpassHz: 450, lowpassHz: 2200, gain: 0.045 });
    const chords = [
      [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
      [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
      [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
      [196.0, 246.94, 293.66, 349.23, 440.0],  // G13
    ];
    const tick = () => {
      if (!this.lofiEnabled || this._hidden || !this.ctx) return;
      const chord = chords[this.lofiStep++ % chords.length];
      this._playChordPulse(this.ctx, chord, { type: 'triangle', peak: 0.15, duration: 2.35, cutoffHz: 2100 });
      this._playChordPulse(this.ctx, [chord[0] * 2, chord[2] * 2], { type: 'sine', peak: 0.055, duration: 1.4, cutoffHz: 2400 });
    };
    tick();
    this.lofiTimer = setInterval(tick, 2400);
  }

  _startLofi() {
    this._stopLofi();
    if (!this.lofiEnabled || this._hidden || typeof window === 'undefined') return;
    const sessionId = ++this._lofiSession;
    if (this.lofiTrack.startsWith('custom:')) {
      this._startCustomLofi(this.lofiTrack, sessionId);
    } else {
      this._startBuiltinLofi(this.lofiTrack);
    }
  }

  _stopLofi() {
    this._lofiSession += 1;
    if (this.lofiTimer) {
      clearInterval(this.lofiTimer);
      this.lofiTimer = null;
    }
    if (this._lofiNodes.length) {
      for (const node of this._lofiNodes) {
        try { node.stop?.(); } catch {}
        try { node.disconnect?.(); } catch {}
      }
      this._lofiNodes = [];
    }
    if (this._customAudioEl) {
      try {
        this._customAudioEl.pause();
        this._customAudioEl.src = '';
      } catch {}
      this._customAudioEl = null;
    }
    if (this._customAudioUrl) {
      try { URL.revokeObjectURL(this._customAudioUrl); } catch {}
      this._customAudioUrl = null;
    }
  }
}

export const workshopAudio = new WorkshopAudioBus();
