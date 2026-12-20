// src/core/engineStand.js
import { firingAngles, pistonOffsetMm, strokeOf } from './engine.js';

const wrap = (a) => ((a % 720) + 720) % 720;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rad = Math.PI / 180;
const valveLift = (a, center) => (Math.abs(a - center) < 90 ? 8 * Math.cos((a - center) * rad) ** 2 : 0);

export const ENGINE_STAND_FAULTS = {
  ignition: {
    id: 'ignition',
    title: 'Koil pengapian putus',
    hint: 'Starter berputar (cranking) tetapi mesin tidak hidup karena tidak ada percikan busi.',
    fixLabel: 'Ganti koil & kabel pengapian',
  },
  cooling: {
    id: 'cooling',
    title: 'Kipas radiator mati (overheat)',
    hint: 'Mesin hidup tetapi kipas radiator berhenti sehingga suhu air pendingin melonjak di atas 105 °C.',
    fixLabel: 'Perbaiki motor kipas & sabuk pendingin',
  },
};

export function evaluatePointGap(gapMm) {
  const g = clamp(Number(gapMm) || 0, 0, 0.9);
  if (g < 0.15) {
    return { status: 'closed', label: 'Terlalu rapat (menempel)', dwellDeg: 90, sparkFactor: 0 };
  }
  if (g > 0.78) {
    return { status: 'wide', label: 'Terlalu renggang (dwell sempit)', dwellDeg: 24, sparkFactor: 0.35 };
  }
  const dwellDeg = Math.round(clamp(74 - g * 48, 32, 72));
  const distFromOpt = Math.abs(g - 0.45);
  const sparkFactor = distFromOpt <= 0.12 ? 1.0 : 0.78;
  return {
    status: distFromOpt <= 0.12 ? 'optimal' : 'marginal',
    label: distFromOpt <= 0.12 ? 'Standar (0,40–0,50 mm)' : 'Kurang presisi',
    dwellDeg,
    sparkFactor,
  };
}

export class EngineStandBench {
  constructor() {
    this.stroke = 78; // mm edukatif 4-silinder inline
    this.rod = 122;   // mm
    this.reset();
  }

  reset(faultId = null) {
    this.keyPos = 'OFF'; // 'OFF' | 'ACC' | 'ON' | 'START'
    this.cranking = false;
    this.running = false;
    this.targetRpm = 900;
    this.rpm = 0;
    this.speed = 0.08;
    this.crankDeg = 0;
    this.coolantTemp = 32;
    this.pointGapMm = 0.45;
    this.condenserConnected = true;
    this.plugWires = [true, true, true, true];
    this.fault = faultId && ENGINE_STAND_FAULTS[faultId] ? faultId : null;
    this.repaired = false;
    this.inspectedFault = false;
    this.before = null;
    this.after = null;
    this.complete = false;
    this.message = this.fault
      ? 'Latihan gangguan aktif. Putar kunci ke ON lalu tekan dan tahan START untuk menguji mesin.'
      : 'Putar kunci kontak ke ON, lalu tekan dan tahan posisi START hingga mesin menyala.';
  }

  setPointGap(mm) {
    this.pointGapMm = Math.round(clamp(Number(mm) || 0, 0, 0.9) * 100) / 100;
    const ev = evaluatePointGap(this.pointGapMm);
    if (this.running && ev.sparkFactor === 0) {
      this.running = false;
      this.rpm = 0;
      this.message = 'Mesin mati: celah platina terlalu rapat (< 0,15 mm) sehingga arus primer tidak terputus.';
    } else if (ev.status === 'wide') {
      this.message = `Celah platina ${this.pointGapMm.toFixed(2).replace('.', ',')} mm terlalu renggang (dwell ${ev.dwellDeg}°). Api busi melemah pada RPM tinggi.`;
    } else if (ev.status === 'optimal') {
      this.message = `Celah platina ${this.pointGapMm.toFixed(2).replace('.', ',')} mm sesuai standar (dwell ${ev.dwellDeg}°).`;
    }
  }

  toggleCondenser() {
    this.condenserConnected = !this.condenserConnected;
    this.message = this.condenserConnected
      ? 'Kondensor terpasang: loncatan api di platina teredam, tegangan koil optimal.'
      : 'Kondensor dilepas: muncul percikan api besar di platina dan api busi melemah.';
  }

