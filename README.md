# Jatikuat · BPS Kabupaten Blora

Jalankan `node server.mjs` dengan Node.js 24 atau lebih baru. Buka http://127.0.0.1:4173. Data wilayah dimuat bertahap dari js/peta. Peta dasar dan rute memerlukan internet. Lokasi perangkat memerlukan HTTPS atau localhost.

## Evaluasi lokal

Jalankan `node server.mjs --report` untuk membuat ulang **laporan.html** serta **harian.csv** di folder Jatikuat-statistik dalam direktori pengguna. Sumbernya adalah usage.sqlite di folder yang sama. Gunakan JATI_DATA untuk memilih direktori privat lain di luar repo. Laporan lokal hanya memuat aktivitas yang diterima server tersebut.

## Pilihan untuk GitHub Pages

Halaman publik menggunakan Google Sheets melalui URL collector di js/metrics.js. Statistik harian mencakup kunjungan, fitur Beranda dan empat alat lapangan. Untuk mengganti tujuan pengumpulan, pilih salah satu opsi di bawah.

### Google Sheets tanpa server sendiri

1. Untuk web-analytic, proyek mandiri Jatikuat sudah disiapkan. Batasi editor laporan ke pengelola. Jangan mengaktifkan akses edit publik ke spreadsheet.
2. Untuk pemasangan baru, buat proyek mandiri Apps Script privat dan salin Statistik.gs. Ganti BOOK di editor privat. Sediakan tab Harian dengan header yang sama persis dengan harian.csv, format kolom A sebagai teks biasa. Tab Fitur menjumlahkan kolom D hingga H dan J hingga P. Peringkat membandingkan total di B2:B13. Saat memperbarui instalasi lama, tambahkan kolom M hingga P terlebih dahulu, lalu terapkan versi baru Statistik.gs pada deployment yang sama. Jangan mengurutkan ulang tab Harian karena pencatat memakai baris terakhir untuk hari berjalan.
3. Terapkan sebagai aplikasi web yang berjalan sebagai pemilik. Untuk pengunjung tanpa login, akses aplikasi web perlu tersedia bagi siapa saja. Periksa izin akun. Uji URL /exec di jendela privat, hasil yang diharapkan adalah Jatikuat OK. URL tersebut menerima POST publik dan tidak menyajikan data laporan.
4. Isi collector di js/metrics.js dengan URL HTTPS lengkap /exec dan terbitkan situs. Akses lokal memakai SQLite agar data uji tidak masuk ke laporan. Untuk sengaja mencatat kunjungan lokal di Google Sheets, buka http://127.0.0.1:4173/?stats=online. Uji situs terbit dua kali dalam browser yang sama. Periksa bahwa ada dua pembukaan dan satu browser baru untuk browser baru hari itu. Mode no-cors tidak dapat membaca respons Google. Penghitungan browser dilakukan dalam properti skrip privat dan dibersihkan saat aktivitas pertama pada hari berikutnya.
5. Lokasi saya menghitung satu aktivasi GPS saat posisi pertama diperoleh. Posisi yang berubah tidak dihitung sebagai kunjungan baru. Kecocokan SLS untuk GPS dihitung paling banyak satu kali per aktivasi. Peta mengikuti titik saat halaman aktif, sampai pengguna menggeser peta atau memilih hasil lain. Tekan tombol bidik untuk mengikuti kembali. Rute dihitung saat diminta, tanpa penghitungan ulang otomatis.

### Server Node dan SQLite

Jalankan server.mjs di host persisten dengan JATI_ORIGIN=https://bpsblora.github.io dan JATI_DATA di volume privat. Teruskan hanya POST /events dari reverse proxy HTTPS ke 127.0.0.1:4173. Batasi laju permintaan dan nonaktifkan log yang tidak diperlukan. Isi collector dengan URL HTTPS lengkap berakhiran /events. Jalankan perintah laporan di host tersebut. Jika tidak ingin memakai layanan terpisah, situs juga dapat disajikan melalui server Node di balik proxy HTTPS dengan JATI_ORIGIN sesuai domain dan collector diisi '/events'.

## Cara membaca angka

Setiap aktivitas baru menambah satu hitungan pada hari penggunaan (WIB). Kolom baru tidak diisi mundur untuk hari sebelum aktivasi.

