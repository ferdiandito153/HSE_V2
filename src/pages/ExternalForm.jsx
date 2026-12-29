import { useEffect, useState } from "react";
import {
  FileText,
  ShieldCheck,
  Flame,
  ClipboardList,
  ArrowLeft,
  Check,
  Loader2,
  AlertTriangle,
  ChevronRight,
  Printer,
} from "lucide-react";
import { api } from "../api";
import IncidentReportDocument from "../components/IncidentReportDocument";
import {
  HSE_REPORT_FIELDS,
  HSE_REPORT_LOSS_FIELDS,
  HSE_REPORT_SIGNATURES,
  HSE_REPORT_TYPES,
} from "../utils/hseReportFields";
import {
  SIKA_JSA_CONTROLS,
  SIKA_JSA_HAZARDS,
  SIKA_JSA_PPE,
  SIKA_JSA_WORK_TYPES,
} from "../utils/jobSafetyOptions";
import {
  INSPECTION_AREAS,
  INSPECTION_DEPARTMENTS,
  INSPECTION_HAZARD_TYPES,
  INSPECTION_RESOLVED_METHODS,
} from "../utils/safetyInspectionOptions";

const PUBLIC_TOKEN = import.meta.env.VITE_PUBLIC_SUBMIT_TOKEN || "";

const HSE_REPORT_TYPE_OPTIONS = HSE_REPORT_TYPES.map((type, index) => ({
  ...type,
  emoji: ["🏥", "🚨", "🚗", "⚠️", "🔴", "🚫"][index],
}));
const FALLBACK_HSE_LOCATIONS = [
  "Area Pabrik", "Diluar Pabrik",
  ...Array.from({ length: 10 }, (_, index) => `Gudang ${index + 1}`),
  "Office Depan", "Office Belakang",
];
const FALLBACK_HSE_DEPARTMENTS = [
  "Warehouse", "Warehouse (Short Tube)", "Tubing", "GA", "Maintenance", "Finishing",
  "Quality", "HRGA & HSE", "Engineering", "PPIC & Delivery", "QA & QC",
  "Sales", "Purchasing", "FICO", "IT", "Security", "Ekspedisi", "Vendor",
];
const LEGACY_JSA_WORK_TYPES = {
  "Kerja panas (hot work)": "Kerja panas",
  "Kerja dingin (cold work)": "Kerja dingin",
  "Galian (excavation)": "Galian",
  "Ruang terbatas (confined space)": "Ruang terbatas",
  "Instalasi listrik / mesin": "Instalasi listrik atau mesin",
  "Bekerja di ketinggian": "Bekerja di ketinggian",
  "Pengangkatan (lifting)": "Lain-lain",
};

const CARDS = [
  {
    key: "hse",
    icon: FileText,
    gradient: "linear-gradient(145deg, #c0392b 0%, #e74c3c 100%)",
    glow: "rgba(192,57,43,.45)",
    badge: "LAPORAN",
    title: "Accident Report",
    description: "Laporkan insiden, near miss, atau kondisi tidak aman",
    stats: "Insiden · Near Miss · Unsafe",
  },
  {
    key: "inspection",
    icon: ShieldCheck,
    gradient: "linear-gradient(145deg, #d35400 0%, #e67e22 100%)",
    glow: "rgba(230,126,34,.45)",
    badge: "INSPEKSI",
    title: "Safety Control",
    description: "Catat temuan inspeksi keselamatan di area kerja",
    stats: "Temuan · Bahaya · PIC",
  },
  {
    key: "apar",
    icon: Flame,
    gradient: "linear-gradient(145deg, #1e8449 0%, #27ae60 100%)",
    glow: "rgba(39,174,96,.45)",
    badge: "APAR",
    title: "Formulir APAR",
    description: "Laporkan kondisi atau masalah alat pemadam api",
    stats: "Kondisi · Lokasi · Nomor",
  },
  {
    key: "jsa",
    icon: ClipboardList,
    gradient: "linear-gradient(145deg, #1a5276 0%, #2980b9 100%)",
    glow: "rgba(41,128,185,.45)",
    badge: "JSA",
    title: "Form SIKA / JSA",
    description: "Analisis keselamatan kerja dan persyaratan izin kerja",
    stats: "Pekerjaan · Bahaya · APD",
  },
];

