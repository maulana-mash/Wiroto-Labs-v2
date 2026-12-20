// AC04 uses the existing AC03 bench with a single open contact per exercise.
export const points = [
  { id: 'blower', label: 'Saklar blower', pins: ['BLW_SW_B','BLW_SW_2'], terminals: 'B – 2' },
  { id: 'ac', label: 'Tombol A/C', pins: ['AC_SW_IN','AC_SW_OUT'], terminals: 'AC IN – OUT' },
  { id: 'thermostat', label: 'Termostat', pins: ['TH_IN','TH_OUT'], terminals: 'TH IN – OUT' },
  { id: 'pressure', label: 'Saklar tekanan', pins: ['PS_IN','PS_OUT'], terminals: 'PS IN – OUT' },
  { id: 'clutch', relay: 'RLY_CLUTCH', label: 'Relay kopling', pins: ['R_CL_30','R_CL_87'], terminals: '30 – 87' },
  { id: 'fan', relay: 'RLY_FAN', label: 'Relay kipas', pins: ['R_FN_30','R_FN_87'], terminals: '30 – 87' },
];

export const cases = [
  {
    fault: 'clutch', title: 'Kompresor diam',
    symptom: 'Udara keluar dari kisi. Kipas kondensor berputar, tetapi poros kompresor diam.',
    hint: 'Kipas dan kopling mendapat perintah yang sama. Periksa jalur daya setelah kedua jalur bercabang.',
    reason: 'Koil relay menerima perintah, tetapi kontak 30–87 terbuka. Kopling tidak mendapat daya.',
  },
  {
    fault: 'blower', title: 'Tidak ada aliran udara',
    symptom: 'Blower disetel ke posisi 2. Tidak ada aliran udara dan kompresor tidak memompa.',
    hint: 'Periksa jalur dari terminal B ke keluaran kecepatan yang dipilih.',
    reason: 'Kontak kecepatan 2 terputus. Saat blower berhenti, interlock trainer menahan kopling.',
  },
  {
    fault: 'thermostat', title: 'Dua relay diam',
    symptom: 'Blower bekerja. Perintah A/C keluar dari tombol, tetapi kedua relay tidak menarik.',
    hint: 'Ikuti jalur dari keluaran tombol A/C sampai masukan saklar tekanan.',
    reason: 'Kontak termostat tetap terbuka saat pendinginan diminta. Arus kendali kedua relay terputus.',
  },
  {
    fault: 'fan', title: 'Tekanan tinggi naik',
    symptom: 'Poros kompresor berputar. Kipas kondensor diam dan tekanan sisi tinggi terus naik.',
    hint: 'Bandingkan tegangan pada kontak daya kedua relay saat kompresor berputar.',
    reason: 'Kontak 30–87 pada relay kipas terputus. Tanpa kipas, pelepasan panas di kondensor berkurang.',
  },
  {
    fault: 'pressure', title: 'Kopling dan kipas berhenti',
    symptom: 'Blower bekerja dan tegangan mencapai PS IN. Kedua relay tidak menerima perintah.',
    hint: 'Periksa kontak terakhir sebelum sinyal bercabang ke koil kedua relay.',
    reason: 'Kontak saklar tekanan terbuka meskipun kondisi uji disetel normal. Kedua koil kehilangan suplai.',
  },
  {
    fault: 'ac', title: 'Tombol tidak merespons',
    symptom: 'Blower berputar, tetapi saat A/C aktif, tegangan tidak mencapai TH IN.',
    hint: 'Telusuri jalur dari keluaran F1 menuju masukan termostat.',
    reason: 'Kontak tombol A/C tidak meneruskan tegangan dari sekring F1 ke termostat.',
  },
];

export const preset = {
  IGN_SW: 'IG', SW_BLOWER: 'SPEED_2', SW_AC_PUSH: 'ON', THERMOSTAT_AC: 'ON',
  PRESSURE_SWITCH: 'CLOSED', MOTOR_DRIVE_AC: 'MED_1500',
};

export class Diagnosis {
  constructor(solver, index) {
    this.solver = solver;
    this.index = index;
    this.exercise = cases[index];
    this.readings = new Map();
    this.mistakes = new Set();
    this.hintUsed = false;
    this.phase = 'test';
    this.selected = null;
    this.setRunning(false);
    solver.setOpenContact(points.find(p => p.id === this.exercise.fault).pins);
  }

  setRunning(enabled) {
    this.running = enabled;
    const states = enabled ? preset : {
      ...preset, IGN_SW: 'OFF', SW_BLOWER: 'OFF', SW_AC_PUSH: 'OFF', MOTOR_DRIVE_AC: 'OFF',
    };
    for (const [key, value] of Object.entries(states)) this.solver.setSwitchState(key, value);
  }

  get score() {
    return 100 - this.mistakes.size * 10 - (this.hintUsed ? 10 : 0);
  }

  measure(point, meter, cables) {
    if (!this.running) return null;
    meter.setMode('V_DC');
    meter.attachRedProbe(point.pins[0]);
    meter.attachBlackProbe(point.pins[1]);
    const snapshot = this.solver.step(cables, 0);
    const reading = meter.update(snapshot, this.solver.module, cables);
    const voltage = Math.abs(Number(reading.display));
    this.selected = point;
    this.coil = point.relay ? snapshot.componentStates[point.relay] : null;
    if (this.phase === 'test') this.readings.set(point.id, voltage);
    return voltage;
  }

  repair() {
    if (!this.running || this.phase !== 'test' || !this.selected) return false;
    const id = this.selected.id;
    if (id !== this.exercise.fault || !(this.readings.get(id) > 8)) {
      this.mistakes.add(id);
      return false;
    }
    this.solver.setOpenContact(null);
    this.phase = 'verify';
    return true;
  }

  verify(meter, cables) {
    if (!this.running || this.phase !== 'verify') return false;
    this.after = this.measure(this.selected, meter, cables);
    const {refrigeration: r} = this.solver.step(cables, 0);
    if (!(this.after < 0.2) || !r.compressorPumping || r.compressorRpm !== 1500 || !r.fanRunning || r.blowerSpeed !== 2) return false;
    this.phase = 'done';
    return true;
  }
}
