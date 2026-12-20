<p align="center">
  <a href="https://wiroto-labs-v2.vercel.app">
    <img src="assets/logo.png" alt="Logo Wiroto Labs" width="150" />
  </a>
</p>

<h1 align="center">Wiroto Labs Web V2</h1>

<p align="center">
  <strong>Simulator Laboratorium Otomotif 3D Luring (Offline-Ready)</strong><br />
  Workbench web interaktif 1 halaman yang mencakup <strong>19 modul praktikum</strong> dalam <strong>4 laboratorium otomotif</strong> (Kelistrikan Bodi, Sistem AC, Mesin &amp; Kelistrikan Mesin, serta Chasis) berbasis Three.js dan Web Audio tanpa bundler maupun CDN eksternal.
</p>

<p align="center">
  <a href="https://wiroto-labs-v2.vercel.app"><img src="https://img.shields.io/badge/Live%20Demo-wiroto--labs--v2.vercel.app-1d4ed8?style=for-the-badge&logo=vercel&logoColor=white&labelColor=18181b" alt="Live Demo" /></a>
  <img src="https://img.shields.io/badge/Rilis-v2.4.0-18181b?style=for-the-badge&labelColor=333333" alt="Rilis v2.4.0" />
  <img src="https://img.shields.io/badge/Modul-19%20Modul%20%7C%204%20Lab-18181b?style=for-the-badge&labelColor=333333" alt="19 Modul, 4 Lab" />
  <img src="https://img.shields.io/badge/Offline--Ready-WebGL%202%20%7C%20Three.js-18181b?style=for-the-badge&labelColor=333333" alt="Offline WebGL 2" />
  <a href="https://github.com/maulana-mash/Wiroto-Labs-v2/actions/workflows/ci.yml"><img src="https://img.shields.io/badge/Tes%20Otomatis-160%2F160%20Lulus-18181b?style=for-the-badge&logo=githubactions&logoColor=white&labelColor=333333" alt="Status Tes" /></a>
</p>

<p align="center">
  <a href="#pratinjau-antarmuka">Pratinjau</a> &bull;
  <a href="#fitur-utama">Fitur Utama</a> &bull;
  <a href="#katalog-19-modul-praktikum">Katalog Modul</a> &bull;
  <a href="#cara-menjalankan-secara-lokal">Cara Menjalankan</a> &bull;
  <a href="#pengujian--pembuatan-ulang-aset">Pengujian</a> &bull;
  <a href="#arsitektur--tech-stack">Arsitektur</a> &bull;
  <a href="#kredit--lisensi">Kredit</a>
</p>

---

## Pratinjau Antarmuka

*Seluruh tangkapan layar berikut diambil langsung dari rilis produksi `v2.4.0`.*

<p align="center">
  <img src="assets/screenshots/desktop-en01-mesin-xray.png" alt="EN01 Trainer Mesin Bensin 4-Silinder Mode X-Ray" width="820" />
</p>

<details>
<summary>Lihat tangkapan layar lainnya (Kelistrikan, Servis AC 3D, Pengapian, Transmisi, Pengaturan &amp; Mobile)</summary>

| Kelistrikan Bodi (`Fig. 00`) | Servis AC 3D (`AC05`) |
| :---: | :---: |
| ![Kelistrikan Bodi Fig. 00](assets/screenshots/desktop-kelistrikan.png) | ![Servis AC 3D AC05](assets/screenshots/desktop-ac05-servis.png) |

| Pengapian &amp; Distributor 3D (`EN04`) | Transmisi Manual 5-Percepatan + R (`CH03`) |
| :---: | :---: |
| ![Pengapian dan Distributor EN04](assets/screenshots/desktop-en04-pengapian.png) | ![Transmisi Manual CH03](assets/screenshots/desktop-ch03-transmisi.png) |

| Menu Pengaturan Terpadu (`v2.4.0`) | Tampilan Ponsel (`390 × 844`) |
| :---: | :---: |
| ![Menu Pengaturan v2.4.0](assets/screenshots/desktop-pengaturan.png) | <img src="assets/screenshots/mobile-kelistrikan.png" width="220" alt="Tampilan Ponsel Wiroto Labs" /> |

</details>

---

## Fitur Utama

