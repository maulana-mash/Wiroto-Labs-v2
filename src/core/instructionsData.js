// src/core/instructionsData.js
// Pusat data panduan umum laboratorium, instruksi tugas per modul, dan informasi aplikasi Wiroto Labs.

export const APP_META = {
  name: 'Wiroto Labs',
  subtitle: 'Virtual Automotive Lab',
  version: 'v2.4.0',
  developer: 'Mash Maulana',
  umbrella: 'Mash Project',
  moduleCount: 19,
  labCount: 4,
  summary: 'Simulator laboratorium otomotif 3D luring (offline) untuk praktikum Kelistrikan Bodi, Sistem AC, Mesin & Kelistrikan Mesin, serta Chasis.',
  changelog: [
    {
      version: 'v2.4.0',
      note: 'Menu Pengaturan terpadu, penguat volume audio ramah HP dengan limiter, 5 preset suara latar + unggah audio kustom (IndexedDB), pemilihan suasana terpadu, panel instruksi kontekstual, dan identitas Mash Project.',
    },
    {
      version: 'v2.3.0',
      note: 'Audit & penyempurnaan 14/14 model 3D Sculta (watertight manifold), detail mekanis gearbox & koil, serta presisi pengaitan pinion starter ke lingkar luar flywheel.',
    },
    {
      version: 'v2.2.0',
      note: 'Ekosistem Mesin & Kelistrikan Mesin 3D (EN01-EN04) dengan kamera 2-level, distributor & celah platina interaktif, serta ruang bakar X-Ray.',
    },
    {
      version: 'v2.1.0',
      note: 'Audio bengkel hybrid offline (25 aset soundbank) dan layar muat Precision Workshop Dial.',
    },
    {
      version: 'v2.0.0',
      note: 'Arsitektur workbench 1-halaman terpadu mencakup 19 modul pada 4 laboratorium otomotif.',
    },
  ],
};

export const GENERAL_GUIDES = [
  {
    id: 'navigasi',
    title: 'Navigasi Kamera 3D',
    items: [
      'Desktop: klik kiri dan seret untuk memutar 360 derajat, gulir roda tetikus untuk zoom, klik kanan dan seret untuk menggeser.',
      'HP / Layar Sentuh: seret 1 jari untuk memutar, cubit 2 jari untuk zoom, dan geser 2 jari untuk memindahkan posisi kamera.',
      'Gunakan tombol Atur Ulang Kamera atau pilih preset sudut pandang bila objek keluar dari bingkai.',
    ],
  },
  {
    id: 'kabel',
    title: 'Pasang & Lepas Kabel',
    items: [
      'Pilih jenis dan panjang kabel yang sesuai di laci Alat sebelum mengetuk pin asal dan pin tujuan.',
      'Kutub baterai (BAT+ dan BAT-) wajib memakai kabel berjepit buaya. Pastikan jalur positif selalu melalui sekring.',
      'Pada modul EN02-EN04, ketuk langsung kabel 3D pada mesin untuk mencabut atau memasang kembali jalur kelistrikan.',
    ],
  },
  {
    id: 'multimeter',
    title: 'Multimeter Digital',
    items: [
      'Mode V DC: pasang probe merah (+) dan hitam (-) secara paralel pada titik uji saat daya aktif untuk mengukur tegangan.',
      'Mode Ohm / Kontinuitas: pastikan sumber daya OFF sebelum memeriksa hambatan beban, sakelar, atau sekring putus.',
      'Mode A DC: rangkai probe secara seri terhadap beban agar pembacaan arus akurat.',
    ],
  },
  {
    id: 'k3',
    title: 'Keselamatan Kerja (K3)',
    items: [
      'Selalu posisikan kunci kontak OFF sebelum melepas, memindahkan, atau memperbaiki kabel dan komponen.',
      'Hindari menghubungkan langsung +12V ke massa (GND) tanpa beban karena akan memutus sekring seketika.',
      'Pada Servis AC 3D (AC05), patuhi urutan aman katup HP/LP dan posisi tabung refrigeran untuk mencegah backflow dan liquid slugging.',
    ],
  },
];

