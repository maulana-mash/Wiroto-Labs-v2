# Standar model 3D Wiroto Labs Web V2

## Rakitan dan satuan

- Gunakan Three.js untuk geometri parametrik, penggerak dan interaksi. Gunakan Sculta untuk bentuk mekanis yang perlu dimodelkan lebih rinci. Simpan hasil ekspor GLB lokal beserta sumbernya.
- Buat bagian mekanis baru dalam milimeter. Di studio baru, 100 mm setara satu unit tampilan. Gunakan mm(1) pada grup induk untuk rakitan dalam mm. Jangan terapkan konversi dua kali pada GLB. Periksa satu dimensi acuan setelah impor.
- Ekspor glTF dalam meter dengan Y ke atas. Untuk Sculta AC, ikuti orientasi sumber di README.md dan pemetaan di src/scene/scultaModels.js. Pisahkan penyesuaian skala tampilan papan dari dimensi lokal.
- Gunakan nama unik dan titik putar di pusat sumbu tiap bagian. Rakitan sasis memakai poros lokal +Z. Pisahkan bagian yang bergerak sendiri, misalnya puli dan pelat kopling. Tetapkan posisi terpasang serta arah dan jarak terurai untuk setiap grup.

## Tampilan dan interaksi

Gunakan mountStudio dan materialBank dari src/scene/studio.js untuk trainer baru. Pilih material baja, paduan, karet, kampas, tembaga atau plastik sesuai bagian. Tetapkan posisi awal kamera yang memperlihatkan seluruh rakitan. Sediakan pengaturan ulang kamera setelah orbit atau zoom. Studio mengatur ukuran kanvas, mengurangi render saat tersembunyi dan melepaskan sumber daya saat halaman ditutup. Papan dan inspeksi lama masih mengatur kameranya sendiri.

Animasi membaca kondisi simulasi. Saat mesin mati, puli dan poros kompresor harus diam. Saat mesin hidup dan kopling magnet terlepas, hanya puli yang mengikuti sabuk. Putaran visual boleh diperlambat dengan tetap menampilkan RPM simulasi. Gunakan posisi awal sebagai acuan setiap bingkai agar animasi terurai tidak menggeser rakitan secara permanen.

Gunakan PartMarkers untuk mengaitkan garis dengan permukaan yang terlihat, termasuk geometri berulang. Sediakan daftar fokus untuk bagian tertutup dan kendali kembali ke seluruh rakitan. Hindari menempatkan garis pada ruang kosong di tengah cincin.

## Pemeriksaan sebelum publikasi

1. Jalankan `node --test --test-isolation=none tests/*.test.js`. Uji saat diam, bergerak, mengalami gangguan dan setelah perbaikan.
2. Putar kamera, perbesar, ubah jarak terurai dari minimum ke maksimum dan kembalikan posisi. Periksa fokus bagian, label dan garis pada ponsel, tablet dan desktop.
3. Periksa penggunaan memori dan FPS selama sepuluh pergantian modul. Catat perangkat, peramban dan hasil. Uji mekanisme bersama pengajar sebelum memakai model sebagai acuan praktik.
