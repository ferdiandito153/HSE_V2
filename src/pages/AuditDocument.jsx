import { useCallback, useEffect, useState } from "react";
import { Download, RefreshCw, Upload } from "lucide-react";
import { api } from "../api";
import { formatDateTime } from "../utils/formatters";

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const ACCEPTED_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const comma = dataUrl.indexOf(",");
      if (comma < 0) {
        reject(new Error("File tidak dapat dibaca."));
        return;
      }
      resolve(dataUrl.slice(comma + 1));
    };
    reader.onerror = () => reject(new Error("Gagal membaca file."));
    reader.readAsDataURL(file);
  });
}

export default function AuditDocument({ token, notify }) {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloadingId, setDownloadingId] = useState("");
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const [form, setForm] = useState({
    title: "",
    category: "",
    auditDate: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api("audit.documents.list", {}, token);
      if (!Array.isArray(result)) {
        throw new Error("Format daftar Audit Document dari backend tidak valid.");
      }
      setDocuments(result);
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  function chooseFile(event) {
    const selected = event.target.files?.[0] || null;
    setError("");
    if (!selected) {
      setFile(null);
      return;
    }
    if (selected.size > MAX_FILE_SIZE) {
      setFile(null);
      setError("Ukuran file maksimal 8 MB.");
      event.target.value = "";
      return;
    }
    if (!ACCEPTED_TYPES.has(selected.type)) {
      setFile(null);
      setError("Format file harus PDF, Word, Excel, atau PowerPoint.");
      event.target.value = "";
      return;
    }
    setFile(selected);
  }

  async function uploadDocument(event) {
    event.preventDefault();
    if (!file) {
      setError("Pilih file dokumen yang akan diunggah.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const fileData = await readFileAsBase64(file);
      const saved = await api("audit.document.upload", {
        ...form,
        fileName: file.name,
        mimeType: file.type,
        fileData,
      }, token);
      if (!saved?.document_id) {
        throw new Error("Backend tidak mengembalikan dokumen yang tersimpan.");
      }
      setDocuments((current) => [saved, ...current]);
      setForm({
        title: "",
        category: "",
        auditDate: new Date().toISOString().slice(0, 10),
        notes: "",
      });
      setFile(null);
      event.currentTarget.reset();
      if (notify) notify("Dokumen audit berhasil diunggah.");
    } catch (uploadError) {
      setError(uploadError.message);
    } finally {
      setSaving(false);
    }
  }

  async function downloadDocument(document) {
    setDownloadingId(document.document_id);
    setError("");
    try {
      const result = await api("audit.document.get", {
        document_id: document.document_id,
      }, token);
      const binary = atob(result.fileData);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }
      const blob = new Blob([bytes], { type: result.mimeType });
      const url = URL.createObjectURL(blob);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = result.fileName || document.file_name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (downloadError) {
      setError(downloadError.message);
    } finally {
      setDownloadingId("");
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>Audit Document</h1>
          <p>Unggah dan kelola dokumen pendukung audit HSE.</p>
        </div>
        <button type="button" className="secondary-btn" onClick={loadDocuments} disabled={loading}>
          <RefreshCw size={15} /> {loading ? "Memuat..." : "Refresh"}
        </button>
      </div>

      <section className="table-card audit-document-upload">
        <div className="table-toolbar">
          <div>
            <b>Upload dokumen audit</b>
            <p className="muted">File disimpan privat di Google Drive · maksimal 8 MB</p>
          </div>
        </div>
        <form onSubmit={uploadDocument}>
          <div className="incident-input-grid">
            <label className="incident-input-field">
              <span>Nama dokumen *</span>
              <input
                value={form.title}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                maxLength={200}
                required
              />
            </label>
            <label className="incident-input-field">
              <span>Kategori audit *</span>
              <input
                value={form.category}
                onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                maxLength={120}
                required
              />
            </label>
            <label className="incident-input-field">
              <span>Tanggal audit *</span>
              <input
                type="date"
                value={form.auditDate}
                onChange={(event) => setForm((current) => ({ ...current, auditDate: event.target.value }))}
                required
              />
            </label>
            <label className="incident-input-field wide">
              <span>File dokumen *</span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                onChange={chooseFile}
                required
              />
              <small>{file ? file.name : "PDF, Word, Excel, atau PowerPoint"}</small>
            </label>
            <label className="incident-input-field wide">
              <span>Catatan</span>
              <textarea
                rows={3}
                maxLength={2000}
                value={form.notes}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
              />
            </label>
          </div>
          {error && <div className="hiradc-upload-error" role="alert">{error}</div>}
          <div className="form-actions">
            <button type="submit" className="primary-btn compact" disabled={saving}>
              <Upload size={15} /> {saving ? "Mengunggah..." : "Upload Dokumen"}
            </button>
          </div>
        </form>
      </section>

      <section className="table-card">
        <div className="table-toolbar">
          <div>
            <b>Dokumen audit tersimpan</b>
            <p className="muted">{documents.length} dokumen</p>
          </div>
        </div>
        {error && !documents.length && (
          <div className="riksa-api-alert" role="alert">
            <span>Gagal memuat dokumen: {error}</span>
            <button type="button" className="secondary-btn" onClick={loadDocuments} disabled={loading}>Coba lagi</button>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nama Dokumen</th>
                <th>Kategori</th>
                <th>Tanggal Audit</th>
                <th>File</th>
                <th>Catatan</th>
                <th>Diunggah</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="table-empty">Memuat dokumen...</td></tr>
              ) : documents.length === 0 ? (
                <tr><td colSpan={7} className="table-empty">Belum ada dokumen audit.</td></tr>
              ) : documents.map((document) => (
                <tr key={document.document_id}>
                  <td>{document.title}</td>
                  <td>{document.category}</td>
                  <td>{document.audit_date || "—"}</td>
                  <td>{document.file_name}</td>
                  <td>{document.notes || "—"}</td>
                  <td>{formatDateTime(document.uploaded_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="text-action"
                      onClick={() => downloadDocument(document)}
                      disabled={downloadingId === document.document_id}
                    >
                      <Download size={14} /> {downloadingId === document.document_id ? "Mengunduh..." : "Unduh"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {error && documents.length > 0 && <div className="hiradc-upload-error" role="alert">{error}</div>}
      </section>
    </>
  );
}