1. **Workbench 1-Halaman &amp; 19 Modul Terintegrasi:**
   - Sidebar terpadu mengelompokkan seluruh 19 modul ke 4 laboratorium berurutan (**Kelistrikan** → **Sistem AC** → **Mesin** → **Chasis**) dan dapat dilipat lewat klik logo Wiroto Labs agar ruang kanvas 3D maksimal di desktop maupun ponsel.
   - Setiap perpindahan modul melakukan pelepasan sumber daya (`dispose()`) penuh sehingga tepat **1 konteks WebGL aktif** per waktu.

2. **Simulasi Praktikum Interaktif &amp; Diagnosis Berbasis Bukti:**
   - **Papan Kelistrikan &amp; AC (`00–06`, `AC01–AC04`):** Pemasangan kabel jumper/buaya dengan validasi panjang, penumpukan pin (*stacking*), Multimeter Digital (`V DC`, `Ω`, Kontinuitas, `A DC`), HUD Manifold Gauge `R-134a`, Inspeksi 3D Multi-View, serta latihan diagnosis `AC04` berskor (`localStorage`).
   - **Servis AC 3D (`AC05`):** 12 lembar kerja servis (normal, bocor, kurang/lebih isi, fan mati, dll.) dengan pemasangan selang kaku port-ke-port, timbangan digital, pembalikan tabung `R-134a`, proteksi K3 (*backflow* HP &amp; *liquid slugging* LP), uji tahan vakum, dan ekspor laporan JSON manual.
   - **Ekosistem Mesin &amp; Kelistrikan Mesin 3D (`EN01–EN04`):** Mode X-Ray 4 piston &amp; 8 katup dengan visual pembakaran ruang bakar, pengaitan pinion starter ke *flywheel*, distributor platina buka-tutup mekanis (`0,00–0,90 mm`, sudut dwell, kondensor, kabel busi `S1–S4`), kamera 2-level (`Konteks Mesin` / `Detail Komponen`), dan kurva tegangan pengisian alternator dinamis (`750–4.500 RPM`).
   - **Chasis 3D (`CH01–CH03`):** Rem hidraulis, kopling manual, dan transmisi manual 5-percepatan + Mundur (`R`) dengan pemilihan roda gigi langsung lewat klik pointer 3D, mode *Utuh / Belah / X-Ray*, *Terurai* (`10%–100%`), serta demo pindah gigi dengan putaran roda poros keluar `1:1`.

3. **Menu Pengaturan Terpadu (`v2.4.0`) &amp; Audio Bengkel Hybrid:**
   - **Penguat Audio Ramah HP + Limiter Lembut:** `DynamicsCompressorNode` (`threshold -14 dB`, `knee 12`, `ratio 6`) menyatukan `workshopAudio.js` (25 efek `soundbank.json` berukuran `252,8 KB` tanpa permintaan `.ogg` terpisah) dan `soundEngine.js` (efek papan kelistrikan/AC) agar lantang di speaker ponsel tanpa pecah.
   - **Suara Latar &amp; Audio Kustom Luring:** 5 preset prosedural bawaan (*Lofi Warm Rhodes*, *Hujan di Bengkel*, *Chill Study Pad*, *Bengkel Malam*, *Fokus Brown Noise*) serta unggah berkas audio lokal (MP3/WAV/M4A/AAC/FLAC/WEBM, maks. `25 MB`) yang tersimpan permanen di **IndexedDB** perangkat.
   - **Suasana Ruangan Global, Instruksi Kontekstual &amp; Tentang:** 4 preset suasana ruangan (`Bengkel Kelas TKR`, `Bengkel Mobil`, `Polos Putih`, `Di Lapangan`) tersinkron di seluruh modul, panduan tugas dinamis per modul aktif, serta informasi rilis **Mash Maulana / Mash Project**.

4. **100% Offline-Ready &amp; Layar Muat Presisi:**
   - Seluruh dependensi (Three.js di `vendor/`, `16` model GLB di `assets/models/`, `25` aset audio + `soundbank.json` di `assets/audio/`, dan `9` font `.woff2` SIL OFL di `assets/fonts/`) dimuat lokal tanpa CDN eksternal.
   - Dilengkapi layar muat *Precision Workshop Dial* (`#wl-boot-loader`) dan transisi ringkas *stage veil* (`#wl-stage-veil`) yang mendukung `prefers-reduced-motion: reduce`.

---

## Katalog 19 Modul Praktikum

