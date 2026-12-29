# Monitoring APAR

Dokumentasi integrasi halaman Monitoring APAR dengan Google Sheets dan Google Apps Script.

## Sheet yang digunakan

Halaman APAR memakai sheet yang sudah ada dan tidak membuat sheet baru. Backend menambahkan kolom data APAR baru bila header sheet masih cocok persis dengan susunan lama.

### `APAR_EQUIPMENT`

Header harus sesuai urutan berikut:

`equipment_id`, `equipment_no`, `equipment_name`, `brand`, `capacity`, `actual_location`, `notes`, `last_inspection_date`, `is_active`, `created_at`, `updated_at`, `responsible_person`, `refill_date`, `expiration_date`

`equipment_name` ditampilkan sebagai jenis APAR dan `capacity` sebagai volume. Data peralatan dikelompokkan berdasarkan `actual_location`. Baris dengan `is_active` bernilai true ditampilkan sebagai APAR aktif.

### `APAR_SCHEDULES`

Header harus sesuai urutan berikut:

`schedule_id`, `equipment_id`, `schedule_year`, `planned_date`, `actual_date`, `status`, `schedule_notes`, `actual_notes`, `created_at`, `updated_at`, `condition_status`

Jadwal terhubung ke inventaris melalui `equipment_id`. `status` tetap menyatakan status jadwal, sedangkan `condition_status` menyimpan kondisi fisik (`Baik / Good`, `Rusak / Damaged`, atau `Expire`). Detail inspeksi tetap disimpan di `actual_notes`. Data lama pada kolom baru akan kosong sampai diperiksa kembali.

## Fitur halaman

- Memuat inventaris APAR aktif dan mengelompokkannya per `actual_location`.
- Mencari APAR berdasarkan lokasi, nomor, nama, merk, atau kapasitas.
- Menambahkan APAR ke `APAR_EQUIPMENT`.
- Menampilkan nomor APAR, penanggung jawab, jenis, volume, tanggal refill, tanggal kadaluarsa, tanggal periksa, status kondisi, dan keterangan.
- Mengedit nomor, jenis, penanggung jawab, merk, volume, tanggal refill, tanggal kadaluarsa, `actual_location`, dan `notes` pada `APAR_EQUIPMENT`.
- Mencatat atau memperbarui tanggal pemeriksaan aktual, `condition_status`, dan `actual_notes` pada `APAR_SCHEDULES`.
- Mengimpor dan menyinkronkan 81 nomor inventaris dari denah PDF melalui tombol **Sinkronkan 81 APAR Denah**. Kode diberi awalan area dan penanggung jawab diisi sesuai denah; proses ulang memperbarui data asal denah saja, tanpa menimpa jenis, volume, tanggal, atau catatan pemeriksaan.
- Tombol untuk menambahkan data dummy sudah dihapus dari halaman APAR agar pengguna tidak membuat sampel baru secara tidak sengaja.
- Menghapus data bertanda `[DATA DUMMY]` secara manual melalui tombol **Hapus Data Dummy**. APAR dummy yang memiliki jadwal tanpa tanda dummy dipertahankan agar catatan pemeriksaan tersebut tidak hilang.
- Menampilkan status jadwal dan catatan aktual yang tersimpan.
- Tetap menampilkan inventaris jika ada jadwal yatim di `APAR_SCHEDULES`; ID jadwal yang tidak punya pasangan equipment ditampilkan sebagai peringatan untuk ditinjau.

Kolom `condition_status` mencatat hasil kondisi umum, bukan checklist teknis per komponen. Status **Expired** ditampilkan jika tanggal kadaluarsa sudah terlewati atau hasil pemeriksaan menyatakan `Expire`; selain itu status mengikuti hasil pemeriksaan `Baik / Good` atau `Rusak / Damaged`. Gunakan `actual_notes` untuk rincian pemeriksaan seperti tekanan, segel, dan selang. Impor denah tidak membuat jadwal atau mengisi jenis, volume, dan tanggal refill/kadaluarsa. Untuk data APAR lama, penanggung jawab yang tercantum di `notes` tetap dibaca sampai disimpan sebagai kolom tersendiri. Kode seperti `OX-LT1-02` dan `GD2-02` membedakan nomor denah yang sama di lokasi berbeda. Catatan APAR #03 Office Eksisting LT-1 yang perlu masuk checklist HSE ikut dipertahankan.

