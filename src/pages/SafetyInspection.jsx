import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Camera,
  ClipboardCheck,
  ExternalLink,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  X,
} from "lucide-react";
import { api } from "../api";
import { SAFETY_INSPECTION_FORM_URL } from "../utils/constants";

const departments = [
  "Warehouse",
  "Warehouse (Short Tube)",
  "Tubing",
  "GA",
  "Maintenance",
  "Finishing",
  "Quality",
  "HRGA & HSE",
  "Engineering",
  "PPIC & Delivery",
  "QA & QC",
  "Sales",
  "Purchasing",
  "FICO",
  "IT",
  "Security",
  "Ekspedisi",
  "Vendor",
];

const inspectors = ["Iman", "Astyo", "Wahyudin"];
const teamLeads = ["Ollyvianti", "Harto Budi", "Desta", "Didik Yanuari", "Indrawan"];
const hazardTypes = [
  "Terpeleset",
  "Terjepit",
  "Tertimpa",
  "Terperosok",
  "Kebakaran & Konsleting",
  "Pekerjaan Panas",
  "Tersengat Listrik",
  "Jatuh dari Ketinggian",
  "Terkena Bahan Kimia",
  "Lainnya",
];
const resolvedMethods = [
  "Memperbaiki, Mengganti",
  "Pembersihan",
  "Penggantian",
  "Pelatihan / Sosialisasi",
  "Pemasangan Rambu",
  "Lainnya",
];

const inspectionStatuses = ["OPEN", "IN PROGRESS", "CLOSED"];
const maxPhotoBytes = 700 * 1024;

function feedbackLabel(finding) {
  if (finding.feedbackNote) return finding.feedbackNote;
  if (finding.status === "CLOSED") return "Telah diperbaiki";
  if (finding.status === "IN PROGRESS") return "Segera diperbaiki";
  return "Open";
}

function statusClassName(finding) {
  const base = String(finding.status || "").toLowerCase().replace(/\s+/g, "-");
  return isOverdue(finding) ? `${base} overdue` : base;
}

function currentDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function currentMonth() {
  return currentDate().slice(0, 7);
}

function isOverdue(finding) {
  return finding.status !== "CLOSED" &&
    finding.dueDate &&
    finding.dueDate < currentDate();
}

function ImageEvidence({ label, photo, exists }) {
  if (!exists) {
    return (
      <figure>
        <div className="inspection-photo-empty"><Camera size={22} /> Foto belum tersedia</div>
        <figcaption>{label}</figcaption>
      </figure>
    );
  }
  if (photo.error) {
    return (
      <figure>
        <div className="inspection-photo-empty" role="alert">{photo.error}</div>
        <figcaption>{label}</figcaption>
      </figure>
    );
  }
  if (photo.loading) {
    return (
      <figure>
        <div className="inspection-photo-empty">Memuat foto...</div>
        <figcaption>{label}</figcaption>
      </figure>
    );
  }

  return (
    <figure>
      {photo.source ? (
        <img src={photo.source} alt={label} />
      ) : (
        <div className="inspection-photo-empty">Foto tidak dapat ditampilkan.</div>
      )}
      <figcaption>{label}</figcaption>
    </figure>
  );
}