| Kolom Harian | Fitur | Satu penggunaan |
| --- | --- | --- |
| M | Peta tematik | Satu peta berhasil dibuat, baik dari data bawaan maupun berkas. |
| N | Koordinat massal | Satu proses identifikasi dan validasi selesai, berapa pun jumlah baris. |
| O | Ukur jarak dan luas | Satu gambar mencapai hasil valid pertama. Menambah titik atau melanjutkan gambar yang sama tidak menambah hitungan. Mengosongkan semua titik memulai gambar baru. |
| P | Geotagging ketua RT | Satu pengajuan diterima layanan RT. Persetujuan admin tidak diperlukan untuk menghitung penggunaan. |

Laporan menghitung aktivitas peramban yang mengizinkan statistik. Angka geotagging bisa berbeda dari jumlah pengajuan di lembar privat. Statistik hanya menerima jenis aktivitas dan kode acak harian.

- Browser unik dihitung sekali per hari WIB saat ada aktivitas, memakai kode acak yang berganti setiap hari. Pembukaan ulang menambah jumlah halaman dibuka. Kode hari sebelumnya dihapus dari penyimpanan server saat aktivitas berikutnya masuk.
- Peta wilayah dihitung saat diterapkan. Pencarian koordinat dan GPS dihitung ketika titik tampil. Kecocokan SLS dihitung terpisah. Rute dihitung saat ditemukan, dan klik Google Maps tidak menjamin perjalanan selesai.
- Pengguna dapat menonaktifkan pencatatan di Panduan. Koordinat, isi pencarian dan nama wilayah tidak dikirim ke endpoint statistik. Layanan peta dan navigasi tetap menerima permintaan peta atau rute. Penyedia hosting dapat memproses metadata jaringan.
- Perangkat bersama, perubahan penyimpanan browser, bot, pemblokiran, kuota layanan dan gangguan koneksi dapat memengaruhi hitungan. Endpoint publik dapat menerima data palsu. Angka ini indikasi penggunaan, bukan jumlah orang terverifikasi. Lengkapi evaluasi dengan umpan balik petugas dan waktu penyelesaian tugas.

## Aset

Leaflet 1.9.4, Plus Jakarta Sans dan modul Turf point-on-feature serta boolean-point-in-polygon disimpan di vendor beserta lisensi. Jumlah cakupan di index.html mengikuti berkas wilayah saat ini. Perbarui juga angka tersebut bila mengganti data.

## Beranda dan peralatan spasial