| Kategori | Kode | Nama Modul | Rute Langsung |
| --- | :---: | --- | --- |
| **1. Kelistrikan** | `00` | Dasar &amp; Multimeter | `?module=fig00` |
| | `01` | Sekring &amp; Beban | `?module=fig01` |
| | `02` | Relay &amp; Klakson | `?module=fig02` |
| | `03` | Lampu Kota &amp; Rem | `?module=fig03` |
| | `04` | Lampu Kepala | `?module=fig04` |
| | `05` | Sein &amp; Hazard | `?module=fig05` |
| | `06` | Full Trainer Bodi | `?module=fig06` |
| **2. Sistem AC** | `AC01` | Kelistrikan Blower | `?module=ac01` |
| | `AC02` | Kelistrikan Clutch | `?module=ac02` |
| | `AC03` | Full Trainer AC | `?module=ac03` |
| | `AC04` | Diagnosis AC (6 Kasus Berskor) | `?module=ac04` |
| | `AC05` | Servis AC 3D (12 Lembar Kerja) | `?module=service` |
| **3. Mesin** | `EN01` | Trainer Mesin Bensin | `?module=engine_stand` |
| | `EN02` | Sistem Starter | `?module=starter` |
| | `EN03` | Sistem Pengisian | `?module=charging` |
| | `EN04` | Pengapian &amp; Distributor | `?module=ignition` |
| **4. Chasis** | `CH01` | Rem Hidraulis | `?module=brake` |
| | `CH02` | Kopling Manual | `?module=clutch` |
| | `CH03` | Transmisi Manual | `?module=gearbox` |

**Pintasan Tautan Tambahan:**
- **Inspeksi Komponen 3D Langsung:** `?inspect=ac_compressor`, `?inspect=ac_expansion`, `?inspect=ac_drier`, atau `?inspect=ac_pressure`.
- **Papan Trainer Lama (Legacy):** `bench.html`.
- **Pemeriksaan Responsivitas Viewport:** `tests/viewport.html` (melalui server lokal).
- **Kunci Kontak Standar:** Pada modul mesin, servis, dan chasis, tombol `START [Tahan]` menggunakan mekanisme tekan-dan-tahan (*press and hold*) untuk memutar starter.

---

## Cara Menjalankan Secara Lokal

### Prasyarat
- **Peramban modern** dengan dukungan **WebGL 2** dan akselerasi grafis aktif.
- **Python 3** untuk menjalankan server statis lokal (`serve.py`).
- *(Opsional untuk pengujian &amp; rebuild aset)* **Node.js 24**, **Sculta 0.4.7** (model 3D), dan **FFmpeg** (audio).

### Peluncur Cepat (Windows)

| Berkas | Alamat yang Dibuka | Keterangan |
| --- | --- | --- |
| `Wiroto-Labs.bat` | `http://127.0.0.1:8096/index.html` | Katalog utama seluruh 19 modul (port tetap agar skor `AC04` tersimpan konsisten) |
| `Diagnosis-AC.bat` | `http://127.0.0.1:8096/index.html?module=ac04` | Langsung membuka latihan diagnosis 6 kasus `AC04` |
| `Inspeksi-AC.bat` | `http://127.0.0.1:<port-acak>/index.html?inspect=ac_compressor` | Langsung membuka inspeksi 3D kompresor AC |

### Menjalankan Manual via Terminal

```powershell
# Default port 8085 (atau tetapkan PORT=8096 agar konsisten dengan peluncur .bat)
$env:PORT = '8096'
python serve.py --open
```

---

## Pengujian &amp; Pembuatan Ulang Aset

### Suite Pengujian Otomatis (Node.js 24)
```powershell
node --test --test-isolation=none tests/*.test.js
```
Mencakup **160 pengujian** (0 gagal pada `v2.4.0`): rangkaian kelistrikan &amp; AC, diagnosis `AC04`, servis `AC05`, mesin `EN01–EN04`, chasis `CH01–CH03`, kinematika &amp; dimensi `14` model GLB Sculta, `soundbank.json` &amp; layar muat, penyimpanan audio kustom &amp; modal pengaturan, hingga kepatuhan `0` emoji Unicode dan bebas URL CDN.

### Pembuatan Ulang Aset 3D &amp; Audio *(Opsional)*
Aset siap pakai sudah tersedia di repositori. Jalankan hanya bila memodifikasi berkas sumber:

```powershell
# Bangun ulang seluruh GLB dari folder models/*.sculta (Sculta 0.4.7 + Node.js 24)
node tools/build-models.mjs

# Bangun ulang satu model tertentu saja
node tools/build-models.mjs ch_brake

# Bangun ulang 25 berkas audio bengkel .ogg (FFmpeg lokal)
node tools/build-audio.mjs
```

---

## Arsitektur &amp; Tech Stack

