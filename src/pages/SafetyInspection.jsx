import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Camera,
  ClipboardCheck,
  ExternalLink,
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

function InspectionField({ label, value, onChange, type = "text", required = false, wide = false, maxLength, list }) {
  const listAttrs = list ? { list } : {};
  return (
    <label className={`incident-input-field${wide ? " wide" : ""}`}>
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

  function updateField(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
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
          />
          <InspectionField
            label="Inspektor"
            value={form.inspector}
            maxLength={200}
            list="inspection-inspector-options"
            onChange={(event) => updateField("inspector", event.target.value)}
          />
          <label className="incident-input-field">
            <span>Unit / Department *</span>
            <select
              value={form.department}
              onChange={(event) => updateField("department", event.target.value)}
              required
            >
              <option value="">Pilih department</option>
              {availableDepartments.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <InspectionField
            label="Area kerja"
            value={form.area}
            maxLength={200}
            onChange={(event) => updateField("area", event.target.value)}
          />
          <InspectionField
            label="Tim penanggung jawab"
            value={form.teamLead}
            maxLength={200}
            list="inspection-teamlead-options"
            onChange={(event) => updateField("teamLead", event.target.value)}
          />
          <label className="incident-input-field">
            <span>Jenis potensi bahaya</span>
            <select
              value={form.hazardType}
              onChange={(event) => updateField("hazardType", event.target.value)}
            >
              <option value="">Pilih jenis bahaya</option>
              {availableHazardTypes.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <InspectionField
            label="Deskripsi masalah / temuan"
            type="textarea"
            required
            wide
            maxLength={4000}
            value={form.finding}
            onChange={(event) => updateField("finding", event.target.value)}
          />
          <InspectionField
            label="Referensi peraturan"
            type="textarea"
            wide
            maxLength={2000}
            value={form.reference}
            onChange={(event) => updateField("reference", event.target.value)}
          />
          <InspectionField
            label="Syarat perbaikan"
            value={form.correctiveAction}
            maxLength={4000}
            onChange={(event) => updateField("correctiveAction", event.target.value)}
          />
          <InspectionField
            label="Cara penyelesaian"
            value={form.resolvedMethod}
            maxLength={200}
            list="inspection-resolved-options"
            onChange={(event) => updateField("resolvedMethod", event.target.value)}
          />
          <InspectionField
            label="Due date / target selesai"
            type="date"
            value={form.dueDate}
            onChange={(event) => updateField("dueDate", event.target.value)}
          />
          <InspectionField
            label="Umpan balik"
            value={form.feedbackNote}
            maxLength={400}
            placeholder="Telah diperbaiki / Segera diperbaiki / Open"
            onChange={(event) => updateField("feedbackNote", event.target.value)}
          />
          <InspectionField
            label="Waktu umpan balik"
            type="date"
            value={form.feedbackDate}
            onChange={(event) => updateField("feedbackDate", event.target.value)}
          />
          <InspectionField
            label="Orang bertanggung jawab / PIC"
            value={form.pic}
            maxLength={200}
            onChange={(event) => updateField("pic", event.target.value)}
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

export default function SafetyInspection({ token, notify, user }) {
  const [month, setMonth] = useState(currentMonth);
  const [department, setDepartment] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [findings, setFindings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [apiError, setApiError] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingFinding, setEditingFinding] = useState(null);
  const [selectedFinding, setSelectedFinding] = useState(null);
  const query = search.trim().toLowerCase();

  const loadFindings = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api("safety.inspection.list", {}, token);
      if (!Array.isArray(result)) {
        throw new Error("Format data Safety Inspection dari backend tidak valid.");
      }
      setFindings(result);
      setDataLoaded(true);
      setApiError("");
    } catch (error) {
      setFindings([]);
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
    await loadFindings();
  }, [loadFindings]);

  useEffect(() => {
    loadFindings();
  }, [loadFindings]);

  const filteredFindings = useMemo(() => findings.filter((finding) => {
    const matchesMonth = !month || String(finding.date || "").startsWith(month);
    const matchesDepartment = department === "ALL" || finding.department === department;
    const matchesStatus = status === "ALL" ||
      (status === "ACTIVE" && finding.status !== "CLOSED") ||
      (status === "OVERDUE" && isOverdue(finding)) ||
      finding.status === status;
    const matchesSearch = !query ||
      Object.values(finding).some((value) => String(value ?? "").toLowerCase().includes(query));
    return matchesMonth && matchesDepartment && matchesStatus && matchesSearch;
  }), [findings, month, department, status, query]);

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

      <section className="table-card inspection-register">
        <div className="inspection-register-heading">
          <div>
            <b>Buku Besar Temuan Inspeksi Safety</b>
            <p className="muted">Pilih baris untuk melihat detail dan bukti foto.</p>
          </div>
          <span className="inspection-record-count">{filteredFindings.length} temuan</span>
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
          <select
            className="inspection-filter-select"
            aria-label="Filter department"
            value={department}
            onChange={(event) => setDepartment(event.target.value)}
          >
            <option value="ALL">Semua Department</option>
            {departments.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
          <select
            className="inspection-filter-select"
            aria-label="Filter status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="ALL">Semua Status</option>
            <option value="ACTIVE">Belum Selesai</option>
            <option value="OVERDUE">Terlambat</option>
            {inspectionStatuses.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </div>

        {dataLoaded && findings.length === 0 && (
          <div className="inspection-data-notice" role="status">
            <ClipboardCheck size={18} />
            <div>
              <b>Belum ada data inspeksi</b>
              <span>Gunakan tombol “Tambah Temuan” untuk mencatat inspeksi baru.</span>
            </div>
          </div>
        )}

        <div className="table-wrap inspection-table-wrap">
          <table className="inspection-table">
            <thead>
              <tr>
                <th>No</th>
                <th>Tanggal Temuan</th>
                <th>Deskripsi Masalah</th>
                <th>Inspektor</th>
                <th>Unit Bertanggung Jawab</th>
                <th>Area Kerja</th>
                <th>Tim PJ</th>
                <th>Referensi</th>
                <th>Gambar Masalah</th>
                <th>Foto Lokasi</th>
                <th>Syarat Perbaikan &amp; Due Date</th>
                <th>Cara Penyelesaian</th>
                <th>Umpan Balik</th>
                <th>Waktu Umpan Balik</th>
                <th>Orang Bertanggung Jawab</th>
                <th>Jenis Potensi Bahaya</th>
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
              ) : filteredFindings.map((finding) => (
                <tr
                  className="inspection-table-row"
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
                  <td>{finding.inspection_no || "—"}</td>
                  <td className="inspection-due-date">{finding.date || "—"}</td>
                  <td className="inspection-finding-cell">{finding.finding || "—"}</td>
                  <td>{finding.inspector || "—"}</td>
                  <td>{finding.department || "—"}</td>
                  <td>{finding.area || "—"}</td>
                  <td>{finding.teamLead || "—"}</td>
                  <td className="inspection-finding-cell">{finding.reference || "—"}</td>
                  <td className="inspection-photo-cell">
                    {finding.hasPhotoBefore ? <Camera size={16} aria-label="Foto tersedia" /> : "—"}
                  </td>
                  <td className="inspection-photo-cell">
                    {finding.hasPhotoAfter ? <Camera size={16} aria-label="Foto tersedia" /> : "—"}
                  </td>
                  <td className="inspection-due-date">
                    <span>{finding.correctiveAction || finding.recommendation || "—"}</span>
                    {finding.dueDate && <small>{finding.dueDate}</small>}
                    {isOverdue(finding) && <small className="inspection-overdue-badge">Terlambat</small>}
                  </td>
                  <td>{finding.resolvedMethod || "—"}</td>
                  <td>
                    <span className={`inspection-status ${statusClassName(finding)}`}>
                      {feedbackLabel(finding)}
                    </span>
                  </td>
                  <td className="inspection-due-date">{finding.feedbackDate || "—"}</td>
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
