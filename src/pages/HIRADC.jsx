import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  RefreshCw,
  Search,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
import { api } from "../api";
import { SafetyRiskBadge } from "../components/SafetyWidgets";
import warehouseHIRADC from "../data/hiradcWarehouseRawMaterial.json";
import { DEFAULT_DEPARTMENTS } from "../data/masterDataDefaults";
import { parseHIRADCWorkbook } from "../utils/hiradcWorkbook";

const riskFilters = ["ALL", "LOW", "MEDIUM", "HIGH", "EXTREME"];

function getDepartmentName(department) {
  if (typeof department === "string") return department.trim();
  if (!department || typeof department !== "object") return "";
  return String(
    department.department_name ||
    department.name ||
    department.department ||
    department.label ||
    ""
  ).trim();
}

function isWarehouseDepartment(name) {
  const normalized = String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return normalized === "warehouse" ||
    (normalized.includes("warehouse") && normalized.includes("rawmaterial"));
}

function normalizeDepartmentName(name) {
  const normalized = String(name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (normalized === "warehouse" || normalized === "warehouserawmaterial") {
    return "warehouserawmaterial";
  }
  return normalized;
}

function riskClass(value) {
  return String(value || "").toLowerCase().replace(/[^a-z]/g, "");
}

function SpreadsheetText({ value }) {
  return <td className="hiradc-spreadsheet-text">{value || "—"}</td>;
}

function DepartmentCards({ departments, documents, onSelect, disabled }) {
  return (
    <div className="hiradc-department-grid">
      {departments.map((name) => {
        const uploaded = documents.find((document) => (
          normalizeDepartmentName(document.department) === normalizeDepartmentName(name)
        ));
        const isLocalWarehouse = isWarehouseDepartment(name) && !uploaded;
        const hasWorkbook = Boolean(uploaded) || isLocalWarehouse;
        const activityCount = uploaded?.activityCount ??
          (isLocalWarehouse ? warehouseHIRADC.records.length : 0);

        return (
          <button
            className="hiradc-department-card"
            key={name}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(name)}
          >
            <span className="hiradc-department-icon">
              {hasWorkbook ? <FileSpreadsheet size={20} /> : <FolderOpen size={20} />}
            </span>
            <span className="hiradc-department-copy">
              <strong>{name}</strong>
              <small>
                {uploaded
                  ? `${activityCount} aktivitas · versi ${uploaded.version}`
                  : isLocalWarehouse
                    ? `${activityCount} aktivitas · file HIRADC tersedia`
                    : "File HIRADC belum tersedia"}
              </small>
            </span>
            <span className={`hiradc-file-badge${hasWorkbook ? " available" : ""}`}>
              {hasWorkbook ? "Buka file" : "Belum ada file"}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function HIRADCWorkbook({
  workbook,
  search,
  setSearch,
  riskFilter,
  setRiskFilter,
  fullView = false,
}) {
  const [activeSheet, setActiveSheet] = useState("assessment");
  const conditionHeader = workbook.headers?.condition || (
    `${workbook.fileName || ""} ${workbook.department || ""}`.toLowerCase().includes("long tube")
      ? "Kondisi (R,NR,AN)"
      : "Kondisi (R,NR,N,AN,E)"
  );
  const isOriginalWarehouseWorkbook = /hiradc warehouse (raw material|long tube)\.xlsx/i
    .test(workbook.fileName || "");
  const defaultHeaderDate = isOriginalWarehouseWorkbook
    ? ": 07 Oktober 2026"
    : `: ${workbook.documentDate || "07 Oktober 2026"}`;
  const documentHeader = workbook.documentHeader || {
    company: "PT. STEEL PIPE INDUSTRY OF INDONESIA Tbk.\n(PT. SPINDO Tbk.)",
    formNo: ": HSE-HR-…",
    revision: ": 0",
    documentDate: defaultHeaderDate,
    page: ": 1 of 6",
    updatedDate: workbook.updatedDate ? `: ${workbook.updatedDate}` : defaultHeaderDate,
  };
  const isLongTubeWorkbook = `${workbook.fileName || ""} ${workbook.department || ""}`
    .toLowerCase()
    .includes("long tube");
  const referenceTitle = workbook.referenceTitle || (
    isLongTubeWorkbook
      ? "REFERENSI KASUS KECELAKAAN/INSIDEN WAREHOUSE (LONG TUBE) YANG DIJADIKAN DASAR PEMBARUAN HIRADC"
      : "REFERENSI KASUS KECELAKAAN/INSIDEN WAREHOUSE (RAW MATERIAL) YANG DIJADIKAN DASAR PEMBARUAN HIRADC"
  );
  const referenceSubtitle = workbook.referenceSubtitle || (
    isLongTubeWorkbook
      ? "Sumber: Logbook Accident, Logbook Insiden, dan Laporan Investigasi Insiden/Kecelakaan Kerja 2026 (HSE). Kasus kecelakaan lalu lintas (berangkat/pulang kerja) serta kasus strip/coil dan mesin produksi/maintenance di luar aktivitas HIRADC Long Tube tidak dimasukkan."
      : "Sumber: Logbook Kecelakaan Kerja dan Laporan Investigasi Insiden/Kecelakaan Kerja 2026 (HSE)."
  );
  const columnHeaders = workbook.headers || {};
  const query = search.trim().toLowerCase();
  const records = useMemo(() => workbook.records.filter((record) => {
    const matchesRisk = riskFilter === "ALL" ||
      String(record.initialRiskCategory).toUpperCase() === riskFilter;
    const matchesSearch = !query ||
      Object.values(record).some((value) => String(value ?? "").toLowerCase().includes(query));
    return matchesRisk && matchesSearch;
  }), [query, riskFilter, workbook.records]);
  const references = useMemo(() => workbook.references.filter((record) => (
    !query || Object.values(record).some((value) => String(value ?? "").toLowerCase().includes(query))
  )), [query, workbook.references]);
  const fullViewUrl = new URL(window.location.href);
  fullViewUrl.searchParams.set("hiradcView", "full");
  fullViewUrl.searchParams.set("department", workbook.department);
  fullViewUrl.hash = "";

  return (
    <section className="hiradc-workbook">
      <div className="hiradc-workbook-header">
        <div>
          <span className="eyebrow red">DOKUMEN HIRADC</span>
          <h2>{workbook.department}</h2>
          <p>
            {workbook.version ? `Versi ${workbook.version} · ` : ""}
            Update: {workbook.updatedDate || workbook.documentDate || "Tanggal tidak dicantumkan"}
            {" · "}{workbook.records.length} aktivitas
            {" · "}{workbook.references.length} referensi kasus
          </p>
        </div>
        <div className="hiradc-workbook-actions">
          {!fullView && (
            <a
              className="secondary-btn"
              href={fullViewUrl.toString()}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} /> Buka tampilan penuh
            </a>
          )}
          <div className="hiradc-workbook-icon" aria-hidden="true">
            <FileSpreadsheet size={22} />
          </div>
        </div>
      </div>

      <div className="hiradc-workbook-tabs" role="tablist" aria-label="Sheet HIRADC">
        <button
          className={activeSheet === "assessment" ? "active" : ""}
          type="button"
          role="tab"
          aria-selected={activeSheet === "assessment"}
          onClick={() => setActiveSheet("assessment")}
        >
          HIRADC ({workbook.records.length})
        </button>
        <button
          className={activeSheet === "references" ? "active" : ""}
          type="button"
          role="tab"
          aria-selected={activeSheet === "references"}
          onClick={() => setActiveSheet("references")}
        >
          Referensi Kasus ({workbook.references.length})
        </button>
      </div>

      <div className="hiradc-sheet-toolbar">
        <label className="searchbox hiradc-search">
          <Search size={16} />
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={activeSheet === "assessment" ? "Cari area, aktivitas, bahaya..." : "Cari referensi kasus..."}
          />
        </label>
        {activeSheet === "assessment" && (
          <select
            className="hiradc-risk-filter"
            value={riskFilter}
            onChange={(event) => setRiskFilter(event.target.value)}
            aria-label="Filter kategori risiko awal"
          >
            {riskFilters.map((filter) => (
              <option key={filter} value={filter}>
                {filter === "ALL" ? "Semua risiko" : filter}
              </option>
            ))}
          </select>
        )}
        <span className="hiradc-record-count">
          {activeSheet === "assessment"
            ? `${records.length} dari ${workbook.records.length} aktivitas`
            : `${references.length} dari ${workbook.references.length} kasus`}
        </span>
      </div>

      {activeSheet === "assessment" ? (
        <>
          <div className="hiradc-assessment-sheet-scroll">
            <div className="hiradc-excel-heading hiradc-assessment-heading">
              <div className="hiradc-excel-top">
                <div className="hiradc-excel-logo">
                  <img src="/images/SPINDO.jpeg" alt="Logo SPINDO" />
                </div>
                <div className="hiradc-excel-company">{documentHeader.company}</div>
                <div className="hiradc-excel-document-info">
                  <div><span>Form No</span><b>{documentHeader.formNo}</b></div>
                  <div><span>Revision</span><b>{documentHeader.revision}</b></div>
                  <div><span>Date</span><b>{documentHeader.documentDate}</b></div>
                  <div><span>Page</span><b>{documentHeader.page}</b></div>
                </div>
              </div>
              <div className="hiradc-excel-title">HIRADC (HAZARD IDENTIFICATION RISK ASSESMENT &amp; DETERMINING CONTROL)</div>
              <div className="hiradc-excel-meta">
                <div className="hiradc-excel-department"><b>DEPARTMENT</b><span>: {workbook.department}</span></div>
                <div className="hiradc-excel-doc-no"><b>HIRA Doc No (by HSE)</b><span>:</span></div>
                <div className="hiradc-excel-updated"><b>Updated Date</b><span>{documentHeader.updatedDate}</span></div>
              </div>
            </div>
            <div className="hiradc-spreadsheet-scroll hiradc-assessment-scroll">
              <table className="hiradc-spreadsheet hiradc-assessment-table">
                <thead>
                  <tr>
                    <th rowSpan={2}>{columnHeaders.no || "NO"}</th>
                    <th rowSpan={2}>{columnHeaders.area || "Area Kerja"}</th>
                    <th rowSpan={2}>{columnHeaders.activity || "Aktivitas, Peralatan, Lingkungan Kerja, Proses"}</th>
                    <th rowSpan={2}>{columnHeaders.hseAspect || "K3/L"}</th>
                    <th rowSpan={2}>{conditionHeader}</th>
                    <th rowSpan={2}>{columnHeaders.hazards || "Potensi/Aktual Aspek Lingkungan-Bahaya K3"}</th>
                    <th rowSpan={2}>{columnHeaders.regulations || "Peraturan Perundangan Terkait"}</th>
                    <th rowSpan={2}>{columnHeaders.impacts || "Potensi/Aktual Dampak Lingkungan-Risiko K3"}</th>
                    <th rowSpan={2}>{columnHeaders.initialProbability || "Kemungkinan (P)"}</th>
                    <th rowSpan={2}>{columnHeaders.initialSeverity || "Keparahan (S)"}</th>
                    <th rowSpan={2}>{columnHeaders.initialRiskScore || "Tingkat Risiko Awal (PxS)"}</th>
                    <th rowSpan={2}>{columnHeaders.initialRiskCategory || "Kategori Risiko"}</th>
                    <th rowSpan={2}>{columnHeaders.existingControls || "Pengendalian Saat Ini"}</th>
                    <th colSpan={4}>{columnHeaders.residualGroup || "Rest of The Risk"}</th>
                    <th rowSpan={2}>{columnHeaders.additionalControls || "Additional Risk Control"}</th>
                  </tr>
                  <tr>
                    <th>{columnHeaders.residualProbability || "(P)"}</th>
                    <th>{columnHeaders.residualSeverity || "(S)"}</th>
                    <th>{columnHeaders.residualRiskScore || "(PxS)"}</th>
                    <th>{columnHeaders.residualRiskCategory || "Kategori Risiko"}</th>
                  </tr>
                </thead>
                <tbody>
                  {records.length === 0 ? (
                    <tr>
                      <td className="table-empty" colSpan={18}>Tidak ada aktivitas yang cocok.</td>
                    </tr>
                  ) : records.map((record) => (
                    <tr key={record.no}>
                      <td>{record.no}</td>
                      <SpreadsheetText value={record.area} />
                      <SpreadsheetText value={record.activity} />
                      <td>{record.hseAspect || "—"}</td>
                      <td>{record.condition || "—"}</td>
                      <SpreadsheetText value={record.hazards} />
                      <SpreadsheetText value={record.regulations} />
                      <SpreadsheetText value={record.impacts} />
                      <td>{record.initialProbability}</td>
                      <td>{record.initialSeverity}</td>
                      <td className={`hiradc-risk-data ${riskClass(record.initialRiskCategory)}`}>{record.initialRiskScore}</td>
                      <td className={`hiradc-risk-data ${riskClass(record.initialRiskCategory)}`}><SafetyRiskBadge value={record.initialRiskCategory} /></td>
                      <SpreadsheetText value={record.existingControls} />
                      <td>{record.residualProbability}</td>
                      <td>{record.residualSeverity}</td>
                      <td className={`hiradc-risk-data ${riskClass(record.residualRiskCategory)}`}>{record.residualRiskScore}</td>
                      <td className={`hiradc-risk-data ${riskClass(record.residualRiskCategory)}`}><SafetyRiskBadge value={record.residualRiskCategory} /></td>
                      <SpreadsheetText value={record.additionalControls} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="hiradc-excel-heading hiradc-reference-heading">
            <div className="hiradc-excel-title">
              {referenceTitle}
            </div>
            <div className="hiradc-reference-subtitle">
              {referenceSubtitle}
            </div>
          </div>
          <div className="hiradc-spreadsheet-scroll hiradc-reference-scroll">
            <table className="hiradc-spreadsheet hiradc-reference-table">
              <thead>
                <tr>
                  <th>{workbook.referenceHeaders?.no || "No."}</th>
                  <th>{workbook.referenceHeaders?.date || "Tanggal Kejadian"}</th>
                  <th>{workbook.referenceHeaders?.location || "Lokasi"}</th>
                  <th>{workbook.referenceHeaders?.category || "Kategori"}</th>
                  <th>{workbook.referenceHeaders?.summary || "Ringkasan Kejadian"}</th>
                  <th>{workbook.referenceHeaders?.rootCause || "Penyebab Utama (hasil investigasi)"}</th>
                  <th>{workbook.referenceHeaders?.hiradcActivity || "Dituangkan pada Aktivitas HIRADC"}</th>
                  <th>{workbook.referenceHeaders?.relevance || "Relevansi"}</th>
                </tr>
              </thead>
              <tbody>
                {references.length === 0 ? (
                  <tr>
                    <td className="table-empty" colSpan={8}>Tidak ada referensi kasus yang cocok.</td>
                  </tr>
                ) : references.map((record) => (
                  <tr key={record.no}>
                    <td>{record.no}</td>
                    <SpreadsheetText value={record.date} />
                    <SpreadsheetText value={record.location} />
                    <SpreadsheetText value={record.category} />
                    <SpreadsheetText value={record.summary} />
                    <SpreadsheetText value={record.rootCause} />
                    <SpreadsheetText value={record.hiradcActivity} />
                    <SpreadsheetText value={record.relevance} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {workbook.notes && (
        <p className="hiradc-workbook-note">{workbook.notes}</p>
      )}
    </section>
  );
}

function currentDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      if (comma < 0) {
        reject(new Error("File Excel tidak dapat dibaca."));
        return;
      }
      resolve(result.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error("Gagal membaca file Excel."));
    reader.readAsDataURL(file);
  });
}

function HIRADCUploadDialog({ departments, onClose, onUploaded, token, notify }) {
  const [department, setDepartment] = useState("");
  const [documentDate, setDocumentDate] = useState(currentDate);
  const [file, setFile] = useState(null);
  const [parsed, setParsed] = useState(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!file || !department) {
      setParsed(null);
      setParsing(false);
      return undefined;
    }

    let active = true;
    setParsing(true);
    setParsed(null);
    setError("");
    parseHIRADCWorkbook(file, department)
      .then((result) => {
        if (active) setParsed(result);
      })
      .catch((parseError) => {
        if (active) setError(parseError.message);
      })
      .finally(() => {
        if (active) setParsing(false);
      });

    return () => {
      active = false;
    };
  }, [file, department]);

  function chooseFile(event) {
    const selected = event.target.files?.[0] || null;
    setParsed(null);
    setError("");
    if (!selected) {
      setFile(null);
      return;
    }
    if (!/\.xlsx$/i.test(selected.name)) {
      setFile(null);
      setError("Pilih file Excel dengan format .xlsx.");
      event.target.value = "";
      return;
    }
    if (selected.size > 2 * 1024 * 1024) {
      setFile(null);
      setError("Ukuran file maksimal 2 MB.");
      event.target.value = "";
      return;
    }
    setFile(selected);
  }

  async function saveWorkbook(event) {
    event.preventDefault();
    if (!file || !parsed || !department) return;

    setSaving(true);
    setError("");
    try {
      const fileData = await readFileAsBase64(file);
      const saved = await api("hiradc.document.upload", {
        department,
        documentDate,
        fileName: file.name,
        fileData,
        records: parsed.records,
        references: parsed.references,
      }, token);
      if (!saved?.document_id) {
        throw new Error("Backend tidak mengembalikan dokumen HIRADC yang tersimpan.");
      }
      await onUploaded(department, saved, parsed);
      if (notify) notify(`HIRADC ${department} berhasil diunggah sebagai versi ${saved.version}.`);
      onClose();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="riksa-modal-backdrop hiradc-upload-backdrop" role="presentation" onClick={() => !saving && onClose()}>
      <form
        className="table-card hiradc-upload-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hiradc-upload-title"
        onSubmit={saveWorkbook}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="table-toolbar">
          <div>
            <b id="hiradc-upload-title">Upload Workbook HIRADC</b>
            <p className="muted">File asli disimpan privat di Drive; tabelnya divalidasi sebelum disimpan.</p>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} disabled={saving} aria-label="Tutup upload">
            <X size={17} />
          </button>
        </div>

        {error && <div className="hiradc-upload-error" role="alert">{error}</div>}

        <div className="incident-input-grid hiradc-upload-fields">
          <label className="incident-input-field">
            <span>Department *</span>
            <select
              value={department}
              onChange={(event) => setDepartment(event.target.value)}
              required
            >
              <option value="">Pilih department</option>
              {departments.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label className="incident-input-field">
            <span>Tanggal dokumen *</span>
            <input
              type="date"
              value={documentDate}
              onChange={(event) => setDocumentDate(event.target.value)}
              required
            />
          </label>
          <label className="incident-input-field wide">
            <span>File workbook (.xlsx) *</span>
            <input
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={chooseFile}
              required
            />
            <small>Maksimal 2 MB. Gunakan struktur kolom seperti template HIRADC Warehouse.</small>
          </label>
        </div>

        {parsing && (
          <div className="hiradc-upload-result" role="status">
            <RefreshCw size={16} className="spin" /> Membaca dan memvalidasi workbook...
          </div>
        )}
        {parsed && (
          <div className="hiradc-upload-result success" role="status">
            <CheckCircle2 size={17} />
            <span>
              Siap disimpan: <b>{parsed.records.length} aktivitas</b> dan{" "}
              <b>{parsed.references.length} referensi kasus</b> untuk {department}.
            </span>
          </div>
        )}

        <div className="form-actions hiradc-upload-actions">
          <button className="secondary-btn" type="button" onClick={onClose} disabled={saving}>
            Batal
          </button>
          <button
            className="primary-btn compact"
            type="submit"
            disabled={saving || parsing || !parsed}
          >
            <Upload size={15} /> {saving ? "Menyimpan..." : "Upload & Simpan"}
          </button>
        </div>
      </form>
    </div>
  );
}

function formatDocumentDate(value) {
  const date = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export default function HIRADC({ token, user, notify, fullView = false }) {
  const requestedDepartment = fullView
    ? new URLSearchParams(window.location.search).get("department")?.trim() || ""
    : "";
  const [departmentRows, setDepartmentRows] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState("");
  const [selectedWorkbook, setSelectedWorkbook] = useState(null);
  const [loadingDepartments, setLoadingDepartments] = useState(true);
  const [loadingDocuments, setLoadingDocuments] = useState(true);
  const [loadingWorkbook, setLoadingWorkbook] = useState(false);
  const [departmentError, setDepartmentError] = useState("");
  const [documentError, setDocumentError] = useState("");
  const [workbookError, setWorkbookError] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [search, setSearch] = useState("");
  const [riskFilter, setRiskFilter] = useState("ALL");
  const isAdmin = user?.role === "ADMIN";

  const loadDepartments = useCallback(async () => {
    setLoadingDepartments(true);
    try {
      const result = await api("master.getAll", {}, token);
      if (!Array.isArray(result?.departments)) {
        throw new Error("Daftar department tidak ditemukan di Master Data.");
      }
      setDepartmentRows(result.departments);
      setDepartmentError("");
    } catch (error) {
      setDepartmentRows([]);
      setDepartmentError(error.message);
    } finally {
      setLoadingDepartments(false);
    }
  }, [token]);

  const loadDocuments = useCallback(async () => {
    setLoadingDocuments(true);
    try {
      const result = await api("hiradc.documents.list", {}, token);
      if (!Array.isArray(result)) {
        throw new Error("Format daftar dokumen HIRADC dari backend tidak valid.");
      }
      setDocuments(result);
      setDocumentError("");
    } catch (error) {
      setDocuments([]);
      setDocumentError(error.message);
    } finally {
      setLoadingDocuments(false);
    }
  }, [token]);

  useEffect(() => {
    if (!fullView) loadDepartments();
    loadDocuments();
  }, [fullView, loadDepartments, loadDocuments]);

  const departments = useMemo(() => {
    const names = new Map(
      DEFAULT_DEPARTMENTS.map((name) => [normalizeDepartmentName(name), name])
    );
    departmentRows.map(getDepartmentName).filter(Boolean).forEach((name) => {
      const key = normalizeDepartmentName(name);
      if (!names.has(key)) names.set(key, name);
    });
    return [...names.values()];
  }, [departmentRows]);

  const openDepartment = useCallback(async (name) => {
    setSelectedDepartment(name);
    setSelectedWorkbook(null);
    setWorkbookError("");
    setSearch("");
    setRiskFilter("ALL");

    const uploaded = documents.find((document) => (
      normalizeDepartmentName(document.department) === normalizeDepartmentName(name)
    ));
    if (!uploaded) {
      if (isWarehouseDepartment(name)) setSelectedWorkbook(warehouseHIRADC);
      return;
    }

    setLoadingWorkbook(true);
    try {
      const result = await api("hiradc.document.get", { department: name }, token);
      if (
        !result?.document ||
        !Array.isArray(result.records) ||
        !Array.isArray(result.references)
      ) {
        throw new Error("Format dokumen HIRADC dari backend tidak valid.");
      }
      setSelectedWorkbook({
        ...result.document,
        documentDate: formatDocumentDate(result.document.documentDate),
        updatedDate: formatDocumentDate(result.document.documentDate),
        records: result.records,
        references: result.references,
        notes: "",
      });
    } catch (error) {
      setWorkbookError(error.message);
    } finally {
      setLoadingWorkbook(false);
    }
  }, [documents, token]);

  useEffect(() => {
    if (fullView && requestedDepartment && !loadingDocuments) {
      openDepartment(requestedDepartment);
    }
  }, [fullView, requestedDepartment, loadingDocuments, openDepartment]);

  function refreshAll() {
    loadDepartments();
    loadDocuments();
  }

  function handleUploaded(department, saved, parsed) {
    setDocuments((current) => [
      saved,
      ...current.filter((document) => (
        normalizeDepartmentName(document.department) !== normalizeDepartmentName(department)
      )),
    ]);
    setSelectedDepartment(department);
    setSelectedWorkbook({
      ...saved,
      documentDate: formatDocumentDate(saved.documentDate),
      updatedDate: formatDocumentDate(saved.documentDate),
      records: parsed.records,
      references: parsed.references,
      headers: parsed.headers,
      documentHeader: parsed.documentHeader,
      referenceHeaders: parsed.referenceHeaders,
      referenceTitle: parsed.referenceTitle,
      referenceSubtitle: parsed.referenceSubtitle,
      notes: "",
    });
    setWorkbookError("");
    setSearch("");
    setRiskFilter("ALL");
  }

  if (fullView) {
    const appUrl = `${window.location.origin}${window.location.pathname}`;
    const waitingForWorkbook = loadingDocuments ||
      loadingWorkbook ||
      (!selectedDepartment && !workbookError && !documentError);

    return (
      <main className="hiradc-full-view">
        <header className="hiradc-full-view-header">
          <div>
            <span className="eyebrow red">DOKUMEN HIRADC / IBPR</span>
            <h1>{requestedDepartment || "Tampilan penuh"}</h1>
            <p>Tampilan workbook diperluas untuk membaca seluruh tabel.</p>
          </div>
          <a className="secondary-btn" href={appUrl}>
            <ArrowLeft size={14} /> Kembali ke aplikasi
          </a>
        </header>

        {!requestedDepartment ? (
          <div className="empty-state">Department dokumen tidak ditemukan pada alamat halaman.</div>
        ) : waitingForWorkbook ? (
          <div className="empty-state">Memuat dokumen {requestedDepartment}...</div>
        ) : selectedWorkbook ? (
          <HIRADCWorkbook
            workbook={selectedWorkbook}
            search={search}
            setSearch={setSearch}
            riskFilter={riskFilter}
            setRiskFilter={setRiskFilter}
            fullView
          />
        ) : (
          <section className="hiradc-unavailable">
            <span className="hiradc-unavailable-icon"><ShieldAlert size={25} /></span>
            <h2>{requestedDepartment}</h2>
            <p>Dokumen HIRADC gagal dibuka.</p>
            <small>
              {workbookError || documentError || "Dokumen tidak tersedia untuk department ini."}
            </small>
          </section>
        )}
      </main>
    );
  }

  return (
    <>
      <div className="page-heading hiradc-page-heading">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>HIRADC / IBPR</h1>
          <p>Dokumen identifikasi bahaya dan penilaian risiko per department.</p>
        </div>
        <div className="hiradc-heading-actions">
          {isAdmin && (
            <button className="secondary-btn" type="button" onClick={() => setShowUpload(true)}>
              <Upload size={15} /> Upload HIRADC
            </button>
          )}
          {selectedDepartment ? (
            <button
              className="secondary-btn"
              type="button"
              onClick={() => {
                setSelectedDepartment("");
                setSelectedWorkbook(null);
                setWorkbookError("");
              }}
            >
              <ArrowLeft size={15} /> Semua Department
            </button>
          ) : (
            <button
              className="secondary-btn"
              type="button"
              onClick={refreshAll}
              disabled={loadingDepartments || loadingDocuments}
            >
              <RefreshCw size={15} /> {loadingDepartments || loadingDocuments ? "Memuat..." : "Refresh"}
            </button>
          )}
        </div>
      </div>

      {documentError && (
        <div className="dashboard-data-error hiradc-backend-error" role="alert">
          Gagal memuat dokumen HIRADC dari backend: {documentError}
          <button className="text-action" type="button" onClick={loadDocuments} disabled={loadingDocuments}>
            {loadingDocuments ? "Memuat..." : "Coba lagi"}
          </button>
        </div>
      )}

      {selectedDepartment ? (
        loadingWorkbook ? (
          <div className="empty-state">Memuat dokumen {selectedDepartment}...</div>
        ) : selectedWorkbook ? (
          <HIRADCWorkbook
            workbook={selectedWorkbook}
            search={search}
            setSearch={setSearch}
            riskFilter={riskFilter}
            setRiskFilter={setRiskFilter}
          />
        ) : (
          <section className="hiradc-unavailable">
            <span className="hiradc-unavailable-icon"><ShieldAlert size={25} /></span>
            <h2>{selectedDepartment}</h2>
            <p>{workbookError ? "Dokumen HIRADC gagal dibuka." : "File HIRADC untuk department ini belum tersedia."}</p>
            <small>
              {workbookError || `File yang tersedia saat ini adalah ${warehouseHIRADC.department}. Admin dapat mengunggah workbook untuk department ini.`}
            </small>
          </section>
        )
      ) : (
        <>
          <section className="module-intro hiradc-intro">
            <div>
              <h3>Pilih Department</h3>
              <p>
                Buka department untuk melihat dokumen HIRADC. Daftar department berasal dari Master Data.
              </p>
            </div>
            <span className="hiradc-department-total">
              {loadingDepartments ? "Memuat..." : `${departments.length} department`}
            </span>
          </section>

          {departmentError && (
            <div className="dashboard-data-error" role="alert">
              Gagal memuat daftar department: {departmentError}
            </div>
          )}

          {!loadingDepartments && departments.length === 0 ? (
            <div className="empty-state">Belum ada department di Master Data.</div>
          ) : (
            <DepartmentCards
              departments={departments}
              documents={documents}
              disabled={loadingDepartments || loadingDocuments}
              onSelect={openDepartment}
            />
          )}
        </>
      )}

      {showUpload && (
        <HIRADCUploadDialog
          departments={departments}
          onClose={() => setShowUpload(false)}
          onUploaded={handleUploaded}
          token={token}
          notify={notify}
        />
      )}
    </>
  );
}
