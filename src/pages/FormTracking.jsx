import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { api } from "../api";

function displayDate(value) {
  const date = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "—";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

export default function FormTracking({ token }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const loadRecords = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api("safety.inspection.list", {}, token);
      if (!Array.isArray(result)) {
        throw new Error("Format riwayat Safety Inspection dari backend tidak valid.");
      }
      setRecords(result.filter((record) => record.reported_by === "EXTERNAL"));
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadRecords();
  }, [loadRecords]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return records;
    return records.filter((record) => [
      record.inspection_no,
      record.inspector,
      record.department,
      record.area,
      record.finding,
      record.hazardType,
      record.correctiveAction,
      record.pic,
      record.status,
    ].some((value) => String(value || "").toLowerCase().includes(query)));
  }, [records, search]);

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>Form Tracking</h1>
          <p>Riwayat kiriman Safety Inspection dari formulir publik.</p>
        </div>
        <button
          type="button"
          className="secondary-btn"
          onClick={loadRecords}
          disabled={loading}
        >
          <RefreshCw size={15} /> {loading ? "Memuat..." : "Refresh"}
        </button>
      </div>

      <section className="table-card">
        <div className="tracking-page-filters">
          <label className="searchbox tracking-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari inspector, area, temuan, atau PIC..."
              aria-label="Cari riwayat Safety Inspection"
            />
          </label>
          <span className="inspection-record-count">{filteredRecords.length} laporan</span>
        </div>
        {error && (
          <div className="riksa-api-alert" role="alert">
            <span>Gagal memuat riwayat: {error}</span>
            <button type="button" className="secondary-btn" onClick={loadRecords} disabled={loading}>
              Coba lagi
            </button>
          </div>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tanggal</th>
                <th>Nama Inspector</th>
                <th>Unit / Department</th>
                <th>Area</th>
                <th>Temuan</th>
                <th>Jenis Bahaya</th>
                <th>Syarat Perbaikan</th>
                <th>PIC</th>
                <th>Target Selesai</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10} className="table-empty">Memuat riwayat...</td></tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={10} className="table-empty">
                    {error ? "Riwayat tidak tersedia karena gagal dimuat." : "Belum ada kiriman Safety Inspection."}
                  </td>
                </tr>
              ) : filteredRecords.map((record) => (
                <tr key={record.inspection_id}>
                  <td>{displayDate(record.date)}</td>
                  <td>{record.inspector || "—"}</td>
                  <td>{record.department || "—"}</td>
                  <td>{record.area || "—"}</td>
                  <td>{record.finding || "—"}</td>
                  <td>{record.hazardType || "—"}</td>
                  <td>{record.correctiveAction || record.recommendation || "—"}</td>
                  <td>{record.pic || "—"}</td>
                  <td>{displayDate(record.dueDate)}</td>
                  <td>{record.status || "OPEN"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
