import {
  BookOpenCheck,
  ClipboardCheck,
  Database,
  FileCheck2,
  FileText,
  Flame,
  Gauge,
  LayoutDashboard,
  ShieldAlert,
  Users,
} from "lucide-react";

const modules = [
  {
    title: "Dashboard",
    icon: LayoutDashboard,
    description: "Ringkasan kondisi dan aktivitas HSE.",
    steps: [
      "Lihat ringkasan dan aktivitas terbaru.",
      "Pilih kartu menu atau nama modul di sidebar untuk membuka halaman terkait.",
    ],
  },
  {
    title: "HSE Reports",
    icon: FileText,
    description: "Mencatat kejadian seperti near miss, incident, dan accident.",
    steps: [
      "Pilih jenis laporan, lokasi dan department dari dropdown Master Data, lalu isi tanggal, shift, korban/obyek, pekerjaan, peralatan, dan saksi yang tersedia.",
      "Tuliskan kronologi dan dampak kejadian, lalu lengkapi nama penandatangan.",
      "Klik Simpan Laporan. Untuk laporan tersimpan, buka Riwayat; gunakan Cetak / Simpan PDF untuk membuat salinan.",
    ],
  },
  {
    title: "Safety Inspection",
    icon: ClipboardCheck,
    description: "Mencatat temuan inspeksi, foto, PIC, dan tindak lanjut.",
    steps: [
      "Klik Tambah Temuan. Isi Tanggal inspeksi, Department, dan Temuan inspeksi (wajib).",
      "Lengkapi area, kategori, risiko, rekomendasi, tindakan perbaikan, PIC, dan target penyelesaian.",
      "Tambahkan foto sebelum/sesudah bila ada, lalu klik Simpan Temuan. Klik baris untuk melihat detail atau mengedit.",
      "Form operator Safety Control juga masuk ke buku besar ini; Unit dan Area dipilih dari dropdown, foto masalah/lokasi dapat diunggah (JPG/PNG/WebP, maksimal 700 KB), dan due date tidak diisi.",
    ],
  },
  {
    title: "APAR",
    icon: Flame,
    description: "Melihat APAR berdasarkan lokasi dan catatan pemeriksaannya.",
    steps: [
      "Klik Tambah APAR dan lengkapi semua field wajib: nomor, jenis, penanggung jawab, merk, volume, tanggal refill/kedaluwarsa, lokasi, catatan, dan file layout (PDF/JPG/PNG/WebP, maksimal 8 MB).",
      "Pada unit yang dipilih, klik Edit Data APAR untuk mengubah data inventaris. Layout yang sudah tersimpan tidak perlu diunggah ulang.",
      "Gunakan halaman ini untuk melihat inventaris, lokasi, dan riwayat kondisi APAR. Form inspeksi APAR tidak tersedia di halaman ini.",
      "Bila URL VITE_APAR_FORM_URL diisi, tombol Formulir Pendataan APAR tersedia untuk membuka formulir eksternal.",
      "Sinkronkan 81 APAR Denah menambahkan inventaris dari layout per lokasi. Kode diberi awalan area; kondisi/merk/volume tidak diisi dan data yang sudah ada tidak ditimpa.",
      "Hapus Data Dummy hanya menghapus baris bertanda [DATA DUMMY]. APAR dummy dengan jadwal pemeriksaan non-dummy akan dipertahankan.",
    ],
  },
  {
    title: "Riksa Uji",
    icon: Gauge,
    description: "Melihat jadwal riksa uji dan mencatat tanggal aktual.",
    steps: [
      "Pilih tahun jadwal dan cari nama, merk, atau lokasi peralatan.",
      "Klik tanggal rencana pada kolom R untuk membuka form tanggal aktual.",
      "Isi tanggal pelaksanaan dan catatan bila perlu, lalu klik Simpan Aktual. Kolom A menunjukkan tanggal aktual.",
    ],
  },
  {
    title: "HIRADC / IBPR",
    icon: ShieldAlert,
    description: "Melihat identifikasi bahaya, penilaian risiko, dan pengendalian.",
    steps: [
      "Pilih department untuk membuka workbook, lalu gunakan tab HIRADC atau Referensi Kasus dan kotak pencarian.",
      "Untuk mengunggah versi baru (Admin): klik Upload Workbook, pilih department, tanggal dokumen, dan file .xlsx.",
      "Tunggu validasi aktivitas/referensi, lalu klik Upload & Simpan. File maksimal 2 MB dan mengikuti template HIRADC.",
    ],
  },
  {
    title: "JSA & PTW",
    icon: FileCheck2,
    description: "Form JSA memakai format SIKA revisi; penerbitan PTW tetap melalui tinjauan HSE.",
    steps: [
      "Isi data pekerjaan dan bagian A–L pada form SIKA/JSA, termasuk bahaya, APD, pengendalian, pekerja, persetujuan, validasi, penghentian, dan penyelesaian.",
      "Simpan sebagai draft atau kirim ke HSE untuk ditinjau.",
      "HSE tetap menyiapkan dan menerbitkan PTW secara terpisah. Di detail, gunakan Cetak SIKA/JSA atau Cetak PTW sesuai dokumen yang diperlukan.",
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
          <p>Ringkasan fungsi modul dan langkah dasar penggunaannya.</p>
        </div>
      </div>

      <section className="guide-start">
        <span className="guide-start-icon"><BookOpenCheck size={22} /></span>
        <div>
          <span className="section-kicker">MULAI DI SINI</span>
          <h2>Alur dasar penggunaan</h2>
          <ol>
            <li>Pilih modul dari menu di sebelah kiri.</li>
            <li>Gunakan pencarian dan filter untuk menemukan data atau lokasi.</li>
            <li>Isi kolom bertanda wajib, periksa kembali, lalu pilih tombol simpan.</li>
          </ol>
          <p>Perubahan tersimpan ke sistem setelah berhasil. Jika muncul pesan gagal, periksa kembali isian atau hubungi administrator.</p>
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
            User Management mengatur akun, Master Data mengelola data referensi,
            Audit Logs menampilkan riwayat aktivitas, dan Settings berisi informasi akun.
            Menu yang tersedia bergantung pada hak akses Anda.
          </p>
        </div>
        <Database className="guide-admin-decoration" size={20} />
      </section>

      <p className="guide-footer-note">
        <Flame size={14} />
        Data contoh APAR diberi label <b>[DATA DUMMY]</b> dan dapat dihapus manual dari halaman Monitoring APAR.
      </p>
    </>
  );
}
