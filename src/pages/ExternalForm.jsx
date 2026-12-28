import { useState } from "react";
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
} from "lucide-react";
import { api } from "../api";

const PUBLIC_TOKEN = import.meta.env.VITE_PUBLIC_SUBMIT_TOKEN || "";

const HAZARD_TYPES = [
  "Terpeleset", "Terjepit", "Tertimpa", "Terperosok",
  "Kebakaran & Konsleting", "Pekerjaan Panas",
  "Tersengat Listrik", "Jatuh dari Ketinggian", "Lainnya",
];

const HSE_REPORT_TYPES = [
  { key: "nearMiss",            label: "NEAR MISS",        emoji: "⚠️" },
  { key: "incident",            label: "INCIDENT",         emoji: "🚨" },
  { key: "occupationalAccident",label: "ACCIDENT",         emoji: "🏥" },
  { key: "unsafeCondition",     label: "UNSAFE CONDITION", emoji: "🔴" },
  { key: "unsafeAction",        label: "UNSAFE ACTION",    emoji: "🚫" },
];

const CARDS = [
  {
    key: "hse",
    icon: FileText,
    gradient: "linear-gradient(145deg, #c0392b 0%, #e74c3c 100%)",
    glow: "rgba(192,57,43,.45)",
    badge: "LAPORAN",
    title: "HSE Report",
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
    title: "Form JSA",
    description: "Job Safety Analysis sebelum memulai pekerjaan",
    stats: "Bahaya · Kendali · APD",
  },
];