  togglePlugWire(idx) {
    if (idx < 0 || idx > 3) return;
    this.plugWires[idx] = !this.plugWires[idx];
    const activeCount = this.plugWires.filter(Boolean).length;
    if (this.running && activeCount < 2) {
      this.running = false;
      this.rpm = 0;
      this.message = 'Mesin mati: kurang dari 2 silinder mendapat percikan busi untuk membakar bahan bakar.';
    } else {
      this.message = this.plugWires[idx]
        ? `Kabel busi Silinder ${idx + 1} dipasang kembali.`
        : `Kabel busi Silinder ${idx + 1} dicabut — bahan bakar di Silinder ${idx + 1} tidak terbakar (misfire).`;
    }
  }

  setKeyPosition(pos) {
    if (!['OFF', 'ACC', 'ON'].includes(pos)) return false;
    this.keyPos = pos;
    this.cranking = false;
    if (pos !== 'ON') {
      this.running = false;
      this.rpm = 0;
    }
    this.message = pos === 'OFF'
      ? 'Kunci kontak OFF. Seluruh kelistrikan dan mesin berhenti. Engkol dapat diputar manual.'
      : pos === 'ACC'
        ? 'Kunci kontak ACC. Aksesoris aktif, mesin belum siap starter.'
        : this.running
          ? 'Mesin menyala normal di posisi ON. Atur gas RPM, buka distributor, atau aktifkan X-Ray.'
          : 'Kunci kontak ON. Lampu indikator Aki & Oli menyala. Tekan dan tahan START untuk menyalakan mesin.';
    return true;
  }

  beginCrank() {
    if (this.running) return false;
    this.keyPos = 'START';
    this.cranking = true;
    this.rpm = 240;
    this.message = 'Pinion starter mengait flywheel (cranking)... tahan tombol START hingga mesin menyala.';
    return true;
  }

  abortCrank(returnPos = 'ON') {
    if (!this.cranking) return false;
    this.cranking = false;
    this.keyPos = returnPos === 'ACC' || returnPos === 'OFF' ? returnPos : 'ON';
    if (!this.running) this.rpm = 0;
    this.message = 'Tombol START dilepas terlalu cepat. Tahan posisi START sekitar 1 detik hingga mesin hidup.';
    return true;
  }

  completeCrank() {
    this.cranking = false;
    this.keyPos = 'ON';
    const gapEval = evaluatePointGap(this.pointGapMm);
    const activePlugs = this.plugWires.filter(Boolean).length;
    if (this.fault === 'ignition' || gapEval.sparkFactor === 0 || activePlugs < 2) {
      this.running = false;
      this.rpm = 0;
      this.inspectedFault = true;
      this.message = this.fault === 'ignition'
        ? 'Starter berputar normal namun mesin gagal hidup: tidak ada tegangan pengapian pada koil/busi.'
        : gapEval.sparkFactor === 0
          ? 'Starter memutar flywheel namun bahan bakar tidak terbakar: celah platina terlalu rapat (< 0,15 mm).'
          : 'Mesin gagal hidup: terlalu banyak kabel busi terlepas sehingga pembakaran tidak cukup.';
      return false;
    }
    this.running = true;
    this.rpm = this.targetRpm;
    this.message = this.fault === 'cooling'
      ? 'Mesin menyala, tetapi kipas radiator diam. Amati kenaikan suhu air pendingin.'
      : 'Mesin menyala. Kunci kembali ke ON. Coba X-Ray pembakaran atau buka tutup distributor.';
    return true;
  }

  setThrottleRpm(value) {
    this.targetRpm = clamp(Math.round(Number(value) || 900), 750, 4500);
    if (this.running) this.rpm = this.targetRpm;
  }

  turnManual(stepDeg) {
    if (this.running || this.cranking || ![15, 90].includes(stepDeg)) return false;
    this.crankDeg = wrap(this.crankDeg + stepDeg);
    const tdcIdx = firingAngles.indexOf(this.crankDeg);
    this.message = tdcIdx >= 0
      ? `Poros engkol diputar manual ke ${this.crankDeg}° (TMA Kompresi Silinder ${tdcIdx + 1}).`
      : `Poros engkol diputar manual ke ${this.crankDeg}°.`;
    return true;
  }

  repair() {
    if (!this.fault) return false;
    if (this.running || this.cranking) {
      this.message = 'Matikan mesin (kunci OFF) sebelum melakukan perbaikan komponen.';
      return false;
    }
    const fixed = ENGINE_STAND_FAULTS[this.fault].title;
    this.fault = null;
    this.repaired = true;
    this.coolantTemp = Math.min(this.coolantTemp, 78);
    this.message = `Perbaikan selesai (${fixed}). Nyalakan mesin kembali dengan tekan-tahan START untuk verifikasi.`;
    return true;
  }