## Endpoint Apps Script

Dispatcher API menggunakan action berikut setelah autentikasi dan pemeriksaan akses:

- `apar.list` — membaca inventaris dan jadwal.
- `apar.equipment.create` — menambahkan inventaris APAR.
- `apar.inventory.import` — mengimpor daftar APAR dari denah secara idempoten.
- `apar.demo.cleanup` — menghapus APAR/jadwal dummy bertanda `[DATA DUMMY]` tanpa menghapus data baru.
- `apar.demo.seed` — endpoint legacy; tidak lagi tersedia melalui tombol di frontend.
- `apar.equipment.update` — memperbarui data alat.
- `apar.actual.save` — menyimpan tanggal serta catatan pemeriksaan aktual.

Implementasi endpoint berada di `apps-script/APAR.gs`; dispatcher frontend berada di `apps-script/Code.gs`.

## Memasang ke Google Apps Script

1. Tambahkan isi `apps-script/APAR.gs` ke project Apps Script yang digunakan aplikasi.
2. Gabungkan semua handler action APAR yang digunakan dari `apps-script/Code.gs` ke fungsi `doPost()` yang sudah ada. Pertahankan handler lain, autentikasi, dan pemeriksaan akses.
3. Backend menambahkan `condition_status` setelah `updated_at` bila 10 header lama `APAR_SCHEDULES` cocok persis; data pemeriksaan lama dibiarkan kosong pada kolom baru. Backend juga menambahkan `responsible_person`, `refill_date`, dan `expiration_date` pada `APAR_EQUIPMENT` bila header lamanya cocok persis.
4. Deploy `apps-script/APAR.gs` bersama definisi schema terbaru. Skema lama `APAR_SCHEDULES` yang persis berisi 10 kolom sebelum `condition_status` didukung; susunan header lain akan menghasilkan pesan mismatch agar tidak mengubah data yang tidak dikenal.
5. Jika `Access.check` memakai allowlist, izinkan `apar.list`, `apar.equipment.create`, `apar.inventory.import`, `apar.demo.cleanup`, `apar.equipment.update`, dan `apar.actual.save` untuk role yang sesuai. `apar.demo.seed` hanya diperlukan oleh frontend versi lama.
6. Deploy versi baru dari Web App Apps Script yang sama.
7. Pastikan `VITE_GAS_API_URL` frontend menunjuk ke URL deployment yang aktif.

## Verifikasi

1. Buka Monitoring APAR dan pastikan inventaris aktif tampil di lokasi yang benar.
2. Klik **Sinkronkan 81 APAR Denah**; konfirmasi sebelum data dari layout ditulis ke sheet. Proses dapat diulang untuk menyamakan nomor/lokasi dan penanggung jawab tanpa mengubah jenis, volume, tanggal, atau catatan pemeriksaan.
3. Jika ingin menghapus data simulasi, klik **Hapus Data Dummy**; hanya baris bertanda `[DATA DUMMY]` yang ditargetkan dan perlu konfirmasi.
4. Tambahkan APAR, lalu pastikan data baru masuk ke `APAR_EQUIPMENT`.
5. Edit data alat, simpan, lalu pastikan perubahan masuk ke `APAR_EQUIPMENT`.
6. Catat tanggal aktual, kondisi fisik, dan catatan pemeriksaan; pastikan ketiganya masuk ke `APAR_SCHEDULES` dan `last_inspection_date` ikut diperbarui.
7. Muat ulang halaman untuk memastikan data tersimpan ditampilkan kembali.

# JSA dan SIKA

Modul **JSA & SIKA** mengikuti struktur formulir JSA HSE-HR-02 dan SIKA HRD/HR/94:

