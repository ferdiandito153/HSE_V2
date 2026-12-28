import { useCallback, useEffect, useState } from "react";
import { FileText, FolderOpen, Printer, RefreshCw, RotateCcw, Save } from "lucide-react";
import { api } from "../api";

function getMasterNames(rows, nameField) {
  if (!Array.isArray(rows)) return [];
  return [...new Set(rows
    .filter((row) => {
      const active = String(row?.is_active ?? "").trim().toLowerCase();
      return !["false", "0", "no", "n"].includes(active);
    })
    .map((row) => String(row?.[nameField] || "").trim())
    .filter(Boolean))]
    .sort((left, right) => left.localeCompare(right));
}

const reportTypes = [
  { key: "occupationalAccident", label: "Kecelakaan kerja", translation: "Occupational accident" },
  { key: "incident", label: "Insiden", translation: "Incident" },
  { key: "lalu lintas", label: "Lalu lintas", translation: "Traffic" },
  { key: "nearMiss", label: "Near miss", translation: "Near miss" },
  { key: "unsafeCondition", label: "Kondisi tidak aman", translation: "Unsafe condition" },
  { key: "unsafeAction", label: "Tindakan tidak aman", translation: "Unsafe action" },
];

const reportFields = [
  { key: "location", label: "Lokasi Kejadian", translation: "Location of occurrence", type: "select", optionsKey: "locations" },
  { key: "occurrenceDate", label: "Tanggal Kejadian", translation: "Date of occurrence", type: "date" },
  { key: "shift", label: "Waktu Kejadian / Shift", translation: "Time of case / Shift" },
  { key: "victim", label: "Nama Korban / Obyek", translation: "Name of victim / Object" },
  { key: "employeeNumber", label: "Nomor Absen", translation: "Roll number" },
  { key: "department", label: "Dept. / Bagian", translation: "Dept. / Section", type: "select", optionsKey: "departments" },
  { key: "employmentStatus", label: "Status Karyawan", translation: "Employee Status" },
  { key: "workInProgress", label: "Pekerjaan yang Sedang Dilakukan", translation: "Work in progress", italic: true },
  { key: "workEquipment", label: "Peralatan Kerja", translation: "Work equipment" },
  { key: "machine", label: "Mesin", translation: "Machine" },
  { key: "material", label: "Material", translation: "Material" },
  { key: "heavyEquipment", label: "Alat Berat", translation: "Heavy equipment" },
  { key: "witness", label: "Saksi", translation: "The witness" },
  { key: "reportedBy", label: "Nama Pelapor", translation: "Reported by" },
];

const lossFields = [
  { key: "humanLoss", label: "Kerugian Manusia", translation: "Human loss" },
  { key: "equipmentLoss", label: "Kerugian Peralatan", translation: "Equipment loss" },
  { key: "materialLoss", label: "Kerugian Material", translation: "Material loss" },
  { key: "environmentalLoss", label: "Kerugian Lingkungan", translation: "Environmental loss" },
];

const signatures = [
  { label: "Pelapor", translation: "Reporter" },
  { label: "Saksi", translation: "The Witness" },
  { label: "Section Head", translation: "Section Head" },
  { label: "Dept. Head", translation: "Dept. Head" },
  { label: "HSE", translation: "HSE" },
  { label: "Dept. Head of HRGA&HSE", translation: "Dept. Head of HRGA&HSE" },
];

function formatDocumentDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${day}-${month}-${year}`;
}

function ReportInput({ field, value, onChange, options = [], loadingOptions = false }) {
  const id = `incident-report-${field.key}`;
  const hasUnlistedValue = value && !options.includes(value);

  return (
    <label className="incident-input-field" htmlFor={id}>
      <span>{field.label}</span>
      {field.type === "select" ? (
        <select
          id={id}
          name={field.key}
          value={value || ""}
          onChange={onChange}
          disabled={loadingOptions}
        >
          <option value="">
            {loadingOptions ? "Memuat pilihan..." : options.length ? "Pilih..." : "Belum ada pilihan"}
          </option>
          {hasUnlistedValue && (
            <option value={value}>{value} (tidak ada di Master Data)</option>
          )}
          {options.map((option) => <option key={option} value={option}>{option}</option>)}
        </select>
      ) : field.type === "textarea" ? (
        <textarea
          id={id}
          name={field.key}
          value={value || ""}
          onChange={onChange}
          rows={3}
        />
      ) : (
        <input
          id={id}
          name={field.key}
          type={field.type || "text"}
          value={value || ""}
          onChange={onChange}
        />
      )}
    </label>
  );
}

function DocumentField({ field, value, number }) {
  const formattedValue =
    field.type === "date" ? formatDocumentDate(value) : value;

  return (
    <div className="incident-document-field">
      <span className="document-field-number">{number}</span>
      <span className="document-field-label">
        {field.label} <i>({field.translation})</i>
      </span>
      <span className="document-field-colon">:</span>
      <span className="document-field-value">{formattedValue || "\u00a0"}</span>
    </div>
  );
}

export default function HSEReports({ token, notify }) {
  const [report, setReport] = useState({ reportTypes: [] });
  const [reportId, setReportId] = useState("");
  const [reportNumber, setReportNumber] = useState("");
  const [savedReports, setSavedReports] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [loadingReports, setLoadingReports] = useState(true);
  const [saving, setSaving] = useState(false);
  const [apiError, setApiError] = useState("");
  const [departments, setDepartments] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loadingMaster, setLoadingMaster] = useState(true);
  const [masterError, setMasterError] = useState("");

  const loadReports = useCallback(async () => {
    setLoadingReports(true);
    try {
      const result = await api("hse.report.list", {}, token);
      if (!Array.isArray(result)) {
        throw new Error("Format data laporan dari backend tidak valid.");
      }
      setSavedReports(result);
      setApiError("");
    } catch (error) {
      setApiError(error.message);
    } finally {
      setLoadingReports(false);
    }
  }, [token]);

  const loadMasterData = useCallback(async () => {
    setLoadingMaster(true);
    try {
      const result = await api("master.getAll", {}, token);
      if (!result || !Array.isArray(result.departments) || !Array.isArray(result.locations)) {
        throw new Error("Format Master Data department/lokasi tidak valid.");
      }
      setDepartments(getMasterNames(result.departments, "department_name"));
      setLocations(getMasterNames(result.locations, "location_name"));
      setMasterError("");
    } catch (error) {
      setMasterError(error.message);
    } finally {
      setLoadingMaster(false);
    }
  }, [token]);

  useEffect(() => {
    loadReports();
    loadMasterData();
  }, [loadReports, loadMasterData]);

  function updateField(event) {
    const { name, value } = event.target;
    setReport((current) => ({ ...current, [name]: value }));
  }

  function toggleReportType(type) {
    setReport((current) => {
      const selectedTypes = current.reportTypes || [];
      const reportTypes = selectedTypes.includes(type)
        ? selectedTypes.filter((item) => item !== type)
        : [...selectedTypes, type];

      return { ...current, reportTypes };
    });
  }

  function clearForm() {
    setReport({ reportTypes: [] });
    setReportId("");
    setReportNumber("");
  }

  function openSavedReport(saved) {
    setReport({
      ...saved.report,
      reportTypes: Array.isArray(saved.report?.reportTypes) ? saved.report.reportTypes : [],
    });
    setReportId(saved.event_id);
    setReportNumber(saved.event_no);
  }

  async function saveReport(event) {
    event.preventDefault();
    setSaving(true);

    // Validate required fields before saving
    const missing = [];
    if (!Array.isArray(report.reportTypes) || report.reportTypes.length === 0) missing.push("Jenis laporan");
    if (!String(report.occurrenceDate || "").trim()) missing.push("Tanggal kejadian");
    if (!String(report.location || "").trim()) missing.push("Lokasi kejadian");
    if (!String(report.department || "").trim()) missing.push("Department");
    if (!String(report.chronology || "").trim()) missing.push("Uraian / kronologi kejadian");
    if (!String(report.reportedBy || "").trim()) missing.push("Nama pelapor");

    if (missing.length) {
      if (notify) notify("Semua field wajib diisi sebelum menyimpan laporan.");
      setSaving(false);
      return;
    }

    try {
      const saved = await api("hse.report.save", {
        event_id: reportId || "",
        report,
      }, token);

      if (!saved?.event_id || !saved.report) {
        throw new Error("Backend tidak mengembalikan laporan yang tersimpan.");
      }

      setReport(saved.report);
      setReportId(saved.event_id);
      setReportNumber(saved.event_no || "");
      if (notify) notify("Laporan HSE berhasil disimpan.");
      await loadReports();
    } catch (error) {
      if (notify) notify(error.message);
    } finally {
      setSaving(false);
    }
  }

  const printField = (key) => report[key] || "";

  return (
    <>
      <div className="page-heading no-print">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>Incident & Accident Report</h1>
          <p>Isi laporan, simpan ke database, lalu cetak atau simpan sebagai PDF.</p>
        </div>
        <div className="incident-report-actions">
          <button className="secondary-btn" type="button" onClick={clearForm}>
            <RotateCcw size={15} /> Laporan Baru
          </button>
          <button
            className="secondary-btn"
            type="button"
            onClick={() => setShowHistory((current) => !current)}
          >
            <FolderOpen size={15} /> Riwayat ({savedReports.length})
          </button>
          <button
            className="primary-btn compact"
            type="button"
            onClick={saveReport}
            disabled={saving}
          >
            <Save size={15} /> {saving ? "Menyimpan..." : reportId ? "Simpan Perubahan" : "Simpan Laporan"}
          </button>
          <button className="secondary-btn" type="button" onClick={() => window.print()}>
            <Printer size={16} /> Cetak / Simpan PDF
          </button>
        </div>
      </div>

      {apiError && (
        <div className="hse-report-api-alert no-print" role="alert">
          <span>Gagal memuat laporan dari backend: {apiError}</span>
          <button
            className="secondary-btn"
            type="button"
            onClick={loadReports}
            disabled={loadingReports}
          >
            <RefreshCw size={14} /> {loadingReports ? "Memuat..." : "Coba lagi"}
          </button>
        </div>
      )}

      {masterError && (
        <div className="hse-report-api-alert no-print" role="alert">
          <span>Gagal memuat pilihan department/lokasi: {masterError}</span>
          <button
            className="secondary-btn"
            type="button"
            onClick={loadMasterData}
            disabled={loadingMaster}
          >
            <RefreshCw size={14} /> {loadingMaster ? "Memuat..." : "Coba lagi"}
          </button>
        </div>
      )}

      {showHistory && (
        <section className="table-card hse-report-history no-print">
          <div className="module-toolbar">
            <div>
              <b>Riwayat laporan tersimpan</b>
              <span className="muted">{savedReports.length} laporan</span>
            </div>
            <button
              className="secondary-btn"
              type="button"
              onClick={loadReports}
              disabled={loadingReports}
            >
              <RefreshCw size={14} /> Refresh
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>No. Laporan</th>
                  <th>Tanggal</th>
                  <th>Jenis Laporan</th>
                  <th>Korban / Obyek</th>
                  <th>Lokasi</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {loadingReports ? (
                  <tr><td colSpan={7} className="table-empty">Memuat riwayat laporan...</td></tr>
                ) : savedReports.length === 0 ? (
                  <tr><td colSpan={7} className="table-empty">Belum ada laporan tersimpan.</td></tr>
                ) : savedReports.map((saved) => (
                  <tr key={saved.event_id}>
                    <td><b>{saved.event_no}</b></td>
                    <td>{formatDocumentDate(saved.report?.occurrenceDate || saved.event_date)}</td>
                    <td>{(saved.report?.reportTypes || []).map((type) => (
                      reportTypes.find((item) => item.key === type)?.label || type
                    )).join(", ")}</td>
                    <td>{saved.report?.victim || "—"}</td>
                    <td>{saved.report?.location || "—"}</td>
                    <td><span className="hse-report-status">{saved.status || "REPORTED"}</span></td>
                    <td>
                      <button
                        className="text-action"
                        type="button"
                        onClick={() => openSavedReport(saved)}
                      >
                        Buka
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {reportId && (
        <div className="hse-report-loaded no-print">
          <span>Mengedit laporan <b>{reportNumber || reportId}</b></span>
          <button className="text-action" type="button" onClick={clearForm}>Buat laporan baru</button>
        </div>
      )}

      <form
        className="incident-form-builder no-print"
        onSubmit={saveReport}
      >
        <div className="incident-form-intro">
          <FileText size={19} />
          <div>
            <b>Berita Acara Insiden dan Kecelakaan Kerja</b>
            <p>Lengkapi form di bawah. Pratinjau akan diperbarui langsung dan bisa dicetak satu halaman.</p>
          </div>
        </div>

        <fieldset className="incident-input-section">
          <legend>Jenis laporan</legend>
          <div className="incident-type-options">
            {reportTypes.map(({ key, label }) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={(report.reportTypes || []).includes(key)}
                  onChange={() => toggleReportType(key)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="incident-input-section">
          <legend>Data insiden / kecelakaan kerja</legend>
          <div className="incident-input-grid">
            {reportFields.map((field) => (
              <ReportInput
                field={field}
                key={field.key}
                onChange={updateField}
                value={report[field.key]}
                options={field.optionsKey === "locations" ? locations : departments}
                loadingOptions={loadingMaster}
              />
            ))}
          </div>
        </fieldset>

        <fieldset className="incident-input-section">
          <legend>Uraian dan dampak kejadian</legend>
          <div className="incident-input-grid">
            <ReportInput
              field={{ key: "chronology", label: "Uraian / kronologi kejadian", type: "textarea" }}
              onChange={updateField}
              value={report.chronology}
            />
            {lossFields.map((field) => (
              <ReportInput
                field={{ ...field, type: "textarea" }}
                key={field.key}
                onChange={updateField}
                value={report[field.key]}
              />
            ))}
          </div>
        </fieldset>

        <fieldset className="incident-input-section">
          <legend>Penandatangan</legend>
          <div className="incident-input-grid">
            {signatures.map((signature, index) => (
              <ReportInput
                field={{ key: `signature${index}`, label: signature.label }}
                key={signature.label}
                onChange={updateField}
                value={report[`signature${index}`]}
              />
            ))}
          </div>
        </fieldset>
      </form>

      <div className="incident-preview-heading no-print">
        <div>
          <b>Pratinjau dokumen — 1 halaman A4</b>
          <span>Watermark “Page 1” tidak dicetak.</span>
        </div>
        <button className="secondary-btn" type="button" onClick={() => window.print()}>
          <Printer size={15} /> Cetak
        </button>
      </div>

      <div className="incident-document-preview">
        <div className="incident-report-print">
          <article className="incident-document-page">
            <header className="incident-document-header">
              <div className="incident-document-logo" aria-label="SPINDO">
                <img src="/images/SPINDO.jpeg" alt="SPINDO" />
              </div>
              <div className="incident-document-company">
                <b>PT. STEEL PIPE INDUSTRY OF INDONESIA, Tbk.</b>
                <strong>(PT. SPINDO, Tbk.)</strong>
              </div>
              <div className="incident-document-meta">
                <span><b>Form No</b><i>:</i> HSE/HR/03</span>
                <span><b>Revisi</b><i>:</i> 0</span>
                <span><b>Tanggal</b><i>:</i> 01-09-2022</span>
                <span><b>Halaman</b><i>:</i> 1 dari 1</span>
              </div>
            </header>

            <h2 className="incident-document-title">
              BERITA ACARA INSIDEN DAN KECELAKAAN KERJA
              <i>INCIDENT AND OCCUPATIONAL ACCIDENT REPORT</i>
            </h2>

            <div className="incident-document-type-row">
              <span>Jenis Laporan/<i>Report type</i> :</span>
              {reportTypes.map(({ key, label, translation }) => (
                <label key={key}>
                  <i className={(report.reportTypes || []).includes(key) ? "checked" : ""} />
                  <span>{label} <em>({translation})</em></span>
                </label>
              ))}
            </div>

            <div className="document-section-title">
              A. Data Insiden/Kecelakaan Kerja <i>(Incident/Occupational accident)</i> :
            </div>
            <div className="incident-document-fields numbered-fields">
              {reportFields.map((field, index) => (
                <DocumentField
                  field={field}
                  key={field.key}
                  number={index + 1}
                  value={report[field.key]}
                />
              ))}
            </div>

            <div className="document-section-title">
              B. Uraian/kronologis kejadian <i>(Description/chronology of occurrence)</i> :
            </div>
            <div className="incident-chronology-space">{printField("chronology")}</div>

            <div className="document-section-title">
              C. Akibat Insiden/Kecelakaan Kerja <i>(As a result of incident/occupational accident)</i> :
            </div>
            <div className="incident-document-losses">
              {lossFields.map((field, index) => (
                <DocumentField
                  field={field}
                  key={field.key}
                  number={index + 1}
                  value={report[field.key]}
                />
              ))}
            </div>

            <p className="incident-document-declaration">
              Demikian berita acara ini dibuat dengan sebenar-benarnya
              <i>(This report is made truthfully).</i>
            </p>
            <p className="incident-document-warning">
              *CATATAN: Laporan ini harus dibuat dan diserahkan ke bagian HSE selambat-lambatnya 1 x 24 jam
              terhitung sejak waktu kejadian
              <i>(*NOTE: This report must be made and submitted to the HSE department no later than 1 x 24 hours from the time of case).</i>
            </p>

            <div className="incident-signature-table">
              <div className="signature-group prepared">Dibuat oleh <i>(Prepared by)</i></div>
              <div className="signature-group known">Diketahui oleh <i>(Known by)</i></div>
              <div className="signature-group approved">Disetujui oleh <i>(Approved by)</i></div>
              {signatures.map((signature, index) => (
                <div className="incident-signature" key={signature.label}>
                  <span className="signature-space">{printField(`signature${index}`)}</span>
                  <span className="signature-role">
                    {signature.label} <i>({signature.translation})</i>
                  </span>
                  <span className="signature-date">Date:</span>
                </div>
              ))}
            </div>
          </article>
        </div>
      </div>
    </>
  );
}
