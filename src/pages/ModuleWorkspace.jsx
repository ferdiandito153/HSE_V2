
import { useMemo, useState } from "react";
import { Plus, Search, Filter, Download } from "lucide-react";

export default function ModuleWorkspace({
  title,
  subtitle,
  description,
  columns = [],
  filters = ["ALL", "OPEN", "IN PROGRESS", "CLOSED"],
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");

  const rows = useMemo(() => [], []);

  const filteredRows = rows.filter((row) => {
    const matchesSearch = Object.values(row).some((value) =>
      String(value ?? "").toLowerCase().includes(search.toLowerCase())
    );

    const matchesStatus =
      status === "ALL" || row.status === status;

    return matchesSearch && matchesStatus;
  });

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>

        <button
          className="primary-btn compact"
          onClick={() =>
            window.alert(
              "Form input akan diaktifkan setelah endpoint backend modul ini tersedia."
            )
          }
        >
          <Plus size={16} /> Tambah Data
        </button>
      </div>

      <section className="module-intro">
        <h3>{title} Workspace</h3>
        <p>{description}</p>
      </section>

      <div className="module-summary-grid">
        <div className="stat-card">
          <span>Total Records</span>
          <strong>—</strong>
          <small>Menunggu integrasi database</small>
        </div>

        <div className="stat-card">
          <span>Open</span>
          <strong>—</strong>
          <small>Menunggu integrasi database</small>
        </div>

        <div className="stat-card">
          <span>In Progress</span>
          <strong>—</strong>
          <small>Menunggu integrasi database</small>
        </div>

        <div className="stat-card">
          <span>Closed</span>
          <strong>—</strong>
          <small>Menunggu integrasi database</small>
        </div>
      </div>

      <section className="table-card">
        <div className="module-toolbar">
          <div className="searchbox module-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={`Cari ${title.toLowerCase()}...`}
            />
          </div>

          <div className="filter-control">
            <Filter size={16} />
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              {filters.map((item) => (
                <option key={item} value={item}>
                  {item === "ALL" ? "Semua Status" : item}
                </option>
              ))}
            </select>
          </div>

          <button
            className="secondary-btn"
            onClick={() =>
              window.alert("Export akan tersedia setelah data terhubung.")
            }
          >
            <Download size={15} /> Export
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column}>{column}</th>
                ))}
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 2}
                    className="table-empty"
                  >
                    Belum ada data. Database modul ini belum
                    dihubungkan ke backend.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row, index) => (
                  <tr key={row.id || index}>
                    {columns.map((column) => (
                      <td key={column}>{row[column] || "—"}</td>
                    ))}
                    <td>{row.status || "—"}</td>
                    <td>—</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
