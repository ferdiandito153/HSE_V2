import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  ClipboardList,
  FileCheck2,
  FilePlus2,
  Printer,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { api } from "../api";

const WORK_TYPES = [
  "Kerja panas",
  "Kerja dingin",
  "Galian",
  "Ruang terbatas",
  "Instalasi listrik atau mesin",
  "Bekerja di ketinggian",
  "Lain-lain",
];

const SIKA_HAZARDS = [
  "Tekanan gas",
  "Ledakan",
  "Kebakaran",
  "Arus listrik",
  "Cuaca",
  "Kebisingan",
  "Korosif",
  "Radiasi",
  "Peralatan bergerak",
  "Bahaya jatuh",
  "Kekurangan oksigen",
  "Bahaya terjepit",
  "Keracunan",
  "Pengangkatan",
  "Perancah",
  "Pekerjaan pihak ke-3",
];

const SIKA_REQUIREMENTS = [
  "Job Safety Analysis",
  "Rencana HSE",
  "Pemadam Api",
  "Kelengkapan dan kesiapan alat kerja",
  "Pasokan udara",
  "Ventilasi",
  "Scaffolding",
  "APD",
  "Inert purging",
  "Stand by man",
  "Full body harness",
  "Pengawasan",
  "Pembatas",
  "Alat bantu pernafasan",
  "Pengukuran gas",
  "Pembilasan dengan air",
  "Grounding",
  "Persyaratan lainnya",
];

const TODAY = new Date().toISOString().slice(0, 10);

function emptyJsa() {
  return {
    jobName: "",
    workTypes: [],
    company: "",
    workers: [],
    jobDate: TODAY,
    location: "",
    otherWorkType: "",
    steps: [{ stage: "", hazard: "", control: "", responsible: "" }],
    signoffs: {
      personInCharge: "",
      supervisor: "",
      processOwner: "",
      positions: { personInCharge: "", supervisor: "", processOwner: "" },
    },
  };
}

function getPermitDraft(jsa, user) {
  return {
    jobName: jsa.jobName || "",
    company: jsa.company || "",
    location: jsa.location || "",
    description: jsa.jobName || "",
    startDate: jsa.jobDate || TODAY,
    endDate: jsa.jobDate || TODAY,
    workTypes: [...(jsa.workTypes || [])],
    otherWorkType: jsa.otherWorkType || "",
    workers: [...(jsa.workers || [])],
    hazards: [],
    otherHazard: (jsa.steps || []).map((step) => step.hazard).filter(Boolean).join("; "),
    requirements: ["Job Safety Analysis", "APD"],
    otherRequirement: "",
    supervision: "",
    restriction: "",
    applicantName: jsa.signoffs?.personInCharge || user?.full_name || user?.username || "",
    processOwner: jsa.signoffs?.processOwner || "",
    hseApprover: user?.full_name || user?.username || "",
    fieldValidation: "",
  };
}

