# Struktur aplikasi Rekap Tatib

Aplikasi tetap menggunakan satu `index.html` sebagai pintu masuk. Tampilan bersama dan data tidak digandakan per peran.

## Lokasi pengeditan

- `index.html` — susunan halaman, formulir, navigasi, dan elemen bersama.
- `style.css` — gaya visual bersama, responsif, serta aksen warna per peran.
- `js/app.js` — data, penyimpanan browser, dashboard, tabel umum, navigasi, dan penghubung event.
- `js/admin.js` — profil Admin, pengelolaan komplek/santri, dan formulir Admin.
- `js/workspace.js` — input dan rekap Mentor serta Ma’arif. Kedua peran berbagi struktur; perbedaan bidang ditentukan dari peran aktif.

Tombol panah di breadcrumb mengikuti riwayat halaman internal dan tab kerja. Tombol nonaktif pada halaman awal peran, sehingga tidak membawa pengguna kembali ke login.

Pada Dashboard Admin, panel Akses Cepat otomatis disembunyikan setelah kategori dipilih. Gunakan tombol `Tampilkan akses cepat` untuk membukanya kembali.

## Urutan pemuatan JavaScript

`index.html` memuat `js/workspace.js` dan `js/admin.js` sebelum `js/app.js`. File peran mendefinisikan fungsi yang dipanggil saat `app.js` menginisialisasi aplikasi. Pertahankan urutan ini bila mengubah tag script.

Data aplikasi masih tersimpan di `localStorage` browser. Pilihan peran yang tersedia adalah pratinjau tampilan, bukan autentikasi atau pembatasan akses yang aman.
