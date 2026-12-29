import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Camera,
  ClipboardList,
  Download,
  FileImage,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../api";

const statuses = ["OPEN", "ON PROGRESS", "CLOSED"];
const maxEvidenceFiles = 4;
const maxEvidenceBytes = 300 * 1024;
const supportedEvidenceTypes = ["image/jpeg", "image/png", "image/webp"];
const statusLabels = {
  OPEN: "Open",
  "ON PROGRESS": "On Progress",
  CLOSED: "Close",
};

function currentDate() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function statusClass(status) {
  return String(status || "OPEN").toLowerCase().replace(/\s+/g, "-");
}

function readEvidenceFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const separator = result.indexOf(",");
      if (separator < 0) {
        reject(new Error(`Gagal membaca file ${file.name}.`));
        return;
      }
      resolve({
        name: file.name,
        mimeType: file.type,
        data: result.slice(separator + 1),
      });
    };
    reader.onerror = () => reject(new Error(`Gagal membaca file ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function IssueForm({ issue, token, onClose, onSaved }) {
  const [form, setForm] = useState(() => ({
    issue: issue?.issue || "",
    reportedDate: issue?.reportedDate || currentDate(),
    pic: issue?.pic || "",
    status: issue?.status || "OPEN",
    dueDate: issue?.dueDate || "",
    actionPlan: issue?.actionPlan || "",
    progress: issue?.progress || "",
  }));
  const [retainedIds, setRetainedIds] = useState(
    () => (issue?.evidence || []).map((file) => file.id)
  );
  const [newFiles, setNewFiles] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function addEvidence(event) {
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    const total = retainedIds.length + newFiles.length + selected.length;
    if (total > maxEvidenceFiles) {
      setError(`Maksimal ${maxEvidenceFiles} foto bukti.`);
      return;
    }
    const invalid = selected.find((file) =>
      !supportedEvidenceTypes.includes(file.type) || file.size > maxEvidenceBytes
    );
    if (invalid) {
      setError("Bukti harus berupa JPEG, PNG, atau WebP, maksimal 300 KB per foto.");
      return;
    }
    setError("");
    setNewFiles((current) => [...current, ...selected]);
  }

  function removeNewFile(index) {
    setNewFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
  }

  async function submit(event) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      const evidenceFiles = await Promise.all(newFiles.map(readEvidenceFile));
      const result = await api("issues.save", {
        ...(issue ? { issue_id: issue.issue_id } : {}),
        ...form,
        retainedEvidenceIds: retainedIds,
        evidenceFiles,
      }, token);
      onSaved(result);
    } catch (saveError) {
      setError(saveError.message || "Gagal menyimpan issue.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="issue-modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="issue-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="issue-form-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="issue-modal-heading">
          <div>
            <span className="eyebrow red">{issue ? "PERBARUI CATATAN" : "PENCATATAN HSE"}</span>
            <h2 id="issue-form-title">{issue ? "Edit Issue K3L" : "Tambah Issue K3L"}</h2>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Tutup form">
            <X size={18} />
          </button>
        </header>
        <form className="issue-form" onSubmit={submit}>
          <div className="issue-form-grid">
            <label className="issue-form-wide">
              Issue <span>*</span>
              <textarea
                name="issue"
                value={form.issue}
                onChange={updateField}
                required
                maxLength={3000}
                rows={3}
                placeholder="Jelaskan masalah atau temuan K3L"
              />
            </label>
            <label>
              Tanggal Lapor <span>*</span>
              <input
                name="reportedDate"
                type="date"
                value={form.reportedDate}
                onChange={updateField}
                required
              />
            </label>
            <label>
              PIC
              <input name="pic" value={form.pic} onChange={updateField} maxLength={200} />
            </label>
            <label>
              Status
              <select name="status" value={form.status} onChange={updateField}>
                {statuses.map((status) => (
                  <option value={status} key={status}>{statusLabels[status]}</option>
                ))}
              </select>
            </label>
            <label>
              Due Date
              <input name="dueDate" type="date" value={form.dueDate} onChange={updateField} />
            </label>
            <label className="issue-form-wide">
              Rencana Tindak Lanjut
              <textarea
                name="actionPlan"
                value={form.actionPlan}
                onChange={updateField}
                maxLength={4000}
                rows={3}
                placeholder="Rencana perbaikan atau tindak lanjut"
              />
            </label>
            <label className="issue-form-wide">
              Keterangan / Progress
              <textarea
                name="progress"
                value={form.progress}
                onChange={updateField}
                maxLength={4000}
                rows={3}
                placeholder="Catat perkembangan atau keterangan"
              />
            </label>
          </div>

          <div className="issue-evidence-form">
            <div>
              <b>Bukti / Evidence</b>
              <small>JPEG, PNG, WebP · maks. 4 foto · 300 KB per foto</small>
            </div>
            {issue?.evidence?.length > 0 && (
              <div className="issue-existing-evidence">
                {issue.evidence.map((file) => {
                  const retained = retainedIds.includes(file.id);
                  return (
                    <label className={retained ? "" : "removed"} key={file.id}>
                      <input
                        type="checkbox"
                        checked={retained}
                        onChange={() => setRetainedIds((current) => (
                          retained
                            ? current.filter((id) => id !== file.id)
                            : [...current, file.id]
                        ))}
                      />
                      <FileImage size={15} />
                      <span>{file.name}</span>
                      {!retained && <small>Akan dihapus</small>}
                    </label>
                  );
                })}
              </div>
            )}
            {newFiles.length > 0 && (
              <ul className="issue-new-files">
                {newFiles.map((file, index) => (
                  <li key={`${file.name}-${file.lastModified}`}>
                    <FileImage size={15} />
                    <span>{file.name}</span>
                    <button type="button" onClick={() => removeNewFile(index)} aria-label={`Hapus ${file.name}`}>
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <label className="issue-upload-button">
              <Plus size={15} /> Tambah foto
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={retainedIds.length + newFiles.length >= maxEvidenceFiles}
                onChange={addEvidence}
              />
            </label>
          </div>

          {error && <div className="issue-inline-error" role="alert"><AlertCircle size={15} />{error}</div>}
          <div className="issue-form-actions">
            <button className="secondary-btn" type="button" onClick={onClose} disabled={saving}>Batal</button>
            <button className="primary-btn compact" type="submit" disabled={saving}>
              {saving ? <Loader2 size={15} className="spinning" /> : null}
              {saving ? "Menyimpan..." : "Simpan Issue"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function EvidenceDialog({ issue, token, onClose }) {
  const [evidence, setEvidence] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all(issue.evidence.map(async (file) => {
      const result = await api("issues.evidence.get", {
        issue_id: issue.issue_id,
        evidence_id: file.id,
      }, token);
      if (!result?.mimeType || !result?.fileData) {
        throw new Error("Respons file bukti dari backend tidak valid.");
      }
      return {
        ...file,
        source: `data:${result.mimeType};base64,${result.fileData}`,
      };
    }))
      .then((files) => {
        if (active) setEvidence(files);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || "Gagal memuat bukti.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [issue, token]);

  return (
    <div className="issue-modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="issue-evidence-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="issue-evidence-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="issue-modal-heading">
          <div>
            <span className="eyebrow red">BUKTI ISSUE</span>
            <h2 id="issue-evidence-title">{issue.issue}</h2>
          </div>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Tutup bukti">
            <X size={18} />
          </button>
        </header>
        {loading && <div className="issue-loading"><Loader2 size={19} className="spinning" /> Memuat bukti...</div>}
        {error && <div className="issue-inline-error" role="alert"><AlertCircle size={15} />{error}</div>}
        {!loading && !error && (
          <div className="issue-evidence-gallery">
            {evidence.map((file) => (
              <figure key={file.id}>
                <img src={file.source} alt={file.name} />
                <figcaption>
                  <span>{file.name}</span>
                  <a href={file.source} download={file.name} aria-label={`Unduh ${file.name}`}><Download size={15} /></a>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export default function IssueManagement({ token, notify }) {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [editingIssue, setEditingIssue] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [evidenceIssue, setEvidenceIssue] = useState(null);
  const [updatingId, setUpdatingId] = useState("");

  const loadIssues = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api("issues.list", {}, token);
      if (!Array.isArray(result?.items) || !result?.summary) {
        throw new Error("Format data Issue K3L dari backend tidak valid.");
      }
      setItems(result.items);
      setSummary(result.summary);
      setError("");
    } catch (loadError) {
      setItems([]);
      setSummary(null);
      setError(loadError.message || "Gagal memuat Issue K3L.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { loadIssues(); }, [loadIssues]);

  const filteredItems = useMemo(() => {
    const search = query.trim().toLocaleLowerCase("id-ID");
    return items.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (!search) return true;
      return [
        item.issue,
        item.pic,
        item.actionPlan,
        item.progress,
      ].some((value) => String(value || "").toLocaleLowerCase("id-ID").includes(search));
    });
  }, [items, query, statusFilter]);

  async function updateStatus(issue, status) {
    setUpdatingId(issue.issue_id);
    setError("");
    try {
      const updated = await api("issues.status.update", {
        issue_id: issue.issue_id,
        status,
      }, token);
      setItems((current) => current.map((item) => (
        item.issue_id === updated.issue_id ? updated : item
      )));
      setSummary((current) => current
        ? {
          total: current.total,
          open: current.open - Number(issue.status === "OPEN") + Number(updated.status === "OPEN"),
          onProgress: current.onProgress - Number(issue.status === "ON PROGRESS") + Number(updated.status === "ON PROGRESS"),
          closed: current.closed - Number(issue.status === "CLOSED") + Number(updated.status === "CLOSED"),
        }
        : current);
      notify?.("Status issue berhasil diperbarui.");
    } catch (updateError) {
      setError(updateError.message || "Gagal memperbarui status issue.");
      notify?.(updateError.message || "Gagal memperbarui status issue.");
    } finally {
      setUpdatingId("");
    }
  }

  function handleSaved(savedIssue) {
    setShowForm(false);
    setEditingIssue(null);
    setItems((current) => {
      const exists = current.some((item) => item.issue_id === savedIssue.issue_id);
      return exists
        ? current.map((item) => item.issue_id === savedIssue.issue_id ? savedIssue : item)
        : [savedIssue, ...current];
    });
    loadIssues();
    notify?.("Issue K3L berhasil disimpan.");
  }

  return (
    <div className="issue-module">
      <div className="page-heading">
        <div>
          <span className="eyebrow red">HEALTH · SAFETY · ENVIRONMENT</span>
          <h1>Issue K3L</h1>
          <p>Catat issue, pantau tindak lanjut, dan perbarui status penyelesaian.</p>
        </div>
        <div className="issue-heading-actions">
          <button className="secondary-btn" type="button" onClick={loadIssues} disabled={loading}>
            <RefreshCw size={15} className={loading ? "refreshing" : ""} /> Muat ulang
          </button>
          <button
            className="primary-btn compact"
            type="button"
            onClick={() => { setEditingIssue(null); setShowForm(true); }}
          >
            <Plus size={16} /> Tambah Issue
          </button>
        </div>
      </div>

      <div className="issue-summary-grid" aria-label="Ringkasan status issue">
        {[
          { label: "Total Issue", value: summary?.total, filter: "ALL", style: "total" },
          { label: "Open", value: summary?.open, filter: "OPEN", style: "open" },
          { label: "On Progress", value: summary?.onProgress, filter: "ON PROGRESS", style: "progress" },
          { label: "Close", value: summary?.closed, filter: "CLOSED", style: "closed" },
        ].map((card) => (
          <button
            className={`issue-summary-card ${card.style}${statusFilter === card.filter ? " active" : ""}`}
            type="button"
            key={card.label}
            onClick={() => setStatusFilter(card.filter)}
            aria-pressed={statusFilter === card.filter}
          >
            <span>{card.label}</span>
            <strong>{loading ? "—" : (card.value ?? "—")}</strong>
            <small>{card.filter === "ALL" ? "Semua issue" : "Berdasarkan status"}</small>
          </button>
        ))}
      </div>

      {error && <div className="issue-api-error" role="alert"><AlertCircle size={16} />{error}</div>}

      <section className="table-card issue-table-card">
        <div className="issue-table-toolbar">
          <div>
            <h2><ClipboardList size={18} /> Daftar Issue</h2>
            <p>{loading ? "Memuat data..." : `${filteredItems.length} issue ditampilkan`}</p>
          </div>
          <div className="issue-filters">
            <label className="issue-search">
              <Search size={15} />
              <input
                aria-label="Cari issue"
                placeholder="Cari issue, PIC, tindak lanjut..."
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <select
              aria-label="Filter status"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="ALL">Semua status</option>
              {statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
            </select>
          </div>
        </div>
        <div className="issue-table-scroll">
          <table className="issue-table">
            <thead>
              <tr>
                <th>Issue</th>
                <th>Tanggal Lapor</th>
                <th>PIC</th>
                <th>Status</th>
                <th>Due Date</th>
                <th>Rencana Tindak Lanjut</th>
                <th>Keterangan / Progress</th>
                <th>Evidence</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan="9" className="issue-empty"><Loader2 size={18} className="spinning" /> Memuat data issue...</td></tr>
              )}
              {!loading && !error && filteredItems.length === 0 && (
                <tr><td colSpan="9" className="issue-empty"><Camera size={19} />Belum ada issue sesuai filter.</td></tr>
              )}
              {!loading && filteredItems.map((issue) => (
                <tr key={issue.issue_id}>
                  <td className="issue-description-cell">{issue.issue || "—"}</td>
                  <td>{formatDate(issue.reportedDate)}</td>
                  <td>{issue.pic || "—"}</td>
                  <td>
                    <select
                      className={`issue-status-select ${statusClass(issue.status)}`}
                      aria-label={`Status untuk ${issue.issue}`}
                      value={issue.status}
                      disabled={updatingId === issue.issue_id}
                      onChange={(event) => updateStatus(issue, event.target.value)}
                    >
                      {statuses.map((status) => <option value={status} key={status}>{statusLabels[status]}</option>)}
                    </select>
                  </td>
                  <td className={issue.status !== "CLOSED" && issue.dueDate && issue.dueDate < currentDate() ? "issue-overdue" : ""}>
                    {formatDate(issue.dueDate)}
                  </td>
                  <td className="issue-long-cell">{issue.actionPlan || "—"}</td>
                  <td className="issue-long-cell">{issue.progress || "—"}</td>
                  <td>
                    {issue.evidence?.length ? (
                      <button className="issue-evidence-link" type="button" onClick={() => setEvidenceIssue(issue)}>
                        <Camera size={14} /> {issue.evidence.length} foto
                      </button>
                    ) : <span className="issue-no-evidence">—</span>}
                  </td>
                  <td>
                    <button
                      className="issue-edit-button"
                      type="button"
                      onClick={() => { setEditingIssue(issue); setShowForm(true); }}
                      aria-label={`Edit ${issue.issue}`}
                    >
                      <Pencil size={14} /> Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {showForm && (
        <IssueForm
          key={editingIssue?.issue_id || "new"}
          issue={editingIssue}
          token={token}
          onClose={() => { setShowForm(false); setEditingIssue(null); }}
          onSaved={handleSaved}
        />
      )}
      {evidenceIssue && (
        <EvidenceDialog issue={evidenceIssue} token={token} onClose={() => setEvidenceIssue(null)} />
      )}
    </div>
  );
}