  verify() {
    const s = this.sample();
    if (this.fault) {
      this.before = s;
      this.inspectedFault = true;
      this.message = `Bukti gangguan tercatat (${ENGINE_STAND_FAULTS[this.fault].hint}). Matikan kunci ke OFF lalu lakukan perbaikan.`;
      return true;
    }
    if (!this.running) {
      this.message = 'Nyalakan mesin terlebih dahulu untuk mencatat pengujian normal.';
      return false;
    }
    this.after = s;
    this.complete = true;
    this.message = 'Pengujian mesin terverifikasi normal (tekanan oli, pengisian aki, dan pendinginan sesuai).';
    return true;
  }

  tick(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const gapEval = evaluatePointGap(this.pointGapMm);
    const activePlugs = this.plugWires.filter(Boolean).length;
    if (this.running) {
      const misfireFactor = (activePlugs / 4) * (gapEval.status === 'wide' && this.targetRpm > 2600 ? 0.82 : 1.0);
      const effTarget = Math.max(600, this.targetRpm * misfireFactor);
      this.rpm += (effTarget - this.rpm) * Math.min(1, dt * 8);
      const targetTemp = this.fault === 'cooling' ? 114 : 88;
      this.coolantTemp += (targetTemp - this.coolantTemp) * Math.min(1, dt * (this.fault === 'cooling' ? 0.45 : 0.22));
    } else if (this.cranking) {
      this.rpm = 240;
    } else {
      this.rpm = 0;
      this.coolantTemp += (32 - this.coolantTemp) * Math.min(1, dt * 0.15);
    }

    if (this.rpm > 0) {
      this.crankDeg = wrap(this.crankDeg + 6 * this.rpm * dt * this.speed);
    }
  }

  sample() {
    const activeRpm = Math.round(this.rpm);
    const fanRunning = this.running && this.fault !== 'cooling';
    const oilPressure = this.running
      ? Number((2.2 + (this.rpm / 4500) * 2.6).toFixed(1))
      : this.cranking
        ? 0.6
        : 0.0;
    // Exact 14.2 V at 900 RPM idle (preserves unit test), gently rises up to 14.5 V at high RPM.
    const batteryVolt = this.running
      ? Number(clamp(14.2 + ((this.rpm - 900) / 3600) * 0.3, 13.8, 14.5).toFixed(1))
      : this.cranking
        ? 10.4
        : this.keyPos === 'OFF'
          ? 12.6
          : 12.4;
    const overheat = this.coolantTemp >= 103;
    const gapEval = evaluatePointGap(this.pointGapMm);
    const camMod90 = (this.crankDeg / 2) % 90;
    const pointsOpen = gapEval.status !== 'closed' && camMod90 < (90 - gapEval.dwellDeg);
    const pointArcing = (this.running || this.cranking) && !this.condenserConnected && pointsOpen && this.fault !== 'ignition';

    const lamps = {
      battery: this.keyPos !== 'OFF' && !this.running,
      oil: this.keyPos !== 'OFF' && oilPressure < 1.2,
      checkEngine: this.keyPos === 'ON' && (!this.running || !!this.fault || overheat),
      overheat,
    };

    const cylinders = firingAngles.map((fire, i) => {
      const a = wrap(this.crankDeg - fire);
      const drop = pistonOffsetMm(a, this.stroke, this.rod);
      const intake = valveLift(a, 450);
      const exhaust = valveLift(a, 270);
      const plugOk = this.plugWires[i] && this.fault !== 'ignition' && gapEval.sparkFactor > 0;
      const highRpmMisfire = gapEval.status === 'wide' && this.rpm > 2800 && (i % 2 === 1);
      const canSpark = (this.running || this.cranking) && plugOk && !highRpmMisfire;
      const spark = canSpark && (a >= 712 || a < 14);
      const combusting = canSpark && a >= 0 && a < 145;
      return {
        index: i + 1,
        angle: a,
        phase: strokeOf(this.crankDeg, i),
        drop,
        intake,
        exhaust,
        spark,
        combusting,
        plugConnected: this.plugWires[i],
      };
    });

    return {
      keyPos: this.keyPos,
      cranking: this.cranking,
      running: this.running,
      pinionEngaged: this.cranking,
      rpm: activeRpm,
      crankDeg: this.crankDeg,
      camDeg: this.crankDeg / 2,
      coolantTemp: Number(this.coolantTemp.toFixed(1)),
      oilPressure,
      batteryVolt,
      fanRunning,
      pointGapMm: this.pointGapMm,
      dwellDeg: gapEval.dwellDeg,
      pointGapLabel: gapEval.label,
      pointsOpen,
      pointArcing,
      condenserConnected: this.condenserConnected,
      lamps,
      cylinders,
    };
  }
}
