# Wiroto Labs Web V2

## Katalog dan latihan

Buka Wiroto-Labs.bat di Windows dengan Python 3 untuk menjalankan katalog di http://127.0.0.1:8096/index.html. Saat menggunakan server lain, ganti bagian sebelum index.html dengan alamat lokal yang dicetak. Katalog memuat 21 modul aktif dan satu simulator servis. Engine Lab memuat dua modul bensin dan dua modul diesel. Papan lama tetap dapat dibuka melalui bench.html.

### Servis virtual AC

Pilih **Mulai servis** atau buka index.html?module=service. Pilih satu dari 12 lembar kerja. Ikuti petunjuk **Berikutnya**, mulai dari sambungan manifold dan pencatatan kondisi awal. Mesin dan A/C dimulai dalam keadaan mati. Setelah kedua katup tertutup, nyalakan mesin lalu A/C untuk pencatatan awal dan ulangi untuk uji performa. Setelah pencatatan awal, keduanya otomatis dimatikan. Alat, katup, pengukuran, massa sistem, timbangan dan tabung recovery memakai keadaan yang sama. Perubahan massa tetap dicatat saat alat dihentikan. Pada kasus kebocoran, perhatikan grafik uji tahan dan gunakan deteksi serta perbaikan sebelum mengulang vakum. Selesai servis, bandingkan hasil awal dan akhir lalu unduh laporan JSON. Laporan memuat nilai, satuan dan riwayat. Percobaan servis tidak disimpan otomatis saat halaman ditutup.

Tampilan aliran dan termal bersifat skematis. X-Ray membuka tampilan rumah kompresor. Semua angka dan durasi merupakan parameter ilustratif pada trainer virtual. Belum divalidasi sebagai spesifikasi kendaraan nyata.

### Kelistrikan mesin

Di Electrical Lab pilih EL01, EL02 atau EL03. Parameter module pada tautan langsung berturut-turut adalah starter, charging dan ignition. Pasang atau lepas lima pasangan kabel yang tersedia dan ubah kendali. Gunakan Demo untuk perbandingan normal. Latihan gangguan memasang kabel dan menyisipkan satu jalur terbuka. Ukur, pilih perbaikan, lalu ukur ulang jalur yang sama untuk verifikasi. Model memakai rangkaian DC ekuivalen. Pada pengapian, energi dihitung pada fase pengisian primer. Animasi model diperlambat agar mudah diamati. Pilih Terurai untuk mengatur jarak dan Fokus bagian untuk mengamati satu kelompok komponen.

### Engine Lab

Buka index.html#lab-2. Pilih Demo untuk melihat mekanisme dalam mode X-Ray, atau pilih Latihan gangguan. Nyalakan mesin, catat pengukuran awal, matikan mesin sebelum perbaikan, lalu nyalakan dan ukur ulang. Semua nilai adalah acuan simulasi. Kecepatan visual hanya mengubah laju animasi.

- EN01 Kijang 5K (?module=k5). Gunakan 900 RPM, beban 20% dan pengapian 8 derajat. Setelah mesin berhenti, gunakan tombol Ke tanda 90 derajat berikutnya untuk menyelaraskan engkol. Putar sampai TMA kompresi silinder 1 atau 4, pilih 0,25 mm dan setel celah. Putar 360 derajat untuk menyetel silinder lainnya. Bandingkan kompresi kedua silinder.
- EN02 Avanza K3-VE (?module=k3ve). Pada 2.500 RPM dan beban 60%, perhatikan sudut cam masuk, DTC virtual dan durasi pulsa injektor. Setelah memulihkan OCV, tunggu cam mencapai target sebelum verifikasi.
- EN03 Diesel 2L dan 2L-T (?module=diesel2l). Pilih varian sebelum Latihan gangguan. Tekan Pemanas awal saat mesin dingin, lalu nyalakan mesin. Demo dimulai dengan mesin hangat. Pada 2.500 RPM dan beban 60%, bandingkan tekanan nosel pada 2L atau boost pada 2L-T sebelum dan sesudah tindakan. Gunakan Reset untuk mengganti varian.
- EN04 2KD-FTV (?module=2kd). Pilih kasus A atau B sebelum Latihan gangguan. Pada 2.500 RPM dan beban 60%, bandingkan target rail, tekanan aktual dan aliran balik. Setelah mencatat hasil dan mematikan mesin virtual, tunggu sampai tombol Konfirmasi 0 MPa aktif. Konfirmasikan untuk membuka pilihan tindakan. Waktu peluruhan dan ambang tekanan hanya berlaku dalam simulasi.

### Sasis

Pilih Chassis Lab atau buka index.html dengan parameter ?module=brake, ?module=clutch atau ?module=gearbox. Pada rem, putar cakram dan ubah gaya pedal. Pada kopling, bandingkan putaran masuk dan keluar saat pedal dilepas dan ditekan. Pada transmisi, injak penuh kopling sebelum memilih gigi, lalu lepaskan pedal untuk melihat rasio dan arah putaran. Coba Demo atau pilih Latihan gangguan, catat pengukuran, perbaiki dan ukur ulang.

Pilih Terurai untuk mengatur jarak antarbagian. Gunakan Penanda atau daftar Fokus bagian untuk memeriksa komponen. Pedoman model ada di STANDAR-3D.md.

### Pemeriksaan tampilan

