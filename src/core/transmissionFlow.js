// src/core/transmissionFlow.js
// Engine kinematika & validasi aliran tenaga transmisi manual 3-poros 5-percepatan + mundur (100% lokal).

export const TRANSMISSION_PARTS = [
  { id: 'input_shaft', label: 'Input Shaft', role: 'Poros masuk dari plat kopling', shaft: 'input' },
  { id: 'main_drive_gear', label: 'Main Drive Gear', role: 'Roda gigi penggerak utama menyatu dengan input shaft', shaft: 'input' },
  { id: 'counter_gear', label: 'Counter Gear Shaft', role: 'Poros roda gigi kelompok (layshaft)', shaft: 'counter' },
  { id: 'gear_1', label: '1st Speed Gear', role: 'Roda gigi tingkat 1 (reduksi terbesar)', shaft: 'output' },
  { id: 'gear_2', label: '2nd Speed Gear', role: 'Roda gigi tingkat 2 (akselerasi awal)', shaft: 'output' },
  { id: 'gear_3', label: '3rd Speed Gear', role: 'Roda gigi tingkat 3 (kecepatan menengah)', shaft: 'output' },
  { id: 'gear_5', label: '5th Speed Gear', role: 'Roda gigi tingkat 5 (overdrive)', shaft: 'output' },
  { id: 'reverse_idler', label: 'Reverse Idler Gear', role: 'Roda gigi perantara pembalik arah putaran', shaft: 'idler' },
  { id: 'reverse_gear', label: 'Reverse Gear', role: 'Roda gigi mundur pada poros output', shaft: 'output' },
  { id: 'clutch_hub_sleeve', label: 'Clutch Hub Sleeve', role: 'Selongsong synchronizer pengunci gigi ke poros', shaft: 'output' },
  { id: 'output_shaft', label: 'Output Shaft', role: 'Poros keluar menuju propeller shaft', shaft: 'output' },
];

export const PART_BY_ID = Object.fromEntries(TRANSMISSION_PARTS.map((p) => [p.id, p]));

export const GEAR_SPECS = {
  N: {
    code: 'N',
    label: 'Netral (N)',
    ratio: 0,
    ratioText: '0,00 : 1',
    direction: 'Diam (Terputus)',
    type: 'netral',
    speedGear: null,
    paths: [],
    summary: 'Clutch hub sleeve berada di tengah. Input & counter berputar bebas tanpa mengunci poros output.',
  },
  '1': {
    code: '1',
    label: 'Gigi 1',
    ratio: 3.58,
    ratioText: '3,58 : 1',
    direction: 'Searah Mesin',
    type: 'reduksi',
    speedGear: 'gear_1',
    paths: [
      ['input_shaft', 'main_drive_gear', 'counter_gear', 'gear_1', 'clutch_hub_sleeve', 'output_shaft'],
    ],
    summary: 'Reduksi terbesar untuk start awal dan tanjakan curam; torsi keluaran tertinggi.',
  },
  '2': {
    code: '2',
    label: 'Gigi 2',
    ratio: 2.02,
    ratioText: '2,02 : 1',
    direction: 'Searah Mesin',
    type: 'reduksi',
    speedGear: 'gear_2',
    paths: [
      ['input_shaft', 'main_drive_gear', 'counter_gear', 'gear_2', 'clutch_hub_sleeve', 'output_shaft'],
    ],
    summary: 'Mengurangi reduksi dari gigi 1 untuk akselerasi awal.',
  },
  '3': {
    code: '3',
    label: 'Gigi 3',
    ratio: 1.38,
    ratioText: '1,38 : 1',
    direction: 'Searah Mesin',
    type: 'reduksi',
    speedGear: 'gear_3',
    paths: [
      ['input_shaft', 'main_drive_gear', 'counter_gear', 'gear_3', 'clutch_hub_sleeve', 'output_shaft'],
    ],
    summary: 'Keseimbangan antara daya dorong dan kecepatan jelajah menengah.',
  },
  '4': {
    code: '4',
    label: 'Gigi 4',
    ratio: 1.0,
    ratioText: '1,00 : 1',
    direction: 'Searah Mesin',
    type: 'direct',
    speedGear: null,
    paths: [
      ['input_shaft', 'main_drive_gear', 'clutch_hub_sleeve', 'output_shaft'],
    ],
    summary: 'Direct drive 1:1: input shaft dikunci langsung ke output shaft tanpa menyalurkan beban lewat counter gear.',
  },
  '5': {
    code: '5',
    label: 'Gigi 5',
    ratio: 0.82,
    ratioText: '0,82 : 1',
    direction: 'Searah Mesin',
    type: 'overdrive',
    speedGear: 'gear_5',
    paths: [
      ['input_shaft', 'main_drive_gear', 'counter_gear', 'gear_5', 'clutch_hub_sleeve', 'output_shaft'],
      ['input_shaft', 'main_drive_gear', 'counter_gear', 'clutch_hub_sleeve', 'gear_5', 'output_shaft'],
    ],
    summary: 'Overdrive: poros output berputar lebih cepat dari input untuk efisiensi kecepatan tinggi.',
  },
  R: {
    code: 'R',
    label: 'Gigi Mundur (R)',
    ratio: 3.45,
    ratioText: '3,45 : 1',
    direction: 'Berlawanan Mesin',
    type: 'mundur',
    speedGear: null,
    paths: [
      ['input_shaft', 'main_drive_gear', 'counter_gear', 'reverse_idler', 'reverse_gear', 'output_shaft'],
      ['input_shaft', 'main_drive_gear', 'counter_gear', 'reverse_idler', 'reverse_gear', 'clutch_hub_sleeve', 'output_shaft'],
      ['input_shaft', 'main_drive_gear', 'counter_gear', 'reverse_idler', 'clutch_hub_sleeve', 'output_shaft'],
    ],
    summary: 'Reverse idler gear disisipkan untuk membalik arah putaran poros output.',
  },
};

