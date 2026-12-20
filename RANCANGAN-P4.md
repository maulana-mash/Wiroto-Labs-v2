# Rancangan P4 — Penyempurnaan 3D Sculta & Engine Lab (Wiroto Labs Web V2)

Dokumen ini menjadi cetak biru bersama (Mash, Gemini, dan GPT) untuk mengeksekusi **P4** secara bertahap menggunakan **Sculta 0.4.7** (`C:\Users\Mash_Maulana\.cargo\bin\sculta.exe`) dan arsitektur studio Three.js Web V2 (`src/scene/studio.js`, `src/scene/scultaModels.js`, `STANDAR-3D.md`). Seluruh pengembangan tetap khusus **Web V2** (V1 dan Android tidak diubah; tanpa push/deploy sebelum peninjauan pengguna).

---

## 1. Prinsip Arsitektur Sculta ↔ Three.js

Agar model 3D tampak mekanis, akurat, ringan (≥ 60 FPS di laptop dan ponsel), serta bisa dianimasikan dan diurai (`Exploded View`) tanpa tumpang tindih:

1. **Satuan & Ekspor Baku (`STANDAR-3D.md`):**
   - Semua berkas sumber ditulis di `models/<id>.sculta` dalam satuan **mm** dengan `pivot("origin")`.
   - Kompilasi lewat `sculta eval --scene --strict --smooth 35 -u mm -o assets/models/<id>.glb models/<id>.sculta`.
   - Nama node memakai awalan grup `<grup>_<bagian>` (datar, tanpa transformasi node) agar langsung terbaca oleh `decodeModel()` di `src/scene/scultaModels.js`.
2. **Pembagian Kerja Sculta vs Three.js:**
   - **Dibuat di Sculta (`.sculta` → `.glb`):** Semua komponen mekanis detail (bevel, lubang baut, sirip pendingin, alur sabuk, gigi roda, blok silinder cutaway, kepala silinder, katup, poros engkol, turbo housing, pompa VE, common rail).
   - **Digerakkan di Three.js (`studio.js` + `*Scene.js`):** Rotasi poros (`crank`, `cam`, `wheel`, `rotor`), gerak bolak-balik piston/katup/kampas, interpolasi `Terurai`, `PartMarkers` (label + fokus bagian), mode `Cutaway/X-Ray`, serta indikator aliran/percikan/injeksi.
3. **Anggaran Geometri & Verifikasi Otomatis:**
   - Target ≤ `35.000` segitiga dan ≤ `1,5 MB` per berkas `.glb` (tanpa dependensi kompresi eksternal agar tetap 100% offline).
   - Setiap model baru wajib masuk pengujian dimensi bounding-box dan uji pisah tanpa overlap (`separateParts(asset, 1)`) di `tests/scultaModels.test.js`.
4. **Perluasan Kecil Pipeline (`tools/build-models.mjs` & `src/scene/scultaModels.js`):**
   - Tambahkan dukungan argumen filter pada `tools/build-models.mjs` (mis. `node tools/build-models.mjs en_k5` untuk membangun satu model saat iterasi cepat, atau tanpa argumen untuk membangun semua).
   - Simpan ukuran file (KB) dan jumlah segitiga pada output CLI build.
   - Pertahankan 100% kompatibilitas 4 aset AC yang sudah ada (`ac_compressor`, `ac_drier`, `ac_expansion`, `ac_pressure`).

---

## 2. Jalur P4A — Penyempurnaan Model 3D Trainer Aktif dengan Sculta

Mengganti geometri primitif Three.js pada trainer yang sudah berjalan tanpa mengubah logika simulasi maupun antarmuka latihan.

### Gelombang 1 — Upgrade Chassis Lab (Tahap 8, Prioritas Visual Tertinggi)

| ID Aset | Sumber Sculta → GLB | Sumbu | Grup Bagian (`<grup>_*`) & Peran Animasi |
| :--- | :--- | :---: | :--- |
| `ch_brake` | `models/ch_brake.sculta` → `assets/models/ch_brake.glb` | `+Z` | `master_*` (silinder master + reservoir transparan), `rotor_*` (cakram berventilasi + hub + 5 baut, berputar di Z), `pads_*` (kampas kiri/kanan dengan pelat backing, menjepit saat tekanan naik), `caliper_*` (badan kaliper floating + piston + bleeder) |
| `ch_clutch` | `models/ch_clutch.sculta` → `assets/models/ch_clutch.glb` | `+Z` | `wheel_*` (roda gila + ring gear starter, berputar sesuai RPM mesin), `plate_*` (pelat gesek + 6 pegas damper + splined hub, berputar sesuai keluaran), `pressure_*` (cover + pegas diafragma + pelat tekan), `bearing_*` (bantalan pelepas + garpu, bergeser di Z saat pedal diinjak) |
| `ch_gearbox` | `models/ch_gearbox.sculta` → `assets/models/ch_gearbox.glb` | `+Z` | `case_*` (potongan rumah transmisi cutaway opsional), `input_*` (poros & pasangan gigi masukan), `counter_*` (poros/gigi perantara mundur), `output_*` (gigi keluaran), `hub_*` (selongsong sinkromis pengunci) — catatan: profil gigi tetap sinkron dengan tabel rasio `ratios` di `src/core/chassis.js` |

