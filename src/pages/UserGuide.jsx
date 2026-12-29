import {
  BookOpenCheck,
  ClipboardCheck,
  ClipboardList,
  Database,
  Activity,
  ExternalLink,
  FileCheck2,
  FileText,
  Flame,
  FolderOpen,
  Gauge,
  LayoutDashboard,
  Printer,
  Settings,
  ShieldAlert,
  Smartphone,
  Users,
} from "lucide-react";

const operatorForms = [
  {
    key: "hse",
    title: "Accident Report",
    icon: FileText,
    destination: "Masuk ke HSE Reports; buka dari Riwayat untuk cetak / simpan PDF.",
  },
  {
    key: "inspection",
    title: "Safety Control",
    icon: ClipboardCheck,
    destination: "Masuk ke daftar temuan Safety Inspection.",
  },
  {
    key: "apar",
    title: "Formulir APAR",
    icon: Flame,
    destination: "Tercatat sebagai pemeriksaan aktual pada modul APAR.",
  },
  {
    key: "jsa",
    title: "Form SIKA / JSA",
    icon: FileCheck2,
    destination: "Masuk ke JSA & PTW untuk ditinjau HSE dan dicetak.",
  },
];

const modules = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    description: "Ringkasan issue K3L, aktivitas, jalan pintas modul, dan tracking laporan.",
    steps: [
      "Gunakan kartu ringkasan dan quick link untuk membuka modul.",
      "Panel Issue K3L menampilkan Total Issue, Open, On Progress, dan Close berdasarkan catatan yang tersimpan. Klik Kelola Issue untuk membuka daftar lengkap.",
      "Panel Riwayat Form & Laporan menampilkan HSE Reports, Safety Inspection, dan APAR. Gunakan tab untuk memfilter dan Refresh untuk memuat ulang.",
      "Ubah status melalui kolom Ubah Status sesuai hak akses. Tombol hapus berdampak pada data laporan asal, bukan sekadar menyembunyikan baris; pastikan data memang perlu dihapus sebelum mengonfirmasi.",
      "Tautan di panel tersebut membuka formulir operator secara terpisah. Data SIKA/JSA dilihat pada halaman JSA & PTW, bukan di panel tracking Dashboard.",
    ],
  },
  {
    title: "HSE Reports",
    icon: FileText,
    description: "Membuat, meninjau, menyimpan, dan mencetak laporan insiden.",
    steps: [
      "Pilih jenis laporan dan isi semua field wajib, termasuk tanggal, lokasi, department, kronologi, dan nama pelapor.",
      "Klik Simpan Laporan. Untuk membuka data yang sudah tersimpan, klik Riwayat lalu Buka pada laporan yang dipilih.",
      "Periksa pratinjau dokumen, lalu pilih Cetak / Simpan PDF. Laporan yang dikirim melalui formulir operator Accident Report masuk ke riwayat yang sama.",
    ],
  },
  {
    title: "Safety Inspection",
    icon: ClipboardCheck,
    description: "Mencatat temuan inspeksi, foto, PIC, dan tindak lanjut.",
    steps: [
      "Klik Tambah Temuan; isi tanggal, inspektor, unit, area, dan deskripsi temuan. Lengkapi PIC, tindakan perbaikan, due date, dan informasi tindak lanjut.",
      "Unggah foto sebelum/sesudah bila diperlukan (JPG, PNG, WebP; maksimal 700 KB), lalu klik Simpan Temuan.",
      "Cari atau filter daftar menggunakan bulan, inspektor, unit, area, tim PJ, status, cara penyelesaian, atau jenis bahaya. Klik baris untuk membuka detail dan mengedit.",
      "Kiriman dari form operator Safety Control tersimpan di daftar temuan ini. Due date pada form operator tidak diisi.",
    ],
  },
  {
    title: "Issue K3L",
    icon: ClipboardList,
    description: "Mencatat issue K3L dan memantau penyelesaian tindak lanjut.",
    steps: [
      "Klik Tambah Issue, isi deskripsi, tanggal lapor, PIC, status, due date, rencana tindak lanjut, dan keterangan progress.",
      "Lampirkan hingga empat foto evidence berformat JPEG, PNG, atau WebP; ukuran maksimal 300 KB per foto.",
      "Ubah status langsung dari kolom Status atau pilih Edit untuk memperbarui rincian dan bukti. Foto yang tidak lagi dicentang akan dihapus dari catatan.",
      "Gunakan kartu Total Issue, Open, On Progress, dan Close untuk memfilter daftar. Ringkasan Dashboard dan daftar issue mengambil data dari backend.",
    ],
  },
  {
    title: "APAR",
    icon: Flame,
    description: "Mengelola inventaris, lokasi, dan hasil pemeriksaan APAR.",
    steps: [
      "Untuk inventaris, klik Tambah APAR dan isi nomor, jenis, PIC, merk, volume, tanggal refill/kedaluwarsa, lokasi, catatan, dan layout (PDF/JPG/PNG/WebP; maksimal 8 MB). Pilih unit lalu Edit Data APAR untuk memperbarui.",
      "Gunakan formulir operator Formulir APAR untuk mencatat pemeriksaan: pilih unit dan jadwal, isi tanggal, kondisi, catatan, lalu lampirkan foto bila perlu. Pemeriksaan tersimpan pada data aktual APAR.",
      "Tinjau inventaris dan riwayat pemeriksaan dari halaman APAR. Tombol refresh memuat ulang data.",
      "Sinkronkan 81 APAR Denah menambahkan unit dari layout per lokasi tanpa menimpa data yang sudah ada. Hapus Data Dummy hanya menghapus baris berlabel [DATA DUMMY].",
    ],
  },
  {
    title: "Riksa Uji",
    icon: Gauge,
    description: "Melihat jadwal riksa uji dan mencatat tanggal aktual.",
    steps: [
      "Pilih tahun jadwal dan cari peralatan berdasarkan nama, merk, atau lokasi.",
      "Klik tanggal pada kolom R untuk mengisi tanggal aktual dan catatan pelaksanaan; klik tanda + untuk menambah rencana uji.",
      "Gunakan Tambah Item untuk mendaftarkan peralatan baru. Simpan setiap perubahan melalui tombol simpan pada formulirnya.",
    ],
  },
  {
    title: "HIRADC / IBPR",
    icon: ShieldAlert,
    description: "Melihat identifikasi bahaya, penilaian risiko, dan pengendalian.",
    steps: [
      "Pilih department untuk membuka workbook. Gunakan tab HIRADC atau Referensi Kasus, kotak pencarian, dan filter risiko untuk menemukan data.",
      "Admin dapat memilih Upload HIRADC, memilih department, tanggal dokumen, dan file workbook .xlsx sesuai template.",
      "Tunggu validasi selesai, lalu klik Upload & Simpan. File harus mengikuti template HIRADC dan maksimal 2 MB; periksa pesan hasil upload sebelum meninggalkan halaman.",
    ],
  },
  {
    title: "JSA & PTW",
    icon: FileCheck2,
    description: "Mengelola pengajuan SIKA/JSA, tinjauan HSE, dan izin kerja.",
    steps: [
      "Form operator SIKA/JSA mengirim pengajuan ke daftar JSA & PTW dengan status menunggu tinjauan. Pengajuan internal dapat dibuat melalui tombol Buat JSA.",
      "Buka pengajuan dari daftar untuk melihat data. Pilih Cetak SIKA/JSA untuk mencetak formulir atau menyimpannya sebagai PDF.",
      "HSE meninjau pengajuan. Jika perlu, kembalikan untuk revisi; jika disetujui, lengkapi data izin lalu pilih Terbitkan PTW.",
      "Setelah PTW terbit, tombol Cetak PTW tersedia. Catat penyelesaian PTW setelah pekerjaan selesai. Pengajuan SIKA/JSA tidak muncul di panel tracking Dashboard.",
    ],
  },
  {
    title: "Audit Document",
    icon: FolderOpen,
    description: "Menyimpan dokumen pendukung audit dalam folder.",
    steps: [
      "Pilih folder atau subfolder pada Folder dokumen audit. Gunakan breadcrumb Folder utama untuk kembali.",
      "Klik Buat Folder untuk membuat folder di lokasi aktif.",
      "Isi nama dokumen, kategori audit, tanggal audit, dan file PDF/Word/Excel/PowerPoint (maksimal 8 MB). Tambahkan catatan bila diperlukan, lalu klik Upload Dokumen.",
      "Dokumen yang tersedia di folder aktif dapat diunduh melalui tombol Unduh.",
    ],
  },
  {
    title: "User Management",
    icon: Users,
    description: "Mengatur akun dan status pengguna (khusus Admin).",
    steps: [
      "Klik Tambah User, lalu isi nama lengkap, username, password minimal 12 karakter, role, dan Department ID bila ada.",
      "Klik Simpan User. Gunakan pencarian untuk menemukan akun dan Refresh untuk memuat ulang daftar.",
      "Pilih Aktifkan atau Nonaktifkan untuk mengubah status akun.",
    ],
  },
  {
    title: "Master Data",
    icon: Database,
    description: "Melihat referensi department, lokasi, dan data sistem (khusus Admin).",
    steps: [
      "Pilih tab tabel untuk melihat jenis referensi, lalu klik Refresh untuk memuat data terbaru.",
      "Tombol Tambahkan Data mengisi department dan lokasi bawaan yang belum tersedia; data yang sudah ada tidak perlu ditambahkan ulang.",
      "Perubahan master data berdampak pada pilihan dropdown yang digunakan modul terkait.",
    ],
  },
  {
    title: "Audit Logs",
    icon: Activity,
    description: "Memeriksa riwayat aktivitas di dalam sistem (khusus Admin).",
    steps: [
      "Tinjau waktu, pengguna, modul, aksi, ID record, dan detail aktivitas.",
      "Klik Refresh untuk memuat aktivitas terbaru. Halaman ini merupakan log aktivitas, bukan daftar laporan operator.",
    ],
  },
  {
    title: "Settings",
    icon: Settings,
    description: "Melihat informasi akun dan informasi aplikasi (khusus Admin).",
    steps: [
      "Periksa nama pengguna, username, role, dan Department ID pada bagian Account Information.",
      "Informasi versi/komponen aplikasi ditampilkan pada Application Information.",
    ],
  },
];