const FORMS = {
  hse: {
    title: "HSE Report",
    subtitle: "Pelaporan kejadian keselamatan kerja",
    action: "external.hse.report",
    color: "#c0392b",
    gradient: "linear-gradient(145deg, #c0392b 0%, #e74c3c 100%)",
    fields: [
      { name: "reporter",        label: "Nama pelapor",                        type: "text",       required: true },
      { name: "date",            label: "Tanggal kejadian",                     type: "date",       required: true, default: "today" },
      { name: "reportTypes",     label: "Jenis laporan",                        type: "checkboxes", required: true, options: HSE_REPORT_TYPES },
      { name: "location",        label: "Lokasi kejadian",                      type: "select",     required: true, options: [
        "Area Pabrik","Diluar Pabrik",
        ...Array.from({ length: 10 }, (_, i) => `Gudang ${i + 1}`),
        "Office Depan","Office Belakang",
      ]},
      { name: "department",      label: "Department / Bagian",                  type: "select",     required: true, options: [
        "Warehouse","Warehouse (Short Tube)","Tubing","GA","Maintenance","Finishing",
        "Quality","HRGA & HSE","Engineering","PPIC & Delivery","QA & QC",
        "Sales","Purchasing","FICO","IT","Security","Ekspedisi","Vendor",
      ]},
      { name: "shift",           label: "Shift",                                type: "text",       required: true, placeholder: "Contoh: Pagi / 06:00–14:00" },
      { name: "description",     label: "Deskripsi kejadian / kronologi",       type: "textarea",   required: true },
      { name: "victimName",      label: "Korban / obyek terdampak",             type: "text",       required: true },
      { name: "immediateAction", label: "Tindakan sementara yang sudah diambil",type: "textarea",   required: true },
    ],
  },
  inspection: {
    title: "Safety Control",
    subtitle: "Pencatatan temuan inspeksi keselamatan",
    action: "external.safety.inspection",
    color: "#e67e22",
    gradient: "linear-gradient(145deg, #d35400 0%, #e67e22 100%)",
    fields: [
      { name: "inspector",        label: "Nama inspektor",              type: "text",     required: true },
      { name: "date",             label: "Tanggal inspeksi",            type: "date",     required: true, default: "today" },
      { name: "department",       label: "Unit / Department",           type: "select",   required: true, options: [
        "Warehouse","Warehouse (Short Tube)","Tubing","GA","Maintenance","Finishing",
        "Quality","HRGA & HSE","Engineering","PPIC & Delivery","QA & QC",
        "Sales","Purchasing","FICO","IT","Security","Ekspedisi","Vendor",
      ]},
      { name: "area",             label: "Area kerja",                  type: "text",     required: true },
      { name: "finding",          label: "Deskripsi temuan / masalah",  type: "textarea", required: true },
      { name: "hazardType",       label: "Jenis potensi bahaya",        type: "select",   required: true, options: HAZARD_TYPES },
      { name: "correctiveAction", label: "Syarat perbaikan",            type: "text",     required: true },
      { name: "pic",              label: "PIC / Orang bertanggung jawab",type: "text",     required: true },
      { name: "dueDate",          label: "Target selesai",              type: "date",     required: true },
    ],
  },
  apar: {
    title: "Formulir APAR",
    subtitle: "Laporan kondisi alat pemadam api ringan",
    action: "external.apar.report",
    color: "#27ae60",
    gradient: "linear-gradient(145deg, #1e8449 0%, #27ae60 100%)",
    fields: [
      { name: "reporter",    label: "Nama pelapor",             type: "text",   required: true },
      { name: "date",        label: "Tanggal laporan",          type: "date",   required: true, default: "today" },
      { name: "equipmentNo", label: "Nomor APAR",               type: "text",   required: true, placeholder: "Contoh: OE-LT1-03" },
      { name: "location",    label: "Lokasi APAR",              type: "text",   required: true },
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
    title: "Form JSA",
    subtitle: "Job Safety Analysis sebelum memulai pekerjaan",
    action: "external.jsa",
    color: "#2980b9",
    gradient: "linear-gradient(145deg, #1a5276 0%, #2980b9 100%)",
    fields: [
      { name: "submitter",     label: "Nama pengisi",                      type: "text",     required: true },
      { name: "date",          label: "Tanggal",                           type: "date",     required: true, default: "today" },
      { name: "jobDescription",label: "Nama pekerjaan / job description",  type: "text",     required: true },
      { name: "location",      label: "Lokasi pekerjaan",                  type: "text",     required: true },
      { name: "company",       label: "Nama perusahaan / vendor",          type: "text",     required: true },
      { name: "hazards",       label: "Potensi bahaya utama",              type: "textarea", required: true },
      { name: "controls",      label: "Tindakan pengendalian",             type: "textarea", required: true },
      { name: "ppe",           label: "APD / Peralatan K3 yang digunakan", type: "text",     required: true },
      { name: "workerCount",   label: "Jumlah pekerja",                    type: "number",   required: true, min: 1 },
      { name: "supervisor",    label: "Nama pengawas / supervisor",        type: "text",     required: true },
    ],
  },
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function initialValues(formKey) {
  const values = {};
  FORMS[formKey].fields.forEach((field) => {
    values[field.name] = field.type === "checkboxes" ? []
      : field.default === "today" ? today()
      : "";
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

function FieldInput({ field, value, error, onChange, onCheckbox, formKey }) {
  const id = `ext-${formKey}-${field.name}`;

  return (
    <div className={`ext-field${error ? " ext-field--error" : ""}`}>
      <label htmlFor={id}>
        {field.label}
        {field.required && <span className="ext-req"> *</span>}
      </label>

      {field.type === "checkboxes" ? (
        <div className="ext-checkboxes">
          {field.options.map((opt) => {
            const checked = (value || []).includes(opt.key);
            return (
              <button
                type="button"
                key={opt.key}
                className={`ext-checkbox${checked ? " checked" : ""}`}
                onClick={() => onCheckbox(field.name, opt.key)}
                aria-pressed={checked}
              >
                <span className="ext-checkbox-emoji">{opt.emoji}</span>
                <span className="ext-checkbox-label">{opt.label}</span>
                <span className="ext-checkbox-tick"><Check size={13} /></span>
              </button>
            );
          })}
        </div>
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
            value={value}
            onChange={(e) => onChange(field.name, e.target.value)}
          >
            <option value="">Pilih...</option>
            {field.options.map((opt) => {
              const v = typeof opt === "string" ? opt : opt.value;
              const l = typeof opt === "string" ? opt : opt.label;
              return <option key={v} value={v}>{l}</option>;
            })}
          </select>
          <ChevronRight size={14} className="ext-select-chevron" />
        </div>
      ) : (
        <input
          id={id}
          type={field.type}
          value={value}
          onChange={(e) => onChange(field.name, e.target.value)}
          placeholder={field.placeholder || ""}
          min={field.type === "number" ? (field.min ?? 0) : undefined}
        />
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
  const [activeForm, setActiveForm] = useState(null);
  const [submitted, setSubmitted] = useState(false);
  const [values, setValues] = useState({});
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  function openForm(key) {
    setActiveForm(key);
    setSubmitted(false);
    setValues(initialValues(key));
    setErrors({});
    setSubmitError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function backToMenu() {
    setActiveForm(null);
    setSubmitted(false);
    setValues({});
    setErrors({});
    setSubmitError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updateField(name, value) {
    setValues((c) => ({ ...c, [name]: value }));
    setErrors((c) => { const n = { ...c }; delete n[name]; return n; });
  }

  function toggleCheckbox(name, key) {
    setValues((c) => {
      const list = c[name] || [];
      return { ...c, [name]: list.includes(key) ? list.filter((x) => x !== key) : [...list, key] };
    });
    setErrors((c) => { const n = { ...c }; delete n[name]; return n; });
  }

  function validate() {
    const nextErrors = {};
    FORMS[activeForm].fields.forEach((field) => {
      const val = values[field.name];
      const empty = field.type === "checkboxes"
        ? !Array.isArray(val) || val.length === 0
        : String(val || "").trim() === "";
      if (empty) nextErrors[field.name] = "Field ini wajib diisi";
    });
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
      if (payload.workerCount !== undefined && payload.workerCount !== "")
        payload.workerCount = Number(payload.workerCount) || 0;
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
  const filledCount = fields.filter((f) => {
    const v = values[f.name];
    return f.type === "checkboxes" ? (v || []).length > 0 : String(v || "").trim() !== "";
  }).length;

  /* ── SUCCESS SCREEN ── */
  if (submitted) {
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
          <ProgressDots total={fields.length} current={filledCount - 1} />
          <span className="ext-form-progress-label">{filledCount} / {fields.length} diisi</span>
        </div>

        <form className="ext-form-body" onSubmit={handleSubmit} noValidate>
          <div className="ext-fields">
            {fields.map((field) => (
              <FieldInput
                key={field.name}
                field={field}
                value={values[field.name] ?? ""}
                error={errors[field.name]}
                onChange={updateField}
                onCheckbox={toggleCheckbox}
                formKey={activeForm}
              />
            ))}
          </div>

          {submitError && (
            <div className="ext-submit-error">
              <AlertTriangle size={14} /> {submitError}
            </div>
          )}

          <button
            type="submit"
            className="ext-submit-btn"
            style={{ background: cfg.gradient }}
            disabled={submitting}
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
