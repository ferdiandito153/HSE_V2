import { useCallback, useEffect, useMemo, useState } from "react";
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
import {
  SIKA_JSA_CONTROLS,
  SIKA_JSA_HAZARDS,
  SIKA_JSA_PPE,
  SIKA_JSA_WORK_TYPES,
} from "../utils/jobSafetyOptions";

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

function emptySikaJsa() {
  return {
    jsaNumber: "",
    jobStart: `${TODAY}T08:00`,
    jobEnd: `${TODAY}T17:00`,
    workTypes: [],
    otherWorkType: "",
    hazards: [],
    otherHazard: "",
    ppe: [],
    otherPpe: "",
    requirements: [],
    otherRequirement: "",
    gasMeasurement: { oxygen: "", lel: "", h2s: "", co: "", officer: "", time: "" },
    emergency: { contact: "", assemblyPoint: "", notes: "" },
    workerDetails: [{ name: "", position: "", idNumber: "" }],
    approvals: {
      vendor: { name: "", position: "", dateTime: "" },
      processOwner: { name: "", position: "", dateTime: "" },
      hse: { name: "", position: "", dateTime: "" },
    },
    dailyValidations: [],
    stoppage: { reason: "", dateTime: "", stoppedBy: "" },
    completion: {
      completed: false,
      continuedWithNewPermit: false,
      areaClean: false,
      equipmentRemoved: false,
      dateTime: "",
      reportedBy: "",
      approvedBy: "",
    },
  };
}

function emptyJsa() {
  return {
    jobName: "",
    workTypes: [],
    company: "",
    workers: [],
    jobDate: TODAY,
    location: "",
    otherWorkType: "",
    steps: [],
    sika: emptySikaJsa(),
    signoffs: {
      personInCharge: "",
      supervisor: "",
      processOwner: "",
      positions: { personInCharge: "", supervisor: "", processOwner: "" },
    },
  };
}

function legacyWorkType(type) {
  const types = {
    "Kerja panas (hot work)": "Kerja panas",
    "Kerja dingin (cold work)": "Kerja dingin",
    "Galian (excavation)": "Galian",
    "Ruang terbatas (confined space)": "Ruang terbatas",
    "Instalasi listrik / mesin": "Instalasi listrik atau mesin",
    "Bekerja di ketinggian": "Bekerja di ketinggian",
    "Pengangkatan (lifting)": "Lain-lain",
  };
  return types[type] || "";
}

function sikaJsaFromLegacy(jsa) {
  const sika = emptySikaJsa();
  const workers = (jsa.workers || []).slice(0, 8);
  const jobDate = jsa.jobDate || TODAY;
  sika.jobStart = `${jobDate}T08:00`;
  sika.jobEnd = `${jobDate}T17:00`;
  const sikaTypes = {
    "Kerja panas": "Kerja panas (hot work)",
    "Kerja dingin": "Kerja dingin (cold work)",
    Galian: "Galian (excavation)",
    "Ruang terbatas": "Ruang terbatas (confined space)",
    "Instalasi listrik atau mesin": "Instalasi listrik / mesin",
    "Bekerja di ketinggian": "Bekerja di ketinggian",
  };
  sika.workTypes = (jsa.workTypes || []).map((type) => sikaTypes[type]).filter(Boolean);
  sika.otherWorkType = jsa.otherWorkType || ((jsa.workTypes || []).includes("Lain-lain") ? "Lain-lain" : "");
  sika.otherHazard = (jsa.steps || []).map((step) => step.hazard).filter(Boolean).join("; ");
  sika.workerDetails = workers.map((name) => ({ name, position: "", idNumber: "" }));
  sika.approvals.vendor.name = jsa.signoffs?.personInCharge || "";
  sika.approvals.vendor.position = jsa.signoffs?.positions?.personInCharge || "";
  sika.approvals.processOwner.name = jsa.signoffs?.processOwner || "";
  sika.approvals.processOwner.position = jsa.signoffs?.positions?.processOwner || "";
  sika.approvals.hse.name = jsa.signoffs?.supervisor || "";
  sika.approvals.hse.position = jsa.signoffs?.positions?.supervisor || "";
  return sika;
}

function sikaJsaDraft(jsa) {
  const defaults = emptySikaJsa();
  const legacy = sikaJsaFromLegacy(jsa);
  const saved = jsa.sika || {};
  return {
    ...legacy,
    ...saved,
    gasMeasurement: { ...defaults.gasMeasurement, ...saved.gasMeasurement },
    emergency: { ...defaults.emergency, ...saved.emergency },
    workerDetails: saved.workerDetails?.length ? saved.workerDetails : legacy.workerDetails,
    approvals: {
      vendor: { ...defaults.approvals.vendor, ...saved.approvals?.vendor },
      processOwner: { ...defaults.approvals.processOwner, ...saved.approvals?.processOwner },
      hse: { ...defaults.approvals.hse, ...saved.approvals?.hse },
    },
    dailyValidations: saved.dailyValidations || [],
    stoppage: { ...defaults.stoppage, ...saved.stoppage },
    completion: { ...defaults.completion, ...saved.completion },
  };
}