- **Beranda** mempertahankan pilih wilayah, pencarian koordinat tunggal, GPS dan rute. Pada HP gunakan bilah bawah untuk membuka panel. Hasil pencarian tetap ada saat kembali dari menu lain.
- **Tematik → Potensi desa** menyajikan sembilan indikator untuk 295 desa/kelurahan atau 16 kecamatan. Pada tingkat kecamatan, aplikasi menjumlahkan data desa menurut tujuh digit pertama kode BPS, termasuk setiap kelompok umur per jenis kelamin. Kepadatan dihitung dari total penduduk dibagi total luas wilayah sebelum pembulatan. Rasio jenis kelamin dihitung dari jumlah laki-laki dibagi jumlah perempuan dikali 100. Ketuk wilayah untuk membuka profil dan piramida penduduk 16 kelompok umur. Peta kecil menyorot desa atau kelurahan dalam kecamatannya, atau kecamatan dalam Kabupaten Blora, dengan warna jingga. Pilih **Unduh PDF** di bagian atas profil untuk menyimpan peta lokasi, sembilan indikator, piramida dan sumber data pada satu halaman A4 potret. Data penduduk dan luas wilayah berasal dari Dukcapil 2025. Kepadatan dan rasio jenis kelamin tidak dijumlahkan. RT dihitung dari pasangan nomor RT dan RW unik per desa, RW dari nomor RW unik. Hanya nama SLS yang diawali RT atau RW pada Wilkerstat SE2026 BPS yang dihitung. Angka ini dapat berbeda dari catatan administrasi desa.
- Untuk memperbarui profil, jalankan `python scripts/import-villages.py "Data Dukcapil untuk KCDA.xlsx"` setelah menyiapkan GeoJSON rekonsiliasi lokal. Skrip mencocokkan kecamatan dan desa pada sheet JML PDKK dan USIA dengan kode BPS, lalu memeriksa total penduduk per jenis kelamin dan kelompok umur sebelum menulis `js/villages-2025.js`. Perbarui versi cache di index.html. Simpan buku kerja asli di luar repositori.
- **Tematik → Data muatan** memakai data Wilkerstat SE2026 BPS (atribut periode 2025_1) yang sama dengan Beranda, identifikasi koordinat dan validasi pengajuan RT. Pilih tingkat wilayah, indikator dan cakupan. Tingkat kecamatan membandingkan 16 kecamatan se-Kabupaten Blora. Tingkat desa/kelurahan membandingkan 295 wilayah atau hanya wilayah di satu kecamatan. Tingkat Sub-SLS mencakup 6.231 wilayah dan dapat disaring per kecamatan dan desa. Daftar pilihan diurutkan menurut kode BPS.
- Setiap indikator dijumlahkan dari Sub-SLS dengan kode induk yang sama. Peta menggunakan batas kecamatan atau desa sesuai tingkat pilihan. Ketuk wilayah untuk membandingkan lima indikator dan membaca jumlah Sub-SLS yang memiliki data. Kelas kuantil dan jumlah dihitung ulang untuk cakupan terpilih.
- **Atur & unduh peta** tersedia di bawah legenda dan di panel setelah peta selesai dibuat, termasuk untuk file sendiri. Ubah judul (maksimal 120 karakter) dan pilih nama wilayah, nilai indikator, keduanya atau tanpa label. Pengaturan label juga berlaku pada peta interaktif. Label yang bertumpuk disembunyikan. Perbesar peta atau persempit pilihan wilayah untuk melihat lebih banyak label.
- Pratinjau menunjukkan seluruh cakupan terpilih. Pilih PNG selebar 2.400 piksel atau PDF A4 satu halaman yang memuat gambar tersebut. Judul, legenda, jumlah wilayah per kelas, arah utara, skala grafis perkiraan dan sumber ikut dalam unduhan. Peta digambar langsung dari geometri wilayah di browser. Peta dasar, titik GPS dan rumah ketua RT tidak ikut dalam gambar.
- **Muatan total** memakai angka sumber `muatan`. Kolom `bstt`, `bsbtt`, `bstt_k` dan `kk` masing-masing menyimpan BSTT, BSBTT, BSTTK dan jumlah KK. Nilai nol ikut dalam penghitungan. Sub-SLS 3316120012000800 di Gempolrejo tidak memiliki kelima nilai, sehingga ditandai abu-abu dan tidak masuk hitungan indikator.
- **Tematik → File sendiri** menyediakan templat kode BPS per tingkat. Kode kecamatan, desa, SLS dan Sub-SLS berturut-turut memiliki 7, 10, 14 dan 16 digit. Satu kode SLS dapat mewakili beberapa poligon Sub-SLS. Simpan kode sebagai teks sejak awal agar digit terakhir tidak dibulatkan Excel. Satu baris per kode. Kode duplikat tidak dipakai. Unduh baris bermasalah untuk memeriksa nilai kosong atau kode tidak sesuai.
- **Nominal** memberikan warna berbeda untuk tiap kategori (maksimal 12). **Ordinal** mengurutkan hingga 9 kategori dari rendah ke tinggi menggunakan daftar dipisah titik koma. **Rasio** memakai hingga lima kelas kuantil dengan batas sama digabung. Pilihan awal berupa tebakan, periksa kembali untuk variabel berkode angka seperti Podes. Nilai kosong berwarna abu-abu. Gunakan koma atau titik desimal tanpa pemisah ribuan.
- Berkas Excel .xlsx dibaca dari lembar pertama. CSV UTF-8 dapat memakai koma, titik koma atau tab. Batas masukan 15 MB, 50.000 baris, 150 kolom dan satu juta sel. Atribut GeoJSON FeatureCollection (maksimal 35 MB) dicocokkan dengan kode wilayah Jatikuat, tanpa mengganti geometri. Batasi berkas hanya pada indikator yang boleh dipakai. Proses impor dan ekspor berjalan di peramban. Tidak ada unggahan file ke layanan statistik.
- **Koordinat** memeriksa lintang dan bujur desimal WGS84. Kode tugas opsional dibandingkan dengan batas wilayah. Titik pada beberapa poligon ditandai untuk ditinjau. Duplikat diperiksa pada pasangan angka persis, bukan berdasarkan kedekatan. Untuk titik di Sub-SLS lain, jarak dihitung dari titik ke segmen batas terdekat dengan proyeksi lokal dalam meter. Hasil berupa perkiraan, bukan panjang jalan. Nomor kode panjang sebaiknya dibaca dari XLSX. CSV perlu diimpor sebagai teks untuk kolom kode.
- **Ukur** mendukung garis dan bidang. Gunakan minimal dua titik untuk jarak atau tiga untuk luas. Selesai menutup bidang otomatis. Urungkan menghapus satu titik, Hapus titik mengulang alat yang aktif. Hasil tidak menggantikan pengukuran kadastral.

Di **Tampilan peta**, atur ketebalan batas dan opasitas isi. Beranda dan Tematik menyimpan pengaturan terpisah di browser. Tekan **Pulihkan bawaan** untuk kembali ke nilai awal pada halaman aktif. Garis menyesuaikan tingkat zoom agar wilayah kecil tetap terbaca.

