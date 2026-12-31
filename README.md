# Jatikuat · BPS Kabupaten Blora

Jalankan `node server.mjs` dengan Node.js 24 atau lebih baru. Buka http://127.0.0.1:4173. Data wilayah dimuat bertahap dari js/peta. Peta dasar dan rute memerlukan internet. Lokasi perangkat memerlukan HTTPS atau localhost.

## Evaluasi lokal

Jalankan `node server.mjs --report` untuk membuat ulang **laporan.html** serta **harian.csv** di folder Jatikuat-statistik dalam direktori pengguna. Sumbernya adalah usage.sqlite di folder yang sama. Gunakan JATI_DATA untuk memilih direktori privat lain di luar repo. Laporan lokal hanya memuat aktivitas yang diterima server tersebut.

## Pilihan untuk GitHub Pages

Secara bawaan halaman publik tidak mengirim statistik. Pilih satu tujuan pengumpulan.

### Google Sheets tanpa server sendiri

1. Untuk web-analytic, proyek mandiri Jatikuat sudah disiapkan. Batasi editor laporan ke pengelola. Jangan mengaktifkan akses edit publik ke spreadsheet.
2. Untuk pemasangan baru, buat proyek mandiri Apps Script privat dan salin Statistik.gs. Ganti BOOK di editor privat. Sediakan tab Harian dengan header yang sama persis dengan harian.csv, format kolom A sebagai teks biasa. Tab Fitur menjumlahkan kolom D, E, F, G, H, J, K, L. Jangan mengurutkan ulang tab Harian karena pencatat memakai baris terakhir untuk hari berjalan.
3. Terapkan sebagai aplikasi web yang berjalan sebagai pemilik. Untuk pengunjung tanpa login, akses aplikasi web perlu tersedia bagi siapa saja. Periksa izin akun. Uji URL /exec di jendela privat, hasil yang diharapkan adalah Jatikuat OK. URL tersebut menerima POST publik dan tidak menyajikan data laporan.
4. Isi collector di js/metrics.js dengan URL HTTPS lengkap /exec dan terbitkan situs. Akses lokal memakai SQLite agar data uji tidak masuk ke laporan. Untuk sengaja mencatat kunjungan lokal di Google Sheets, buka http://127.0.0.1:4173/?stats=online. Uji situs terbit dua kali dalam browser yang sama. Periksa bahwa ada dua pembukaan dan satu browser baru untuk browser baru hari itu. Mode no-cors tidak dapat membaca respons Google. Penghitungan browser dilakukan dalam properti skrip privat dan dibersihkan saat aktivitas pertama pada hari berikutnya.
5. Lokasi saya menghitung satu aktivasi GPS saat posisi pertama diperoleh. Posisi yang berubah tidak dihitung sebagai kunjungan baru. Kecocokan SLS untuk GPS dihitung paling banyak satu kali per aktivasi. Peta mengikuti titik saat halaman aktif, sampai pengguna menggeser peta atau memilih hasil lain. Tekan tombol bidik untuk mengikuti kembali. Rute dihitung saat diminta, tanpa penghitungan ulang otomatis.

### Server Node dan SQLite

Jalankan server.mjs di host persisten dengan JATI_ORIGIN=https://bpsblora.github.io dan JATI_DATA di volume privat. Teruskan hanya POST /events dari reverse proxy HTTPS ke 127.0.0.1:4173. Batasi laju permintaan dan nonaktifkan log yang tidak diperlukan. Isi collector dengan URL HTTPS lengkap berakhiran /events. Jalankan perintah laporan di host tersebut. Jika tidak ingin memakai layanan terpisah, situs juga dapat disajikan melalui server Node di balik proxy HTTPS dengan JATI_ORIGIN sesuai domain dan collector diisi '/events'.

## Cara membaca angka

- Browser unik dihitung sekali per hari WIB saat ada aktivitas, memakai kode acak yang berganti setiap hari. Pembukaan ulang menambah jumlah halaman dibuka. Kode hari sebelumnya dihapus dari penyimpanan server saat aktivitas berikutnya masuk.
- Peta wilayah dihitung saat diterapkan. Pencarian koordinat dan GPS dihitung ketika titik tampil. Kecocokan SLS dihitung terpisah. Rute dihitung saat ditemukan, dan klik Google Maps tidak menjamin perjalanan selesai.
- Pengguna dapat menonaktifkan pencatatan di Panduan. Koordinat, isi pencarian dan nama wilayah tidak dikirim ke endpoint statistik. Layanan peta dan navigasi tetap menerima permintaan peta atau rute. Penyedia hosting dapat memproses metadata jaringan.
- Perangkat bersama, perubahan penyimpanan browser, bot, pemblokiran, kuota layanan dan gangguan koneksi dapat memengaruhi hitungan. Endpoint publik dapat menerima data palsu. Angka ini indikasi penggunaan, bukan jumlah orang terverifikasi. Lengkapi evaluasi dengan umpan balik petugas dan waktu penyelesaian tugas.

## Aset

Leaflet 1.9.4, Plus Jakarta Sans dan modul Turf point-on-feature serta boolean-point-in-polygon disimpan di vendor beserta lisensi. Jumlah cakupan di index.html mengikuti berkas wilayah saat ini. Perbarui juga angka tersebut bila mengganti data.