export default function UserGuide() {
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">PANDUAN APLIKASI</span>
          <h1>Cara Menggunakan HSE V2</h1>
          <p>Panduan langkah demi langkah untuk formulir operator, riwayat laporan, dokumen, dan seluruh modul HSE V2.</p>
        </div>
      </div>

      <section className="guide-start">
        <span className="guide-start-icon"><BookOpenCheck size={22} /></span>
        <div>
          <span className="section-kicker">MULAI DI SINI</span>
          <h2>Alur dasar penggunaan</h2>
          <ol>
            <li>Masuk menggunakan username dan password yang diberikan administrator. Menu yang terlihat mengikuti hak akses akun.</li>
            <li>Pilih modul dari sidebar. Untuk operator, buka tautan formulir yang sesuai pada bagian Form Operator.</li>
            <li>Gunakan pencarian dan filter untuk menemukan data. Lengkapi kolom wajib, periksa kembali, lalu pilih tombol simpan/kirim.</li>
            <li>Tunggu konfirmasi berhasil. Setelah itu periksa data pada halaman riwayat/modul tujuan; gunakan Refresh bila perlu.</li>
          </ol>
          <p>Jika muncul pesan gagal, baca keterangannya, periksa isian, lalu coba kembali. Jangan kirim berulang kali jika belum yakin apakah data sudah tersimpan.</p>
        </div>
      </section>

      <section className="guide-install-note" aria-label="Memasang HSE V2 di ponsel">
        <Smartphone size={20} />
        <div>
          <b>Pasang HSE V2 di layar utama</b>
          <p>Android: gunakan tombol Pasang atau menu Chrome. iPhone/iPad: buka di Safari, tekan Bagikan, lalu Tambahkan ke Layar Utama. Data tetap memerlukan koneksi internet.</p>
        </div>
      </section>

      <section className="guide-operator-panel" aria-label="Formulir operator">
        <div className="guide-operator-heading">
          <div>
            <span className="section-kicker">FORM OPERATOR</span>
            <h2>Bagikan tautan formulir yang sesuai</h2>
            <p>Setelah operator mengirim formulir, data masuk ke modul tujuan di bawah. Tautan dibuka pada tab baru.</p>
          </div>
          <ExternalLink size={19} />
        </div>
        <div className="guide-operator-links">
          {operatorForms.map((form) => {
            const Icon = form.icon;
            return (
              <a
                key={form.key}
                href={`#/form/${form.key}`}
                target="_blank"
                rel="noopener noreferrer"
                className="guide-operator-link"
              >
                <span className="guide-operator-link-icon"><Icon size={17} /></span>
                <span className="guide-operator-link-copy">
                  <b>{form.title}</b>
                  <small>{form.destination}</small>
                </span>
                <ExternalLink size={14} />
              </a>
            );
          })}
        </div>
      </section>

      <section className="guide-module-grid" aria-label="Panduan modul HSE">
        {modules.map((module) => {
          const Icon = module.icon;
          return (
            <article className="guide-module-card" key={module.title}>
              <span className="guide-module-icon"><Icon size={18} /></span>
              <div>
                <h3>{module.title}</h3>
                <p>{module.description}</p>
                <ol>
                  {module.steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </div>
            </article>
          );
        })}
      </section>

      <section className="guide-admin-note">
        <span className="guide-admin-icon"><Users size={18} /></span>
        <div>
          <h3>Menu khusus administrator</h3>
          <p>
            User Management, Master Data, Audit Logs, dan Settings hanya tersedia bagi Admin.
            Gunakan tombol keluar di bagian profil sidebar untuk mengakhiri sesi.
          </p>
        </div>
        <Database className="guide-admin-decoration" size={20} />
      </section>

      <p className="guide-footer-note">
        <Printer size={14} />
        Dokumen PDF dibuat melalui dialog cetak browser dengan memilih <b>Simpan sebagai PDF</b>. Pastikan data tersimpan sebelum mencetak.
      </p>
    </>
  );
}