### Gelombang 2 — Upgrade Kelistrikan Mesin (Tahap 7)

| ID Aset | Sumber Sculta → GLB | Sumbu | Grup Bagian (`<grup>_*`) & Peran Animasi |
| :--- | :--- | :---: | :--- |
| `el_starter` | `models/el_starter.sculta` → `assets/models/el_starter.glb` | `+Z` | `body_*` (rumah motor + baut pengikat), `solenoid_*` (rumah solenoid + terminal `B`, `M`, `50`), `pinion_*` (poros + roda gigi bendix, maju `+Z` saat `control` aktif dan berputar saat `active`) |
| `el_alternator` | `models/el_alternator.sculta` → `assets/models/el_alternator.glb` | `+Z` | `housing_*` (rumah stator berlubang ventilasi + terminal `B+` + bracket), `rotor_*` (puli rusuk + kipas pendingin + poros, berputar saat mesin hidup) |
| `el_ignition` | `models/el_ignition.sculta` → `assets/models/el_ignition.glb` | `+Y` | `coil_*` (tabung koil primer/sekunder + menara HT), `plug_*` (busi berulir, isolator keramik beralur, elektroda tengah & massa — celah elektroda jadi titik percikan di Three.js) |

---

## 3. Jalur P4B — Perancangan Engine Lab (`EN01–EN04`)

Selaras dengan rencana pada `src/catalog.js` (`#lab-2`), Engine Lab memuat **4 trainer mesin** yang paling relevan untuk kurikulum SMK TKR Indonesia. Seluruh angka performa, suhu, dan tekanan adalah pendekatan edukatif untuk trainer virtual (bukan kalibrasi dyno pabrikan).

### Daftar 4 Modul Engine Lab

| Kode & Rute | Judul & Basis Mesin | Aset Sculta Utama | Fokus Praktik & Mekanisme 3D | Skenario Gangguan & Bukti Ukur |
| :--- | :--- | :--- | :--- | :--- |
| **EN01** `?module=k5` | **Kijang 5K** (Bensin 4-Silinder OHV Karburator) | `models/en_k5.sculta` → `assets/models/en_k5.glb` | Siklus 4-tak FO `1-3-4-2`, mekanisme OHV (camshaft blok → pushrod → rocker arm → katup), tanda timing puli (`0°–15° BTDC`), penyetelan celah katup (TMA Sil. 1 & 4) | **Gangguan:** Celah katup terlalu rapat/longgar atau timing pengapian mundur → tekanan kompresi turun / putaran idle tidak stabil. **Bukti ukur:** Kompresi silinder (bar) & sudut pengapian (°BTDC) sebelum vs sesudah penyetelan |
| **EN02** `?module=k3ve` | **Avanza K3-VE** (Bensin 4-Silinder DOHC 16V EFI + VVT-i) | `models/en_k3ve.sculta` → `assets/models/en_k3ve.glb` | Timing rantai DOHC 2 poros nok, pergeseran fase cam masuk oleh aktuator VVT-i (OCV) saat RPM/beban naik, data sensor EFI (CKP, CMP, MAP, TPS, ECT) & lebar pulsa injektor (`ms`) | **Gangguan:** OCV VVT-i macet (kode DTC virtual) → sudut cam gagal maju pada `2.500 RPM`, torsi turun & konsumsi berlebih. **Bukti ukur:** Sudut advance VVT-i (°CA) & status DTC sebelum vs sesudah perbaikan |
| **EN03** `?module=diesel2l` | **Diesel 2L dan 2L-T** (Diesel Injeksi Tak Langsung VE + Turbo) | `models/en_2l.sculta` → `assets/models/en_2l.glb` | Kompresi tinggi tanpa busi, pra-pemanasan *glow plug*, pompa injeksi distributor VE + injektor mekanis, serta saklar varian **2L (NA)** vs **2L-T (Turbocharger + wastegate)** | **Gangguan:** Tekanan pembukaan injektor turun / *wastegate* bocor pada 2L-T → tekanan boost & tenaga turun, asap simulasi pekat. **Bukti ukur:** Tekanan nozzle (bar) / tekanan boost (bar) sebelum vs sesudah perbaikan |
| **EN04** `?module=2kd` | **2KD-FTV dan Common Rail** (Diesel D-4D Common Rail + Turbo) | `models/en_2kd.sculta` → `assets/models/en_2kd.glb` | Alur bahan bakar tekanan tinggi (*supply pump* → *SCV* → *common rail* + sensor tekanan `MPa` → injektor elektronik → *return line*), tahap *pilot + main injection*, serta prosedur keselamatan tekanan rail | **Gangguan:** SCV macet atau *back-leak* injektor berlebih → tekanan rail aktual jauh di bawah target saat beban naik, mesin masuk mode aman (*limp*). **Bukti ukur:** Tekanan rail aktual vs target (`MPa`) & volume balik injektor (`mL/menit`) sebelum vs sesudah perbaikan |