function getJsaPayload(form) {
  const workerDetails = form.sika?.workerDetails || [];
  const workTypes = [...new Set((form.sika?.workTypes || []).map(legacyWorkType).filter(Boolean))];
  if (!workTypes.length && form.sika?.otherWorkType) workTypes.push("Lain-lain");
  const jobDate = String(form.sika?.jobStart || form.jobDate || "").slice(0, 10);
  return {
    ...form,
    jobDate,
    workers: workerDetails.map((worker) => worker.name).filter(Boolean),
    workTypes,
    otherWorkType: form.sika?.otherWorkType || "",
    signoffs: {
      ...form.signoffs,
      personInCharge: form.sika?.approvals?.vendor?.name || "",
      processOwner: form.sika?.approvals?.processOwner?.name || "",
      supervisor: form.sika?.approvals?.hse?.name || "",
      positions: {
        ...form.signoffs?.positions,
        personInCharge: form.sika?.approvals?.vendor?.position || "",
        processOwner: form.sika?.approvals?.processOwner?.position || "",
        supervisor: form.sika?.approvals?.hse?.position || "",
      },
    },
  };
}

function getPermitDraft(jsa, user) {
  const sika = jsa.sika || {};
  const permitHazardMap = {
    "Pengangkatan beban": "Pengangkatan",
    "Bahaya jatuh": "Bahaya jatuh",
    "Kekurangan oksigen": "Kekurangan oksigen",
    "Bahaya terjepit": "Bahaya terjepit",
    "Peralatan bergerak": "Peralatan bergerak",
    "Perancah": "Perancah",
  };
  const permitRequirementMap = {
    "APAR (pemadam api)": "Pemadam Api",
    "Alat Kerja Layak Pakai": "Kelengkapan dan kesiapan alat kerja",
    "Scaffolding Diperiksa": "Scaffolding",
    "Pembatas dan Rambu": "Pembatas",
    "Alat Bantu Pernapasan": "Alat bantu pernafasan",
    "Pembilasan Dengan Air": "Pembilasan dengan air",
    "Inert Purging": "Inert purging",
  };
  const mappedHazards = (sika.hazards || []).map((item) => permitHazardMap[item] || item).filter((item) => SIKA_HAZARDS.includes(item));
  const unmappedHazards = (sika.hazards || []).map((item) => permitHazardMap[item] || item).filter((item) => !SIKA_HAZARDS.includes(item));
  const mappedRequirements = (sika.requirements || []).map((item) => permitRequirementMap[item] || item).filter((item) => SIKA_REQUIREMENTS.includes(item));
  if ((sika.ppe || []).length && !mappedRequirements.includes("APD")) mappedRequirements.push("APD");
  return {
    jobName: jsa.jobName || "",
    company: jsa.company || "",
    location: jsa.location || "",
    description: jsa.jobName || "",
    startDate: sika.jobStart?.slice(0, 10) || jsa.jobDate || TODAY,
    endDate: sika.jobEnd?.slice(0, 10) || jsa.jobDate || TODAY,
    workTypes: [...(jsa.workTypes || [])],
    otherWorkType: sika.otherWorkType || ((sika.workTypes || []).includes("Pengangkatan (lifting)") ? "Pengangkatan (lifting)" : jsa.otherWorkType || ""),
    workers: [...(jsa.workers || [])],
    hazards: mappedHazards,
    otherHazard: [sika.otherHazard, ...unmappedHazards, ...(jsa.steps || []).map((step) => step.hazard)].filter(Boolean).join("; "),
    requirements: mappedRequirements.length ? mappedRequirements : ["Job Safety Analysis", "APD"],
    otherRequirement: sika.otherRequirement || "",
    supervision: "",
    restriction: "",
    applicantName: jsa.signoffs?.personInCharge || user?.full_name || user?.username || "",
    processOwner: jsa.signoffs?.processOwner || "",
    hseApprover: user?.full_name || user?.username || "",
    fieldValidation: "",
  };
}

