import { useCallback, useEffect, useState } from "react";
import { FileText, FolderOpen, Printer, RefreshCw, RotateCcw, Save } from "lucide-react";
import { api } from "../api";
import IncidentReportDocument from "../components/IncidentReportDocument";
import {
  HSE_REPORT_FIELDS as reportFields,
  HSE_REPORT_LOSS_FIELDS as lossFields,
  HSE_REPORT_SIGNATURES as signatures,
  HSE_REPORT_TYPES as reportTypes,
} from "../utils/hseReportFields";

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

function formatDocumentDate(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${day}-${month}-${year}`;
}

function createReportWithSignatureDefaults(report = {}) {
  const nextReport = { reportTypes: [], ...report };
  signatures.forEach((signature, index) => {
    const key = `signature${index}`;
    if (!String(nextReport[key] || "").trim() && signature.defaultName) {
      nextReport[key] = signature.defaultName;
    }
  });
  return nextReport;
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

export default function HSEReports({ token, notify }) {
  const [report, setReport] = useState(createReportWithSignatureDefaults);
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
    setReport(createReportWithSignatureDefaults());
    setReportId("");
    setReportNumber("");
  }

  function openSavedReport(saved) {
    setReport(createReportWithSignatureDefaults({
      ...saved.report,
      reportTypes: Array.isArray(saved.report?.reportTypes) ? saved.report.reportTypes : [],
    }));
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
                field={{ key: `signature${index}`, label: `Nama ${signature.label}` }}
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

      <IncidentReportDocument report={report} />
    </>
  );
}
