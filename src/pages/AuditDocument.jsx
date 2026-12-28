import { useCallback, useEffect, useState } from "react";
import { ChevronRight, Download, Folder, FolderPlus, RefreshCw, Upload } from "lucide-react";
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

function getFolderPath(folders, folderId) {
  const foldersById = new Map(folders.map((folder) => [String(folder.folder_id), folder]));
  const path = [];
  const visited = new Set();
  let currentId = String(folderId || "");

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const folder = foldersById.get(currentId);
    if (!folder) break;
    path.push(folder);
    currentId = String(folder.parent_folder_id || "");
  }

  return path.reverse();
}

export default function AuditDocument({ token, notify }) {
  const [documents, setDocuments] = useState([]);
  const [folders, setFolders] = useState([]);
  const [currentFolderId, setCurrentFolderId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingFolder, setSavingFolder] = useState(false);
  const [downloadingId, setDownloadingId] = useState("");
  const [error, setError] = useState("");
  const [file, setFile] = useState(null);
  const [showFolderForm, setShowFolderForm] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [form, setForm] = useState({
    title: "",
    category: "",
    auditDate: new Date().toISOString().slice(0, 10),
    notes: "",
  });

  const loadDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const [documentResult, folderResult] = await Promise.all([
        api("audit.documents.list", {}, token),
        api("audit.folders.list", {}, token),
      ]);
      if (!Array.isArray(documentResult) || !Array.isArray(folderResult)) {
        throw new Error("Format daftar folder atau dokumen audit dari backend tidak valid.");
      }
      setDocuments(documentResult);
      setFolders(folderResult);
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
        folder_id: currentFolderId,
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

  async function createFolder(event) {
    event.preventDefault();
    const name = folderName.trim();
    if (!name) {
      setError("Nama folder wajib diisi.");
      return;
    }

    setSavingFolder(true);
    setError("");
    try {
      const created = await api("audit.folder.create", {
        name,
        parent_folder_id: currentFolderId,
      }, token);
      if (!created?.folder_id) {
        throw new Error("Backend tidak mengembalikan folder yang tersimpan.");
      }
      setFolders((current) => [...current, created]);
      setFolderName("");
      setShowFolderForm(false);
      if (notify) notify(`Folder "${created.name}" berhasil dibuat.`);
    } catch (createError) {
      setError(createError.message);
    } finally {
      setSavingFolder(false);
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

  const currentFolder = folders.find((folder) => String(folder.folder_id) === currentFolderId) || null;
  const folderPath = getFolderPath(folders, currentFolderId);
  const childFolders = folders.filter((folder) => (
    String(folder.parent_folder_id || "") === currentFolderId
  ));
  const currentDocuments = documents.filter((document) => (
    String(document.folder_id || "") === currentFolderId
  ));
  const folderCounts = documents.reduce((counts, document) => {
    const folderId = String(document.folder_id || "");
    counts[folderId] = (counts[folderId] || 0) + 1;
    return counts;
  }, {});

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

      <section className="table-card audit-folder-browser">
        <div className="audit-folder-heading">
          <div>
            <b>Folder dokumen audit</b>
            <p className="muted">Buat folder dan subfolder untuk mengelompokkan dokumen.</p>
          </div>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => {
              setShowFolderForm((open) => !open);
              setFolderName("");
              setError("");
            }}
          >
            <FolderPlus size={15} /> Buat Folder
          </button>
        </div>

        <nav className="audit-folder-breadcrumbs" aria-label="Lokasi folder">
          <button type="button" onClick={() => setCurrentFolderId("")}>Folder utama</button>
          {folderPath.map((folder) => (
            <span key={folder.folder_id}>
              <ChevronRight size={14} />
              <button
                type="button"
                onClick={() => setCurrentFolderId(String(folder.folder_id))}
              >
                {folder.name}
              </button>
            </span>
          ))}
        </nav>

        {showFolderForm && (
          <form className="audit-folder-create" onSubmit={createFolder}>
            <label htmlFor="audit-folder-name">Nama folder baru</label>
            <div>
              <input
                id="audit-folder-name"
                value={folderName}
                onChange={(event) => setFolderName(event.target.value)}
                maxLength={100}
                placeholder={currentFolder ? `Subfolder di ${currentFolder.name}` : "Contoh: Audit Internal"}
                required
              />
              <button type="submit" className="primary-btn compact" disabled={savingFolder}>
                <FolderPlus size={15} /> {savingFolder ? "Membuat..." : "Simpan Folder"}
              </button>
            </div>
          </form>
        )}

        {error && <div className="hiradc-upload-error" role="alert">{error}</div>}
        {loading ? (
          <p className="audit-folder-empty">Memuat folder...</p>
        ) : childFolders.length ? (
          <div className="audit-folder-grid">
            {childFolders.map((folder) => (
              <button
                type="button"
                className="audit-folder-card"
                key={folder.folder_id}
                onClick={() => {
                  setCurrentFolderId(String(folder.folder_id));
                  setShowFolderForm(false);
                  setError("");
                }}
              >
                <Folder size={20} />
                <span>
                  <b>{folder.name}</b>
                  <small>{folderCounts[String(folder.folder_id)] || 0} dokumen</small>
                </span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        ) : (
          <p className="audit-folder-empty">
            {currentFolder
              ? "Belum ada subfolder. Buat folder baru untuk menambahkan tingkat berikutnya."
              : "Belum ada folder. Buat folder pertama untuk mulai mengelompokkan dokumen."}
          </p>
        )}
      </section>

      <section className="table-card audit-document-upload">
        <div className="table-toolbar">
          <div>
            <b>Upload dokumen audit</b>
            <p className="muted">
              Tujuan: {folderPath.map((folder) => folder.name).join(" / ") || "Folder utama"}
              {" · "}File privat di Google Drive · maksimal 8 MB
            </p>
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
            <b>Dokumen di folder ini</b>
            <p className="muted">{currentDocuments.length} dokumen</p>
          </div>
        </div>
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
              ) : currentDocuments.length === 0 ? (
                <tr><td colSpan={7} className="table-empty">Belum ada dokumen di folder ini.</td></tr>
              ) : currentDocuments.map((document) => (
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
      </section>
    </>
  );
}