function formatDate(value) {
  if (!value) return "—";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function formatDateTime(value) {
  if (!value) return "";
  const [date, time] = String(value).split("T");
  return `${formatDate(date)}${time ? ` ${time}` : ""}`;
}

function statusLabel(status) {
  return {
    DRAFT: "Draft",
    SUBMITTED: "Menunggu tinjauan HSE",
    NEEDS_REVISION: "Perlu revisi",
    PERMIT_ISSUED: "PTW diterbitkan",
  }[status] || status || "—";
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
  const jsa = record.jsa || {};
  const sika = jsa.sika || sikaJsaFromLegacy(jsa);
  const gas = sika.gasMeasurement || {};
  const emergency = sika.emergency || {};
  const stoppage = sika.stoppage || {};
  const completion = sika.completion || {};
  const workerDetails = sika.workerDetails || [];
  const approvals = [
    ["Vendor/Mandor", sika.approvals?.vendor],
    ["Pemilik Proses SKF", sika.approvals?.processOwner],
    ["HSE SKF", sika.approvals?.hse],
  ];
  const renderChecks = (options, selected, otherLabel, otherValue) => (
    <div className="sika-jsa-check-grid">
      {options.map((option) => (
        <div key={option}><b>{(selected || []).includes(option) ? "√" : "□"}</b><span>{option}</span></div>
      ))}
      {otherLabel && <div><b>{otherValue ? "√" : "□"}</b><span>{otherLabel}: {otherValue || ""}</span></div>}
    </div>
  );

  return (
    <>
      <article className="jsa-document sika-jsa-print-page">
        <DocumentHeader title="SURAT IZIN KERJA AMAN / PERMIT TO WORK" formNo="HRD/HR/94" revision="3" formDate="21/12/2026" page="1 dari 2" />
        <section className="sika-jsa-section sika-jsa-work-section">
          <h3>A. Data Pekerjaan</h3>
          <div className="sika-jsa-work-grid">
            <b>Nomor Izin</b><span>{record.permit?.permitNo || ""}</span>
            <b>Perusahaan/Vendor</b><span>{jsa.company || ""}</span>
            <b>Nama Pekerjaan</b><span>{jsa.jobName || ""}</span>
            <b>Jumlah Pekerja</b><span>{workerDetails.filter((worker) => worker.name).length}</span>
            <b>Lokasi Pekerjaan</b><span>{jsa.location || ""}</span>
            <b>Nomor JSA</b><span>{sika.jsaNumber || record.jsa_no || ""}</span>
            <b>Tanggal/Jam Mulai</b><span>{formatDateTime(sika.jobStart)}</span>
            <b>Tanggal/Jam Selesai</b><span>{formatDateTime(sika.jobEnd)}</span>
          </div>
        </section>
        <section className="sika-jsa-section">
          <h3>B. Jenis Pekerjaan (beri tanda √)</h3>
          {renderChecks(SIKA_JSA_WORK_TYPES, sika.workTypes, "Lain-lain", sika.otherWorkType)}
        </section>
        <section className="sika-jsa-section">
          <h3>C. Potensi Bahaya</h3>
          {renderChecks(SIKA_JSA_HAZARDS, sika.hazards, "Lain-lain", sika.otherHazard)}
        </section>
        <section className="sika-jsa-section">
          <h3>D. Alat Pelindung Diri (APD)</h3>
          {renderChecks(SIKA_JSA_PPE, sika.ppe, "Lain-lain", sika.otherPpe)}
        </section>
        <section className="sika-jsa-section">
          <h3>E. Persyaratan dan Pengendalian</h3>
          {renderChecks(SIKA_JSA_CONTROLS, sika.requirements, "Lain-lain", sika.otherRequirement)}
        </section>
        <section className="sika-jsa-section sika-jsa-gas-section">
          <h3>F. Pengukuran Gas (wajib untuk ruang terbatas dan kerja panas berisiko)</h3>
          <div className="sika-jsa-gas-table">
            <b>Parameter</b><b>O₂ (%)</b><b>LEL (%)</b><b>H₂S (ppm)</b><b>CO (ppm)</b><b>Petugas/Jam</b>
            <span>Hasil</span><span>{gas.oxygen}</span><span>{gas.lel}</span><span>{gas.h2s}</span><span>{gas.co}</span><span>{[gas.officer, gas.time].filter(Boolean).join(" / ")}</span>
          </div>
        </section>
        <section className="sika-jsa-section sika-jsa-emergency-section">
          <h3>G. Keadaan Darurat</h3>
          <div className="sika-jsa-emergency-grid">
            <b>Kontak darurat</b><span>{emergency.contact || ""}</span>
            <b>Area Titik Kumpul</b><span>{emergency.assemblyPoint || ""}</span>
            <b>Catatan HSE</b><span>{emergency.notes || ""}</span>
          </div>
        </section>
      </article>

      <article className="jsa-document sika-jsa-print-page">
        <DocumentHeader title="SURAT IZIN KERJA AMAN / PERMIT TO WORK" formNo="HRD/HR/94" revision="3" formDate="21/12/2026" page="2 dari 2" />
        <section className="sika-jsa-section sika-jsa-workers-section">
          <h3>H. Daftar Pekerja</h3>
          <table className="sika-jsa-table">
            <thead><tr><th>No</th><th>Nama</th><th>Jabatan/Keahlian</th><th>No. ID</th><th>Tanda Tangan</th></tr></thead>
            <tbody>{Array.from({ length: 8 }, (_, index) => {
              const worker = workerDetails[index] || {};
              return <tr key={index}><td>{index + 1}</td><td>{worker.name || ""}</td><td>{worker.position || ""}</td><td>{worker.idNumber || ""}</td><td /></tr>;
            })}</tbody>
          </table>
          <p className="sika-jsa-declaration">Saya telah memahami pekerjaan yang akan dilakukan beserta bahaya dan risikonya, akan menjalankan pengendalian yang direkomendasikan, serta memastikan pekerjaan dilaksanakan.</p>
        </section>
        <section className="sika-jsa-section sika-jsa-approval-section">
          <h3>I. Persetujuan Izin Kerja</h3>
          <div className="sika-jsa-approval-grid">
            {approvals.map(([role, approval]) => (
              <div key={role}>
                <b>{role}</b>
                <span>Nama: {approval?.name || ""}</span>
                <span>Jabatan: {approval?.position || ""}</span>
                <span>Tanggal/Jam: {formatDateTime(approval?.dateTime)}</span>
                <i>Tanda Tangan</i>
              </div>
            ))}
          </div>
        </section>
        <section className="sika-jsa-section sika-jsa-validation-section">
          <h3>J. Validasi Harian dan Izin Lembur (maksimal 7 hari)</h3>
          <table className="sika-jsa-table">
            <thead><tr><th>Tanggal</th><th>Jam</th><th>Pemberi validasi (nama, TTD)</th><th>Penerima (nama, TTD)</th><th>Lembur s.d. jam</th><th>TTD HSE</th><th>TTD Vendor/Mandor</th></tr></thead>
            <tbody>{Array.from({ length: 7 }, (_, index) => {
              const validation = sika.dailyValidations?.[index] || {};
              return <tr key={index}>
                <td>{validation.date ? formatDate(validation.date) : ""}</td><td>{validation.time || ""}</td>
                <td>{validation.validator || ""}</td><td>{validation.recipient || ""}</td>
                <td>{validation.overtimeUntil || ""}</td><td>{validation.hseSignature || ""}</td><td>{validation.vendorSignature || ""}</td>
              </tr>;
            })}</tbody>
          </table>
        </section>
        <section className="sika-jsa-section sika-jsa-stoppage-section">
          <h3>K. Penghentian / Pembatalan Izin</h3>
          <p>Izin otomatis tidak berlaku jika terjadi keadaan darurat, kondisi tidak aman, atau perubahan pekerjaan di luar JSA.</p>
          <div className="sika-jsa-work-grid">
            <b>Alasan</b><span>{stoppage.reason || ""}</span>
            <b>Tanggal/Jam</b><span>{formatDateTime(stoppage.dateTime)}</span>
            <b>Dihentikan oleh (nama, TTD)</b><span>{stoppage.stoppedBy || ""}</span>
          </div>
        </section>
        <section className="sika-jsa-section sika-jsa-completion-section">
          <h3>L. Penyelesaian Izin Kerja</h3>
          <div className="sika-jsa-completion-checks">
            <span>{completion.completed ? "☑" : "□"} Pekerjaan telah selesai sepenuhnya</span>
            <span>{completion.continuedWithNewPermit ? "☑" : "□"} Belum selesai, dilanjutkan dengan izin baru</span>
            <span>{completion.areaClean ? "☑" : "□"} Area bersih dan aman</span>
            <span>{completion.equipmentRemoved ? "☑" : "□"} LOTO, pembatas, dan alat sudah dilepas/dirapikan</span>
          </div>
          <div className="sika-jsa-completion-meta">
            <span>Tanggal/Jam: {formatDateTime(completion.dateTime)}</span>
            <span>Dilaporkan oleh: {completion.reportedBy || ""}</span>
          </div>
          <div className="sika-jsa-completion-sign">
            <div><b>Dilaporkan</b><span>{completion.reportedBy || ""}</span></div>
            <div><b>Disetujui</b><span>{completion.approvedBy || ""}</span></div>
          </div>
          <p className="sika-jsa-note">CATATAN: Pemilik izin wajib mengonfirmasi kepada HSE apabila terjadi perubahan aktivitas pekerjaan yang belum tercakup dalam JSA, agar izin kerja diperbarui.</p>
        </section>
      </article>
    </>
  );
}

function SikaJsaDetails({ record }) {
  const jsa = record.jsa || {};
  const sika = jsa.sika || sikaJsaFromLegacy(jsa);
  const gas = sika.gasMeasurement || {};
  const emergency = sika.emergency || {};
  const stoppage = sika.stoppage || {};
  const completion = sika.completion || {};
  const approvals = sika.approvals || {};
  const list = (items, other) => [...(items || []), other].filter(Boolean).join(", ") || "—";
  const info = (label, value) => <div key={label}><small>{label}</small><b>{value || "—"}</b></div>;

  return (
    <>
      <section className="jsa-detail-section">
        <h3>A–G · Data dan persyaratan pekerjaan</h3>
        <div className="jsa-sika-detail-grid">
          {info("Nomor izin", record.jsa_no)}
          {info("Perusahaan/vendor", jsa.company)}
          {info("Lokasi pekerjaan", jsa.location)}
          {info("Nomor JSA referensi", sika.jsaNumber)}
          {info("Mulai", formatDateTime(sika.jobStart))}
          {info("Selesai", formatDateTime(sika.jobEnd))}
          {info("Jenis pekerjaan", list(sika.workTypes, sika.otherWorkType))}
          {info("Potensi bahaya", list(sika.hazards, sika.otherHazard))}
          {info("APD", list(sika.ppe, sika.otherPpe))}
          {info("Persyaratan/pengendalian", list(sika.requirements, sika.otherRequirement))}
          {info("Pengukuran gas", `O₂ ${gas.oxygen || "—"} · LEL ${gas.lel || "—"} · H₂S ${gas.h2s || "—"} · CO ${gas.co || "—"}`)}
          {info("Petugas/jam ukur", [gas.officer, gas.time].filter(Boolean).join(" / "))}
          {info("Kontak darurat", emergency.contact)}
          {info("Titik kumpul", emergency.assemblyPoint)}
          {info("Catatan HSE", emergency.notes)}
        </div>
      </section>
      <section className="jsa-detail-section">
        <h3>H · Daftar pekerja</h3>
        <div className="table-wrap">
          <table className="jsa-risk-table">
            <thead><tr><th>No.</th><th>Nama</th><th>Jabatan/Keahlian</th><th>No. ID</th></tr></thead>
            <tbody>{(sika.workerDetails || []).filter((worker) => worker.name || worker.position || worker.idNumber).map((worker, index) => (
              <tr key={index}><td>{index + 1}</td><td>{worker.name}</td><td>{worker.position}</td><td>{worker.idNumber}</td></tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      <section className="jsa-detail-section">
        <h3>I–L · Persetujuan, validasi, dan penyelesaian</h3>
        <div className="jsa-sika-detail-grid">
          {info("Vendor/Mandor", approvals.vendor?.name)}
          {info("Jabatan Vendor/Mandor", approvals.vendor?.position)}
          {info("Tanggal/jam persetujuan Vendor", formatDateTime(approvals.vendor?.dateTime))}
          {info("Pemilik Proses SKF", approvals.processOwner?.name)}
          {info("Jabatan Pemilik Proses", approvals.processOwner?.position)}
          {info("Tanggal/jam persetujuan Pemilik Proses", formatDateTime(approvals.processOwner?.dateTime))}
          {info("HSE SKF", approvals.hse?.name)}
          {info("Jabatan HSE", approvals.hse?.position)}
          {info("Tanggal/jam persetujuan HSE", formatDateTime(approvals.hse?.dateTime))}
          {info("Validasi harian tercatat", `${(sika.dailyValidations || []).length} hari`)}
          {info("Penghentian/pembatalan", stoppage.reason)}
          {info("Dihentikan pada", formatDateTime(stoppage.dateTime))}
          {info("Dihentikan oleh", stoppage.stoppedBy)}
          {info("Status penyelesaian", completion.completed ? "Selesai" : completion.continuedWithNewPermit ? "Dilanjutkan dengan izin baru" : "Belum dicatat")}
          {info("Area bersih dan aman", completion.areaClean ? "Ya" : "Belum")}
          {info("LOTO/pembatas/alat dilepas", completion.equipmentRemoved ? "Ya" : "Belum")}
          {info("Tanggal/jam penyelesaian", formatDateTime(completion.dateTime))}
          {info("Penyelesaian dilaporkan oleh", completion.reportedBy)}
          {info("Penyelesaian disetujui oleh", completion.approvedBy)}
        </div>
        {(sika.dailyValidations || []).length > 0 && (
          <div className="table-wrap">
            <table className="jsa-risk-table">
              <thead><tr><th>Tanggal/jam</th><th>Pemberi validasi</th><th>Penerima</th><th>Lembur s.d.</th><th>TTD HSE</th><th>TTD Vendor/Mandor</th></tr></thead>
              <tbody>{sika.dailyValidations.map((validation, index) => (
                <tr key={index}><td>{formatDate(validation.date)} {validation.time}</td><td>{validation.validator}</td><td>{validation.recipient}</td><td>{validation.overtimeUntil}</td><td>{validation.hseSignature}</td><td>{validation.vendorSignature}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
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
            <div className="sika-ref-work-head"><b>Deskripsi Pekerjaan</b><b>Beri Checklist (√)</b></div>
            {WORK_TYPES.filter((type) => type !== "Lain-lain").map((type) => (
              <div className="sika-ref-work-row" key={type}>
                <span>{type === "Kerja panas" ? "Kerja Panas/ hot work" :
                  type === "Kerja dingin" ? "Kerja dingin/ cold work" :
                  type === "Galian" ? "Galian/ Excavation" :
                  type === "Ruang terbatas" ? "Ruang terbatas/ Confined space" :
                  type === "Instalasi listrik atau mesin" ? "Instalasi listrik atau Mesin" :
                  "Di ketinggian"}</span>
                <b>{has(permit.workTypes, type) ? "√" : ""}</b>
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
                  <div key={hazard}><b>{has(permit.hazards, hazard) ? "■" : "□"}</b><span>{hazard}</span></div>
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
                    <b>{has(permit.requirements, item) ? "■" : "□"}</b>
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
          <h3>Penyelesaian Izin Kerja</h3>
          <p>Saya menyatakan pekerjaan yang tercantum pada izin kerja bahwa :</p>
          <div className="sika-ref-completion-options">
            <span>{completion.outcome === "COMPLETED" ? "☑" : "□"} Pekerjaan yang disebutkan di atas sepenuhnya telah selesai</span>
            <span>{completion.outcome === "CONTINUED" ? "☑" : "□"} Pekerjaan belum selesai dan akan dilanjutkan dengan izin kerja baru</span>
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
      if (!Array.isArray(result)) throw new Error("Format data JSA/PTW dari backend tidak valid.");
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
    const jsa = record.jsa || {};
    setEditingId(record.jsa_id);
    setForm({
      ...emptyJsa(),
      ...jsa,
      sika: sikaJsaDraft(jsa),
      signoffs: {
        ...emptyJsa().signoffs,
        ...(jsa.signoffs || {}),
        positions: { ...emptyJsa().signoffs.positions, ...(jsa.signoffs?.positions || {}) },
      },
      workers: [...(jsa.workers || [])],
      steps: jsa.steps?.length ? jsa.steps : [],
    });
    setMode("edit");
  }

  function updateForm(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateSika(field, value) {
    setForm((current) => ({
      ...current,
      sika: { ...current.sika, [field]: value },
    }));
  }

  function updateSikaGroup(group, field, value) {
    setForm((current) => ({
      ...current,
      sika: {
        ...current.sika,
        [group]: { ...current.sika[group], [field]: value },
      },
    }));
  }

  function updateSikaApproval(role, field, value) {
    setForm((current) => ({
      ...current,
      sika: {
        ...current.sika,
        approvals: {
          ...current.sika.approvals,
          [role]: { ...current.sika.approvals[role], [field]: value },
        },
      },
    }));
  }

  function updateSikaWorker(index, field, value) {
    updateSika("workerDetails", updateArrayItem(
      form.sika.workerDetails,
      index,
      { ...form.sika.workerDetails[index], [field]: value }
    ));
  }

  function addSikaWorker() {
    if (form.sika.workerDetails.length >= 8) return;
    updateSika("workerDetails", [...form.sika.workerDetails, { name: "", position: "", idNumber: "" }]);
  }

  function updateValidation(index, field, value) {
    const validations = [...form.sika.dailyValidations];
    validations[index] = { ...validations[index], [field]: value };
    updateSika("dailyValidations", validations);
  }

  function addValidation() {
    if (form.sika.dailyValidations.length >= 7) return;
    updateSika("dailyValidations", [
      ...form.sika.dailyValidations,
      { date: "", time: "", validator: "", recipient: "", overtimeUntil: "", hseSignature: "", vendorSignature: "" },
    ]);
  }

  async function saveJsa(event, submit) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const saved = await api("jsa.save", { jsa_id: editingId, jsa: getJsaPayload(form) }, token);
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
      await api("ptw.issue", { jsa_id: selectedRecord.jsa_id, permit: permitForm }, token);
      await loadRecords();
      notify("PTW berhasil diterbitkan oleh HSE.");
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
      await api("ptw.close", {
        permit_id: selectedRecord.permit.permit_id,
        completion: completionForm,
      }, token);
      await loadRecords();
      notify("Penyelesaian PTW berhasil dicatat.");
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
        <div className={`print-area ${printRecord.printType === "sika" || printRecord.printType === "jsa" ? "sika-print-area" : ""}`}>
          {printRecord.printType === "jsa"
            ? <PrintJsa record={printRecord} />
            : <PrintSika record={printRecord} />}
        </div>
      )}
      <div className="page-heading">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>JSA &amp; PTW</h1>
          <p>Form JSA mengikuti format SIKA revisi; proses tinjauan dan penerbitan PTW tetap berjalan.</p>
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
        <div><span>1</span><b>Vendor mengisi form SIKA/JSA</b></div>
        <i />
        <div><span>2</span><b>HSE meninjau analisis</b></div>
        <i />
        <div><span>3</span><b>HSE menerbitkan PTW</b></div>
      </div>

      {error && <div className="jsa-error" role="alert">{error}</div>}

      {mode === "list" && (
        <>
          <div className="jsa-stats">
            <div><span>Total JSA</span><b>{counts.total}</b></div>
            <div><span>Menunggu HSE</span><b>{counts.waiting}</b></div>
            <div><span>Perlu Revisi</span><b>{counts.revision}</b></div>
            <div><span>PTW Terbit</span><b>{counts.permit}</b></div>
          </div>
          <section className="jsa-list-panel">
            <div className="jsa-list-heading">
              <div><h2>Daftar Analisis &amp; Izin Kerja</h2><p>JSA yang telah dibuat beserta status tinjauan dan izin PTW.</p></div>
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
                      <span>{record.jsa_no} · {record.jsa?.company || "Vendor belum diisi"}</span>
                      <small>{record.jsa?.location || "Lokasi belum diisi"} · {formatDate(record.jsa?.jobDate)}</small>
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
            <div className="jsa-section-title"><span>A</span><div><h2>Data Pekerjaan</h2><p>Identitas pekerjaan dan masa berlaku izin kerja aman.</p></div></div>
            <div className="jsa-form-grid">
              <Field label="Nama pekerjaan" value={form.jobName} onChange={(value) => updateForm("jobName", value)} required />
              <Field label="Nama perusahaan / vendor" value={form.company} onChange={(value) => updateForm("company", value)} required />
              <Field label="Lokasi pekerjaan" value={form.location} onChange={(value) => updateForm("location", value)} required />
              <Field label="Nomor JSA (referensi)" value={form.sika.jsaNumber} onChange={(value) => updateSika("jsaNumber", value)} />
              <Field label="Tanggal/jam mulai" type="datetime-local" value={form.sika.jobStart} onChange={(value) => updateSika("jobStart", value)} required />
              <Field label="Tanggal/jam selesai" type="datetime-local" value={form.sika.jobEnd} onChange={(value) => updateSika("jobEnd", value)} required />
            </div>
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>B</span><div><h2>Jenis Pekerjaan</h2><p>Pilih seluruh jenis pekerjaan yang akan dilaksanakan.</p></div></div>
            <CheckboxGroup options={SIKA_JSA_WORK_TYPES} value={form.sika.workTypes} onChange={(value) => updateSika("workTypes", value)} columns={2} />
            <Field label="Jenis pekerjaan lain-lain" value={form.sika.otherWorkType} onChange={(value) => updateSika("otherWorkType", value)} />
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>C</span><div><h2>Potensi Bahaya</h2><p>Tandai bahaya yang mungkin timbul selama pekerjaan.</p></div></div>
            <CheckboxGroup options={SIKA_JSA_HAZARDS} value={form.sika.hazards} onChange={(value) => updateSika("hazards", value)} columns={3} />
            <Field label="Bahaya lain-lain" value={form.sika.otherHazard} onChange={(value) => updateSika("otherHazard", value)} />
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>D</span><div><h2>Alat Pelindung Diri (APD)</h2><p>Pilih APD yang diwajibkan untuk pekerjaan.</p></div></div>
            <CheckboxGroup options={SIKA_JSA_PPE} value={form.sika.ppe} onChange={(value) => updateSika("ppe", value)} columns={3} />
            <Field label="APD lain-lain" value={form.sika.otherPpe} onChange={(value) => updateSika("otherPpe", value)} />
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>E</span><div><h2>Persyaratan dan Pengendalian</h2><p>Pilih pengendalian dan dokumen pendukung sebelum pekerjaan dimulai.</p></div></div>
            <CheckboxGroup options={SIKA_JSA_CONTROLS} value={form.sika.requirements} onChange={(value) => updateSika("requirements", value)} columns={3} />
            <Field label="Persyaratan/pengendalian lain-lain" value={form.sika.otherRequirement} onChange={(value) => updateSika("otherRequirement", value)} />
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>F</span><div><h2>Pengukuran Gas</h2><p>Wajib diisi untuk ruang terbatas dan pekerjaan panas berisiko.</p></div></div>
            <div className="jsa-form-grid">
              <Field label="O₂ (%)" value={form.sika.gasMeasurement.oxygen} onChange={(value) => updateSikaGroup("gasMeasurement", "oxygen", value)} />
              <Field label="LEL (%)" value={form.sika.gasMeasurement.lel} onChange={(value) => updateSikaGroup("gasMeasurement", "lel", value)} />
              <Field label="H₂S (ppm)" value={form.sika.gasMeasurement.h2s} onChange={(value) => updateSikaGroup("gasMeasurement", "h2s", value)} />
              <Field label="CO (ppm)" value={form.sika.gasMeasurement.co} onChange={(value) => updateSikaGroup("gasMeasurement", "co", value)} />
              <Field label="Petugas pengukur" value={form.sika.gasMeasurement.officer} onChange={(value) => updateSikaGroup("gasMeasurement", "officer", value)} />
              <Field label="Jam pengukuran" type="time" value={form.sika.gasMeasurement.time} onChange={(value) => updateSikaGroup("gasMeasurement", "time", value)} />
            </div>
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>G</span><div><h2>Keadaan Darurat</h2><p>Kontak dan titik kumpul jika terjadi keadaan darurat.</p></div></div>
            <div className="jsa-form-grid">
              <Field label="Kontak darurat" value={form.sika.emergency.contact} onChange={(value) => updateSikaGroup("emergency", "contact", value)} />
              <Field label="Area titik kumpul" value={form.sika.emergency.assemblyPoint} onChange={(value) => updateSikaGroup("emergency", "assemblyPoint", value)} />
              <Field label="Catatan HSE" value={form.sika.emergency.notes} onChange={(value) => updateSikaGroup("emergency", "notes", value)} multiline />
            </div>
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>H</span><div><h2>Daftar Pekerja</h2><p>Maksimal 8 pekerja, sesuai kolom pada formulir revisi.</p></div></div>
            <div className="jsa-sika-workers">
              {form.sika.workerDetails.map((worker, index) => (
                <div className="jsa-sika-worker-row" key={index}>
                  <b>{index + 1}</b>
                  <Field label="Nama pekerja" value={worker.name} onChange={(value) => updateSikaWorker(index, "name", value)} required={index === 0} />
                  <Field label="Jabatan/keahlian" value={worker.position} onChange={(value) => updateSikaWorker(index, "position", value)} />
                  <Field label="Nomor ID" value={worker.idNumber} onChange={(value) => updateSikaWorker(index, "idNumber", value)} />
                  {form.sika.workerDetails.length > 1 && <button type="button" aria-label={`Hapus pekerja ${index + 1}`} onClick={() => updateSika("workerDetails", form.sika.workerDetails.filter((_, itemIndex) => itemIndex !== index))}><X size={15} /></button>}
                </div>
              ))}
              {form.sika.workerDetails.length < 8 && <button type="button" className="text-action" onClick={addSikaWorker}>+ Tambah pekerja</button>}
            </div>
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>I</span><div><h2>Persetujuan Izin Kerja</h2><p>Lengkapi nama, jabatan, dan waktu persetujuan. Tanda tangan dibubuhkan pada dokumen cetak.</p></div></div>
            <div className="jsa-form-grid">
              {[
                ["vendor", "Vendor/Mandor"],
                ["processOwner", "Pemilik Proses SKF"],
                ["hse", "HSE SKF"],
              ].map(([role, label]) => (
                <div className="jsa-sika-approval" key={role}>
                  <h3>{label}</h3>
                  <Field label="Nama" value={form.sika.approvals[role].name} onChange={(value) => updateSikaApproval(role, "name", value)} />
                  <Field label="Jabatan" value={form.sika.approvals[role].position} onChange={(value) => updateSikaApproval(role, "position", value)} />
                  <Field label="Tanggal/jam" type="datetime-local" value={form.sika.approvals[role].dateTime} onChange={(value) => updateSikaApproval(role, "dateTime", value)} />
                </div>
              ))}
            </div>
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>J</span><div><h2>Validasi Harian dan Izin Lembur</h2><p>Catat validasi harian, maksimal 7 hari.</p></div></div>
            <div className="jsa-sika-validation-list">
              {form.sika.dailyValidations.map((validation, index) => (
                <div className="jsa-sika-validation-row" key={index}>
                  <b>Hari {index + 1}</b>
                  <Field label="Tanggal" type="date" value={validation.date} onChange={(value) => updateValidation(index, "date", value)} />
                  <Field label="Jam" type="time" value={validation.time} onChange={(value) => updateValidation(index, "time", value)} />
                  <Field label="Pemberi validasi (nama/TTD)" value={validation.validator} onChange={(value) => updateValidation(index, "validator", value)} />
                  <Field label="Penerima (nama/TTD)" value={validation.recipient} onChange={(value) => updateValidation(index, "recipient", value)} />
                  <Field label="Lembur s.d. jam" type="time" value={validation.overtimeUntil} onChange={(value) => updateValidation(index, "overtimeUntil", value)} />
                  <Field label="TTD HSE" value={validation.hseSignature} onChange={(value) => updateValidation(index, "hseSignature", value)} />
                  <Field label="TTD Vendor/Mandor" value={validation.vendorSignature} onChange={(value) => updateValidation(index, "vendorSignature", value)} />
                </div>
              ))}
              {form.sika.dailyValidations.length < 7 && <button type="button" className="text-action" onClick={addValidation}>+ Tambah validasi hari</button>}
            </div>
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>K</span><div><h2>Penghentian / Pembatalan Izin</h2><p>Izin otomatis tidak berlaku saat darurat, kondisi tidak aman, atau perubahan pekerjaan di luar JSA.</p></div></div>
            <div className="jsa-form-grid">
              <Field label="Alasan penghentian/pembatalan" value={form.sika.stoppage.reason} onChange={(value) => updateSikaGroup("stoppage", "reason", value)} multiline />
              <Field label="Tanggal/jam" type="datetime-local" value={form.sika.stoppage.dateTime} onChange={(value) => updateSikaGroup("stoppage", "dateTime", value)} />
              <Field label="Dihentikan oleh (nama/TTD)" value={form.sika.stoppage.stoppedBy} onChange={(value) => updateSikaGroup("stoppage", "stoppedBy", value)} />
            </div>
          </section>

          <section className="jsa-form-section">
            <div className="jsa-section-title"><span>L</span><div><h2>Penyelesaian Izin Kerja</h2><p>Isi ketika pekerjaan selesai atau perlu dilanjutkan menggunakan izin baru.</p></div></div>
            <div className="jsa-sika-completion-checks">
              {[
                ["completed", "Pekerjaan telah selesai sepenuhnya"],
                ["continuedWithNewPermit", "Belum selesai, dilanjutkan dengan izin baru"],
                ["areaClean", "Area bersih dan aman"],
                ["equipmentRemoved", "LOTO, pembatas, dan alat sudah dilepas/dirapikan"],
              ].map(([field, label]) => (
                <label className="jsa-check" key={field}>
                  <input type="checkbox" checked={form.sika.completion[field]} onChange={(event) => updateSikaGroup("completion", field, event.target.checked)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
            <div className="jsa-form-grid">
              <Field label="Tanggal/jam" type="datetime-local" value={form.sika.completion.dateTime} onChange={(value) => updateSikaGroup("completion", "dateTime", value)} />
              <Field label="Dilaporkan oleh" value={form.sika.completion.reportedBy} onChange={(value) => updateSikaGroup("completion", "reportedBy", value)} />
              <Field label="Disetujui oleh" value={form.sika.completion.approvedBy} onChange={(value) => updateSikaGroup("completion", "approvedBy", value)} />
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
              <button type="button" className="secondary-btn" onClick={() => printDocument(selectedRecord, "jsa")}><Printer size={15} /> Cetak SIKA/JSA</button>
              {selectedRecord.permit && <button type="button" className="secondary-btn" onClick={() => printDocument(selectedRecord, "sika")}><Printer size={15} /> Cetak PTW</button>}
              {["DRAFT", "NEEDS_REVISION"].includes(selectedRecord.status) && <button type="button" className="secondary-btn" onClick={() => editRecord(selectedRecord)}>Edit JSA</button>}
              {selectedRecord.status === "DRAFT" && <button type="button" className="primary-btn compact" disabled={saving} onClick={() => submitExisting(selectedRecord)}><Send size={15} /> Kirim ke HSE</button>}
            </div>
          </div>
          {selectedRecord.review_comment && <div className="jsa-review-note"><b>Catatan HSE</b><p>{selectedRecord.review_comment}</p></div>}
          <div className="jsa-detail-grid">
            <div><small>Vendor</small><b>{selectedRecord.jsa.company}</b></div><div><small>Tanggal mulai</small><b>{formatDateTime(selectedRecord.jsa.sika?.jobStart || selectedRecord.jsa.jobDate)}</b></div><div><small>Lokasi</small><b>{selectedRecord.jsa.location}</b></div><div><small>Nomor JSA</small><b>{selectedRecord.jsa.sika?.jsaNumber || selectedRecord.jsa_no}</b></div>
          </div>
          <SikaJsaDetails record={selectedRecord} />

          {isHse && selectedRecord.status === "SUBMITTED" && (
            <section className="jsa-review-panel">
              <div className="jsa-section-title"><span><ShieldCheck size={18} /></span><div><h2>Tinjauan HSE</h2><p>Periksa pengendalian dan kecukupan persyaratan sebelum menerbitkan PTW.</p></div></div>
              {!permitForm ? (
                <button type="button" className="primary-btn compact" onClick={() => setPermitForm(getPermitDraft(selectedRecord.jsa, user))}><FileCheck2 size={15} /> Tinjau &amp; siapkan PTW</button>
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
                    <button type="submit" className="primary-btn compact" disabled={saving}><Check size={15} /> {saving ? "Menerbitkan..." : "Terbitkan PTW"}</button>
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
              <div className="jsa-section-title"><span><FileCheck2 size={18} /></span><div><h2>Permit to Work</h2><p>{selectedRecord.permit.permitNo} · diterbitkan {formatDate(selectedRecord.permit.issueDate)} · {selectedRecord.permit.status === "CLOSED" ? "Selesai" : "Izin aktif"}</p></div></div>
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
                  <button type="submit" className="secondary-btn" disabled={saving}><Check size={15} /> Catat penyelesaian PTW</button>
                </form>
              )}
            </section>
          )}
        </section>
      )}
    </div>
  );
}