const FORMS = {
  hse: {
    title: "Accident Report",
    subtitle: "Berita Acara Insiden dan Kecelakaan Kerja",
    action: "external.hse.report",
    color: "#c0392b",
    gradient: "linear-gradient(145deg, #c0392b 0%, #e74c3c 100%)",
    fields: [
      { type: "section", label: "Jenis laporan", description: "Pilih satu atau lebih jenis laporan." },
      { name: "reportTypes", label: "Jenis laporan", type: "checkboxes", required: true, options: HSE_REPORT_TYPE_OPTIONS },
      { type: "section", label: "A. Data insiden / kecelakaan kerja" },
      ...HSE_REPORT_FIELDS.map((field) => ({
        ...field,
        name: field.key,
        type: field.type || "text",
        optionsKey: field.optionsKey,
      })),
      { type: "section", label: "B. Uraian / kronologis kejadian" },
      { name: "chronology", label: "Uraian / kronologis kejadian", type: "textarea", required: true },
      { type: "section", label: "C. Akibat insiden / kecelakaan kerja" },
      ...HSE_REPORT_LOSS_FIELDS.map((field) => ({
        ...field,
        name: field.key,
        type: "textarea",
      })),
      { type: "section", label: "Penandatangan" },
      ...HSE_REPORT_SIGNATURES.map((signature, index) => ({
        name: `signature${index}`,
        label: `Nama ${signature.label}`,
        type: "text",
        default: signature.defaultName || "",
      })),
    ],
  },
  inspection: {
    title: "Safety Control",
    subtitle: "Pencatatan temuan inspeksi keselamatan",
    action: "external.safety.inspection",
    color: "#e67e22",
    gradient: "linear-gradient(145deg, #d35400 0%, #e67e22 100%)",
    fields: [
      { name: "inspector",        label: "Nama Inspector",                        type: "text",      required: true },
      { name: "date",             label: "Tanggal inspeksi",                     type: "date",      required: true, default: "today" },
      { name: "department",       label: "Unit Bertanggung Jawab",               type: "select",    required: true, options: INSPECTION_DEPARTMENTS },
      { name: "area",             label: "Area kerja",                            type: "select",    required: true, options: INSPECTION_AREAS },
      { name: "teamLead",         label: "Tim penanggung jawab",                 type: "text" },
      { name: "hazardType",       label: "Jenis potensi bahaya",                 type: "select",    options: INSPECTION_HAZARD_TYPES },
      { name: "finding",          label: "Deskripsi masalah / temuan",           type: "textarea",  required: true },
      { name: "reference",        label: "Referensi peraturan",                  type: "textarea" },
      { name: "correctiveAction", label: "Syarat perbaikan",                     type: "text" },
      { name: "resolvedMethod",   label: "Cara penyelesaian",                   type: "select",    default: "Memperbaiki dan mengganti", options: INSPECTION_RESOLVED_METHODS },
      { name: "pic",              label: "Orang bertanggung jawab / PIC",       type: "text" },
      { name: "photoBefore",      label: "Gambar masalah (sebelum)",            type: "file",      accept: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" },
      { name: "photoAfter",       label: "Foto lokasi (sesudah)",               type: "file",      accept: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" },
    ],
  },
  apar: {
    title: "Formulir APAR",
    subtitle: "Catat pemeriksaan pada inventaris APAR",
    action: "external.apar.report",
    color: "#27ae60",
    gradient: "linear-gradient(145deg, #1e8449 0%, #27ae60 100%)",
    fields: [
      { name: "reporter",    label: "Nama pelapor",             type: "text",   required: true },
      { name: "equipmentId", label: "Pilih APAR",                type: "select", required: true, optionsKey: "aparEquipment" },
      { name: "scheduleId",  label: "Jadwal pemeriksaan",        type: "select", required: true, optionsKey: "aparSchedule", description: "Jika belum ada jadwal, pilih pemeriksaan di luar jadwal." },
      { name: "actualDate",  label: "Tanggal pemeriksaan",       type: "date",   required: true, default: "today" },
      {
        name: "evidencePhoto",
        label: "Bukti pemeriksaan (foto, opsional)",
        type: "file",
        accept: "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp",
        description: "Format JPG, PNG, atau WebP; maksimal 700 KB.",
      },
      {
        name: "condition", label: "Kondisi APAR", type: "select", required: true,
        options: [
          { value: "Baik / Good",     label: "✅  Baik / Good" },
          { value: "Rusak / Damaged", label: "⚠️  Rusak / Damaged" },
          { value: "Expire",          label: "🔴  Kedaluwarsa / Expire" },
        ],
      },
      { name: "notes",       label: "Catatan / keterangan kondisi",   type: "textarea", required: true },
      { name: "actionTaken", label: "Tindakan yang sudah diambil",    type: "textarea", required: true },
    ],
  },
  jsa: {
    title: "Form SIKA / JSA",
    subtitle: "Analisis keselamatan dan data izin kerja sesuai halaman JSA / SIKA",
    action: "external.jsa",
    color: "#2980b9",
    gradient: "linear-gradient(145deg, #1a5276 0%, #2980b9 100%)",
    fields: [
      { type: "section", label: "A. Data pekerjaan" },
      { name: "jobName", label: "Nama pekerjaan", type: "text", required: true },
      { name: "company", label: "Nama perusahaan / vendor", type: "text", required: true },
      { name: "location", label: "Lokasi pekerjaan", type: "text", required: true },
      { name: "sika.jsaNumber", label: "Nomor JSA (referensi)", type: "text" },
      { name: "sika.jobStart", label: "Tanggal / jam mulai", type: "datetime-local", required: true, default: "today-start" },
      { name: "sika.jobEnd", label: "Tanggal / jam selesai", type: "datetime-local", required: true, default: "today-end" },
      { type: "section", label: "B. Jenis pekerjaan" },
      { name: "sika.workTypes", label: "Pilih jenis pekerjaan", type: "checkboxes", options: SIKA_JSA_WORK_TYPES },
      { name: "sika.otherWorkType", label: "Jenis pekerjaan lain-lain", type: "text" },
      { type: "section", label: "C. Potensi bahaya" },
      { name: "sika.hazards", label: "Pilih potensi bahaya", type: "checkboxes", options: SIKA_JSA_HAZARDS },
      { name: "sika.otherHazard", label: "Bahaya lain-lain", type: "textarea" },
      { type: "section", label: "D. Alat pelindung diri (APD)" },
      { name: "sika.ppe", label: "Pilih APD", type: "checkboxes", options: SIKA_JSA_PPE },
      { name: "sika.otherPpe", label: "APD lain-lain", type: "text" },
      { type: "section", label: "E. Persyaratan dan pengendalian" },
      { name: "sika.requirements", label: "Pilih persyaratan / pengendalian", type: "checkboxes", options: SIKA_JSA_CONTROLS },
      { name: "sika.otherRequirement", label: "Persyaratan / pengendalian lain-lain", type: "text" },
      { type: "section", label: "F. Pengukuran gas" },
      { name: "sika.gasMeasurement.oxygen", label: "O₂ (%)", type: "text" },
      { name: "sika.gasMeasurement.lel", label: "LEL (%)", type: "text" },
      { name: "sika.gasMeasurement.h2s", label: "H₂S (ppm)", type: "text" },
      { name: "sika.gasMeasurement.co", label: "CO (ppm)", type: "text" },
      { name: "sika.gasMeasurement.officer", label: "Petugas pengukur", type: "text" },
      { name: "sika.gasMeasurement.time", label: "Jam pengukuran", type: "time" },
      { type: "section", label: "G. Keadaan darurat" },
      { name: "sika.emergency.contact", label: "Kontak darurat", type: "text" },
      { name: "sika.emergency.assemblyPoint", label: "Area titik kumpul", type: "text" },
      { name: "sika.emergency.notes", label: "Catatan HSE", type: "textarea" },
      { type: "section", label: "H. Daftar pekerja", description: "Maksimal 8 pekerja; isi minimal satu nama." },
      { name: "sika.workerDetails", label: "Data pekerja", type: "workers", required: true, maxItems: 8 },
      { type: "section", label: "I. Persetujuan izin kerja", description: "Dapat dilengkapi sesuai proses persetujuan." },
      { name: "sika.approvals.vendor.name", label: "Nama Vendor / Mandor", type: "text" },
      { name: "sika.approvals.vendor.position", label: "Jabatan Vendor / Mandor", type: "text" },
      { name: "sika.approvals.vendor.dateTime", label: "Tanggal / jam Vendor", type: "datetime-local" },
      { name: "sika.approvals.processOwner.name", label: "Nama Pemilik Proses SKF", type: "text" },
      { name: "sika.approvals.processOwner.position", label: "Jabatan Pemilik Proses SKF", type: "text" },
      { name: "sika.approvals.processOwner.dateTime", label: "Tanggal / jam Pemilik Proses", type: "datetime-local" },
      { name: "sika.approvals.hse.name", label: "Nama HSE SKF", type: "text" },
      { name: "sika.approvals.hse.position", label: "Jabatan HSE SKF", type: "text" },
      { name: "sika.approvals.hse.dateTime", label: "Tanggal / jam HSE", type: "datetime-local" },
      { type: "section", label: "J. Validasi harian dan izin lembur", description: "Isi saat pekerjaan berlangsung; maksimal 7 hari." },
      { name: "sika.dailyValidations", label: "Validasi harian", type: "validations", maxItems: 7 },
      { type: "section", label: "K. Penghentian / pembatalan izin", description: "Diisi jika izin dihentikan atau dibatalkan." },
      { name: "sika.stoppage.reason", label: "Alasan penghentian / pembatalan", type: "textarea" },
      { name: "sika.stoppage.dateTime", label: "Tanggal / jam penghentian", type: "datetime-local" },
      { name: "sika.stoppage.stoppedBy", label: "Dihentikan oleh (nama / TTD)", type: "text" },
      { type: "section", label: "L. Penyelesaian izin kerja", description: "Diisi setelah pekerjaan selesai atau dilanjutkan dengan izin baru." },
      { name: "sika.completion.completed", label: "Pekerjaan telah selesai sepenuhnya", type: "boolean" },
      { name: "sika.completion.continuedWithNewPermit", label: "Belum selesai, dilanjutkan dengan izin baru", type: "boolean" },
      { name: "sika.completion.areaClean", label: "Area bersih dan aman", type: "boolean" },
      { name: "sika.completion.equipmentRemoved", label: "LOTO, pembatas, dan alat sudah dilepas / dirapikan", type: "boolean" },
      { name: "sika.completion.dateTime", label: "Tanggal / jam penyelesaian", type: "datetime-local" },
      { name: "sika.completion.reportedBy", label: "Dilaporkan oleh", type: "text" },
      { name: "sika.completion.approvedBy", label: "Disetujui oleh", type: "text" },
    ],
  },
};

function today() {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getNestedValue(source, path) {
  if (typeof path !== "string" || !path) return undefined;
  return path.split(".").reduce((value, key) => value?.[key], source);
}

function setNestedValue(source, path, value) {
  const keys = path.split(".");
  const result = { ...source };
  let target = result;
  let current = source;
  keys.slice(0, -1).forEach((key) => {
    target[key] = { ...(current?.[key] || {}) };
    target = target[key];
    current = current?.[key];
  });
  target[keys[keys.length - 1]] = value;
  return result;
}

function emptyValidation() {
  return {
    date: "",
    time: "",
    validator: "",
    recipient: "",
    overtimeUntil: "",
    hseSignature: "",
    vendorSignature: "",
  };
}

function initialValues(formKey) {
  const values = {};
  FORMS[formKey].fields.forEach((field) => {
    if (field.type === "section") return;
    const value = field.type === "checkboxes" ? []
      : field.type === "file" ? null
      : field.type === "workers" ? [{ name: "", position: "", idNumber: "" }]
      : field.type === "validations" ? []
      : field.type === "boolean" ? false
      : field.default === "today" ? today()
      : field.default === "today-start" ? `${today()}T08:00`
      : field.default === "today-end" ? `${today()}T17:00`
      : field.default || "";
    Object.assign(values, setNestedValue(values, field.name, value));
  });
  return values;
}

// ── Sub-components ─────────────────────────────────────────────────

function ProgressDots({ total, current }) {
  return (
    <div className="ext-progress">
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} className={`ext-dot${i <= current ? " filled" : ""}`} />
      ))}
    </div>
  );
}

