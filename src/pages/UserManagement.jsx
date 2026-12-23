
import { useEffect, useState } from "react";
import { Plus, RefreshCw, Search, X } from "lucide-react";
import { api } from "../api";

export default function UserManagement({ token, notify }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);

  const emptyForm = {
    username: "",
    full_name: "",
    password: "",
    role: "HSE",
    department_id: "",
  };

  const [form, setForm] = useState(emptyForm);

  async function loadUsers() {
    setLoading(true);
    try {
      const result = await api("admin.users.list", {}, token);
      setUsers(Array.isArray(result) ? result : []);
    } catch (error) {
      notify(error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function createUser(event) {
    event.preventDefault();
    setBusy(true);

    try {
      await api("admin.users.create", form, token);
      setForm(emptyForm);
      setShowForm(false);
      notify("User berhasil dibuat.");
      await loadUsers();
    } catch (error) {
      notify(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleUser(user) {
    const nextStatus = String(user.is_active) === "false";

    try {
      await api(
        "admin.users.setActive",
        {
          user_id: user.user_id,
          is_active: nextStatus,
        },
        token
      );

      notify("Status user berhasil diperbarui.");
      await loadUsers();
    } catch (error) {
      notify(error.message);
    }
  }

  const filtered = users.filter((user) =>
    [
      user.full_name,
      user.username,
      user.role,
    ].join(" ").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">ADMINISTRATION</span>
          <h1>User Management</h1>
          <p>Kelola akun dan hak akses pengguna HSE V2.</p>
        </div>

        <button
          className="primary-btn compact"
          onClick={() => setShowForm(true)}
        >
          <Plus size={16} /> Tambah User
        </button>
      </div>

      {showForm && (
        <form className="user-form" onSubmit={createUser}>
          <div className="table-toolbar">
            <h3>Buat akun pengguna</h3>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShowForm(false)}
            >
              <X size={18} />
            </button>
          </div>

          <div className="form-grid">
            <label>
              Nama lengkap
              <input
                required
                value={form.full_name}
                onChange={(e) =>
                  setForm({ ...form, full_name: e.target.value })
                }
              />
            </label>

            <label>
              Username
              <input
                required
                minLength={3}
                value={form.username}
                onChange={(e) =>
                  setForm({ ...form, username: e.target.value })
                }
              />
            </label>

            <label>
              Password (minimal 12 karakter)
              <input
                required
                minLength={12}
                type="password"
                value={form.password}
                onChange={(e) =>
                  setForm({ ...form, password: e.target.value })
                }
              />
            </label>

            <label>
              Role
              <select
                value={form.role}
                onChange={(e) =>
                  setForm({ ...form, role: e.target.value })
                }
              >
                <option value="HSE">HSE</option>
                <option value="OHS">OHS</option>
                <option value="Asst. Dept Head HSE">Asst. Dept Head HSE</option>
                <option value="ADMIN">ADMIN</option>
              </select>
            </label>

            <label>
              Department ID
              <input
                value={form.department_id}
                placeholder="Contoh: KA 261"
                onChange={(e) =>
                  setForm({ ...form, department_id: e.target.value })
                }
              />
            </label>
          </div>

          <div className="form-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => setShowForm(false)}
            >
              Batal
            </button>
            <button className="primary-btn compact" disabled={busy}>
              {busy ? "Menyimpan..." : "Simpan User"}
            </button>
          </div>
        </form>
      )}

      <section className="table-card">
        <div className="module-toolbar">
          <div className="searchbox module-search">
            <Search size={16} />
            <input
              placeholder="Cari nama, username, atau role..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <button className="secondary-btn" onClick={loadUsers}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nama</th>
                <th>Username</th>
                <th>Role</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="5" className="table-empty">
                    Memuat pengguna...
                  </td>
                </tr>
              ) : filtered.map((user) => {
                const active = String(user.is_active) !== "false";

                return (
                  <tr key={user.user_id}>
                    <td><b>{user.full_name || "—"}</b></td>
                    <td>{user.username}</td>
                    <td>
                      <span className={`role ${user.role === "ADMIN" ? "admin" : ""}`}>
                        {user.role}
                      </span>
                    </td>
                    <td>
                      <span className={active ? "status-active" : "status-inactive"}>
                        {active ? "● Aktif" : "● Nonaktif"}
                      </span>
                    </td>
                    <td>
                      <button
                        className="text-action"
                        onClick={() => toggleUser(user)}
                      >
                        {active ? "Nonaktifkan" : "Aktifkan"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {!loading && filtered.length === 0 && (
            <div className="table-empty">Pengguna tidak ditemukan.</div>
          )}
        </div>
      </section>
    </>
  );
}
