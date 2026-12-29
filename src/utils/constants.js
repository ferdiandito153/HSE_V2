
export const APP_NAME = "HSE V2";

export const ROLES = {
  ADMIN: "ADMIN",
  HSE: "HSE",
};

export const NAVIGATION = [
  {
    group: "OVERVIEW",
    items: [
      { key: "dashboard", label: "Dashboard", icon: "LayoutDashboard" },
    ],
  },
  {
    group: "BANTUAN",
    items: [
      { key: "guide", label: "Panduan Penggunaan", icon: "BookOpenCheck" },
    ],
  },
  {
    group: "HSE MANAGEMENT",
    items: [
      { key: "reports", label: "HSE Reports", icon: "FileText" },
      { key: "issues", label: "Issue K3L", icon: "ClipboardList" },
      { key: "inspection", label: "Safety Inspection", icon: "ClipboardCheck" },
      { key: "auditDocuments", label: "Audit Document", icon: "FileText" },
      { key: "apar", label: "APAR", icon: "Flame" },
      { key: "riksa", label: "Riksa Uji", icon: "Gauge" },
      { key: "hiradc", label: "HIRADC / IBPR", icon: "ShieldAlert" },
      { key: "jsa", label: "JSA & PTW", icon: "FileCheck2" },
    ],
  },
  {
    group: "SYSTEM",
    adminOnly: true,
    items: [
      { key: "users", label: "User Management", icon: "Users" },
      { key: "master", label: "Master Data", icon: "Database" },
      { key: "audit", label: "Audit Logs", icon: "Activity" },
      { key: "settings", label: "Settings", icon: "Settings" },
    ],
  },
];

export const MODULE_CONFIG = {
  reports: {
    title: "HSE Reports",
    subtitle: "Pelaporan kejadian dan kondisi keselamatan kerja",
    description: "Near Miss, Incident, Accident, dan Unsafe Condition",
  },
  issues: {
    title: "Issue K3L",
    subtitle: "Pemantauan issue dan tindak lanjut K3L",
    description: "Pencatatan issue, PIC, status, rencana tindak lanjut, dan evidence",
  },
  inspection: {
    title: "Safety Inspection",
    subtitle: "Pengelolaan inspeksi dan tindak lanjut temuan",
    description: "Checklist, temuan, PIC, dan corrective action",
  },
  auditDocuments: {
    title: "Audit Document",
    subtitle: "Dokumen pendukung audit HSE",
    description: "Upload dan unduh dokumen audit",
  },
  apar: {
    title: "APAR Management",
    subtitle: "Monitoring alat pemadam api ringan",
    description: "Data unit, lokasi, kondisi, dan jadwal pemeriksaan",
  },
  riksa: {
    title: "Riksa Uji",
    subtitle: "Monitoring kelayakan dan sertifikasi peralatan",
    description: "Data alat, sertifikat, dan masa berlaku riksa uji",
  },
  hiradc: {
    title: "HIRADC / IBPR",
    subtitle: "Hazard Identification, Risk Assessment and Determining Control",
    description: "Identifikasi bahaya, penilaian risiko, dan pengendalian",
  },
  jsa: {
    title: "JSA & PTW",
    subtitle: "Job Safety Analysis dan penerbitan Permit to Work",
    description: "JSA vendor, tinjauan HSE, dan izin kerja PTW (Permit to Work)",
  },
  guide: {
    title: "Panduan Penggunaan",
    subtitle: "Petunjuk singkat untuk menggunakan modul HSE V2",
    description: "Kenali fungsi dan alur penggunaan setiap modul",
  },
};

export const REPORT_TYPES = [
  "NEAR MISS",
  "INCIDENT",
  "ACCIDENT",
  "UNSAFE CONDITION",
  "UNSAFE ACTION",
];

export const STATUS_OPTIONS = [
  "OPEN",
  "IN PROGRESS",
  "CLOSED",
];

// Tautan formulir pendataan/inspeksi APAR eksternal (mis. Google Form).
// Isi VITE_APAR_FORM_URL di .env.local agar tombol "Formulir Pendataan APAR" tampil.
export const APAR_FORM_URL = import.meta.env.VITE_APAR_FORM_URL || "";

// Tautan formulir inspeksi safety eksternal (mis. Google Form).
// Isi VITE_SAFETY_INSPECTION_FORM_URL di .env.local agar tombol "Formulir Inspeksi" tampil.
export const SAFETY_INSPECTION_FORM_URL = import.meta.env.VITE_SAFETY_INSPECTION_FORM_URL || "";