### Arsitektur Kode Engine Lab (Konsisten dengan Tahap 7 & 8)

1. **`src/core/engine.js` (Simulasi Murni, Bebas DOM & Three.js):**
   - Ekspor `engineJobs` (4 definisi modul: `k5`, `k3ve`, `diesel2l`, `2kd`) dan kelas `EngineBench(id)`.
   - State inti: `running`, `rpm` (`0` saat mati; `750–4500 RPM` saat hidup), `load` (`0–100%`), `crankDeg` (`0–720°` untuk 1 siklus 4-tak penuh), `variant` (khusus `diesel2l`: `'2L'` vs `'2L-T'`), `tuning` (celah katup/timing untuk `k5`), `fault`, `repaired`, `before`, `after`, `complete`.
   - Fungsi murni:
     - `strokeOf(crankDeg, cylIndex)`: mengembalikan fase langkah (`Hisap`, `Kompresi`, `Usaha`, `Buang`) untuk FO `1-3-4-2` (offset `0°`, `540°`, `180°`, `360°`).
     - `pistonOffsetMm(crankDeg, strokeMm, rodMm)`: kinematika engkol-batang eksak untuk animasi piston akurat.
     - `sample()`: menghasilkan 4 metrik utama per mesin, sudut cam/VVT-i, status percikan/injeksi per silinder, tekanan rail/boost, dan metrik pembanding `before`/`after`.
     - `tick(dt)`, `record()`, `fix()`, `reset(fault)`.
2. **`src/scene/engineScene.js` (Renderer 3D Terpadu):**
   - Menggunakan `mountStudio` dan `materialBank` dari `src/scene/studio.js`, pemuatan GLB dari `src/scene/scultaModels.js`, serta `PartMarkers` dari `src/scene/partMarkers.js`.
   - Mendukung 3 mode tampilan: **Normal**, **Cutaway / X-Ray** (blok silinder transparan untuk melihat piston, poros engkol, dan aliran ruang bakar), dan **Terurai** (`10%–100%`).
   - Animasinya diperlambat secara edukatif (atau dilengkapi kontrol *Slow-Mo* `0,1× / 0,5× / 1×` agar siswa bisa mengamati urutan pembakaran `1-3-4-2` dan gerak katup secara jelas).
   - Saat mesin mati (`running === false`), seluruh bagian bergerak diam total (tetap menyediakan mode **Putar engkol manual +15° / +90°** khusus `EN01` untuk mencari TMA saat penyetelan celah katup).
3. **`src/engine.js` (Antarmuka Panel):**
   - Mengikuti pola `src/chassis.js` dan gaya `.lab-wrap.svc.power.chassis` di `src/styles/labs.css` (tanpa emoji Unicode, ikon SVG murni, koma desimal Indonesia, angka `tabular-nums`).
   - Menyediakan kontrol: `Demo`, `Latihan gangguan`, `Reset`, `Nyalakan/Matikan mesin`, slider `RPM` & `Beban`, tombol `Terurai`, `X-Ray`, `Penanda`, `Fokus bagian`, `Jarak terurai`, `Atur ulang kamera`, `Catat pengukuran`, `Perbaiki`, dan kartu `Bukti pengukuran` (Gangguan vs Normal).