## Memperbarui peta Sub-SLS

Jalankan `node scripts/import-sls.mjs` dengan sumber lokal `js/peta/3316 EDIT REKON final (2).geojson`, atau berikan path GeoJSON sebagai argumen pertama. Skrip memvalidasi kode, koordinat dan indikator, lalu membuat `js/peta/FINAL_SLS_202513316.js` dengan geometri asli dan hanya atribut yang dipakai peta. Ekspor mentah mengandung informasi internal seperti path lokal. Simpan di luar publikasi. Untuk pembaruan berikutnya, sesuaikan periode, angka cakupan, dan versi cache di js/atlas.js dan index.html.

## Lokasi ketua RT

### Pemakaian lintas perangkat

- Masuk di **Ketua RT** dengan kode petugas atau admin. Isi nama ketua RT, mitra dan kegiatan. Gunakan GPS atau pilih titik di peta, periksa Sub-SLS dan pastikan sudah ada izin sebelum mengirim.
- Admin membuka **Persetujuan**, meninjau lokasi dan menyetujui atau menolak pengajuan. Persetujuan bisa dicabut. Aplikasi memeriksa kecocokan titik dengan poligon saat memilih titik dan sebelum menyetujui. Apps Script memeriksa isian, format kode dan rentang koordinat.
- Aktifkan **Tampilkan titik disetujui** untuk melihat titik bersama setelah masuk. Aplikasi memuat ulang titik saat masuk, ketika opsi berubah dan ketika tab diaktifkan kembali. Hanya pilihan tampil yang disimpan di browser. Sesi daring hilang saat halaman dimuat ulang dan berlaku maksimal empat jam. Keluar setelah selesai, terutama pada perangkat bersama.
- Pengajuan termasuk yang ditolak disimpan di Google Sheets privat, terpisah dari statistik. Kode petugas memberi akses ke seluruh titik disetujui. Bagikan hanya kepada petugas berwenang. Sebelum memakai data rumah nyata, ganti kode sementara, tetapkan masa simpan, batasi akses dan pertimbangkan akun per petugas. Penyedia peta dasar menerima permintaan ubin untuk area yang dilihat.

### Pengelolaan Apps Script

1. Aplikasi memakai URL web app di `js/rt.js`. Untuk instalasi yang sudah berjalan, buka **Setelan project → Properti skrip** di proyek Apps Script privat. `ADMIN` adalah kode admin, `MITRA` kode petugas dan `BUKU` ID spreadsheet. Ganti kode peran di sini dengan dua nilai berbeda. Sesi yang sudah aktif dapat bertahan sampai kedaluwarsa. Jangan membagikan proyek, spreadsheet atau kode admin kepada petugas.
2. Untuk instalasi baru, salin `GeotagRT.gs` ke proyek Apps Script privat terpisah. Atur properti `MITRA` dengan kode pilihan lalu jalankan `siapkan` dan beri izin. Fungsi ini membuat kode admin dan spreadsheet privat jika belum ada. Jangan gunakan spreadsheet statistik. Pertahankan nama tab **Pengajuan** dan urutan kolom.
3. Deploy sebagai aplikasi web yang dijalankan oleh pemilik dan dapat dipanggil siapa saja. Kode diperiksa di server melalui POST. Gunakan URL berakhiran `/exec` di `js/rt.js`. Jangan menyimpan kode akses di repo. Untuk memperbarui skrip gunakan versi baru pada deployment yang sama agar URL tetap. Layanan memerlukan internet dan tunduk pada kuota Apps Script.

### Pengujian lokal tanpa Google Sheets

Dengan Node 24+, jalankan `node server.mjs --init-rt` sekali lalu `node server.mjs`. Buka `http://127.0.0.1:4173/?rt=local`. Baca kode uji dari `akses-rt.json` di direktori privat JATI_DATA di luar repo. Mode ini memakai SQLite lokal dan tidak menyinkronkan data dengan Google Sheets. Tanpa parameter tersebut, localhost juga menggunakan layanan RT daring.

Pustaka tambahan di vendor adalah ExcelJS dan Papa Parse untuk berkas serta Turf area dan kinks untuk pengukuran.

## Pencarian Beranda dan tema