function FieldInput({ field, value, error, onChange, onCheckbox, onFile, formKey }) {
  if (field.type === "section") {
    return (
      <div className="ext-section-heading">
        <h3>{field.label}</h3>
        {field.description && <p>{field.description}</p>}
      </div>
    );
  }

  const id = `ext-${formKey}-${field.name}`;
  const options = field.options || [];
  const updateRepeatable = (index, key, nextValue) => {
    const next = [...(value || [])];
    next[index] = { ...next[index], [key]: nextValue };
    onChange(field.name, next);
  };

  return (
    <div className={`ext-field ext-field--${field.type}${error ? " ext-field--error" : ""}`}>
      {field.type !== "boolean" && (
        <label htmlFor={id}>
          {field.label}
          {field.required && <span className="ext-req"> *</span>}
        </label>
      )}

      {field.type === "checkboxes" ? (
        <div className="ext-checkboxes">
          {options.map((opt) => {
            const key = typeof opt === "string" ? opt : opt.key;
            const label = typeof opt === "string" ? opt : opt.label;
            const checked = (value || []).includes(key);
            return (
              <button
                type="button"
                key={key}
                className={`ext-checkbox${checked ? " checked" : ""}`}
                onClick={() => onCheckbox(field.name, key)}
                aria-pressed={checked}
              >
                {opt.emoji && <span className="ext-checkbox-emoji">{opt.emoji}</span>}
                <span className="ext-checkbox-label">{label}</span>
                <span className="ext-checkbox-tick"><Check size={13} /></span>
              </button>
            );
          })}
        </div>
      ) : field.type === "workers" ? (
        <div className="ext-repeatable-list">
          {(value || []).map((worker, index) => (
            <div className="ext-repeatable-card" key={index}>
              <div className="ext-repeatable-card-heading">
                <b>Pekerja {index + 1}</b>
                {(value || []).length > 1 && (
                  <button
                    type="button"
                    className="ext-repeatable-remove"
                    onClick={() => onChange(field.name, value.filter((_, itemIndex) => itemIndex !== index))}
                  >
                    Hapus
                  </button>
                )}
              </div>
              <div className="ext-repeatable-grid">
                <input
                  value={worker.name || ""}
                  onChange={(event) => updateRepeatable(index, "name", event.target.value)}
                  placeholder="Nama pekerja"
                  aria-label={`Nama pekerja ${index + 1}`}
                />
                <input
                  value={worker.position || ""}
                  onChange={(event) => updateRepeatable(index, "position", event.target.value)}
                  placeholder="Jabatan / keahlian"
                  aria-label={`Jabatan pekerja ${index + 1}`}
                />
                <input
                  value={worker.idNumber || ""}
                  onChange={(event) => updateRepeatable(index, "idNumber", event.target.value)}
                  placeholder="Nomor ID"
                  aria-label={`Nomor ID pekerja ${index + 1}`}
                />
              </div>
            </div>
          ))}
          {(value || []).length < (field.maxItems || 8) && (
            <button
              type="button"
              className="ext-repeatable-add"
              onClick={() => onChange(field.name, [...(value || []), { name: "", position: "", idNumber: "" }])}
            >
              + Tambah pekerja
            </button>
          )}
        </div>
      ) : field.type === "validations" ? (
        <div className="ext-repeatable-list">
          {(value || []).map((validation, index) => (
            <div className="ext-repeatable-card" key={index}>
              <div className="ext-repeatable-card-heading">
                <b>Hari {index + 1}</b>
                <button
                  type="button"
                  className="ext-repeatable-remove"
                  onClick={() => onChange(field.name, value.filter((_, itemIndex) => itemIndex !== index))}
                >
                  Hapus
                </button>
              </div>
              <div className="ext-repeatable-grid">
                {[
                  ["date", "Tanggal", "date"],
                  ["time", "Jam", "time"],
                  ["validator", "Pemberi validasi", "text"],
                  ["recipient", "Penerima", "text"],
                  ["overtimeUntil", "Lembur s.d. jam", "time"],
                  ["hseSignature", "TTD HSE", "text"],
                  ["vendorSignature", "TTD Vendor / Mandor", "text"],
                ].map(([key, label, type]) => (
                  <input
                    key={key}
                    type={type}
                    value={validation[key] || ""}
                    onChange={(event) => updateRepeatable(index, key, event.target.value)}
                    placeholder={type === "text" ? label : undefined}
                    aria-label={`${label}, hari ${index + 1}`}
                  />
                ))}
              </div>
            </div>
          ))}
          {(value || []).length < (field.maxItems || 7) && (
            <button
              type="button"
              className="ext-repeatable-add"
              onClick={() => onChange(field.name, [...(value || []), emptyValidation()])}
            >
              + Tambah validasi hari
            </button>
          )}
        </div>
      ) : field.type === "boolean" ? (
        <label className="ext-boolean-field">
          <input
            id={id}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onChange(field.name, event.target.checked)}
          />
          <span>
            {field.label}
            {field.required && <span className="ext-req"> *</span>}
          </span>
        </label>
      ) : field.type === "textarea" ? (
        <textarea
          id={id}
          value={value}
          onChange={(e) => onChange(field.name, e.target.value)}
          placeholder={field.placeholder || ""}
          rows={4}
        />
      ) : field.type === "select" ? (
        <div className="ext-select-wrap">
          <select
            id={id}
            value={value || ""}
            onChange={(e) => onChange(field.name, e.target.value)}
          >
            <option value="">Pilih...</option>
            {options.map((opt) => {
              const v = typeof opt === "string" ? opt : opt.value;
              const l = typeof opt === "string" ? opt : opt.label;
              return <option key={v} value={v}>{l}</option>;
            })}
          </select>
          <ChevronRight size={14} className="ext-select-chevron" />
        </div>
      ) : field.type === "file" ? (
        <>
          <input
            id={id}
            type="file"
            accept={field.accept}
            onChange={(event) => onFile(field.name, event)}
          />
          <small className="ext-file-hint">
            {value?.name || "Format JPG, PNG, atau WebP · maksimal 700 KB"}
          </small>
        </>
      ) : (
        <input
          id={id}
          type={field.type}
          value={value ?? ""}
          onChange={(e) => onChange(field.name, e.target.value)}
          placeholder={field.placeholder || ""}
          min={field.type === "number" ? (field.min ?? 0) : undefined}
        />
      )}

      {field.description && field.type !== "section" && (
        <small className="ext-field-hint">{field.description}</small>
      )}
      {error && (
        <div className="ext-field-error">
          <AlertTriangle size={11} /> {error}
        </div>
      )}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────

export default function ExternalForm() {
  const [activeForm, setActiveForm] = useState(() => {
    const key = window.location.hash.slice("#/form/".length);
    return FORMS[key] ? key : null;
  });
  const [values, setValues] = useState(() => (
    activeForm ? initialValues(activeForm) : {}
  ));
  const [submitted, setSubmitted] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [inspectionAreas, setInspectionAreas] = useState(INSPECTION_AREAS);
  const [inspectionAreasError, setInspectionAreasError] = useState("");
  const [hseOptions, setHseOptions] = useState({
    departments: FALLBACK_HSE_DEPARTMENTS,
    locations: FALLBACK_HSE_LOCATIONS,
  });
  const [hseOptionsError, setHseOptionsError] = useState("");
  const [aparOptions, setAparOptions] = useState({ equipment: [], schedules: [] });
  const [aparOptionsError, setAparOptionsError] = useState("");
  const [aparOptionsLoading, setAparOptionsLoading] = useState(false);

  async function loadInspectionAreas() {
    setInspectionAreasError("");
    try {
      const result = await api("external.safety.inspection.options", {}, PUBLIC_TOKEN);
      if (!Array.isArray(result?.areas)) {
        throw new Error("Daftar area kerja dari backend tidak valid.");
      }
      setInspectionAreas([...new Set([
        ...INSPECTION_AREAS,
        ...result.areas.map((area) => String(area || "").trim()).filter(Boolean),
      ])].sort((left, right) => left.localeCompare(right, "id")));
    } catch (error) {
      setInspectionAreasError(`Gagal memuat area terbaru dari buku besar. Area referensi tetap ditampilkan. ${error.message}`);
    }
  }

  async function loadHseOptions() {
    setHseOptionsError("");
    try {
      const result = await api("external.hse.report.options", {}, PUBLIC_TOKEN);
      if (!Array.isArray(result?.departments) || !Array.isArray(result?.locations)) {
        throw new Error("Daftar department/lokasi dari Master Data tidak valid.");
      }
      setHseOptions({
        departments: [...new Set(result.departments.map((item) => String(item || "").trim()).filter(Boolean))],
        locations: [...new Set(result.locations.map((item) => String(item || "").trim()).filter(Boolean))],
      });
    } catch (error) {
      setHseOptions({
        departments: FALLBACK_HSE_DEPARTMENTS,
        locations: FALLBACK_HSE_LOCATIONS,
      });
      setHseOptionsError(`Pilihan Master Data tidak dapat dimuat; pilihan referensi ditampilkan. ${error.message}`);
    }
  }

  async function loadAparOptions() {
    setAparOptionsLoading(true);
    setAparOptionsError("");
    try {
      const result = await api("external.apar.options", {}, PUBLIC_TOKEN);
      if (!Array.isArray(result?.equipment) || !Array.isArray(result?.schedules)) {
        throw new Error("Daftar APAR dari backend tidak valid.");
      }
      setAparOptions({ equipment: result.equipment, schedules: result.schedules });
    } catch (error) {
      setAparOptions({ equipment: [], schedules: [] });
      setAparOptionsError(`Daftar APAR gagal dimuat. Form belum dapat dikirim. ${error.message}`);
    } finally {
      setAparOptionsLoading(false);
    }
  }

  useEffect(() => {
    if (activeForm === "inspection") loadInspectionAreas();
    if (activeForm === "hse") loadHseOptions();
    if (activeForm === "apar") loadAparOptions();
  }, [activeForm]);

  useEffect(() => {
    function syncFormFromHash() {
      const key = window.location.hash.slice("#/form/".length);
      const nextForm = FORMS[key] ? key : null;
      setActiveForm(nextForm);
      setSubmitted(false);
      setValues(nextForm ? initialValues(nextForm) : {});
      setErrors({});
      setSubmitError("");
    }

    window.addEventListener("hashchange", syncFormFromHash);
    return () => window.removeEventListener("hashchange", syncFormFromHash);
  }, []);

  function openForm(key) {
    setActiveForm(key);
    window.history.replaceState(null, "", `#/form/${key}`);
    setSubmitted(false);
    setValues(initialValues(key));
    setErrors({});
    setSubmitError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function backToMenu() {
    setActiveForm(null);
    window.history.replaceState(null, "", "#/form");
    setSubmitted(false);
    setValues({});
    setErrors({});
    setSubmitError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateField(name, value) {
    if (activeForm === "apar" && name === "equipmentId") {
      const firstPendingSchedule = aparOptions.schedules.find((schedule) => (
        String(schedule.equipment_id) === value && !schedule.actual_date
      ));
      setValues((current) => ({
        ...setNestedValue(current, name, value),
        scheduleId: firstPendingSchedule?.schedule_id || "ADHOC",
      }));
      setErrors((current) => {
        const next = { ...current };
        delete next.equipmentId;
        delete next.scheduleId;
        return next;
      });
      return;
    }
    setValues((current) => setNestedValue(current, name, value));
    setErrors((c) => { const n = { ...c }; delete n[name]; return n; });
  }

  function readPhoto(name, event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 700 * 1024) {
      setSubmitError("Ukuran setiap foto maksimal 700 KB.");
      updateField(name, null);
      event.target.value = "";
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setSubmitError("Format foto harus JPG, PNG, atau WebP.");
      updateField(name, null);
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const separator = dataUrl.indexOf(",");
      if (separator < 0) {
        setSubmitError("File foto tidak dapat dibaca.");
        return;
      }
      updateField(name, {
        name: file.name,
        mimeType: file.type,
        data: dataUrl.slice(separator + 1),
      });
      setSubmitError("");
    };
    reader.onerror = () => setSubmitError("Gagal membaca file foto.");
    reader.readAsDataURL(file);
  }

  function toggleCheckbox(name, key) {
    setValues((c) => {
      const list = getNestedValue(c, name) || [];
      return setNestedValue(
        c,
        name,
        list.includes(key) ? list.filter((x) => x !== key) : [...list, key],
      );
    });
    setErrors((c) => { const n = { ...c }; delete n[name]; return n; });
  }

  function validate() {
    const nextErrors = {};
    FORMS[activeForm].fields.forEach((field) => {
      if (field.type === "section" || !field.required) return;
      const val = getNestedValue(values, field.name);
      const empty = field.type === "checkboxes"
        ? !Array.isArray(val) || val.length === 0
        : field.type === "workers"
          ? !Array.isArray(val) || !val.some((worker) => String(worker.name || "").trim())
          : field.type === "file"
            ? !val?.data
            : field.type === "boolean"
              ? val !== true
              : String(val || "").trim() === "";
      if (empty) nextErrors[field.name] = "Field ini wajib diisi";
    });

    if (activeForm === "jsa") {
      const sika = values.sika || {};
      if (!(sika.workTypes || []).length && !String(sika.otherWorkType || "").trim()) {
        nextErrors["sika.workTypes"] = "Pilih jenis pekerjaan atau isi jenis pekerjaan lain-lain";
      }
      if (!(sika.hazards || []).length && !String(sika.otherHazard || "").trim()) {
        nextErrors["sika.hazards"] = "Pilih atau jelaskan minimal satu potensi bahaya";
      }
      if (sika.jobStart && sika.jobEnd && sika.jobEnd < sika.jobStart) {
        nextErrors["sika.jobEnd"] = "Tanggal/jam selesai tidak boleh sebelum tanggal/jam mulai";
      }
    }

    if (activeForm === "apar" && !aparOptions.equipment.length) {
      nextErrors.equipmentId = "Belum ada daftar APAR aktif yang dapat dipilih";
    }
    return nextErrors;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      setTimeout(() => {
        document.querySelector(".ext-field--error")
          ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 50);
      return;
    }
    setSubmitting(true);
    setSubmitError("");
    try {
      const payload = { ...values };
      if (activeForm === "jsa") {
        const sika = values.sika || {};
        const workerDetails = (sika.workerDetails || []).filter((worker) => String(worker.name || "").trim());
        const approvals = sika.approvals || {};
        const workTypes = [...new Set((sika.workTypes || [])
          .map((type) => LEGACY_JSA_WORK_TYPES[type])
          .filter(Boolean))];
        if (!workTypes.length && sika.otherWorkType) workTypes.push("Lain-lain");
        payload.jsa = {
          jobName: values.jobName,
          certification: "",
          workTypes,
          otherWorkType: sika.otherWorkType || "",
          company: values.company,
          workers: workerDetails.map((worker) => worker.name),
          jobDate: String(sika.jobStart || "").slice(0, 10),
          location: values.location,
          steps: [],
          signoffs: {
            personInCharge: approvals.vendor?.name || "",
            supervisor: approvals.hse?.name || "",
            processOwner: approvals.processOwner?.name || "",
            positions: {
              personInCharge: approvals.vendor?.position || "",
              supervisor: approvals.hse?.position || "",
              processOwner: approvals.processOwner?.position || "",
            },
          },
          sika: {
            ...sika,
            workerDetails,
            dailyValidations: (sika.dailyValidations || []).filter((entry) => (
              Object.values(entry).some((value) => String(value || "").trim())
            )),
          },
        };
        delete payload.jobName;
        delete payload.company;
        delete payload.location;
      }
      await api(FORMS[activeForm].action, payload, PUBLIC_TOKEN);
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setSubmitError(err.message || "Gagal mengirim. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const cfg = activeForm ? FORMS[activeForm] : null;
  const card = activeForm ? CARDS.find((c) => c.key === activeForm) : null;
  const CardIcon = card?.icon;
  const fields = cfg?.fields || [];
  const aparScheduleOptions = values.equipmentId
    ? [
      ...aparOptions.schedules
        .filter((schedule) => (
          String(schedule.equipment_id) === String(values.equipmentId) && !schedule.actual_date
        ))
        .map((schedule) => ({
          value: schedule.schedule_id,
          label: `Jadwal ${schedule.schedule_year} · ${schedule.planned_date}`,
        })),
      { value: "ADHOC", label: "Pemeriksaan di luar jadwal" },
    ]
    : [];
  const displayFields = fields.map((field) => {
    if (activeForm === "inspection" && field.name === "area") {
      return { ...field, options: inspectionAreas };
    }
    if (activeForm === "hse" && field.optionsKey) {
      return { ...field, options: hseOptions[field.optionsKey] || [] };
    }
    if (activeForm === "apar" && field.optionsKey === "aparEquipment") {
      return {
        ...field,
        options: aparOptions.equipment.map((item) => ({
          value: item.equipment_id,
          label: `${item.equipment_no} · ${item.actual_location || "Lokasi belum diisi"} · ${item.equipment_name || "APAR"}`,
        })),
      };
    }
    if (activeForm === "apar" && field.optionsKey === "aparSchedule") {
      return { ...field, options: aparScheduleOptions };
    }
    return field;
  });
  const filledCount = fields.filter((field) => {
    if (field.type === "section") return false;
    const value = getNestedValue(values, field.name);
    if (field.type === "checkboxes") return (value || []).length > 0;
    if (field.type === "file") return Boolean(value?.data);
    if (field.type === "workers") return (value || []).some((worker) => String(worker.name || "").trim());
    if (field.type === "validations") return (value || []).length > 0;
    if (field.type === "boolean") return Boolean(value);
    return String(value || "").trim() !== "";
  }).length;
  const progressTotal = fields.filter((field) => field.type !== "section").length;

  /* ── SUCCESS SCREEN ── */
  if (submitted) {
    if (activeForm === "hse") {
      return (
        <div className="ext-page ext-report-success">
          <div className="ext-success-page ext-success-page--report no-print">
            <div className="ext-success-ring">
              <div className="ext-success-circle">
                <Check size={38} color="#fff" strokeWidth={2.5} />
              </div>
            </div>
            <div>
              <h2>Laporan Berhasil Dikirim</h2>
              <p>Laporan sudah tercatat. Dokumen di bawah dapat langsung dicetak atau disimpan sebagai PDF.</p>
            </div>
            <div className="ext-success-actions">
              <button type="button" className="ext-success-btn" onClick={() => window.print()}>
                <Printer size={17} /> Cetak / Simpan PDF
              </button>
              <button
                type="button"
                className="ext-success-btn ext-success-btn--secondary"
                onClick={backToMenu}
              >
                Kembali ke Menu
              </button>
            </div>
          </div>
          <IncidentReportDocument report={values} />
        </div>
      );
    }

    return (
      <div className="ext-page">
        <div className="ext-success-page">
          <div className="ext-success-ring">
            <div className="ext-success-circle">
              <Check size={48} color="#fff" strokeWidth={2.5} />
            </div>
          </div>
          <h2>Berhasil Dikirim!</h2>
          <p>Terima kasih. Laporan Anda sudah tercatat dan akan ditindaklanjuti oleh tim HSE SPINDO.</p>
          <div className="ext-success-meta">
            <span>{cfg.title}</span>
            <span>{today().split("-").reverse().join("/")}</span>
          </div>
          <button type="button" className="ext-success-btn" onClick={backToMenu}>
            Kembali ke Menu
          </button>
        </div>
      </div>
    );
  }

  /* ── FORM SCREEN ── */
  if (activeForm) {
    return (
      <div className="ext-page ext-page--form">
        {/* sticky top bar */}
        <div className="ext-topbar" style={{ background: cfg.gradient }}>
          <button type="button" className="ext-back" onClick={backToMenu} aria-label="Kembali">
            <ArrowLeft size={18} />
          </button>
          <div className="ext-topbar-title">
            <span>{cfg.title}</span>
            <small>{cfg.subtitle}</small>
          </div>
          <div className="ext-topbar-icon">
            {CardIcon && <CardIcon size={20} color="rgba(255,255,255,.8)" />}
          </div>
        </div>

        {/* progress */}
        <div className="ext-form-progress">
            <ProgressDots total={progressTotal} current={filledCount - 1} />
            <span className="ext-form-progress-label">{filledCount} / {progressTotal} diisi</span>
        </div>

        <form className="ext-form-body" onSubmit={handleSubmit} noValidate>
          <div className="ext-fields">
            {displayFields.map((field) => (
              <FieldInput
                  key={field.name || field.label}
                field={field}
                  value={getNestedValue(values, field.name) ?? ""}
                error={errors[field.name]}
                onChange={updateField}
                onCheckbox={toggleCheckbox}
                onFile={readPhoto}
                formKey={activeForm}
              />
            ))}
          </div>

          {activeForm === "inspection" && inspectionAreasError && (
            <div className="ext-options-warning" role="status">
              <AlertTriangle size={14} /> {inspectionAreasError}
            </div>
          )}
          {activeForm === "hse" && hseOptionsError && (
            <div className="ext-options-warning" role="status">
              <AlertTriangle size={14} /> {hseOptionsError}
            </div>
          )}
          {activeForm === "apar" && aparOptionsLoading && (
            <div className="ext-options-warning" role="status">
              <Loader2 size={14} className="ext-spin" /> Memuat daftar APAR dan jadwal pemeriksaan...
            </div>
          )}
          {activeForm === "apar" && aparOptionsError && (
            <div className="ext-options-warning" role="alert">
              <AlertTriangle size={14} /> {aparOptionsError}
            </div>
          )}
          {activeForm === "apar" && !aparOptionsLoading && !aparOptionsError && !aparOptions.equipment.length && (
            <div className="ext-options-warning" role="status">
              <AlertTriangle size={14} /> Belum ada APAR aktif yang tersedia untuk diperiksa.
            </div>
          )}

          {submitError && (
            <div className="ext-submit-error">
              <AlertTriangle size={14} /> {submitError}
            </div>
          )}

          <button
            type="submit"
            className="ext-submit-btn"
            style={{ background: cfg.gradient }}
            disabled={submitting || (activeForm === "apar" && (
              aparOptionsLoading || Boolean(aparOptionsError) || !aparOptions.equipment.length
            ))}
          >
            {submitting
              ? <><Loader2 size={18} className="ext-spin" /> Mengirim...</>
              : <><Check size={18} /> Kirim Laporan</>}
          </button>
        </form>
      </div>
    );
  }

  /* ── LANDING SCREEN ── */
  return (
    <div className="ext-page ext-page--landing">
      {/* header */}
      <div className="ext-hero">
        <div className="ext-hero-bg" aria-hidden="true">
          <div className="ext-hero-orb ext-hero-orb1" />
          <div className="ext-hero-orb ext-hero-orb2" />
          <div className="ext-hero-orb ext-hero-orb3" />
        </div>
        <div className="ext-hero-content">
          <img src="/images/SPINDO_nobg.png" alt="SPINDO" className="ext-hero-logo" />
          <div>
            <h1 className="ext-hero-title">HSE SPINDO 5</h1>
            <p className="ext-hero-sub">Formulir Pelaporan Keselamatan Kerja</p>
          </div>
        </div>
        <p className="ext-hero-hint">Pilih formulir di bawah untuk mulai melapor</p>
      </div>

      {/* cards */}
      <div className="ext-landing-body">
        <div className="ext-cards">
          {CARDS.map((c) => {
            const Icon = c.icon;
            return (
              <button
                key={c.key}
                type="button"
                className="ext-card"
                onClick={() => openForm(c.key)}
                style={{ "--card-glow": c.glow }}
              >
                <div className="ext-card-top" style={{ background: c.gradient }}>
                  <span className="ext-card-badge">{c.badge}</span>
                  <div className="ext-card-icon-wrap">
                    <Icon size={44} color="#fff" strokeWidth={1.5} />
                  </div>
                  <div className="ext-card-shine" aria-hidden="true" />
                </div>
                <div className="ext-card-bottom">
                  <h3>{c.title}</h3>
                  <p>{c.description}</p>
                  <span className="ext-card-stats">{c.stats}</span>
                </div>
                <div className="ext-card-arrow">
                  <ChevronRight size={16} />
                </div>
              </button>
            );
          })}
        </div>

        <p className="ext-footer-note">
          PT Steel Pipe Industry of Indonesia Tbk. · HSE Dept. Plant Karawang
        </p>
        <p className="ext-footer-credit">
          Developed by <b>Ferdian Akbar Zuhudito</b> &amp; <b>Astyo Eso Mohosaso</b>
        </p>
      </div>
    </div>
  );
}