- **Frontend:** Vanilla ES Modules (`index.html`, tanpa bundler), CSS custom properties responsif (`src/styles/*.css`), font luring SIL OFL (`Plus Jakarta Sans`, `Inter`, `JetBrains Mono` di `assets/fonts/`).
- **Grafis 3D:** Three.js lokal (`vendor/`), WebGL 2, pemuat GLB datar kustom (`src/scene/glbLoader.js`), `16` aset `.glb` (`15,5 MB` — `14` model rakitan Sculta + `trainer_ac.glb` + `trainer_bensin.glb`), sistem penanda permukaan (`partMarkers.js`).
- **Audio &amp; Penyimpanan Lokal:** Web Audio API dengan `DynamicsCompressorNode`, `soundbank.json` (`25` efek terenkode Base64 `OggS`, `252,8 KB`), `localStorage` untuk preferensi &amp; skor `AC04`, serta **IndexedDB** untuk berkas audio kustom pengguna.
- **CI/CD &amp; Hosting:** Static zero-build deployment di **Vercel** (`vercel.json` + `.vercelignore`) dan **GitHub Actions** (`.github/workflows/ci.yml`, kompatibel dengan repositori Git SHA-256).

```mermaid
flowchart LR
  UI["index.html + src/start.js"] --> Shell["src/shell.js (19 Modul / 4 Lab)"]
  UI --> Settings["src/ui/settingsModal.js"]
  UI --> Loader["src/ui/loadingScreen.js"]
  Shell --> Board["src/app.js (Papan 00-06 & AC01-AC04)"]
  Shell --> NonBoard["src/workbench.js (AC05, EN01-EN04, CH01-CH03)"]
  Board --> Core["src/core/ (Solver & Simulasi)"]
  NonBoard --> Core
  Board --> Scene["src/scene/ (1 Kanvas WebGL 2)"]
  NonBoard --> Scene
  Settings --> Audio["src/audio/ (soundbank.json + IndexedDB)"]
  Scene --> Assets["assets/models/*.glb (16 GLB Lokal)"]
```

### Struktur Direktori Utama

```text
.
├── assets/
│   ├── audio/          # 25 efek .ogg + paket tunggal soundbank.json
│   ├── fonts/          # 9 font .woff2 SIL OFL (offline)
│   ├── models/         # 16 model 3D .glb (14 Sculta + 2 trainer)
│   ├── screenshots/    # Tangkapan layar dokumentasi README
│   └── logo.png        # Emblem resmi Wiroto Labs
├── models/             # Berkas sumber parametrik .sculta (mm)
├── src/
│   ├── audio/          # workshopAudio.js, soundEngine.js, customAudioStore.js
│   ├── core/           # Mesin simulasi, solver, lingkungan, & instructionsData.js
│   ├── scene/          # Renderer Three.js, rig mekanis, GLB loader, & partMarkers
│   ├── styles/         # Gaya UI, workbench, loader, settings, & fonts.css
│   ├── ui/             # loadingScreen.js & settingsModal.js
│   └── *.js            # Router start.js, shell.js, workbench.js, & modul lab
├── tests/              # 21 suite tes Node.js + viewport.html
├── tools/              # build-models.mjs, build-audio.mjs, phase0-setup.mjs
├── vendor/             # Bundel lokal Three.js & addons
├── .github/workflows/  # CI GitHub Actions (SHA-256 compatible)
├── serve.py            # Server HTTP lokal Python 3 (MIME .glb, .woff2, .ogg)
├── vercel.json         # Konfigurasi deployment statis & cache header Vercel
└── *.bat               # Peluncur cepat Windows
```

---

## Catatan Edukatif

Seluruh angka simulasi (tegangan, arus, tekanan, suhu, massa refrigeran, sudut *dwell*, waktu peluruhan, maupun rasio dinamika) serta perlambatan animasi dirancang untuk **ilustrasi pembelajaran di laboratorium** dan bukan spesifikasi teknis terkalibrasi untuk kendaraan nyata.

---

## Kredit &amp; Lisensi

- **Pengembang:** Mash Maulana
- **Induk Proyek:** Mash Project
- **Versi Aktif:** `v2.4.0`
- **Lisensi:** Belum disertai berkas `LICENSE` terpisah. Hak cipta kode sumber dan aset proyek berada pada pengembang (**Mash Maulana / Mash Project**), sedangkan font di `assets/fonts/` mengikuti lisensi sumber terbukanya (**SIL Open Font License**).