Gunakan satu kotak untuk nama tempat, nama wilayah, kode BPS, RT/RW atau koordinat desimal. Contoh pencarian meliputi `Kecamatan Jati`, `Desa Doplang`, `RT 17 RW 3 Doplang`, `33160100090017`, dan `-6.9697, 111.4189`. Pilih hasil atau tekan Enter. Memilih wilayah mengisi pemilih poligon di bawahnya. Kode SLS 14 digit mencakup seluruh bagiannya, sedangkan kode Sub-SLS 16 digit membuka satu bagian. Tombol bulan atau matahari mengubah tema dan menyimpan pilihan di perangkat.

### Memperbarui tempat

Sumber awal data mandiri adalah ZIP SATRIA yang disaring untuk publikasi. Perubahan berikutnya dibaca dari tab **Landmark** pada spreadsheet **Jatikuat – Landmark Blora**. Pertahankan judul kolom A–L di baris 1. Isi `namaAsli`, `latitude` (lintang), dan `longitude` (bujur), misalnya -6.9697 dan 111.4189. Isikan hanya tempat umum yang boleh dipublikasikan. Gunakan titik sebagai pemisah desimal.

Kolom D (`kategori`) boleh kosong untuk nama yang jelas. Untuk merek seperti “Nonna Coffee House”, isi kategori usaha yang sesuai seperti “Kedai Kopi”. Nama yang menyerupai hunian perlu kecocokan kategori dan jenis usaha. Kategori hunian dan nama yang mencantumkan kontak disaring dari indeks. Filter tidak menyembunyikan isi Sheet. Tinjau data sebelum memasukkannya dan selalu urutkan seluruh kolom A–L bersama.

Kolom E–L berisi tipe, alamat, telepon, website, idSlsExcel, slsExcel, desaExcel, dan kecamatanExcel. Isinya opsional. Gunakan format teks untuk nomor telepon dan kode, serta URL lengkap http atau https untuk situs. Kategori kurasi di D diprioritaskan untuk tampilan bila terisi. Tipe Excel hanya untuk tampilan. Informasi wilayah Excel dapat dibuka di popup dan langsung terlihat jika kode SLS berbeda dari hasil pengecekan koordinat. Periksa kedua sumber sebelum mengoreksi data.

[Sinkronisasi landmark](https://github.com/bpsblora/jatikuat/actions/workflows/landmark.yml) dijadwalkan tiap 15 menit. Waktu eksekusi dan penerbitan dapat tertunda. GitHub harus dapat membaca Sheet tanpa login. Berikan akses pembaca saja melalui tautan dan batasi hak edit pada pengelola. Semua tab di file yang dibagikan dapat dibaca publik. Jangan menambahkan data privat. File sumber lama tidak digunakan.

GitHub Actions menyusun ulang `js/search.json` dan hanya melakukan commit jika isinya berubah. Setelah push, workflow meminta GitHub Pages menerbitkan perubahan. Bila sumber privat, kosong, rusak atau jumlah tempat valid turun lebih dari 10% dalam sekali pembaruan, indeks yang telah tayang dipertahankan. Periksa log Actions jika terjadi masalah. GitHub dapat menonaktifkan jadwal setelah 60 hari tanpa aktivitas repositori publik. Setiap Senin pukul 11.37 WIB, job `maintain` memanggil API aktivasi workflow menggunakan token bawaan GitHub untuk memperbarui status jadwal tanpa commit kosong. Ini juga dijalankan pada push yang memicu workflow dan saat dijalankan manual. Status aktif diperiksa kembali lewat API. Selain itu, impor yang berhasil memperbarui bulan verifikasi (verifiedMonth, WIB) di indeks setiap pergantian bulan. Ini menghasilkan aktivitas rutin meski isi Sheet tetap sama. Ringkasan setiap proses mencatat jumlah landmark dan patokan. Jika GitHub sudah menonaktifkan workflow, pilih **Enable workflow** lalu **Run workflow**. Job yang sudah nonaktif tidak bisa mengaktifkan dirinya sendiri.

Untuk pemeriksaan lokal, jalankan `node scripts/import-places.mjs --sync` atau `node scripts/import-places.mjs "lokasi/file.csv"` dari folder proyek. Gunakan CSV di luar repositori.

Indeks menggabungkan data mandiri dengan patokan Wilkerstat BPS. Kode wilayah dihitung dari posisi terhadap batas Sub-SLS terkini. Nama yang sama dalam jarak kira-kira 22 meter disatukan dengan prioritas data mandiri. Titik patokan dapat berada di tepi tempat. Setiap entri menyimpan nama, lintang, bujur, kode Sub-SLS dan penanda sumber (0 untuk data mandiri, 1 untuk patokan). Data mandiri juga menyimpan detail publik di elemen keenam. Pencarian diproses di browser, tanpa mengirim kata kunci ke penyedia pencarian.
