import { useState } from "react";
import {
  FileText,
  ShieldCheck,
  Flame,
  ClipboardList,
  ArrowLeft,
  Check,
  Loader2,
} from "lucide-react";

import { api } from "../api";

const PUBLIC_TOKEN = import.meta.env.VITE_PUBLIC_SUBMIT_TOKEN || "";

const HAZARD_TYPES = [
  "Terpeleset",
  "Terjepit",
  "Tertimpa",
  "Terperosok",
  "Kebakaran & Konsleting",
  "Pekerjaan Panas",
  "Tersengat Listrik",
  "Jatuh dari Ketinggian",
  "Lainnya",
];

const HSE_REPORT_TYPES = [
  { key: "nearMiss", label: "NEAR MISS" },
  { key: "incident", label: "INCIDENT" },
  { key: "occupationalAccident", label: "ACCIDENT" },
  { key: "unsafeCondition", label: "UNSAFE CONDITION" },
  { key: "unsafeAction", label: "UNSAFE ACTION" },
];

const CARDS = [
  {
    key: "hse",
    icon: FileText,
    color: "#c0392b",
    title: "HSE Report",
    description: "Laporkan insiden, near miss, atau kondisi tidak aman",
  },
  {
    key: "inspection",
    icon: ShieldCheck,
    color: "#e67e22",
    title: "Safety Control / Inspeksi",
    description: "Catat temuan inspeksi keselamatan",
  },
  {
    key: "apar",
    icon: Flame,
    color: "#27ae60",
    title: "Formulir APAR",
    description: "Laporkan kondisi atau masalah APAR",
  },
  {
    key: "jsa",
    icon: ClipboardList,
    color: "#2980b9",
    title: "Form JSA",
    description: "Isi Job Safety Analysis sebelum bekerja",
  },
];