function formatDate(value) {
  if (!value) return "â€”";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function statusLabel(status) {
  return {
    DRAFT: "Draft",
    SUBMITTED: "Menunggu tinjauan HSE",
    NEEDS_REVISION: "Perlu revisi",
    PERMIT_ISSUED: "PTM diterbitkan",
  }[status] || status || "â€”";
}

function statusClass(status) {
  return String(status || "").toLowerCase().replace(/_/g, "-");
}

function updateArrayItem(items, index, value) {
  return items.map((item, itemIndex) => itemIndex === index ? value : item);
}

function Field({ label, value, onChange, type = "text", required = false, multiline = false, rows = 3 }) {
  return (
    <label className="jsa-field">
      <span>{label}{required && <i> *</i>}</span>
      {multiline ? (
        <textarea value={value || ""} onChange={(event) => onChange(event.target.value)} rows={rows} />
      ) : (
        <input type={type} value={value || ""} onChange={(event) => onChange(event.target.value)} required={required} />
      )}
    </label>
  );
}

function CheckboxGroup({ options, value, onChange, columns = 3 }) {
  const selected = value || [];
  return (
    <div className="jsa-check-grid" style={{ "--jsa-columns": columns }}>
      {options.map((option) => (
        <label className="jsa-check" key={option}>
          <input
            type="checkbox"
            checked={selected.includes(option)}
            onChange={() => onChange(
              selected.includes(option)
                ? selected.filter((item) => item !== option)
                : [...selected, option]
            )}
          />
          <span>{option}</span>
        </label>
      ))}
    </div>
  );
}

function DocumentHeader({ title, formNo, revision, page, formDate = "" }) {
  return (
    <header className="jsa-document-header">
      <div className="jsa-document-logo">
        <img src="/images/SPINDO.jpeg" alt="Logo PT SPINDO" />
      </div>
      <div className="jsa-document-company">
        <b>PT STEEL PIPE INDUSTRY OF INDONESIA Tbk</b>
        <strong>(PT SPINDO Tbk)</strong>
      </div>
      <div className="jsa-document-meta">
        <span>No. Form <b>: {formNo}</b></span>
        <span>Revisi <b>: {revision}</b></span>
        {formDate && <span>Tanggal <b>: {formDate}</b></span>}
        <span>Halaman <b>: {page}</b></span>
      </div>
      <h2>{title}</h2>
    </header>
  );
}

function PrintJsa({ record }) {
  const jsa = record.jsa;
  const workers = jsa.workers || [];
  const workerRows = Math.max(workers.length, 3);
  const signatures = [
    ["Penanggung jawab Pekerjaan", "Person in Charge of Work", jsa.signoffs?.personInCharge, jsa.signoffs?.positions?.personInCharge],
    ["Pengawas Pekerjaan", "Supervisor", jsa.signoffs?.supervisor, jsa.signoffs?.positions?.supervisor],
    ["Pemilik Proses SKF", "SKF Process Owner", jsa.signoffs?.processOwner, jsa.signoffs?.positions?.processOwner],
  ];

  return (
    <article className="jsa-document jsa-one-page">
      <DocumentHeader title="FORM JSA (JOB SAFETY ANALYSIS)" formNo="HRD/HR/93" revision="0" page="1 dari 1" />
      <div className="jsa-doc-job-grid">
        <div className="jsa-doc-job-row">
          <b>Nama Pekerjaan*</b><span>{jsa.jobName}</span>
          <b>Nomor JSA</b><span>{record.jsa_no}</span>
        </div>
        <div className="jsa-doc-job-row">
          <b>Jenis Pekerjaan*</b><span>{(jsa.workTypes || []).join(", ")}{jsa.otherWorkType ? `: ${jsa.otherWorkType}` : ""}</span>
          <b>Nama Perusahaan</b><span>{jsa.company}</span>
        </div>
        <div className="jsa-doc-worker-grid">
          <b style={{ gridRow: `1 / span ${workerRows}` }}>Nama Pekerja*</b>
          {workers.map((worker, index) => <span key={index} style={{ gridColumn: 2, gridRow: index + 1 }}>{index + 1}. {worker}</span>)}
          {Array.from({ length: workerRows - workers.length }, (_, index) => (
            <span key={`worker-empty-${index}`} aria-hidden="true" style={{ gridColumn: 2, gridRow: workers.length + index + 1 }} />
          ))}
          <b style={{ gridColumn: 3, gridRow: 1 }}>Tanggal Pekerjaan</b><span style={{ gridColumn: 4, gridRow: 1 }}>{formatDate(jsa.jobDate)}</span>
          <b style={{ gridColumn: 3, gridRow: 2 }}>Lokasi Pekerjaan</b><span style={{ gridColumn: 4, gridRow: 2 }}>{jsa.location}</span>
          {Array.from({ length: workerRows - 2 }, (_, index) => (
            <Fragment key={`job-empty-${index}`}>
              <span aria-hidden="true" style={{ gridColumn: 3, gridRow: index + 3 }} />
              <span aria-hidden="true" style={{ gridColumn: 4, gridRow: index + 3 }} />
            </Fragment>
          ))}
        </div>
      </div>
      <table className="jsa-doc-table">
        <thead><tr><th>No.</th><th>Tahapan Pekerjaan<br /><i>Stages of Work</i></th><th>Potensi Bahaya<br /><i>Potential Hazard</i></th><th>Upaya Pengendalian<br /><i>Control Efforts</i></th><th>Penanggung Jawab<br /><i>Responsible Person</i></th></tr></thead>
        <tbody>
          {(jsa.steps || []).map((step, index) => (
            <tr key={index}><td>{index + 1}</td><td>{step.stage}</td><td>{step.hazard}</td><td>{step.control}</td><td>{step.responsible}</td></tr>
          ))}
          {!(jsa.steps || []).length && <tr><td colSpan="5">â€”</td></tr>}
        </tbody>
      </table>
      <div className="jsa-doc-note">
        <span>* - Kerja panas</span><span>- Ruang terbatas</span>
        <span>- Kerja dingin</span><span>- Instalasi listrik/Mesin</span>
        <span>- Galian</span>
      </div>
      <div className="jsa-doc-signatures">
        {signatures.map(([title, translation, name, position]) => (
          <div key={title}>
            <b>{title}</b><i>{translation}</i>
            <span className="jsa-doc-signature-space" />
            <span>Nama : {name || ""}</span>
            <span>Jabatan : {position || ""}</span>
          </div>
        ))}
      </div>
    </article>
  );
}

function PrintSika({ record }) {
  const jsa = record.jsa || {};
  const permit = record.permit || {};
  const completion = permit.completion || {};
  const workers = permit.workers?.length ? permit.workers : (jsa.workers || []);
  const has = (items, value) => (items || []).includes(value);
  const approvals = [
    {
      role: "Vendor/Mandor",
      name: permit.applicantName || "",
      position: permit.applicantPosition || "",
    },
    {
      role: "Pemilik Proses SKF",
      name: permit.processOwner || "",
      position: permit.processOwnerPosition || "",
    },
    {
      role: "HSE SKF",
      name: permit.issuedBy || permit.hseApprover || "",
      position: permit.hsePosition || "HSE",
    },
  ];

  const hazardColumns = [
    ["Tekanan gas", "Ledakan", "Kebakaran", "Arus listrik", "Cuaca"],
    ["Kebisingan", "Korosif", "Radiasi", "Peralatan bergerak", "Bahaya jatuh"],
    ["Kekurangan oksigen", "Bahaya terjepit", "Keracunan", "Pengangkatan", "Perancah"],
    ["Pekerjaan pihak ke-3"],
  ];
  const requirementColumns = [
    ["Job Safety Analysis", "Rencana HSE", "Pemadam Api", "Kelengkapan dan kesiapan alat kerja", "Pasokan udara", "Ventilasi", "Scaffolding"],
    ["APD", "Inert purging", "Stand by man", "Full body harness", "Pengawasan", "Pembatas", "Grounding"],
    ["Alat bantu pernafasan", "Pengukuran gas", "Pembilasan dengan air", "Persyaratan lainnya"],
  ];

  return (
    <>
      <article className="jsa-document jsa-two-page sika-print-page sika-page-one">
        <DocumentHeader title="PERMIT TO WORK" formNo="HRD/HR/94" revision="2" formDate="15/04/2024" page="1 dari 2" />

        <section className="sika-ref-job-grid">
          <div className="sika-ref-work">
            <div className="sika-ref-work-head"><b>Deskripsi Pekerjaan</b><b>Beri Checklist (âˆš)</b></div>
            {WORK_TYPES.filter((type) => type !== "Lain-lain").map((type) => (
              <div className="sika-ref-work-row" key={type}>
                <span>{type === "Kerja panas" ? "Kerja Panas/ hot work" :
                  type === "Kerja dingin" ? "Kerja dingin/ cold work" :
                  type === "Galian" ? "Galian/ Excavation" :
                  type === "Ruang terbatas" ? "Ruang terbatas/ Confined space" :
                  type === "Instalasi listrik atau mesin" ? "Instalasi listrik atau Mesin" :
                  "Di ketinggian"}</span>
                <b>{has(permit.workTypes, type) ? "âˆš" : ""}</b>
              </div>
            ))}
            <div className="sika-ref-work-other">
              <span>Lain-lain :</span><span>{permit.otherWorkType || ""}</span>
            </div>
          </div>

          <div className="sika-ref-job-details">
            <div className="sika-ref-permit-no"><b>Nomor Ijin</b><span>: {permit.permitNo || ""}</span></div>
            {[
              ["Nama Pekerjaan", permit.jobName || jsa.jobName],
              ["Perusahaan/Vendor", permit.company || jsa.company],
              ["Lokasi Pekerjaan", permit.location || jsa.location],
              ["Tanggal Mulai", formatDate(permit.startDate)],
              ["Tanggal Selesai", formatDate(permit.endDate)],
            ].map(([label, value]) => (
              <div className="sika-ref-detail-row" key={label}><b>{label}</b><span>: {value || ""}</span></div>
            ))}
          </div>
        </section>

        <section className="sika-ref-section sika-ref-hazard-section">
          <h3>Bahaya pada Saat Melakukan Pekerjaan</h3>
          <div className="sika-ref-hazard-grid">
            {hazardColumns.map((column, index) => (
              <div className="sika-ref-check-column" key={index}>
                {column.map((hazard) => (
                  <div key={hazard}><b>{has(permit.hazards, hazard) ? "â– " : "â–¡"}</b><span>{hazard}</span></div>
                ))}
                {index === 3 && (
                  <div className="sika-ref-other-hazard"><b>Bahaya lain :</b><span>{permit.otherHazard || ""}</span></div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="sika-ref-section sika-ref-requirement-section">
          <h3>Persyaratan</h3>
          <div className="sika-ref-requirement-grid">
            {requirementColumns.map((column, index) => (
              <div className="sika-ref-check-column" key={index}>
                {column.map((item) => (
                  <div key={item}>
                    <b>{has(permit.requirements, item) ? "â– " : "â–¡"}</b>
                    <span>{item}{item === "Persyaratan lainnya" && permit.otherRequirement ? `: ${permit.otherRequirement}` : ""}</span>
                  </div>
                ))}
                {index === 2 && (
                  <div className="sika-ref-requirement-extra">
                    <span>: {permit.supervision || ".................................."}</span>
                    <span>: {permit.restriction || ".................................."}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <p className="sika-ref-note">
          <b>CATATAN:</b> Pemilik Izin wajib melakukan konfirmasi kepada HSE apabila terjadi perubahan dalam aktivitas
          pekerjaan yang sebelumnya belum tercakup dalam JSA yang diajukan untuk dilakukan update izin kerja.
        </p>

        <section className="sika-ref-approval-wrap">
          <div className="sika-ref-approval-top">
            <div className="sika-ref-approval-main-title">Diajukan</div>
            <div className="sika-ref-approval-subtitle">Vendor/Mandor</div>
            <div className="sika-ref-approval-subtitle">Pemilik Proses SKF</div>
            <div className="sika-ref-approval-data">
              <div className="sika-ref-approval-fields">
                <p><span>Nama</span><b>: {approvals[0].name}</b></p>
                <p><span>Jabatan</span><b>: {approvals[0].position}</b></p>
                <p><span>Tanggal/Waktu</span><b>: {formatDate(permit.issueDate)}</b></p>
                <p><span>Tanda Tangan</span><b>:</b></p>
              </div>
            </div>
            <div className="sika-ref-approval-data">
              <div className="sika-ref-approval-fields">
                <p><span>Nama</span><b>: {approvals[1].name}</b></p>
                <p><span>Jabatan</span><b>: {approvals[1].position}</b></p>
                <p><span>Tanggal/Waktu</span><b>: {formatDate(permit.issueDate)}</b></p>
                <p><span>Tanda Tangan</span><b>:</b></p>
              </div>
            </div>
          </div>

          <div className="sika-ref-approval-bottom">
            <div className="sika-ref-approval-bottom-title">Disetujui</div>
            <div className="sika-ref-approval-bottom-title">Catatan</div>
            <div className="sika-ref-approval-hse">
              <div className="sika-ref-approval-subtitle">HSE SKF</div>
              <div className="sika-ref-approval-fields sika-ref-hse-fields">
                <p><span>Nama</span><b>: {approvals[2].name}</b></p>
                <p><span>Jabatan</span><b>: {approvals[2].position}</b></p>
                <p><span>Tanggal/Waktu</span><b>: {formatDate(permit.issueDate)}</b></p>
                <p><span>Tanda Tangan</span><b>:</b></p>
              </div>
            </div>
            <div className="sika-ref-approval-notes">{permit.notes || ""}</div>
          </div>
        </section>
      </article>

      <article className="jsa-document jsa-two-page sika-print-page sika-page-two">
        <DocumentHeader title="PERMIT TO WORK" formNo="HRD/HR/94" revision="1" formDate="01/09/2022" page="2 dari 2" />

        <section className="sika-ref-worker-area">
          <div className="sika-ref-worker-label">Nama Pekerja :</div>
          <div className="sika-ref-worker-rows">
            {Array.from({ length: Math.max(workers.length, 6) }, (_, index) => (
              <div key={index}><span>{workers[index] || ""}</span><span></span><span></span><span></span></div>
            ))}
          </div>
        </section>

        <p className="sika-ref-declaration">
          Saya telah mengerti pekerjaan yang akan dilakukan beserta bahaya dan risikonya dan akan melakukan control yang
          direkomendasikan serta akan memastikan pekerjaan dilaksanakan dengan aman.
        </p>

        <section className="sika-ref-validation">
          <h3>Validasi dilapangan</h3>
          <div className="sika-ref-validation-descriptions">
            <p>Yang bertanda tangan dibawah ini sudah memastikan bahwa tindakan pencegahan yang diperlukan telah terpenuhi untuk memulai pekerjaan.</p>
            <p>Saya menerima persyaratan ijin kerja ini dan menyatakan siap melakukan pekerjaan dengan melakukan persyaratan tersebut.</p>
            <p>Persetujuan ijin kerja lembur</p>
          </div>
          <div className="sika-ref-validation-head">
            {["Tanggal", "Jam", "Nama", "Tanda Tangan", "Tanggal", "Jam", "Nama", "Tanda Tangan", "Jam", "Tanda Tangan"].map((label, index) => (
              <b key={index}>{label}</b>
            ))}
          </div>
          <div className="sika-ref-validation-subhead">
            {["", "", "", "", "", "", "", "", "HSE", "Vendor/Mandor"].map((label, index) => <b key={index}>{label}</b>)}
          </div>
          {Array.from({ length: 6 }, (_, row) => (
            <div className="sika-ref-validation-row" key={row}>
              {Array.from({ length: 10 }, (_, col) => (
                <span key={col}>
                  {row === 0 && col === 0 ? formatDate(permit.issueDate) :
                    row === 0 && col === 2 ? (permit.issuedBy || permit.hseApprover || "") :
                    row === 0 && col === 4 ? formatDate(permit.issueDate) :
                    row === 0 && col === 6 ? (permit.applicantName || "") : ""}
                </span>
              ))}
            </div>
          ))}
        </section>

        <section className="sika-ref-completion">
          <h3>Penyelesaian Ijin Kerja</h3>
          <p>Saya menyatakan pekerjaan yang tercantum pada ijin kerja bahwa :</p>
          <div className="sika-ref-completion-options">
            <span>{completion.outcome === "COMPLETED" ? "â˜‘" : "â–¡"} Pekerjaan yang disebutkan diatas sepenuhnya telah selesai</span>
            <span>{completion.outcome === "CONTINUED" ? "â˜‘" : "â–¡"} Pekerjaan belum selesai dan akan dilanjutkan dengan ijin kerja baru</span>
          </div>
          <div className="sika-ref-completion-date">
            <span>Tanggal&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: {formatDate(completion.date)}</span>
            <span>Jam&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: {completion.time || ""}</span>
          </div>
          <div className="sika-ref-completion-sign">
            <div className="sika-ref-sign-heading sika-ref-sign-reported">Dilaporkan</div>
            <div className="sika-ref-sign-heading">Disetujui</div>
            <div className="sika-ref-signature-space"></div>
            <div className="sika-ref-signature-space"></div>
            <div className="sika-ref-signature-space"></div>
            <div className="sika-ref-sign-name">{completion.reportedBy || approvals[0].name}</div>
            <div className="sika-ref-sign-name">{approvals[1].name}</div>
            <div className="sika-ref-sign-name">{completion.approvedBy || approvals[2].name}</div>
            <div className="sika-ref-sign-position">{approvals[0].position || "Pelaksana"}</div>
            <div className="sika-ref-sign-position">{approvals[1].position || "OHS Staff"}</div>
            <div className="sika-ref-sign-position">{approvals[2].position || "HSE"}</div>
          </div>
          {completion.notes && <p className="sika-ref-completion-note">Catatan : {completion.notes}</p>}
        </section>
      </article>
    </>
  );
}

export default function JobSafety({ user, token, notify }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState("list");
  const [editingId, setEditingId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [form, setForm] = useState(emptyJsa);
  const [permitForm, setPermitForm] = useState(null);
  const [reviewComment, setReviewComment] = useState("");
  const [completionForm, setCompletionForm] = useState({
    outcome: "COMPLETED",
    date: TODAY,
    time: "",
    reportedBy: "",
    notes: "",
  });
  const [printRecord, setPrintRecord] = useState(null);
  const [saving, setSaving] = useState(false);
  const isHse = ["HSE", "ADMIN"].includes(String(user?.role || "").toUpperCase());

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api("jsa.list", {}, token);
      if (!Array.isArray(result)) throw new Error("Format data JSA/PTM dari backend tidak valid.");
      setRecords(result);
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadRecords(); }, [loadRecords]);

  const selectedRecord = useMemo(
    () => records.find((item) => item.jsa_id === selectedId) || null,
    [records, selectedId]
  );

  function startNew() {
    setEditingId("");
    setForm(emptyJsa());
    setMode("edit");
  }

  function editRecord(record) {
    setEditingId(record.jsa_id);
    setForm({
      ...emptyJsa(),
      ...record.jsa,
      signoffs: {
        ...emptyJsa().signoffs,
        ...(record.jsa.signoffs || {}),
        positions: { ...emptyJsa().signoffs.positions, ...(record.jsa.signoffs?.positions || {}) },
      },
      workers: [...(record.jsa.workers || [])],
      steps: record.jsa.steps?.length ? record.jsa.steps : emptyJsa().steps,
    });
    setMode("edit");
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateSignoff(field, value, position = false) {
    setForm((current) => ({
      ...current,
      signoffs: {
        ...current.signoffs,
        [position ? "positions" : field]: position
          ? { ...current.signoffs.positions, [field]: value }
          : value,
      },
    }));
  }

  function addWorker() {
    updateForm("workers", [...form.workers, ""]);
  }

  function addStep() {
    updateForm("steps", [...form.steps, { stage: "", hazard: "", control: "", responsible: "" }]);
  }

  async function saveJsa(event, submit) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const saved = await api("jsa.save", { jsa_id: editingId, jsa: form }, token);
      setEditingId(saved.jsa_id);
      if (submit) await api("jsa.submit", { jsa_id: saved.jsa_id }, token);
      await loadRecords();
      setSelectedId(saved.jsa_id);
      setMode("detail");
              notify(submit ? "JSA berhasil dikirim ke HSE." : "Draft JSA berhasil disimpan.");
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  async function submitExisting(record) {
    setSaving(true);
    setError("");
    try {
      await api("jsa.submit", { jsa_id: record.jsa_id }, token);
      await loadRecords();
      notify("JSA berhasil dikirim ke HSE.");
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setSaving(false);
    }
  }

  async function returnForRevision(record) {
    if (!reviewComment.trim()) {
      setError("Isi catatan revisi sebelum mengembalikan JSA.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await api("jsa.review", { jsa_id: record.jsa_id, comment: reviewComment }, token);
      await loadRecords();
      setReviewComment("");
      notify("JSA dikembalikan kepada pengaju untuk direvisi.");
    } catch (reviewError) {
      setError(reviewError.message);
    } finally {
      setSaving(false);
    }
  }

  async function issuePermit(event) {
    event.preventDefault();
    if (!selectedRecord || !permitForm) return;
    setSaving(true);
    setError("");
    try {
      await api("ptm.issue", { jsa_id: selectedRecord.jsa_id, permit: permitForm }, token);
      await loadRecords();
      notify("PTM berhasil diterbitkan oleh HSE.");
    } catch (issueError) {
      setError(issueError.message);
    } finally {
      setSaving(false);
    }
  }

  async function closePermit(event) {
    event.preventDefault();
    if (!selectedRecord?.permit?.permit_id) return;
    setSaving(true);
    setError("");
    try {
      await api("ptm.close", {
        permit_id: selectedRecord.permit.permit_id,
        completion: completionForm,
      }, token);
      await loadRecords();
      notify("Penyelesaian PTM berhasil dicatat.");
    } catch (closeError) {
      setError(closeError.message);
    } finally {
      setSaving(false);
    }
  }

  function printDocument(record, type) {
    setPrintRecord({ ...record, printType: type });
    window.setTimeout(() => window.print(), 150);
  }

  const visibleRecords = records;
  const counts = {
    total: records.length,
    waiting: records.filter((item) => item.status === "SUBMITTED").length,
    revision: records.filter((item) => item.status === "NEEDS_REVISION").length,
    permit: records.filter((item) => item.status === "PERMIT_ISSUED").length,
  };

  return (
    <div className="jsa-module">
      {printRecord && (
        <div className={`print-area ${printRecord.printType === "sika" ? "sika-print-area" : ""}`}>
          {printRecord.printType === "jsa"
            ? <PrintJsa record={printRecord} />
            : <PrintSika record={printRecord} />}
        </div>
      )}
      <div className="page-heading">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>JSA &amp; PTM</h1>
          <p>Analisis keselamatan oleh vendor dan HSE, dilanjutkan dengan penerbitan permit to work.</p>
        </div>
        {mode !== "list" ? (
          <button className="secondary-btn" type="button" onClick={() => { setMode("list"); setError(""); }}>
            <ArrowLeft size={15} /> Kembali ke daftar
          </button>
        ) : (
          <button className="primary-btn compact" type="button" onClick={startNew}>
            <FilePlus2 size={16} /> Buat JSA
          </button>
        )}
      </div>

      <div className="jsa-flow">
        <div><span>1</span><b>Vendor &amp; HSE mengisi JSA</b></div>
        <i />
        <div><span>2</span><b>HSE meninjau analisis</b></div>
        <i />
        <div><span>3</span><b>HSE menerbitkan PTM</b></div>
      </div>

      {error && <div className="jsa-error" role="alert">{error}</div>}

      {mode === "list" && (
        <>
          <div className="jsa-stats">
            <div><span>Total JSA</span><b>{counts.total}</b></div>
            <div><span>Menunggu HSE</span><b>{counts.waiting}</b></div>
            <div><span>Perlu Revisi</span><b>{counts.revision}</b></div>
            <div><span>PTM Terbit</span><b>{counts.permit}</b></div>
          </div>
          <section className="jsa-list-panel">
            <div className="jsa-list-heading">
              <div><h2>Daftar Analisis &amp; Izin Kerja</h2><p>JSA yang telah dibuat beserta status tinjauan dan izin PTM.</p></div>
              <button type="button" className="secondary-btn" onClick={loadRecords}>Muat ulang</button>
            </div>
            {loading ? <div className="jsa-empty">Memuat daftar JSA...</div> : visibleRecords.length === 0 ? (
              <div className="jsa-empty"><ClipboardList size={26} /><b>Belum ada JSA</b><span>Buat JSA untuk mulai proses penilaian dan izin kerja.</span></div>
            ) : (
              <div className="jsa-record-list">
                {visibleRecords.map((record) => (
                  <article className="jsa-record" key={record.jsa_id}>
                    <div className="jsa-record-icon"><FileCheck2 size={19} /></div>
                    <div className="jsa-record-info">
                      <b>{record.jsa?.jobName || "Pekerjaan tanpa nama"}</b>
                      <span>{record.jsa_no} Â· {record.jsa?.company || "Vendor belum diisi"}</span>
                      <small>{record.jsa?.location || "Lokasi belum diisi"} Â· {formatDate(record.jsa?.jobDate)}</small>
                    </div>
                    <span className={`jsa-status ${statusClass(record.status)}`}>{statusLabel(record.status)}</span>
                    <button className="secondary-btn" type="button" onClick={() => { setSelectedId(record.jsa_id); setPermitForm(null); setMode("detail"); }}>
                      Buka
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {mode === "edit" && (
        <form className="jsa-form" onSubmit={(event) => saveJsa(event, false)}>
          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>01</span><div><h2>Informasi Pekerjaan</h2><p>Data identitas pekerjaan dan perusahaan pelaksana.</p></div></div>
            <div className="jsa-form-grid">
              <Field label="Nama pekerjaan" value={form.jobName} onChange={(value) => updateForm("jobName", value)} required />
              <Field label="Nama perusahaan / vendor" value={form.company} onChange={(value) => updateForm("company", value)} required />
              <Field label="Tanggal pekerjaan" type="date" value={form.jobDate} onChange={(value) => updateForm("jobDate", value)} required />
              <Field label="Lokasi pekerjaan" value={form.location} onChange={(value) => updateForm("location", value)} required />
              <Field label="Jenis pekerjaan lainnya" value={form.otherWorkType} onChange={(value) => updateForm("otherWorkType", value)} />
            </div>
            <h3 className="jsa-subheading">Jenis pekerjaan*</h3>
            <CheckboxGroup options={WORK_TYPES} value={form.workTypes} onChange={(value) => updateForm("workTypes", value)} columns={2} />
            <h3 className="jsa-subheading">Nama pekerja</h3>
            <div className="jsa-worker-list">
              {form.workers.map((worker, index) => (
                <div key={index}><span>{index + 1}</span><input aria-label={`Nama pekerja ${index + 1}`} value={worker} onChange={(event) => updateForm("workers", updateArrayItem(form.workers, index, event.target.value))} placeholder="Nama lengkap pekerja" /><button type="button" aria-label="Hapus pekerja" onClick={() => updateForm("workers", form.workers.filter((_, itemIndex) => itemIndex !== index))}><X size={15} /></button></div>
              ))}
              <button type="button" className="text-action" onClick={addWorker}>+ Tambah pekerja</button>
            </div>
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>02</span><div><h2>Analisis Tahapan Pekerjaan</h2><p>Identifikasi potensi bahaya dan tetapkan pengendalian untuk setiap langkah.</p></div></div>
            <div className="jsa-step-list">
              {form.steps.map((step, index) => (
                <div className="jsa-step-card" key={index}>
                  <div className="jsa-step-heading"><b>Tahapan {index + 1}</b><button type="button" aria-label={`Hapus tahapan ${index + 1}`} onClick={() => updateForm("steps", form.steps.filter((_, itemIndex) => itemIndex !== index))}><X size={15} /></button></div>
                  <div className="jsa-step-grid">
                    <Field label="Tahapan pekerjaan" value={step.stage} onChange={(value) => updateForm("steps", updateArrayItem(form.steps, index, { ...step, stage: value }))} required />
                    <Field label="Potensi bahaya" value={step.hazard} onChange={(value) => updateForm("steps", updateArrayItem(form.steps, index, { ...step, hazard: value }))} required multiline />
                    <Field label="Upaya pengendalian" value={step.control} onChange={(value) => updateForm("steps", updateArrayItem(form.steps, index, { ...step, control: value }))} required multiline />
                    <Field label="Penanggung jawab" value={step.responsible} onChange={(value) => updateForm("steps", updateArrayItem(form.steps, index, { ...step, responsible: value }))} required />
                  </div>
                </div>
              ))}
              <button type="button" className="text-action" onClick={addStep}>+ Tambah tahapan pekerjaan</button>
            </div>
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>03</span><div><h2>Penanggung Jawab &amp; Persetujuan</h2><p>Nama dan jabatan untuk tiga kolom persetujuan pada formulir JSA.</p></div></div>
            <div className="jsa-form-grid">
              <Field label="Penanggung jawab pekerjaan" value={form.signoffs.personInCharge} onChange={(value) => updateSignoff("personInCharge", value)} />
              <Field label="Jabatan penanggung jawab" value={form.signoffs.positions.personInCharge} onChange={(value) => updateSignoff("personInCharge", value, true)} />
              <Field label="Pengawas pekerjaan" value={form.signoffs.supervisor} onChange={(value) => updateSignoff("supervisor", value)} />
              <Field label="Jabatan pengawas" value={form.signoffs.positions.supervisor} onChange={(value) => updateSignoff("supervisor", value, true)} />
              <Field label="Pemilik proses SKF" value={form.signoffs.processOwner} onChange={(value) => updateSignoff("processOwner", value)} />
              <Field label="Jabatan pemilik proses" value={form.signoffs.positions.processOwner} onChange={(value) => updateSignoff("processOwner", value, true)} />
            </div>
          </section>
          <div className="jsa-form-actions">
            <button type="button" className="secondary-btn" onClick={() => setMode("list")}>Batal</button>
            <button type="button" className="secondary-btn" disabled={saving} onClick={() => saveJsa({ preventDefault() {} }, false)}><Save size={15} /> Simpan Draft</button>
            <button type="button" className="primary-btn compact" disabled={saving} onClick={(event) => {
              const formElement = event.currentTarget.closest("form");
              if (formElement?.reportValidity()) saveJsa({ preventDefault() {} }, true);
            }}><Send size={15} /> {saving ? "Menyimpan..." : "Simpan & Kirim ke HSE"}</button>
          </div>
        </form>
      )}

      {mode === "detail" && selectedRecord && (
        <section className="jsa-detail">
          <div className="jsa-detail-heading">
            <div><span className={`jsa-status ${statusClass(selectedRecord.status)}`}>{statusLabel(selectedRecord.status)}</span><h2>{selectedRecord.jsa.jobName}</h2><p>{selectedRecord.jsa_no} · {selectedRecord.jsa.company} · {selectedRecord.jsa.location}</p></div>
            <div className="jsa-document-actions">
              <button type="button" className="secondary-btn" onClick={() => printDocument(selectedRecord, "jsa")}><Printer size={15} /> Cetak JSA</button>
              {selectedRecord.permit && <button type="button" className="secondary-btn" onClick={() => printDocument(selectedRecord, "sika")}><Printer size={15} /> Cetak PTM</button>}
              {["DRAFT", "NEEDS_REVISION"].includes(selectedRecord.status) && <button type="button" className="secondary-btn" onClick={() => editRecord(selectedRecord)}>Edit JSA</button>}
              {selectedRecord.status === "DRAFT" && <button type="button" className="primary-btn compact" disabled={saving} onClick={() => submitExisting(selectedRecord)}><Send size={15} /> Kirim ke HSE</button>}
            </div>
          </div>
          {selectedRecord.review_comment && <div className="jsa-review-note"><b>Catatan HSE</b><p>{selectedRecord.review_comment}</p></div>}
          <div className="jsa-detail-grid">
            <div><small>Vendor</small><b>{selectedRecord.jsa.company}</b></div><div><small>Tanggal</small><b>{formatDate(selectedRecord.jsa.jobDate)}</b></div><div><small>Lokasi</small><b>{selectedRecord.jsa.location}</b></div><div><small>Jenis pekerjaan</small><b>{selectedRecord.jsa.workTypes.join(", ")}</b></div>
          </div>
          <section className="jsa-detail-section"><h3>Analisis JSA</h3><div className="table-wrap"><table className="jsa-risk-table"><thead><tr><th>No.</th><th>Tahapan Pekerjaan</th><th>Potensi Bahaya</th><th>Upaya Pengendalian</th><th>Penanggung Jawab</th></tr></thead><tbody>{selectedRecord.jsa.steps.map((step, index) => <tr key={index}><td>{index + 1}</td><td>{step.stage}</td><td>{step.hazard}</td><td>{step.control}</td><td>{step.responsible}</td></tr>)}</tbody></table></div></section>

          {isHse && selectedRecord.status === "SUBMITTED" && (
            <section className="jsa-review-panel">
              <div className="jsa-section-title"><span><ShieldCheck size={18} /></span><div><h2>Tinjauan HSE</h2><p>Periksa pengendalian dan kecukupan persyaratan sebelum menerbitkan PTM.</p></div></div>
              {!permitForm ? (
                <button type="button" className="primary-btn compact" onClick={() => setPermitForm(getPermitDraft(selectedRecord.jsa, user))}><FileCheck2 size={15} /> Tinjau &amp; siapkan PTM</button>
              ) : (
                <form onSubmit={issuePermit}>
                  <div className="jsa-form-grid">
                    <Field label="Deskripsi pekerjaan" value={permitForm.description} onChange={(value) => setPermitForm({ ...permitForm, description: value })} required />
                    <Field label="Tanggal mulai" type="date" value={permitForm.startDate} onChange={(value) => setPermitForm({ ...permitForm, startDate: value })} required />
                    <Field label="Tanggal selesai" type="date" value={permitForm.endDate} onChange={(value) => setPermitForm({ ...permitForm, endDate: value })} required />
                    <Field label="Nama pemohon / vendor" value={permitForm.applicantName} onChange={(value) => setPermitForm({ ...permitForm, applicantName: value })} required />
                    <Field label="Pemilik proses SKF" value={permitForm.processOwner} onChange={(value) => setPermitForm({ ...permitForm, processOwner: value })} />
                    <Field label="HSE penerbit" value={permitForm.hseApprover} onChange={(value) => setPermitForm({ ...permitForm, hseApprover: value })} required />
                  </div>
                  <h3 className="jsa-subheading">Jenis pekerjaan pada izin</h3>
                  <CheckboxGroup options={WORK_TYPES} value={permitForm.workTypes} onChange={(value) => setPermitForm({ ...permitForm, workTypes: value })} columns={2} />
                  <h3 className="jsa-subheading">Bahaya saat melakukan pekerjaan</h3>
                  <CheckboxGroup options={SIKA_HAZARDS} value={permitForm.hazards} onChange={(value) => setPermitForm({ ...permitForm, hazards: value })} columns={4} />
                  <Field label="Bahaya lain / rangkuman bahaya JSA" value={permitForm.otherHazard} onChange={(value) => setPermitForm({ ...permitForm, otherHazard: value })} multiline />
                  <h3 className="jsa-subheading">Persyaratan izin</h3>
                  <CheckboxGroup options={SIKA_REQUIREMENTS} value={permitForm.requirements} onChange={(value) => setPermitForm({ ...permitForm, requirements: value })} columns={3} />
                  <div className="jsa-form-grid">
                    <Field label="Persyaratan lainnya" value={permitForm.otherRequirement} onChange={(value) => setPermitForm({ ...permitForm, otherRequirement: value })} />
                    <Field label="Pengawasan" value={permitForm.supervision} onChange={(value) => setPermitForm({ ...permitForm, supervision: value })} />
                    <Field label="Pembatas" value={permitForm.restriction} onChange={(value) => setPermitForm({ ...permitForm, restriction: value })} />
                    <Field label="Validasi lapangan" value={permitForm.fieldValidation} onChange={(value) => setPermitForm({ ...permitForm, fieldValidation: value })} multiline />
                  </div>
                  <div className="jsa-form-actions">
                    <button type="button" className="secondary-btn" onClick={() => setPermitForm(null)}>Batal</button>
                    <button type="submit" className="primary-btn compact" disabled={saving}><Check size={15} /> {saving ? "Menerbitkan..." : "Terbitkan PTM"}</button>
                  </div>
                </form>
              )}
              <div className="jsa-return-form">
                <Field label="Catatan revisi untuk pengaju" value={reviewComment} onChange={setReviewComment} multiline rows={2} />
                <button type="button" className="secondary-btn" disabled={saving} onClick={() => returnForRevision(selectedRecord)}><RotateCcw size={15} /> Kembalikan untuk revisi</button>
              </div>
            </section>
          )}

          {selectedRecord.permit && (
            <section className="jsa-permit-panel">
              <div className="jsa-section-title"><span><FileCheck2 size={18} /></span><div><h2>Permit to Work</h2><p>{selectedRecord.permit.permitNo} Â· diterbitkan {formatDate(selectedRecord.permit.issueDate)} Â· {selectedRecord.permit.status === "CLOSED" ? "Selesai" : "Izin aktif"}</p></div></div>
              {selectedRecord.permit.status === "OPEN" && isHse && (
                <form className="jsa-close-form" onSubmit={closePermit}>
                  <h3>Penyelesaian izin kerja</h3>
                  <div className="jsa-form-grid">
                    <label className="jsa-field"><span>Status pekerjaan</span><select value={completionForm.outcome} onChange={(event) => setCompletionForm({ ...completionForm, outcome: event.target.value })}><option value="COMPLETED">Pekerjaan selesai</option><option value="CONTINUED">Belum selesai, lanjutkan dengan izin baru</option></select></label>
                    <Field label="Tanggal" type="date" value={completionForm.date} onChange={(value) => setCompletionForm({ ...completionForm, date: value })} required />
                    <Field label="Jam" type="time" value={completionForm.time} onChange={(value) => setCompletionForm({ ...completionForm, time: value })} />
                    <Field label="Dilaporkan oleh" value={completionForm.reportedBy} onChange={(value) => setCompletionForm({ ...completionForm, reportedBy: value })} required />
                    <Field label="Catatan" value={completionForm.notes} onChange={(value) => setCompletionForm({ ...completionForm, notes: value })} />
                  </div>
                  <button type="submit" className="secondary-btn" disabled={saving}><Check size={15} /> Catat penyelesaian PTM</button>
                </form>
              )}
            </section>
          )}
        </section>
      )}
    </div>
  );
}
