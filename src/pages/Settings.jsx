
export default function Settings({ user }) {
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">SYSTEM</span>
          <h1>Settings</h1>
          <p>Informasi akun dan konfigurasi sistem.</p>
        </div>
      </div>

      <section className="table-card settings-card">
        <h3>Account Information</h3>

        <div className="settings-grid">
          <div>
            <small>Nama pengguna</small>
            <b>{user?.full_name || "—"}</b>
          </div>

          <div>
            <small>Username</small>
            <b>{user?.username || "—"}</b>
          </div>

          <div>
            <small>Role</small>
            <b>{user?.role || "—"}</b>
          </div>

          <div>
            <small>Department ID</small>
            <b>{user?.department_id || "Belum ditentukan"}</b>
          </div>
        </div>
      </section>

      <section className="table-card settings-card">
        <h3>Application Information</h3>
        <p>HSE V2 — Safety Management System</p>
        <p>Frontend: React + Vite</p>
        <p>Backend: Google Apps Script</p>
        <p>Database: Google Sheets</p>
        <p>Storage: Google Drive</p>
      </section>

      <section className="table-card settings-card">
        <h3>Credits</h3>
        <p style={{ margin: "4px 0", fontSize: "12px", color: "#35463b" }}>
          Developed by <strong>Ferdian Akbar Zuhudito</strong> &amp; <strong>Astyo Eso Mohosaso</strong>
        </p>
        <p style={{ margin: "4px 0", fontSize: "11px", color: "#627068" }}>
          HSE Dept. · PT Steel Pipe Industry of Indonesia Tbk. · Plant Karawang
        </p>
      </section>
    </>
  );
}