const SPEED_GEARS = ['gear_1', 'gear_2', 'gear_3', 'gear_5'];

export function evaluateTransmissionFlow(gearCode, sequence) {
  const spec = GEAR_SPECS[String(gearCode)];
  if (!spec || spec.paths.length === 0) {
    return {
      ok: false,
      matched: 0,
      total: 0,
      feedback: 'Pilih target gigi 1 sampai 5 atau Mundur (R) untuk latihan menyusun aliran tenaga.',
      diagnostics: [],
    };
  }

  const seq = Array.isArray(sequence) ? sequence : [];
  const exact = spec.paths.find((p) => p.length === seq.length && p.every((c, i) => c === seq[i]));
  if (exact) {
    return {
      ok: true,
      matched: exact.length,
      total: exact.length,
      feedback: `Benar! Aliran tenaga ${spec.label} (${spec.ratioText}) tersambung presisi.`,
      diagnostics: [],
      canonicalPath: exact,
    };
  }

  let best = spec.paths[0];
  let bestScore = -1;
  for (const p of spec.paths) {
    const score = p.reduce((acc, c, i) => acc + (seq[i] === c ? 1 : 0), 0);
    if (score > bestScore) {
      best = p;
      bestScore = score;
    }
  }

  const has = (id) => seq.includes(id);
  const at = (id) => seq.indexOf(id);
  const diag = [];

  if (seq[0] !== 'input_shaft') {
    diag.push('Aliran tenaga selalu dimulai dari Input Shaft yang menerima putaran dari kopling.');
  } else if (seq[1] !== 'main_drive_gear') {
    diag.push('Main Drive Gear menyatu dengan Input Shaft, jadi harus menjadi tahap kedua.');
  }
  if (seq.at(-1) !== 'output_shaft') {
    diag.push('Aliran tenaga harus berakhir di Output Shaft menuju propeller shaft.');
  }

  const stray = SPEED_GEARS.filter((g) => g !== spec.speedGear && has(g));

  if (spec.type === 'direct') {
    if (has('counter_gear')) diag.push('Pada direct drive (Gigi 4), counter gear ikut berputar tetapi TIDAK meneruskan tenaga ke output.');
    if (stray.length || has('reverse_idler') || has('reverse_gear')) diag.push('Direct drive tidak melewati roda gigi tingkat maupun gigi mundur.');
    if (!has('clutch_hub_sleeve')) diag.push('Tambahkan Clutch Hub Sleeve untuk mengunci Main Drive Gear langsung ke Output Shaft.');
  } else if (spec.type === 'mundur') {
    if (!has('counter_gear')) diag.push('Reverse idler digerakkan oleh counter gear, sehingga counter gear wajib dilalui.');
    if (!has('reverse_idler')) diag.push('Tanpa Reverse Idler Gear arah putaran output tidak terbalik.');
    else if (has('counter_gear') && at('reverse_idler') < at('counter_gear')) diag.push('Reverse Idler harus berada sesudah Counter Gear.');
    if (stray.length) diag.push(`Roda gigi tingkat maju (${stray.map((g) => PART_BY_ID[g].label).join(', ')}) tidak dilalui saat mundur.`);
    if (has('reverse_idler') && !has('reverse_gear') && !has('clutch_hub_sleeve')) {
      diag.push('Setelah idler, tenaga diteruskan ke Reverse Gear sebelum Output Shaft.');
    }
  } else {
    if (!has('counter_gear')) diag.push(`${spec.label} wajib melewati Counter Gear Shaft sebagai perantara.`);
    if (!has(spec.speedGear)) diag.push(`Roda gigi tingkat ${PART_BY_ID[spec.speedGear].label} belum dipilih.`);
    else if (has('counter_gear') && at(spec.speedGear) < at('counter_gear')) {
      diag.push(`${PART_BY_ID[spec.speedGear].label} digerakkan oleh counter gear, jadi posisinya harus sesudah counter gear.`);
    }
    if (stray.length) diag.push(`Hanya satu roda gigi tingkat yang meneruskan tenaga; ${stray.map((g) => PART_BY_ID[g].label).join(', ')} berputar bebas.`);
    if (!has('clutch_hub_sleeve')) diag.push('Tambahkan Clutch Hub Sleeve agar roda gigi tingkat terkunci ke Output Shaft.');
    if (has('reverse_idler') || has('reverse_gear')) diag.push('Komponen mundur hanya aktif pada posisi R.');
  }

  if (!diag.length) {
    diag.push('Komponen sudah lengkap, tetapi urutannya belum tepat. Telusuri komponen mana yang menggerakkan komponen berikutnya.');
  }

  return {
    ok: false,
    matched: bestScore,
    total: best.length,
    feedback: `Urutan belum tepat (${bestScore} dari ${best.length} tahap cocok). Transmisi tertahan (jammed).`,
    diagnostics: diag.slice(0, 4),
  };
}

// The trainer wheel is keyed directly to the output shaft (no final drive).
// Applies equally to an RPM reading and an angular increment in radians.
export function outputRotation(gear, input) {
  const ratio = GEAR_SPECS[gear]?.ratio;
  if (!(ratio > 0) || !input) return 0;
  return gear === 'R' ? -input / ratio : input / ratio;
}
