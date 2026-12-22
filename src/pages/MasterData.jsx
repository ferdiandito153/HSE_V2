
import { useEffect, useState } from "react";
import { Database, RefreshCw } from "lucide-react";
import { api } from "../api";
import { DEFAULT_DEPARTMENTS, DEFAULT_LOCATIONS } from "../data/masterDataDefaults";

const MASTER_TABLES = [
  { key: "departments", label: "Departments" },
  { key: "locations", label: "Locations" },
  { key: "categories", label: "Categories" },
  { key: "hazard_types", label: "Hazard Types" },
  { key: "risk_matrix", label: "Risk Matrix" },
];

export default function MasterData({ token, notify }) {
  const [data, setData] = useState({});
  const [selected, setSelected] = useState("departments");
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  async function loadMaster() {
    setLoading(true);
    try {
      const result = await api("master.getAll", {}, token);
      setData(result || {});
      return result || {};
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadMaster().catch((error) => notify(error.message));
  }, []);

  async function addDefaultDepartmentsAndLocations() {
    setSeeding(true);
    try {
      const current = await api("master.getAll", {}, token);
      const definitions = [
        {
          table: "DEPARTMENTS",
          collection: "departments",
          nameField: "department_name",
          names: DEFAULT_DEPARTMENTS,
        },
        {
          table: "LOCATIONS",
          collection: "locations",
          nameField: "location_name",
          names: DEFAULT_LOCATIONS,
        },
      ];
      let added = 0;

      for (const definition of definitions) {
        const existingNames = new Set(
          (Array.isArray(current?.[definition.collection]) ? current[definition.collection] : [])
            .map((row) => String(row?.[definition.nameField] || "").trim().toLocaleLowerCase())
        );

        for (const name of definition.names) {
          if (existingNames.has(name.toLocaleLowerCase())) continue;

          await api(
            "master.save",
            {
              table: definition.table,
              record: {
                [definition.nameField]: name,
                is_active: true,
              },
            },
            token
          );
          existingNames.add(name.toLocaleLowerCase());
          added += 1;
        }
      }

      const refreshed = await api("master.getAll", {}, token);
      setData(refreshed || {});
      notify(
        added
          ? `${added} data department/lokasi berhasil ditambahkan.`
          : "Department dan lokasi default sudah tersedia."
      );
    } catch (error) {
      notify(`Gagal menambahkan data default: ${error.message}`);
      try {
        const refreshed = await api("master.getAll", {}, token);
        setData(refreshed || {});
      } catch (refreshError) {
        notify(`Gagal memuat ulang Master Data: ${refreshError.message}`);
      }
    } finally {
      setSeeding(false);
    }
  }

  const rows = data[selected] || [];
  const columns = rows.length ? Object.keys(rows[0]) : [];

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">SYSTEM</span>
          <h1>Master Data</h1>
          <p>Kelola referensi dasar aplikasi HSE V2.</p>
        </div>
        <button
          className="secondary-btn"
          onClick={() => loadMaster().catch((error) => notify(error.message))}
          disabled={loading || seeding}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      <section className="master-seed-panel">
        <div>
          <b>Data awal Department & Location</b>
          <p>Tambahkan department bawaan serta Gudang 1–10 dan Office Depan/Belakang yang belum tersedia.</p>
        </div>
        <button
          className="secondary-btn"
          onClick={addDefaultDepartmentsAndLocations}
          disabled={loading || seeding}
        >
          <Database size={15} /> {seeding ? "Menyimpan..." : "Tambahkan Data"}
        </button>
      </section>

      <div className="master-tabs">
        {MASTER_TABLES.map((item) => (
          <button
            key={item.key}
            className={selected === item.key ? "active" : ""}
            onClick={() => setSelected(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <section className="table-card">
        <div className="table-toolbar">
          <b>{MASTER_TABLES.find((item) => item.key === selected)?.label}</b>
          <span className="muted">{rows.length} records</span>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="table-empty">Memuat master data...</td>
                </tr>
              ) : rows.map((row, index) => (
                <tr key={index}>
                  {columns.map((column) => (
                    <td key={column}>{String(row[column] ?? "—")}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && rows.length === 0 && (
            <div className="table-empty">Belum ada data pada master ini.</div>
          )}
        </div>
      </section>
    </>
  );
}
