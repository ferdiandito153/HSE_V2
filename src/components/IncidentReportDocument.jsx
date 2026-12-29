import {
  HSE_REPORT_FIELDS,
  HSE_REPORT_LOSS_FIELDS,
  HSE_REPORT_SIGNATURES,
  HSE_REPORT_TYPES,
} from "../utils/hseReportFields";

function formatDocumentDate(value) {
  if (!value) return "";
  const [year, month, day] = String(value).split("-");
  return `${day}-${month}-${year}`;
}

function DocumentField({ field, value, number }) {
  const formattedValue = field.type === "date" ? formatDocumentDate(value) : value;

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

export default function IncidentReportDocument({ report }) {
  const printField = (key) => report[key] || "";

  return (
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
            {HSE_REPORT_TYPES.map(({ key, label, translation }) => (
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
            {HSE_REPORT_FIELDS.map((field, index) => (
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
            {HSE_REPORT_LOSS_FIELDS.map((field, index) => (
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
            {HSE_REPORT_SIGNATURES.map((signature, index) => (
              <div className="incident-signature" key={signature.label}>
                <span className="signature-space">
                  {printField(`signature${index}`) || signature.defaultName || ""}
                </span>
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
  );
}