// Anda dapat menambahkan atau memodifikasi tugas praktikum / LKPD khusus per modul di objek berikut.
export const MODULE_INSTRUCTIONS = {
  fig00: {
    code: '00',
    title: 'Dasar Kelistrikan & Multimeter',
    goal: 'Memahami Hukum Ohm, polaritas LED, rangkaian seri-paralel resistor, serta teknik pengukuran tegangan, hambatan, dan arus.',
    steps: [
      'Rangkai beban lampu, buzzer, atau resistor dari sumber BAT+ melalui sakelar dan sekring menuju BAT-.',
      'Buka Multimeter Digital dan ukur tegangan pada terminal sumber (V DC) serta hambatan resistor saat sakelar OFF (Ohm).',
      'Uji polaritas maju vs mundur pada LED dan amati perbedaan terang lampu saat resistor dirangkai seri.',
    ],
    target: 'Seluruh daftar periksa (checklist) praktikum menyala hijau tanpa memutus sekring.',
  },
  fig01: {
    code: '01',
    title: 'Rangkaian Sekring & Beban',
    goal: 'Merangkai jalur pengaman sekring dan kunci kontak untuk menyalakan beban lampu tunggal secara aman.',
    steps: [
      'Hubungkan BAT+ menuju terminal input kunci kontak, lanjutkan ke sekring, lalu ke lampu dan kembali ke BAT-.',
      'Putar kunci kontak ke posisi IG dan pastikan lampu menyala normal.',
      'Bila sekring putus akibat salah jalur, perbaiki kabel lalu tekan tombol Sekring untuk mengganti sekring baru.',
    ],
    target: 'Lampu beban menyala stabil dengan status Aki dan Sekring aman.',
  },
  fig02: {
    code: '02',
    title: 'Rangkaian Relay & Klakson',
    goal: 'Memisahkan sirkuit kendali kumparan relay (85-86) dengan sirkuit beban arus besar klakson (30-87).',
    steps: [
      'Hubungkan jalur kontrol kunci kontak dan tombol klakson ke terminal kumparan relay 85-86.',
      'Hubungkan jalur daya utama dari baterai melalui sekring ke terminal 30, lalu dari terminal 87 menuju klakson dan massa.',
      'Tekan tombol klakson dan pastikan bunyi klik relay diikuti suara klakson dual-disc.',
    ],
    target: 'Relay aktif saat tombol ditekan dan klakson berbunyi penuh.',
  },
  fig03: {
    code: '03',
    title: 'Lampu Kota & Lampu Rem',
    goal: 'Merangkai dua sirkuit penerangan terpisah untuk lampu posisi (kota) dan sakelar pedal rem.',
    steps: [
      'Rangkai jalur lampu kota melalui sakelar kombinasi dan pastikan kedua sisi menyala serempak.',
      'Rangkai jalur lampu rem melalui sakelar rem (aktif bahkan saat kunci kontak ACC/OFF sesuai skema).',
      'Uji kedua sakelar satu per satu maupun bersamaan dan periksa tegangan pada tiap soket lampu.',
    ],
    target: 'Lampu kota dan lampu rem bekerja independen sesuai kendali sakelarnya.',
  },
  fig04: {
    code: '04',
    title: 'Rangkaian Lampu Kepala',
    goal: 'Merangkai lampu kepala jarak dekat (Low Beam) dan jarak jauh (High Beam) menggunakan relay serta sakelar dimmer.',
    steps: [
      'Hubungkan rangkaian pengendali sakelar utama dan sakelar dimmer menuju relay Low dan relay High.',
      'Hubungkan jalur daya masing-masing relay ke filamen Low dan High pada kedua unit lampu kepala.',
      'Uji perpindahan mode Low ke High dan ukur jatuh tegangan (voltage drop) pada kabel positif dan massa.',
    ],
    target: 'Kedua lampu kepala berpindah mulus antara Low Beam dan High Beam.',
  },
  fig05: {
    code: '05',
    title: 'Lampu Sein & Hazard',
    goal: 'Merangkai flasher elektronik untuk mengedipkan lampu sein kiri, kanan, dan tanda bahaya (Hazard).',
    steps: [
      'Hubungkan sumber daya menuju terminal B flasher, terminal E ke massa, dan terminal L menuju sakelar sein/hazard.',
      'Sambungkan keluaran kiri (LH) dan kanan (RH) ke lampu sein depan serta belakang.',
      'Uji mode sein kiri, sein kanan, dan hazard sambil mendengarkan ritme detak flasher.',
    ],
    target: 'Lampu sein berkedip sesuai arah sakelar dan seluruh sisi berkedip serempak saat Hazard ON.',
  },
  fig06: {
    code: '06',
    title: 'Full Trainer Kelistrikan Bodi',
    goal: 'Mengintegrasikan seluruh sistem kelistrikan bodi (klakson, lampu kepala, sein, hazard, kota, rem) dalam satu papan trainer.',
    steps: [
      'Bangun jalur distribusi daya utama melalui kotak sekring dan terminal tumpuk (stacking) dengan rapi.',
      'Rangkai satu subsistem demi satu subsistem lalu uji fungsinya sebelum beralih ke subsistem berikutnya.',
      'Pastikan seluruh indikator checklist selesai 100% dan periksa kualitas sambungan massa bersama.',
    ],
    target: 'Seluruh subsistem klakson, lampu kepala, dan sein/hazard aktif end-to-end.',
  },
  ac01: {
    code: 'AC01',
    title: 'Kelistrikan Blower & Resistor',
    goal: 'Merangkai motor blower kabin 3 tingkat kecepatan melalui blok resistor pengatur tegangan.',
    steps: [
      'Hubungkan sumber +12V melalui sekring dan sakelar pemilih kecepatan (0-1-2-3) menuju blok resistor dan motor blower.',
      'Ubah kecepatan dari 0 ke 1, 2, dan 3 sambil mengamati perubahan suara dan putaran blower.',
      'Gunakan Multimeter V DC untuk membandingkan tegangan pada motor blower di tiap tingkat kecepatan.',
    ],
    target: 'Kecepatan blower meningkat bertahap pada posisi 1, 2, dan 3 dengan penurunan tegangan sesuai resistor.',
  },
  ac02: {
    code: 'AC02',
    title: 'Kelistrikan Magnetic Clutch',
    goal: 'Merangkai sirkuit interlock seri (sakelar A/C, thermostat, pressure switch) menuju relay kopling magnet kompresor.',
    steps: [
      'Rangkai sakelar A/C, thermostat, dan pressure switch secara seri menuju kumparan relay kopling magnet.',
      'Hubungkan kontak beban relay (30-87) menuju koil magnetic clutch kompresor dan massa.',
      'Uji pemutusan otomatis saat thermostat atau pressure switch terbuka.',
    ],
    target: 'Magnetic clutch mengait hanya bila seluruh interlock pengaman dalam keadaan tertutup.',
  },
  ac03: {
    code: 'AC03',
    title: 'Full Trainer Sistem AC',
    goal: 'Mengoperasikan sistem kelistrikan dan mekanis AC lengkap dengan pemantauan Manifold Gauge dan suhu kabin.',
    steps: [
      'Rangkai kelistrikan blower dan magnetic clutch, lalu buka HUD Manifold untuk memantau tekanan LP/HP.',
      'Hidupkan motor penggerak terlebih dahulu, lalu aktifkan blower dan sakelar A/C.',
      'Amati perbedaan puli bebas (A/C OFF) vs poros kompresor terkopel (A/C ON) serta respon saat pressure switch trip.',
    ],
    target: 'Kompresor terkopel pada 1.500 RPM, pendinginan kabin aktif, dan interlock bekerja benar.',
  },
  ac04: {
    code: 'AC04',
    title: 'Diagnosis Gangguan Kelistrikan AC',
    goal: 'Menemukan 6 gangguan kelistrikan AC secara sistematis menggunakan bukti pengukuran tegangan DC sebelum perbaikan.',
    steps: [
      'Aktifkan daya dan penggerak, lalu amati gejala komponen yang gagal bekerja.',
      'Ukur titik-titik tegangan menggunakan probe DC pada panel diagnosis untuk membuktikan lokasi kerusakan.',
      'Pilih diagnosis yang tepat, lakukan perbaikan, lalu verifikasi ulang bahwa poros kompresor dan blower kembali normal.',
    ],
    target: 'Menyelesaikan seluruh 6 kasus gangguan dengan bukti ukur valid tanpa penalti tebakan.',
  },
  service: {
    code: 'AC05',
    title: 'Servis AC 3D (Recovery, Vakum & Isi)',
    goal: 'Melaksanakan prosedur standar perawatan AC R-134a meliputi pasang selang, recovery, vakum, uji tahan, perbaikan, dan pengisian 500 g.',
    steps: [
      'Hubungkan selang biru (LP), merah (HP), dan kuning (tabung/unit) secara tepat sesuai warna port.',
      'Lakukan pembacaan awal saat mesin dan A/C aktif, kemudian matikan mesin sebelum recovery dan vakum.',
      'Jalankan Uji Tahan vakum; bila bocor/gangguan terdeteksi, perbaiki lalu vakum ulang hingga lolos sebelum mengisi 500 g refrigeran.',
    ],
    target: 'Menuntaskan seluruh langkah servis dengan skor tinggi dan 0 pelanggaran K3 (backflow / liquid slugging).',
  },
  engine_stand: {
    code: 'EN01',
    title: 'Trainer Mesin Bensin 4-Silinder',
    goal: 'Mempelajari siklus 4-langkah (720 derajat), mekanisme starter-flywheel, distributor platina, dan analisis gangguan pengapian/pendinginan.',
    steps: [
      'Putar kunci kontak OFF → ON → tahan START hingga pinion mengait flywheel dan mesin menyala idle.',
      'Aktifkan mode X-Ray untuk mengamati langkah hisap, kompresi, usaha (api oranye), dan buang pada silinder 1-3-4-2.',
      'Uji pengaruh celah platina (0,00-0,90 mm), pelepasan kondensor, pencabutan kabel busi S1-S4, serta latihan gangguan.',
    ],
    target: 'Memahami hubungan urutan pengapian 1-3-4-2, celah platina optimal (0,40-0,50 mm), dan perbaikan gangguan saat mesin mati.',
  },
  starter: {
    code: 'EN02',
    title: 'Sistem Starter 3D',
    goal: 'Menganalisis aliran arus solenoid (terminal 50, B, M) serta mendiagnosis gangguan jatuh tegangan atau kabel putus pada motor starter.',
    steps: [
      'Tahan kunci kontak START pada Konteks Mesin 3D untuk mengamati pinion meluncur mengait ring gear flywheel.',
      'Uji cabut-pasang langsung pada 5 kabel 3D dan buka mode Detail Komponen untuk inspeksi internal starter.',
      'Aktifkan Latihan Gangguan, ukur tegangan pada 3 titik ukur sebagai bukti, lakukan perbaikan, lalu ukur ulang.',
    ],
    target: 'Gangguan teridentifikasi berdasarkan pengukuran tegangan dan starter kembali memutar mesin normal.',
  },
  charging: {
    code: 'EN03',
    title: 'Sistem Pengisian & Alternator 3D',
    goal: 'Mengukur kurva tegangan dan arus pengisian alternator terhadap perubahan putaran mesin (750-4.500 RPM) serta mendiagnosis kegagalan pengisian.',
    steps: [
      'Jalankan mesin lalu geser RPM dari 750 hingga 4.500 RPM sambil mengamati aliran arus 3D ke baterai dan tegangan aki.',
      'Gunakan mode Detail Komponen dan Terurai untuk memeriksa rotor kutub cakar, slip ring, dan stator.',
      'Aktifkan Latihan Gangguan, buktikan penurunan tegangan lewat Voltmeter DC, perbaiki, lalu verifikasi pengisian kembali normal.',
    ],
    target: 'Tegangan pengisian terukur stabil di rentang 13,8-14,5 V saat putaran mesin dinaikkan.',
  },
  ignition: {
    code: 'EN04',
    title: 'Pengapian Konvensional & Distributor 3D',
    goal: 'Menyetel celah platina, mengamati sudut dwell, fungsi kondensor, serta dampak misfire kabel busi pada pembakaran 4 silinder.',
    steps: [
      'Buka tutup distributor (Transparan / Terbuka) pada Konteks Mesin atau Detail Komponen untuk melihat nok 4-tonjolan dan platina.',
      'Geser slider Celah Platina ke 0,05 mm (terlalu rapat) vs 0,45 mm (optimal) dan lepas kondensor untuk melihat loncatan api kontak.',
      'Cabut salah satu kabel busi S1-S4 dalam mode X-Ray, lalu selesaikan Latihan Gangguan lewat pengukuran primer koil.',
    ],
    target: 'Seluruh 4 silinder menyala serempak pada celah platina optimal tanpa percikan api berlebih di platina.',
  },
  brake: {
    code: 'CH01',
    title: 'Sistem Rem Hidraulis 3D',
    goal: 'Memahami transmisi tekanan hidraulis dari master silinder ke piston kaliper serta efek kampas aus atau udara palsu.',
    steps: [
      'Pilih Konteks Mobil lalu klik area rem atau beralih ke Detail Rakitan untuk melihat gerak pushrod, piston, dan jepitan kampas.',
      'Tekan pedal rem saat roda berputar untuk mengamati kenaikan tekanan hidraulis dan perlambatan cakram.',
      'Aktifkan Latihan Gangguan, catat hasil ukur performa pengereman, perbaiki, lalu bandingkan hasil sebelum dan sesudah.',
    ],
    target: 'Gaya pengereman pulih penuh dan roda berhenti sesuai spesifikasi tekanan pedal.',
  },
  clutch: {
    code: 'CH02',
    title: 'Sistem Kopling Manual 3D',
    goal: 'Mengamati kerja pegas diafragma, bantalan pembebas, dan pelat gesek dalam menyambung serta memutus putaran mesin ke transmisi.',
    steps: [
      'Hidupkan mesin dengan tahan START, lalu tekan pedal kopling untuk melihat bantalan menekan jari pegas diafragma.',
      'Gunakan mode Terurai untuk memeriksa urutan roda gila, pelat gesek, pelat tekan, dan bantalan pembebas.',
      'Aktifkan Latihan Gangguan untuk menganalisis slip kopling, catat selisih putaran, perbaiki, dan uji ulang.',
    ],
    target: 'Putaran poros keluaran selaras penuh dengan mesin tanpa slip saat pedal dilepas.',
  },
  gearbox: {
    code: 'CH03',
    title: 'Transmisi Manual 5-Percepatan + R',
    goal: 'Menelusuri aliran tenaga (power flow) dari Input Shaft ke Output Shaft untuk gigi 1-5 serta arah putar terbalik pada gigi Mundur (R).',
    steps: [
      'Pada tab Latihan Aliran Tenaga, pilih target gigi (1-5 atau R), lalu klik komponen roda gigi dan hub sleeve berurutan langsung di 3D.',
      'Tekan Validasi Jalur untuk mengecek ketepatan urutan aliran tenaga dan baca diagnostiknya.',
      'Pindah ke tab Demo Pindah Gigi, hidupkan mesin, lalu uji perpindahan gigi 1-5, R, dan N sambil memantau RPM serta arah roda.',
    ],
    target: 'Aliran tenaga seluruh posisi gigi (1-5 dan R) tervalidasi benar dan rasio RPM keluaran terkonfirmasi.',
  },
};

export function getModuleInstruction(moduleId) {
  if (moduleId && MODULE_INSTRUCTIONS[moduleId]) {
    return MODULE_INSTRUCTIONS[moduleId];
  }
  return {
    code: String(moduleId || 'LAB').toUpperCase(),
    title: 'Modul Praktikum Otomotif 3D',
    goal: 'Melakukan eksplorasi struktur 3D, pengukuran parameter kerja, dan diagnosis gangguan secara sistematis.',
    steps: [
      'Amati susunan komponen utama menggunakan mode Normal, X-Ray, atau Terurai.',
      'Jalankan simulasi dan catat data pengukuran awal sebagai acuan.',
      'Lakukan perbaikan bila terdapat gangguan, lalu verifikasi ulang pada kondisi uji yang sama.',
    ],
    target: 'Seluruh parameter kerja terverifikasi kembali dalam batas normal.',
  };
}