function FindingDetail({ finding, onClose, onEdit, token, user }) {
  const [photos, setPhotos] = useState({
    before: { loading: false, source: "", error: "" },
    after: { loading: false, source: "", error: "" },
  });

  useEffect(() => {
    let active = true;
    const initial = {
      before: {
        loading: Boolean(finding.hasPhotoBefore),
        source: "",
        error: "",
      },
      after: {
        loading: Boolean(finding.hasPhotoAfter),
        source: "",
        error: "",
      },
    };
    setPhotos(initial);

    async function loadPhoto(type, exists) {
      if (!exists) return initial[type];
      try {
        const result = await api("safety.inspection.photo", {
          inspection_id: finding.inspection_id,
          type,
        }, token);
        if (!result?.mimeType || !result?.data) {
          throw new Error("Respons foto dari backend tidak valid.");
        }
        return {
          loading: false,
          source: `data:${result.mimeType};base64,${result.data}`,
          error: "",
        };
      } catch (error) {
        return { loading: false, source: "", error: error.message };
      }
    }

    Promise.all([
      loadPhoto("before", finding.hasPhotoBefore),
      loadPhoto("after", finding.hasPhotoAfter),
    ]).then(([before, after]) => {
      if (active) setPhotos({ before, after });
    });

    return () => {
      active = false;
    };
  }, [
    finding.inspection_id,
    finding.hasPhotoBefore,
    finding.hasPhotoAfter,
    token,
  ]);
  const canEdit = user &&
    (String(finding.reported_by) === String(user.user_id) || user.role === "ADMIN");

  return (
    <div className="inspection-detail-backdrop" role="presentation" onClick={onClose}>
      <section
        className="inspection-detail-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspection-detail-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="inspection-detail-heading">
          <div>
            <span className="eyebrow red">DETAIL TEMUAN · {finding.inspection_no}</span>
            <h2 id="inspection-detail-title">{finding.finding}</h2>
          </div>
          <div className="inspection-detail-actions">
            {canEdit && (
              <button className="secondary-btn" type="button" onClick={onEdit}>
                <Pencil size={14} /> Edit
              </button>
            )}
            <button className="icon-btn" type="button" onClick={onClose} aria-label="Tutup detail">
              <X size={18} />
            </button>
          </div>
        </div>

        <dl className="inspection-detail-fields">
          <div><dt>Tanggal Temuan</dt><dd>{finding.date || "—"}</dd></div>
          <div><dt>Inspektor</dt><dd>{finding.inspector || "—"}</dd></div>
          <div><dt>Unit Bertanggung Jawab</dt><dd>{finding.department || "—"}</dd></div>
          <div><dt>Area Kerja</dt><dd>{finding.area || "—"}</dd></div>
          <div><dt>Tim Penanggung Jawab</dt><dd>{finding.teamLead || "—"}</dd></div>
          <div><dt>Jenis Potensi Bahaya</dt><dd>{finding.hazardType || "—"}</dd></div>
          <div className="wide"><dt>Deskripsi Masalah</dt><dd>{finding.finding || "—"}</dd></div>
          <div className="wide"><dt>Referensi</dt><dd>{finding.reference || "—"}</dd></div>
          <div className="wide"><dt>Syarat Perbaikan</dt><dd>{finding.correctiveAction || finding.recommendation || "—"}</dd></div>
          <div><dt>Cara Penyelesaian</dt><dd>{finding.resolvedMethod || "—"}</dd></div>
          <div>
            <dt>Target / Due Date</dt>
            <dd>
              {finding.dueDate || "—"}
              {isOverdue(finding) && <span className="inspection-overdue-badge">Terlambat</span>}
            </dd>
          </div>
          <div><dt>Umpan Balik</dt><dd>{feedbackLabel(finding)}</dd></div>
          <div><dt>Waktu Umpan Balik</dt><dd>{finding.feedbackDate || "—"}</dd></div>
          <div><dt>Orang Bertanggung Jawab</dt><dd>{finding.pic || "—"}</dd></div>
          <div>
            <dt>Status</dt>
            <dd>
              <span className={`inspection-status ${statusClassName(finding)}`}>
                {finding.status || "—"}
              </span>
            </dd>
          </div>
        </dl>

        <div className="inspection-detail-photos">
          <ImageEvidence
            label="Gambar masalah"
            photo={photos.before}
            exists={finding.hasPhotoBefore}
          />
          <ImageEvidence
            label="Foto lokasi"
            photo={photos.after}
            exists={finding.hasPhotoAfter}
          />
        </div>
      </section>
    </div>
  );
}

function InspectionField({ label, value, onChange, type = "text", required = false, wide = false, maxLength, list, fieldError }) {
  const listAttrs = list ? { list } : {};
  const isWarn = fieldError === "warn";
  const isError = fieldError && fieldError !== "warn";
  return (
    <label className={`incident-input-field${wide ? " wide" : ""}${isError ? " ext-field--error" : isWarn ? " ext-field--warn" : ""}`}>
      <span>{label}{required ? " *" : ""}</span>
      {type === "textarea" ? (
        <textarea
          value={value}
          onChange={onChange}
          required={required}
          rows={3}
          maxLength={maxLength}
        />
      ) : (
        <input
          type={type}
          value={value}
          onChange={onChange}
          required={required}
          maxLength={maxLength}
          {...listAttrs}
        />
      )}
      {isError && (
        <div className="ext-field-error"><AlertTriangle size={11} /> {fieldError}</div>
      )}
      {isWarn && (
        <div className="ext-field-warn"><AlertTriangle size={11} /> Disarankan untuk diisi</div>
      )}
    </label>
  );
}

function PhotoUpload({ label, currentPhoto, hasExistingPhoto, onChange }) {
  return (
    <label className="incident-input-field inspection-photo-upload">
      <span>{label} (opsional)</span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={onChange}
      />
      <small>
        {currentPhoto
          ? `Dipilih: ${currentPhoto.name}`
          : hasExistingPhoto
            ? "Foto tersimpan. Pilih file baru untuk menggantinya."
            : "Format JPG, PNG, atau WebP · maksimal 700 KB"}
      </small>
    </label>
  );
}