- Pengaju membuat atau menyimpan draft JSA berisi data pekerjaan, pekerja, kategori pekerjaan, tahapan, potensi bahaya, pengendalian, dan penanggung jawab.
- JSA dikirim ke HSE untuk ditinjau. HSE dapat meminta revisi dengan catatan atau menerbitkan SIKA berdasarkan JSA.
- HSE mengisi jenis pekerjaan, bahaya, persyaratan, masa berlaku, serta persetujuan SIKA. Izin yang terbit dapat dicetak dan ditutup dengan catatan penyelesaian.
- Tombol **Cetak JSA** dan **Cetak SIKA** membuka dialog cetak browser; pilih **Save as PDF** untuk menyimpan dokumen. SIKA dicetak dalam dua halaman A4 landscape.
- JSA dan izin disimpan pada spreadsheet backend Apps Script, bukan hanya di browser. Pengaju hanya melihat JSA miliknya; role HSE/ADMIN dapat melihat seluruh daftar. Tindakan tinjauan, penerbitan, dan penutupan SIKA divalidasi kembali oleh backend.

## Endpoint Apps Script

Tambahkan `apps-script/JobSafety.gs` ke project Apps Script yang melayani aplikasi, gabungkan dispatcher JSA/SIKA dari `apps-script/Code.gs` ke `doPost()` aktif, lalu deploy versi Web App baru. Backend membuat sheet `HSE_JSA_REGISTER` dan `HSE_SIKA_PERMITS` saat pertama kali endpoint dipakai; jangan mengubah urutan header yang dibuat backend.

Pastikan allowlist `Access.check` mengizinkan action berikut untuk pengguna yang sesuai:

- `jsa.list`, `jsa.save`, `jsa.submit` — semua pengguna terautentikasi.
- `jsa.review`, `sika.issue`, `sika.close` — role HSE dan ADMIN; backend juga memeriksa role untuk tindakan ini.

Setelah deploy, pastikan `VITE_GAS_API_URL` mengarah ke deployment terbaru dan muat ulang aplikasi.

# Issue K3L

Modul **Issue K3L** mencatat issue, tanggal lapor, PIC, status (`OPEN`, `ON PROGRESS`, atau `CLOSED`), due date, rencana tindak lanjut, progress, serta hingga empat foto evidence. Data dan ringkasan status disimpan di sheet `K3L_ISSUE_REGISTER`, yang dibuat otomatis saat endpoint pertama kali digunakan. Foto disimpan di folder Drive privat yang dibuat otomatis oleh Apps Script.

Tambahkan `apps-script/Issues.gs` ke project Apps Script dan gabungkan action `issues.list`, `issues.save`, `issues.status.update`, serta `issues.evidence.get` dari `apps-script/Code.gs` ke dispatcher `doPost()` yang aktif. Jika `Access.check` menggunakan allowlist, izinkan action tersebut untuk role yang sesuai. Deploy versi baru Web App Apps Script agar backend aktif. Bukti yang diterima berupa JPEG, PNG, atau WebP, maksimal 300 KB per foto.

# Memasang HSE V2 di ponsel

HSE V2 dapat dipasang sebagai **Progressive Web App (PWA)** dari alamat HTTPS aplikasi:

- **Android (Chrome):** buka HSE V2, pilih tombol **Pasang** jika tersedia, atau buka menu browser lalu pilih **Install app / Tambahkan ke layar utama**.
- **iPhone/iPad (Safari):** buka HSE V2, tekan **Bagikan**, lalu pilih **Tambahkan ke Layar Utama**.

Setelah dipasang, aplikasi terbuka dalam tampilan mandiri dan menggunakan ikon HSE SPINDO. Service worker menyimpan shell aplikasi serta aset statis untuk membantu membuka aplikasi; login, data, dan seluruh operasi backend tetap membutuhkan koneksi internet. Perubahan service worker diambil saat perangkat kembali online dan memuat ulang aplikasi.
