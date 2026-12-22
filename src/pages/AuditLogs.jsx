
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../api";
import { formatDateTime } from "../utils/formatters";

export default function AuditLogs({ token, notify }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadLogs() {
    setLoading(true);
    try {
      const result = await api("admin.audit.list", {}, token);
      setLogs(Array.isArray(result) ? result.reverse() : []);
    } catch (error) {
      notify(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">SYSTEM</span>
          <h1>Audit Logs</h1>
          <p>Riwayat aktivitas pengguna di dalam sistem.</p>
        </div>
        <button className="secondary-btn" onClick={loadLogs}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <section className="table-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Waktu</th>
                <th>User ID</th>
                <th>Module</th>
                <th>Action</th>
                <th>Record ID</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan="6" className="table-empty">Memuat audit logs...</td></tr>
              ) : logs.map((log) => (
                <tr key={log.log_id}>
                  <td>{formatDateTime(log.created_at)}</td>
                  <td>{log.user_id}</td>
                  <td>{log.module}</td>
                  <td>{log.action}</td>
                  <td>{log.record_id}</td>
                  <td>{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && logs.length === 0 && (
            <div className="table-empty">Belum ada aktivitas.</div>
          )}
        </div>
      </section>
    </>
  );
}