4. **Titik Integrasi Aplikasi & Pengujian:**
   - `src/start.js`: tambahkan deteksi `engineRoute = engineJobs.some(job => job.id === route)` → impor malas `./engine.js`.
   - `src/catalog.js`: pindahkan modul yang sudah jadi dari daftar `Direncanakan` ke daftar aktif `plans[2][2]` dengan kode `EN01–EN04`, serta arahkan tautan header `Engine Lab` ke `./index.html#lab-2`.
   - `tests/engine.test.js`: uji FO `1-3-4-2`, kinematika piston/katup, perilaku normal vs gangguan vs perbaikan untuk keempat mesin, dan verifikasi `before`/`after`.
   - `tests/catalog.test.js` & `tests/viewport.html`: perbarui jumlah modul aktif dan tambahkan opsi halaman Engine Lab di `viewport.html`.

---

## 4. Jalur P4C — Rencana Validasi Pengajar (SMK TKR)

Sebelum dipakai sebagai acuan praktik kelas, lakukan uji singkat bersama 1–2 guru produktif TKR memakai lembar cek 5 poin:
1. **Ketepatan mekanisme & istilah bengkel:** Cek arah putaran, urutan pengapian `1-3-4-2`, hubungan puli–kopling AC, interlock kopling transmisi, serta akurasi istilah Indonesia (mis. TMA/TMB, celah katup, selongsong sinkromis, SCV, *back-leak*).
2. **Kewajaran rentang angka edukatif:** Pastikan angka tekanan manifold AC, tegangan jatuh kelistrikan, tekanan rem, rasio gigi, kompresi, boost 2L-T, dan tekanan rail 2KD mudah dibedakan siswa antara kondisi normal vs gangguan.
3. **Keterbacaan di kelas & perangkat siswa:** Uji tampilan pada proyektor kelas (`1280 × 720` / `1440 × 900`) dan ponsel siswa (`360 × 800` / `390 × 844`) — cek label `PartMarkers`, kontras warna, dan kelancaran orbit di Chrome/Edge GPU nyata (P2).
4. **Alur evaluasi siswa:** Pastikan langkah *Ukur → Analisis → Perbaiki → Ukur ulang & Verifikasi* mencegah tebak-tebakan acak.
5. **Dokumentasi hasil:** Catat perangkat, peramban, FPS nyata, dan masukan pengajar di `LANJUTKAN.md` sebelum menandai siap publikasi.

---

## 5. Peta Jalan Eksekusi Bertahap (Milestone)

| Milestone | Lingkup Deliverable | Kriteria Selesai (Terukur) |
| :--- | :--- | :--- |
| **M4.1 — Pipeline Sculta Multi-Lab** | Perluas `tools/build-models.mjs` (filter per model + laporan KB & segitiga) & dukung konfigurasi grup fleksibel di `src/scene/scultaModels.js` | `node tools/build-models.mjs` berjalan bersih untuk 4 model AC lama; seluruh **86/86 tes** tetap lulus |
| **M4.2 — Upgrade 3D Sasis ke Sculta** | Buat `models/ch_brake.sculta`, `ch_clutch.sculta`, `ch_gearbox.sculta` → `.glb` dan integrasikan ke `src/scene/chassisScene.js` | Dimensi & uji pisah tanpa overlap lulus di `tests/scultaModels.test.js`; `tests/chassis.test.js` lulus; `PartMarkers` 0 overlap di browser `1440 × 900` & `390 × 844` |
| **M4.3 — Engine Lab Bensin (`EN01` & `EN02`)** | Bangun `src/core/engine.js`, `src/engine.js`, `src/scene/engineScene.js`, `models/en_k5.sculta`, `models/en_k3ve.sculta`, integrasi `start.js` & `catalog.js`, serta `tests/engine.test.js` | Katalog menampilkan `EN01` & `EN02` aktif (sisa 2 diesel masih `Direncanakan`); FO `1-3-4-2`, X-Ray, terurai, dan alur gangguan→perbaikan lulus unit test + audit browser 0 error |
| **M4.4 — Engine Lab Diesel (`EN03` & `EN04`) + Upgrade Tahap 7** | Tambah `models/en_2l.sculta` (2L / 2L-T), `models/en_2kd.sculta` (Common Rail), lalu opsional upgrade `el_starter`, `el_alternator`, `el_ignition` ke Sculta | Seluruh 4 modul Engine Lab aktif (**21 modul + 1 servis**); seluruh GLB lulus batas segitiga/overlap; `tests/viewport.html` 0 luapan horizontal |
| **M4.5 — Uji GPU Nyata (P2) & Validasi Pengajar** | Cek Chrome/Edge GPU nyata (orbit kamera, memori, FPS), tinjauan pengajar TKR, dan finalisasi dokumentasi | Catatan uji perangkat/peramban & masukan pengajar terekam di `LANJUTKAN.md`; siap ditinjau Mash sebelum push/deploy |