const FORMS = {
  hse: {
    title: "HSE Report",
    subtitle: "Pelaporan kejadian keselamatan kerja",
    action: "external.hse.report",
    fields: [
      { name: "reporter", label: "Nama pelapor", type: "text", required: true },
      { name: "date", label: "Tanggal kejadian", type: "date", required: true, default: "today" },
      { name: "reportTypes", label: "Jenis laporan", type: "checkboxes", required: true, options: HSE_REPORT_TYPES },
      { name: "location", label: "Lokasi kejadian", type: "text", required: true },
      { name: "department", label: "Department / Bagian", type: "text", required: true },
      { name: "shift", label: "Shift", type: "text", placeholder: "Pagi / 06:00–14:00" },
      { name: "description", label: "Deskripsi kejadian / kronologi", type: "textarea", required: true },
      { name: "victimName", label: "Korban / obyek terdampak", type: "text" },
      { name: "immediateAction", label: "Tindakan sementara yang sudah dilakukan", type: "textarea" },
    ],
  },
  inspection: {
    title: "Safety Control / Inspeksi",
    subtitle: "Pencatatan temuan inspeksi keselamatan",
    action: "external.safety.inspection",
    fields: [
      { name: "inspector", label: "Nama inspektor", type: "text", required: true },
      { name: "date", label: "Tanggal inspeksi", type: "date", required: true, default: "today" },
      { name: "department", label: "Unit / Department", type: "text", required: true },
      { name: "area", label: "Area kerja", type: "text", required: true },
      { name: "finding", label: "Deskripsi temuan / masalah", type: "textarea", required: true },
      { name: "hazardType", label: "Jenis potensi bahaya", type: "select", options: HAZARD_TYPES },
      { name: "correctiveAction", label: "Syarat perbaikan", type: "text" },
      { name: "pic", label: "Orang yang bertanggung jawab / PIC", type: "text" },
      { name: "dueDate", label: "Due date / target selesai", type: "date" },
    ],
  },
  apar: {
    title: "Formulir APAR",
    subtitle: "Laporan kondisi alat pemadam api ringan",
    action: "external.apar.report",
    fields: [
      { name: "reporter", label: "Nama pelapor", type: "text", required: true },
      { name: "date", label: "Tanggal laporan", type: "date", required: true, default: "today" },
      { name: "equipmentNo", label: "Nomor APAR", type: "text", required: true, placeholder: "OE-LT1-03" },
      { name: "location", label: "Lokasi APAR", type: "text", required: true },
      {
        name: "condition",
        label: "Kondisi APAR",
        type: "select",
        required: true,
        options: [
          { value: "Baik / Good", label: "Baik / Good" },
          { value: "Rusak / Damaged", label: "Rusak / Damaged" },
          { value: "Expire", label: "Kedaluwarsa / Expire" },
        ],
      },
      { name: "notes", label: "Catatan / keterangan kondisi", type: "textarea", required: true },
      { name: "actionTaken", label: "Tindakan yang sudah diambil", type: "textarea" },
    ],
  },
  jsa: {
    title: "Form JSA",
    subtitle: "Job Safety Analysis sebelum memulai pekerjaan",
    action: "external.jsa",
    fields: [
      { name: "submitter", label: "Nama pengisi", type: "text", required: true },
      { name: "date", label: "Tanggal", type: "date", required: true, default: "today" },
      { name: "jobDescription", label: "Nama pekerjaan / job description", type: "text", required: true },
      { name: "location", label: "Lokasi pekerjaan", type: "text", required: true },
      { name: "company", label: "Nama perusahaan / vendor", type: "text" },
      { name: "hazards", label: "Potensi bahaya utama", type: "textarea", required: true },
      { name: "controls", label: "Tindakan pengendalian", type: "textarea", required: true },
      { name: "ppe", label: "Peralatan K3 yang digunakan / APD", type: "text" },
      { name: "workerCount", label: "Jumlah pekerja", type: "number", min: 1 },
      { name: "supervisor", label: "Nama pengawas / supervisor", type: "text" },
    ],
  },
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function initialValues(formKey) {
  const form = FORMS[formKey];
  const values = {};
  form.fields.forEach((field) => {
    if (field.type === "checkboxes") {
      values[field.name] = [];
    } else if (field.default === "today") {
      values[field.name] = today();
    } else if (field.type === "number") {
      values[field.name] = "";
    } else {
      values[field.name] = "";
    }
  });
  return values;
}

export default function ExternalForm() {
  const [activeForm, setActiveForm] = useState(null); // null | "hse" | "inspection" | "apar" | "jsa"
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
    window.scrollTo(0, 0);
  }

  function backToMenu() {
    setActiveForm(null);
    setSubmitted(false);
    setValues({});
    setErrors({});
    setSubmitError("");
    window.scrollTo(0, 0);
  }

  function updateField(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function toggleCheckbox(name, key) {
    setValues((current) => {
      const list = current[name] || [];
      const next = list.includes(key)
        ? list.filter((item) => item !== key)
        : [...list, key];
      return { ...current, [name]: next };
    });
    setErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
  }

  function validate(form) {
    const nextErrors = {};
    form.fields.forEach((field) => {
      if (!field.required) return;
      const value = values[field.name];
      const empty =
        field.type === "checkboxes"
          ? !Array.isArray(value) || value.length === 0
          : String(value || "").trim() === "";
      if (empty) {
        nextErrors[field.name] = "Field ini wajib diisi";
      }
    });
    return nextErrors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!activeForm) return;

    const form = FORMS[activeForm];
    const nextErrors = validate(form);
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      const first = document.querySelector(".ext-field-error");
      if (first) first.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setSubmitting(true);
    setSubmitError("");
    try {
      const payload = { ...values };
      if (payload.workerCount !== undefined && payload.workerCount !== "") {
        payload.workerCount = Number(payload.workerCount) || 0;
      }
      await api(form.action, payload, PUBLIC_TOKEN);
      setSubmitted(true);
      window.scrollTo(0, 0);
    } catch (error) {
      setSubmitError(error.message || "Gagal mengirim laporan. Coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  const activeCard = activeForm ? CARDS.find((card) => card.key === activeForm) : null;
  const activeConfig = activeForm ? FORMS[activeForm] : null;
  const ActiveIcon = activeCard ? activeCard.icon : null;

  return (
    <div className="ext-page">
      <header className="ext-header">
        <img src="/images/SPINDO_nobg.png" alt="SPINDO" />
        <div className="ext-header-text">
          <h1>HSE V2 — Formulir Eksternal</h1>
          <p>Pelaporan keselamatan kerja untuk operator, tanpa login</p>
        </div>
      </header>

      <main className="ext-body">
        {submitted ? (
          <div className="ext-success">
            <div className="ext-success-icon">
              <Check size={44} color="#fff" strokeWidth={3} />
            </div>
            <h2>Berhasil dikirim!</h2>
            <p>Terima kasih. Laporan Anda sudah tercatat dan akan ditindaklanjuti oleh tim HSE.</p>
            <button type="button" className="ext-success-back" onClick={backToMenu}>
              Kembali ke Menu
            </button>
          </div>
        ) : !activeForm ? (
          <div>
            <h2 className="ext-landing-title">
              Pilih formulir yang ingin <span>diisi</span>
            </h2>
            <div className="ext-cards">
              {CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.key}
                    type="button"
                    className="ext-card"
                    onClick={() => openForm(card.key)}
                  >
                    <div
                      className="ext-card-icon-area"
                      style={{
                        background: `linear-gradient(140deg, ${card.color} 0%, ${card.color}cc 100%)`,
                      }}
                    >
                      <Icon size={52} color="#fff" strokeWidth={1.8} />
                    </div>
                    <div className="ext-card-body">
                      <h3>{card.title}</h3>
                      <p>{card.description}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="ext-form-wrap">
            <button type="button" className="ext-back-btn" onClick={backToMenu}>
              <ArrowLeft size={14} /> Kembali
            </button>

            <form className="ext-form-card" onSubmit={handleSubmit} noValidate>
              <div className="ext-form-title">
                <div
                  className="ext-form-title-icon"
                  style={{
                    background: `linear-gradient(140deg, ${activeCard.color} 0%, ${activeCard.color}cc 100%)`,
                  }}
                >
                  {ActiveIcon ? <ActiveIcon size={24} color="#fff" /> : null}
                </div>
                <div>
                  <h2>{activeConfig.title}</h2>
                  <p>{activeConfig.subtitle}</p>
                </div>
              </div>

              <div className="ext-fields">
                {activeConfig.fields.map((field) => {
                  const error = errors[field.name];
                  const commonProps = {
                    id: `ext-${activeForm}-${field.name}`,
                    value: values[field.name] ?? "",
                    onChange: (event) => updateField(field.name, event.target.value),
                    placeholder: field.placeholder || "",
                  };

                  if (field.type === "checkboxes") {
                    return (
                      <div className="ext-field" key={field.name}>
                        <label>
                          {field.label}
                          {field.required ? <span className="req">*</span> : null}
                        </label>
                        <div className="ext-checkboxes">
                          {field.options.map((option) => (
                            <label className="ext-checkbox" key={option.key}>
                              <input
                                type="checkbox"
                                checked={(values[field.name] || []).includes(option.key)}
                                onChange={() => toggleCheckbox(field.name, option.key)}
                              />
                              <span>{option.label}</span>
                            </label>
                          ))}
                        </div>
                        {error ? <div className="ext-field-error">{error}</div> : null}
                      </div>
                    );
                  }

                  return (
                    <div className="ext-field" key={field.name}>
                      <label htmlFor={commonProps.id}>
                        {field.label}
                        {field.required ? <span className="req">*</span> : null}
                      </label>
                      {field.type === "textarea" ? (
                        <textarea
                          {...commonProps}
                          rows={4}
                        />
                      ) : field.type === "select" ? (
                        <select {...commonProps}>
                          <option value="">Pilih...</option>
                          {field.options.map((option) => {
                            const value = typeof option === "string" ? option : option.value;
                            const label = typeof option === "string" ? option : option.label;
                            return (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <input
                          {...commonProps}
                          type={field.type}
                          min={field.type === "number" ? field.min || 0 : undefined}
                        />
                      )}
                      {error ? <div className="ext-field-error">{error}</div> : null}
                    </div>
                  );
                })}
              </div>

              <button type="submit" className="ext-submit-btn" disabled={submitting}>
                {submitting ? <Loader2 size={18} className="ext-spin" /> : null}
                {submitting ? "Mengirim..." : "Kirim"}
              </button>

              {submitError ? (
                <div className="ext-submit-error">
                  {submitError}
                </div>
              ) : null}
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