Buka tests/viewport.html dari server lokal untuk membandingkan ukuran ponsel, tablet dan desktop. FPS yang dicatat adalah frekuensi callback layar halaman uji. Penghitungan geometri dan tekstur berasal dari renderer trainer, bukan pengukuran seluruh memori perangkat.

## Peluncur khusus

Buka Inspeksi-AC.bat di Windows dengan Python 3 terpasang. Jendela terminal menjalankan server lokal sampai ditutup. Alternatifnya, jalankan `python serve.py` lalu buka http://127.0.0.1:8085/ di browser yang mendukung WebGL 2. Halaman bench.html lama membuka Fig. 00 jika tidak ada parameter.

Tambahkan `?inspect=ac_compressor`, `?inspect=ac_expansion`, `?inspect=ac_drier` atau `?inspect=ac_pressure` untuk langsung membuka model terkait. Three.js dan model dimuat dari folder lokal. Font dari Google bersifat opsional.

## Mencoba penggerak AC

Saat motor OFF, puli dan poros diam. Saat motor hidup dan A/C OFF, hanya puli yang berputar. Poros mengikuti puli saat kopling magnet terhubung.

1. Pilih AC03 dan klik Demo untuk memasang kabel. Pilih ikon sabuk di bar kamera untuk memusatkan penggerak.
2. Atur kontak ON, blower 2, A/C ON, termostat COOL (ON), saklar tekanan NORMAL dan motor 1500. Periksa pembacaan poros pada manifold.
3. Pilih TRIP. Poros berhenti, sedangkan puli mengikuti motor. Pilih OFF pada motor untuk menghentikan keduanya.
4. Buka Inspeksi 3D. Pilih komponen, fokus bagian, atau centang tampilan terurai. Pada kompresor, coba Bebas dan Terhubung. Demo ini berdiri sendiri. Simulasi rangkaian dijeda selama inspeksi.

Dimensi dan bentuk adalah ilustrasi pendidikan. Putaran visual diperlambat sepuluh kali agar mudah diamati. Angka pada manifold menunjukkan RPM poros dalam simulasi.

## Mengubah model

Sumber Sculta berada di models. Gunakan satuan mm, pivot origin dan nama bagian dengan awalan kelompok di src/scene/scultaModels.js. Kompresor menghadap +Z dalam koordinat Sculta. Tiga model AC lainnya berdiri pada sumbu Z. Lihat STANDAR-3D.md dan RANCANGAN-P4.md untuk acuan sumbu tiap rakitan. Ekspor menyimpan glTF Y-up dalam meter. Pembaca GLB lokal khusus untuk hasil ekspor datar ini.

Dengan Sculta 0.4.7 dan Node.js 24, jalankan `node tools/build-models.mjs` untuk membuat ulang seluruh GLB di assets/models. Jalankan `node --test --test-isolation=none tests/*.test.js` dari direktori Web V2 untuk menguji aplikasi. Aset siap pakai sudah disertakan.

## Membaca tampilan terurai

Di Inspeksi 3D, centang **Tampilan terurai**. Pada delapan model AC, geser **Jarak antarbagian** antara 10% dan 100%. Pilih label bernomor untuk melihat satu bagian. Pilih label itu lagi atau tekan **Semua** untuk kembali. Kotak **Garis penanda** menyembunyikan garis dan nama tanpa mengubah posisi rakitan.

Tampilan perspektif memperlihatkan arah pemasangan. Pada tampak yang menghadap lurus ke sumbu rakitan AC, bagian disajikan berjajar agar permukaannya bisa dibandingkan. Penanda hanya muncul pada permukaan yang terlihat. Putar model atau gunakan daftar fokus untuk melihat bagian yang tertutup.

## Latihan Diagnosis AC04

Buka Diagnosis-AC.bat di Windows dengan Python 3. Peluncur memakai alamat tetap http://127.0.0.1:8096/index.html?module=ac04. Dari menu utama, pilih **4. Diagnosis** lalu **AC04 Diagnosis AC**.

Setiap kasus memakai rangkaian AC03 yang sudah terpasang dengan satu kontak terbuka. Setiap kasus dimulai dengan mesin mati. Pilih **Nyalakan mesin dan A/C** untuk memakai kondisi uji. Saklar dan kabel dikunci selama latihan. Pilih salah satu dari enam kontak untuk memasang probe voltmeter virtual. Hasil di panel menunjukkan besar beda tegangan. Saat mengukur relay, bandingkan tegangan koil 85–86 dengan beda tegangan kontak 30–87.

Pilih **Perbaiki** pada kontak yang dicurigai lalu **Ukur ulang dan verifikasi**. Simulasi memeriksa beda tegangan di bawah 0,20 V, blower kecepatan 2, kipas aktif, dan kompresor memompa pada 1.500 RPM. Semua angka ini khusus untuk skenario latihan virtual.

Nilai awal 100. Setiap kontak berbeda yang salah dipilih untuk diperbaiki mengurangi 10 poin. Petunjuk mengurangi 10 poin sekali per kasus. Klik **Nilai** untuk melihat rekap. Nilai terbaik disimpan setelah verifikasi di browser dan alamat server yang sama, termasuk nomor port. Jika penyimpanan diblokir, nilai hanya bertahan selama halaman terbuka. Berpindah kasus memulai ulang percobaan yang belum selesai.