function InspectionForm({ initial, onClose, onSaved, token, notify }) {
  const [form, setForm] = useState(() => ({
    inspection_id: initial?.inspection_id || "",
    date: initial?.date || currentDate(),
    inspector: initial?.inspector || "",
    department: initial?.department || "",
    area: initial?.area || "",
    teamLead: initial?.teamLead || "",
    hazardType: initial?.hazardType || "",
    finding: initial?.finding || "",
    reference: initial?.reference || "",
    recommendation: initial?.recommendation || "",
    correctiveAction: initial?.correctiveAction || "",
    resolvedMethod: initial?.resolvedMethod || "",
    feedbackNote: initial?.feedbackNote || "",
    feedbackDate: initial?.feedbackDate || "",
    pic: initial?.pic || "",
    dueDate: initial?.dueDate || "",
    status: initial?.status || "OPEN",
    category: initial?.category || "",
    risk: initial?.risk || "",
    photoBefore: null,
    photoAfter: null,
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  // Required fields (block submit); optional fields show warning only
  const REQUIRED_FIELDS = ["date", "inspector", "department", "finding"];
  const OPTIONAL_FIELDS = [
    "area", "teamLead", "hazardType", "reference", "correctiveAction",
    "resolvedMethod", "feedbackNote", "feedbackDate", "pic", "dueDate",
  ];

  function validateForm() {
    const errs = {};
    REQUIRED_FIELDS.forEach((key) => {
      if (!String(form[key] || "").trim()) errs[key] = "Field ini wajib diisi";
    });
    OPTIONAL_FIELDS.forEach((key) => {
      if (!String(form[key] || "").trim()) errs[key] = "warn";
    });
    return errs;
  }

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => { const n = { ...current }; delete n[field]; return n; });
  }

  function readPhoto(field, event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > maxPhotoBytes) {
      setError("Ukuran setiap foto maksimal 700 KB.");
      event.target.value = "";
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("Format foto harus JPG, PNG, atau WebP.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const separator = dataUrl.indexOf(",");
      if (separator < 0) {
        setError("File foto tidak dapat dibaca.");
        return;
      }
      updateField(field, {
        name: file.name,
        mimeType: file.type,
        data: dataUrl.slice(separator + 1),
      });
      setError("");
    };
    reader.onerror = () => setError("Gagal membaca file foto.");
    reader.readAsDataURL(file);
  }

  async function saveInspection(event) {
    event.preventDefault();
    const errs = validateForm();
    const hasRequiredErrors = Object.entries(errs).some(([, v]) => v !== "warn");
    setFieldErrors(errs);
    if (hasRequiredErrors) {
      setError("Lengkapi semua field wajib sebelum menyimpan.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const saved = await api("safety.inspection.save", form, token);
      if (!saved?.inspection_id) {
        throw new Error("Backend tidak mengembalikan data temuan yang tersimpan.");
      }
      await onSaved(saved);
      if (notify) notify(form.inspection_id ? "Temuan inspeksi berhasil diperbarui." : "Temuan inspeksi berhasil disimpan.");
      onClose();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  const availableDepartments = [...new Set(
    [...departments, form.department].filter(Boolean),
  )];
  const availableHazardTypes = [...new Set(
    [...hazardTypes, form.hazardType].filter(Boolean),
  )];
  const availableResolvedMethods = [...new Set(
    [...resolvedMethods, form.resolvedMethod].filter(Boolean),
  )];

  return (
    <div className="riksa-modal-backdrop" role="presentation" onClick={() => !saving && onClose()}>
      <form
        className="table-card inspection-form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="inspection-form-title"
        onSubmit={saveInspection}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="table-toolbar">
          <div>
            <b id="inspection-form-title">{form.inspection_id ? "Edit Temuan Inspeksi" : "Tambah Temuan Inspeksi"}</b>
            <p className="muted">Data akan disimpan ke backend HSE.</p>
          </div>
          <button
            className="icon-btn"
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup form"
          >
            <X size={17} />
          </button>
        </div>

        {error && <div className="inspection-api-alert" role="alert">{error}</div>}

        <datalist id="inspection-inspector-options">
          {inspectors.map((item) => <option key={item} value={item} />)}
        </datalist>
        <datalist id="inspection-teamlead-options">
          {teamLeads.map((item) => <option key={item} value={item} />)}
        </datalist>
        <datalist id="inspection-resolved-options">
          {availableResolvedMethods.map((item) => <option key={item} value={item} />)}
        </datalist>

        <div className="incident-input-grid inspection-form-grid">
          <InspectionField
            label="Tanggal inspeksi"
            type="date"
            required
            value={form.date}
            onChange={(event) => updateField("date", event.target.value)}
            fieldError={fieldErrors.date}
          />
          <InspectionField
            label="Inspektor"
            value={form.inspector}
            maxLength={200}
            list="inspection-inspector-options"
            onChange={(event) => updateField("inspector", event.target.value)}
            fieldError={fieldErrors.inspector}
          />
          <label className={`incident-input-field${fieldErrors.department && fieldErrors.department !== "warn" ? " ext-field--error" : fieldErrors.department === "warn" ? " ext-field--warn" : ""}`}>
            <span>Unit / Department *</span>
            <select
              value={form.department}
              onChange={(event) => { updateField("department", event.target.value); }}
              required
            >
              <option value="">Pilih department</option>
              {availableDepartments.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            {fieldErrors.department && fieldErrors.department !== "warn" && (
              <div className="ext-field-error"><AlertTriangle size={11} /> {fieldErrors.department}</div>
            )}
          </label>
          <InspectionField
            label="Area kerja"
            value={form.area}
            maxLength={200}
            onChange={(event) => updateField("area", event.target.value)}
            fieldError={fieldErrors.area}
          />
          <InspectionField
            label="Tim penanggung jawab"
            value={form.teamLead}
            maxLength={200}
            list="inspection-teamlead-options"
            onChange={(event) => updateField("teamLead", event.target.value)}
            fieldError={fieldErrors.teamLead}
          />
          <label className={`incident-input-field${fieldErrors.hazardType === "warn" ? " ext-field--warn" : ""}`}>
            <span>Jenis potensi bahaya</span>
            <select
              value={form.hazardType}
              onChange={(event) => { updateField("hazardType", event.target.value); }}
            >
              <option value="">Pilih jenis bahaya</option>
              {availableHazardTypes.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
            {fieldErrors.hazardType === "warn" && (
              <div className="ext-field-warn"><AlertTriangle size={11} /> Disarankan untuk diisi</div>
            )}
          </label>
          <InspectionField
            label="Deskripsi masalah / temuan"
            type="textarea"
            required
            wide
            maxLength={4000}
            value={form.finding}
            onChange={(event) => updateField("finding", event.target.value)}
            fieldError={fieldErrors.finding}
          />
          <InspectionField
            label="Referensi peraturan"
            type="textarea"
            wide
            maxLength={2000}
            value={form.reference}
            onChange={(event) => updateField("reference", event.target.value)}
            fieldError={fieldErrors.reference}
          />
          <InspectionField
            label="Syarat perbaikan"
            value={form.correctiveAction}
            maxLength={4000}
            onChange={(event) => updateField("correctiveAction", event.target.value)}
            fieldError={fieldErrors.correctiveAction}
          />
          <InspectionField
            label="Cara penyelesaian"
            value={form.resolvedMethod}
            maxLength={200}
            list="inspection-resolved-options"
            onChange={(event) => updateField("resolvedMethod", event.target.value)}
            fieldError={fieldErrors.resolvedMethod}
          />
          <InspectionField
            label="Due date / target selesai"
            type="date"
            value={form.dueDate}
            onChange={(event) => updateField("dueDate", event.target.value)}
            fieldError={fieldErrors.dueDate}
          />
          <InspectionField
            label="Umpan balik"
            value={form.feedbackNote}
            maxLength={400}
            placeholder="Telah diperbaiki / Segera diperbaiki / Open"
            onChange={(event) => updateField("feedbackNote", event.target.value)}
            fieldError={fieldErrors.feedbackNote}
          />
          <InspectionField
            label="Waktu umpan balik"
            type="date"
            value={form.feedbackDate}
            onChange={(event) => updateField("feedbackDate", event.target.value)}
            fieldError={fieldErrors.feedbackDate}
          />
          <InspectionField
            label="Orang bertanggung jawab / PIC"
            value={form.pic}
            maxLength={200}
            onChange={(event) => updateField("pic", event.target.value)}
            fieldError={fieldErrors.pic}
          />
          <label className="incident-input-field">
            <span>Status</span>
            <select value={form.status} onChange={(event) => updateField("status", event.target.value)}>
              {inspectionStatuses.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <PhotoUpload
            label="Foto masalah (sebelum)"
            currentPhoto={form.photoBefore}
            hasExistingPhoto={Boolean(initial?.hasPhotoBefore)}
            onChange={(event) => readPhoto("photoBefore", event)}
          />
          <PhotoUpload
            label="Foto lokasi (sesudah)"
            currentPhoto={form.photoAfter}
            hasExistingPhoto={Boolean(initial?.hasPhotoAfter)}
            onChange={(event) => readPhoto("photoAfter", event)}
          />
        </div>

        <div className="form-actions inspection-form-actions">
          <button className="secondary-btn" type="button" onClick={onClose} disabled={saving}>
            Batal
          </button>
          <button className="primary-btn compact" type="submit" disabled={saving}>
            <Save size={15} /> {saving ? "Menyimpan..." : "Simpan Temuan"}
          </button>
        </div>
      </form>
    </div>
  );
}

// ─── Data contoh (seed) ───────────────────────────────────────────────────────
const SEED_FINDINGS = [
  {
    inspection_id: "SEED-001", inspection_no: "1",
    date: "2026-08-26", inspector: "Iman", department: "Warehouse",
    area: "Gudang 12", teamLead: "Ollyvianti",
    reference: "- Permenaker No. 5 Tahun 2018 tentang K3 Lingkungan Kerja\n- Dasar utama: UU No. 1 Tahun 1970 tentang Keselamatan Kerja",
    finding: "Pipa berserakan di andang penempatan pipa.",
    recommendation: "", correctiveAction: "Memperbaiki, Mengganti",
    resolvedMethod: "Memperbaiki, Mengganti",
    feedbackNote: "Telah diperbaiki", feedbackDate: "2026-08-28",
    pic: "Indrawan J", dueDate: "2026-08-28", status: "CLOSED",
    hazardType: "Terpeleset", category: "", risk: "",
    hasPhotoBefore: false, hasPhotoAfter: false,
    reported_by: "", created_at: "", updated_at: "",
  },
  {
    inspection_id: "SEED-002", inspection_no: "2",
    date: "2026-08-28", inspector: "Astyo", department: "Tubing",
    area: "Mill-504", teamLead: "Harto Budi",
    reference: "- Permenaker No. 12 Tahun 2015 tentang Keselamatan dan Kesehatan Kerja Listrik di Tempat Kerja",
    finding: "Panel Box Listrik digunakan untuk menyimpan barang/benda.",
    recommendation: "", correctiveAction: "Memperbaiki, Mengganti",
    resolvedMethod: "Memperbaiki, Mengganti",
    feedbackNote: "Telah diperbaiki", feedbackDate: "2026-08-28",
    pic: "Dwi Budi", dueDate: "2026-08-28", status: "CLOSED",
    hazardType: "Kebakaran & Konsleting", category: "", risk: "",
    hasPhotoBefore: false, hasPhotoAfter: false,
    reported_by: "", created_at: "", updated_at: "",
  },
  {
    inspection_id: "SEED-003", inspection_no: "3",
    date: "2026-08-28", inspector: "Astyo", department: "Tubing",
    area: "Mill-504", teamLead: "Harto Budi",
    reference: "- Permenakertrans No. PER.08/MEN/VII/2010 tentang Alat Pelindung Diri\n- Permenakertrans No. PER.02/MEN/1982 tentang Kualifikasi Juru Las di Tempat Kerja",
    finding: "Penggunaan APD pengelasan yang tidak sesuai dengan standar.",
    recommendation: "", correctiveAction: "Memperbaiki, Mengganti",
    resolvedMethod: "Memperbaiki, Mengganti",
    feedbackNote: "Telah diperbaiki", feedbackDate: "2026-08-31",
    pic: "Dwi Budi", dueDate: "2026-08-31", status: "CLOSED",
    hazardType: "Pekerjaan Panas", category: "", risk: "",
    hasPhotoBefore: false, hasPhotoAfter: false,
    reported_by: "", created_at: "", updated_at: "",
  },
  {
    inspection_id: "SEED-004", inspection_no: "4",
    date: "2026-08-28", inspector: "Astyo", department: "GA",
    area: "Gudang 2 / Sloc 5B12", teamLead: "Desta",
    reference: "- Dasar utama: UU No. 1 Tahun 1970 tentang Keselamatan Kerja\n- Permenaker No. 5 Tahun 2018 tentang K3 Lingkungan Kerja\n- Permenaker No. PER.01/MEN/1980 tentang K3 pada Konstruksi Bangunan",
    finding: "Penutup Saluran Area Produksi hilang.",
    recommendation: "", correctiveAction: "Memperbaiki, Mengganti",
    resolvedMethod: "Memperbaiki, Mengganti",
    feedbackNote: "Telah diperbaiki", feedbackDate: "2026-09-02",
    pic: "Zia Ulhaq Al-Muqtafi", dueDate: "2026-09-02", status: "CLOSED",
    hazardType: "Terperosok", category: "", risk: "",
    hasPhotoBefore: false, hasPhotoAfter: false,
    reported_by: "", created_at: "", updated_at: "",
  },
  {
    inspection_id: "SEED-005", inspection_no: "5",
    date: "2026-08-28", inspector: "Astyo", department: "Maintenance",
    area: "Slitter 501", teamLead: "Didik Yanuari",
    reference: "- Permenaker Nomor 38 Tahun 2016 tentang Keselamatan dan Kesehatan Kerja Pesawat Tenaga dan Produksi",
    finding: "Bagian mesin berputar Slitter 501 yang tidak tertutupi.",
    recommendation: "", correctiveAction: "Memperbaiki, Mengganti",
    resolvedMethod: "Segera diperbaiki",
    feedbackNote: "Open", feedbackDate: "",
    pic: "Asep Mulyana", dueDate: "", status: "OPEN",
    hazardType: "Terjepit", category: "", risk: "",
    hasPhotoBefore: false, hasPhotoAfter: false,
    reported_by: "", created_at: "", updated_at: "",
  },
  {
    inspection_id: "SEED-006", inspection_no: "6",
    date: "2026-08-28", inspector: "Astyo", department: "Warehouse",
    area: "Gudang 2 / Sloc 5B04", teamLead: "Ollyvianti",
    reference: "- Permenaker No. 5 Tahun 2018 tentang K3 Lingkungan Kerja\n- Dasar utama: UU No. 1 Tahun 1970 tentang Keselamatan Kerja",
    finding: "Penyusunan Box Pipa yang tidak aman, potensi bergeser dan roboh.",
    recommendation: "", correctiveAction: "Memperbaiki, Mengganti",
    resolvedMethod: "Memperbaiki, Mengganti",
    feedbackNote: "Telah diperbaiki", feedbackDate: "2026-08-31",
    pic: "Indrawan J", dueDate: "2026-08-31", status: "CLOSED",
    hazardType: "Tertimpa", category: "", risk: "",
    hasPhotoBefore: false, hasPhotoAfter: false,
    reported_by: "", created_at: "", updated_at: "",
  },
  {
    inspection_id: "SEED-007", inspection_no: "7",
    date: "2026-08-28", inspector: "Wahyudin", department: "Maintenance",
    area: "Gudang 2 / Sloc 5B03", teamLead: "Didik Yanuari",
    reference: "- Permenaker No. 5 Tahun 2018 tentang K3 Lingkungan Kerja\n- Dasar utama: UU No. 1 Tahun 1970 tentang Keselamatan Kerja",
    finding: "Pekerjaan Proyek Pembuatan Rak Penempatan Pipa Tidak Terisolasi.",
    recommendation: "", correctiveAction: "Memperbaiki, Mengganti",
    resolvedMethod: "Memperbaiki, Mengganti",
    feedbackNote: "Telah diperbaiki", feedbackDate: "2026-08-28",
    pic: "Asep Mulyana", dueDate: "2026-08-28", status: "CLOSED",
    hazardType: "Pekerjaan Panas", category: "", risk: "",
    hasPhotoBefore: false, hasPhotoAfter: false,
    reported_by: "", created_at: "", updated_at: "",
  },
  {
    inspection_id: "SEED-008", inspection_no: "8",
    date: "2026-08-28", inspector: "Wahyudin", department: "Warehouse",
    area: "Slitter 502", teamLead: "Indrawan",
    reference: "- Permenaker No. 5 Tahun 2018 tentang K3 Lingkungan Kerja\n- Dasar utama: UU No. 1 Tahun 1970 tentang Keselamatan Kerja",
    finding: "Penahan coil pada penempatan coil tidak terpasang dengan baik.",
    recommendation: "", correctiveAction: "Memperbaiki, Mengganti",
    resolvedMethod: "Memperbaiki, Mengganti",
    feedbackNote: "Telah diperbaiki", feedbackDate: "2026-09-15",
    pic: "Indrawan J", dueDate: "2026-09-15", status: "CLOSED",
    hazardType: "Tertimpa", category: "", risk: "",
    hasPhotoBefore: false, hasPhotoAfter: false,
    reported_by: "", created_at: "", updated_at: "",
  },
];

export default function SafetyInspection({ token, notify, user }) {
  const [month, setMonth] = useState("");
  const [department, setDepartment] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  // per-column dropdown filters (populated from actual data)
  const [filterInspector, setFilterInspector] = useState("ALL");
  const [filterArea, setFilterArea] = useState("ALL");
  const [filterTeamLead, setFilterTeamLead] = useState("ALL");
  const [filterHazard, setFilterHazard] = useState("ALL");
  const [filterResolved, setFilterResolved] = useState("ALL");
  const [findings, setFindings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [apiError, setApiError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingFinding, setEditingFinding] = useState(null);
  const [selectedFinding, setSelectedFinding] = useState(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const tableRef = useRef(null);
  const query = search.trim().toLowerCase();

  const loadFindings = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api("safety.inspection.list", {}, token);
      if (!Array.isArray(result)) {
        throw new Error("Format data Safety Inspection dari backend tidak valid.");
      }
      // Merge backend data with seed; seed rows only shown when no backend rows overlap
      const backendIds = new Set(result.map((r) => r.inspection_id));
      const seedRows = SEED_FINDINGS.filter((s) => !backendIds.has(s.inspection_id));
      setFindings([...result, ...seedRows]);
      setDataLoaded(true);
      setApiError("");
    } catch (error) {
      // Backend failed — show seed data so table is never empty
      setFindings(SEED_FINDINGS);
      setApiError(error.message);
      setDataLoaded(false);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const refreshAfterSave = useCallback(async (saved) => {
    if (saved?.date) setMonth(saved.date.slice(0, 7));
    setDepartment("ALL");
    setStatus("ALL");
    setSearch("");
    setFilterInspector("ALL");
    setFilterArea("ALL");
    setFilterTeamLead("ALL");
    setFilterHazard("ALL");
    setFilterResolved("ALL");
    await loadFindings();
  }, [loadFindings]);

  useEffect(() => {
    loadFindings();
  }, [loadFindings]);

  // Build unique option lists from loaded data
  const optionInspectors = useMemo(() => ["ALL", ...new Set(findings.map((f) => f.inspector).filter(Boolean))], [findings]);
  const optionAreas     = useMemo(() => ["ALL", ...new Set(findings.map((f) => f.area).filter(Boolean))], [findings]);
  const optionTeamLeads = useMemo(() => ["ALL", ...new Set(findings.map((f) => f.teamLead).filter(Boolean))], [findings]);
  const optionHazards   = useMemo(() => ["ALL", ...new Set(findings.map((f) => f.hazardType).filter(Boolean))], [findings]);
  const optionResolved  = useMemo(() => ["ALL", ...new Set(findings.map((f) => f.resolvedMethod || f.feedbackNote).filter(Boolean))], [findings]);

  const filteredFindings = useMemo(() => findings.filter((finding) => {
    const matchesMonth = !month || String(finding.date || "").startsWith(month);
    const matchesDepartment = department === "ALL" || finding.department === department;
    const matchesStatus = status === "ALL" ||
      (status === "ACTIVE" && finding.status !== "CLOSED") ||
      (status === "OVERDUE" && isOverdue(finding)) ||
      finding.status === status;
    const matchesSearch = !query ||
      Object.values(finding).some((value) => String(value ?? "").toLowerCase().includes(query));
    const matchesInspector = filterInspector === "ALL" || finding.inspector === filterInspector;
    const matchesArea      = filterArea === "ALL" || finding.area === filterArea;
    const matchesTeamLead  = filterTeamLead === "ALL" || finding.teamLead === filterTeamLead;
    const matchesHazard    = filterHazard === "ALL" || finding.hazardType === filterHazard;
    const matchesResolved  = filterResolved === "ALL" || (finding.resolvedMethod || finding.feedbackNote) === filterResolved;
    return matchesMonth && matchesDepartment && matchesStatus && matchesSearch &&
      matchesInspector && matchesArea && matchesTeamLead && matchesHazard && matchesResolved;
  }), [findings, month, department, status, query, filterInspector, filterArea, filterTeamLead, filterHazard, filterResolved]);

  const overdueCount = filteredFindings.filter(isOverdue).length;
  const closedCount = filteredFindings.filter((finding) => finding.status === "CLOSED").length;
  const openCount = filteredFindings.filter((finding) => finding.status !== "CLOSED").length;

  function openNewForm() {
    setEditingFinding(null);
    setFormOpen(true);
  }

  function openEditForm(finding) {
    setSelectedFinding(null);
    setEditingFinding(finding);
    setFormOpen(true);
  }

  // Escape key exits fullscreen
  useEffect(() => {
    if (!isFullscreen) return;
    function onKey(e) { if (e.key === "Escape") setIsFullscreen(false); }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isFullscreen]);

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>Safety Inspection</h1>
          <p>Buku besar temuan inspeksi safety dan tindak lanjut perbaikannya.</p>
        </div>
        <div className="inspection-heading-actions">
          <span className={`inspection-data-status${dataLoaded ? " connected" : ""}`}>
            <i />
            {loading ? "Memuat data" : dataLoaded ? "Backend terhubung" : "Backend bermasalah"}
          </span>
          {SAFETY_INSPECTION_FORM_URL && (
            <a
              className="secondary-btn"
              href={SAFETY_INSPECTION_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} /> Formulir Inspeksi
            </a>
          )}
          <button className="primary-btn compact" type="button" onClick={openNewForm}>
            <Plus size={15} /> Tambah Temuan
          </button>
        </div>
      </div>

      {apiError && (
        <div className="inspection-api-alert" role="alert">
          <span>Gagal memuat data inspeksi: {apiError}</span>
          <button className="secondary-btn" type="button" onClick={loadFindings} disabled={loading}>
            <RefreshCw size={14} /> {loading ? "Memuat..." : "Coba lagi"}
          </button>
        </div>
      )}

      <section className="inspection-summary-grid" aria-label="Ringkasan temuan inspeksi">
        {[
          { label: "Total Temuan", value: dataLoaded ? filteredFindings.length : "—", detail: "sesuai filter", filter: "ALL" },
          { label: "Belum Selesai", value: dataLoaded ? openCount : "—", detail: "perlu ditindaklanjuti", filter: "ACTIVE" },
          { label: "Terlambat", value: dataLoaded ? overdueCount : "—", detail: "melewati target", filter: "OVERDUE" },
          { label: "Selesai", value: dataLoaded ? closedCount : "—", detail: "sudah diverifikasi", filter: "CLOSED" },
        ].map((item) => (
          <button
            className={`stat-card inspection-summary-card${status === item.filter ? " active" : ""}`}
            key={item.label}
            type="button"
            aria-pressed={status === item.filter}
            onClick={() => setStatus(item.filter)}
          >
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.detail}</small>
          </button>
        ))}
      </section>

      <section
        ref={tableRef}
        className={`inspection-register inspection-register-fullbleed${isFullscreen ? " inspection-fullscreen" : ""}`}
      >
        <div className="inspection-register-heading">
          <div>
            <b>Buku Besar Temuan Inspeksi Safety — HSE Dept. PT Steel Pipe Industry of Indonesia Tbk.</b>
            <p className="muted">Klik baris untuk melihat detail dan bukti foto. Gunakan dropdown di header kolom untuk filter.</p>
          </div>
          <div className="inspection-register-heading-actions">
            <span className="inspection-record-count">{filteredFindings.length} temuan</span>
            <button
              type="button"
              className="secondary-btn inspection-fullscreen-btn"
              onClick={() => setIsFullscreen((v) => !v)}
              aria-label={isFullscreen ? "Keluar dari tampilan penuh" : "Tampilkan tabel penuh layar"}
              title={isFullscreen ? "Keluar (Esc)" : "Tampilan penuh"}
            >
              {isFullscreen
                ? <><Minimize2 size={14} /> Keluar</>
                : <><Maximize2 size={14} /> Tampilan Penuh</>}
            </button>
          </div>
        </div>

        <div className="inspection-filters">
          <label className="searchbox inspection-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari temuan, area, PIC..."
            />
          </label>
          <label className="inspection-filter">
            <CalendarDays size={15} />
            <input
              type="month"
              aria-label="Filter bulan"
              value={month}
              onChange={(event) => setMonth(event.target.value)}
            />
          </label>
        </div>

        {dataLoaded && findings.filter((f) => !f.inspection_id.startsWith("SEED-")).length === 0 && (
          <div className="inspection-data-notice" role="status">
            <ClipboardCheck size={18} />
            <div>
              <b>Menampilkan data contoh</b>
              <span>Backend terhubung tetapi belum ada data nyata. Data contoh dari buku besar Agustus 2026 ditampilkan sebagai referensi.</span>
            </div>
          </div>
        )}

        <div className="inspection-table-fullbleed-wrap">
          <table className="inspection-table">
            <thead>
              <tr>
                <th className="th-no">No</th>
                <th>
                  Tanggal Temuan
                  <select className="th-filter" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Filter bulan">
                    <option value="">Semua</option>
                    {[...new Set(findings.map((f) => f.date?.slice(0,7)).filter(Boolean))].sort().reverse().map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </th>
                <th>Deskripsi Masalah</th>
                <th>
                  Inspektor
                  <select className="th-filter" value={filterInspector} onChange={(e) => setFilterInspector(e.target.value)} aria-label="Filter inspektor">
                    {optionInspectors.map((v) => <option key={v} value={v}>{v === "ALL" ? "Semua" : v}</option>)}
                  </select>
                </th>
                <th>
                  Unit Bertanggung Jawab
                  <select className="th-filter" value={department} onChange={(e) => setDepartment(e.target.value)} aria-label="Filter unit">
                    <option value="ALL">Semua</option>
                    {departments.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </th>
                <th>
                  Area Kerja
                  <select className="th-filter" value={filterArea} onChange={(e) => setFilterArea(e.target.value)} aria-label="Filter area">
                    {optionAreas.map((v) => <option key={v} value={v}>{v === "ALL" ? "Semua" : v}</option>)}
                  </select>
                </th>
                <th>
                  Tim Penanggung Jawab
                  <select className="th-filter" value={filterTeamLead} onChange={(e) => setFilterTeamLead(e.target.value)} aria-label="Filter tim PJ">
                    {optionTeamLeads.map((v) => <option key={v} value={v}>{v === "ALL" ? "Semua" : v}</option>)}
                  </select>
                </th>
                <th>Referensi</th>
                <th>Gambar Masalah</th>
                <th>Foto Lokasi</th>
                <th>Syarat Perbaikan &amp; Due Date</th>
                <th>
                  Cara Penyelesaian
                  <select className="th-filter" value={filterResolved} onChange={(e) => setFilterResolved(e.target.value)} aria-label="Filter cara penyelesaian">
                    {optionResolved.map((v) => <option key={v} value={v}>{v === "ALL" ? "Semua" : v}</option>)}
                  </select>
                </th>
                <th>
                  Umpan Balik
                  <select className="th-filter" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status">
                    <option value="ALL">Semua</option>
                    <option value="ACTIVE">Belum Selesai</option>
                    <option value="OVERDUE">Terlambat</option>
                    {inspectionStatuses.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </th>
                <th>Waktu Umpan Balik</th>
                <th>Orang Bertanggung Jawab Untuk Perbaikan</th>
                <th>
                  Jenis Potensi Bahaya
                  <select className="th-filter" value={filterHazard} onChange={(e) => setFilterHazard(e.target.value)} aria-label="Filter jenis bahaya">
                    {optionHazards.map((v) => <option key={v} value={v}>{v === "ALL" ? "Semua" : v}</option>)}
                  </select>
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={16} className="table-empty">Memuat data inspeksi...</td></tr>
              ) : filteredFindings.length === 0 ? (
                <tr>
                  <td colSpan={16} className="table-empty">
                    {findings.length ? "Tidak ada temuan yang cocok dengan filter." : "Belum ada temuan yang bisa ditampilkan."}
                  </td>
                </tr>
              ) : filteredFindings.map((finding, idx) => (
                <tr
                  className={`inspection-table-row${finding.inspection_id.startsWith("SEED-") ? " inspection-row-seed" : ""}`}
                  key={finding.inspection_id}
                  tabIndex={0}
                  onClick={() => setSelectedFinding(finding)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedFinding(finding);
                    }
                  }}
                >
                  <td className="inspection-no-cell">{idx + 1}</td>
                  <td className="inspection-date-cell">{finding.date ? finding.date.split("-").reverse().join("/") : "—"}</td>
                  <td className="inspection-finding-cell">{finding.finding || "—"}</td>
                  <td>{finding.inspector || "—"}</td>
                  <td>{finding.department || "—"}</td>
                  <td>{finding.area || "—"}</td>
                  <td>{finding.teamLead || "—"}</td>
                  <td className="inspection-ref-cell">{finding.reference || "—"}</td>
                  <td className="inspection-photo-cell">
                    {finding.hasPhotoBefore ? <Camera size={16} aria-label="Foto tersedia" /> : "—"}
                  </td>
                  <td className="inspection-photo-cell">
                    {finding.hasPhotoAfter ? <Camera size={16} aria-label="Foto tersedia" /> : "—"}
                  </td>
                  <td className="inspection-action-cell">
                    <div>{finding.correctiveAction || finding.recommendation || "—"}</div>
                    {finding.dueDate && <small className="inspection-due-small">{finding.dueDate.split("-").reverse().join("/")}</small>}
                    {isOverdue(finding) && <small className="inspection-overdue-badge">Terlambat</small>}
                  </td>
                  <td>{finding.resolvedMethod || "—"}</td>
                  <td>
                    <span className={`inspection-status ${statusClassName(finding)}`}>
                      {feedbackLabel(finding)}
                    </span>
                  </td>
                  <td className="inspection-date-cell">{finding.feedbackDate ? finding.feedbackDate.split("-").reverse().join("/") : "—"}</td>
                  <td>{finding.pic || "—"}</td>
                  <td>{finding.hazardType || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {formOpen && (
        <InspectionForm
          initial={editingFinding}
          onClose={() => setFormOpen(false)}
          onSaved={refreshAfterSave}
          token={token}
          notify={notify}
        />
      )}

      {selectedFinding && (
        <FindingDetail
          finding={selectedFinding}
          onClose={() => setSelectedFinding(null)}
          onEdit={() => openEditForm(selectedFinding)}
          token={token}
          user={user}
        />
      )}
    </>
  );
}
