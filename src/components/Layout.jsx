
import { useState } from "react";
import Sidebar from "./Sidebar";
import Header from "./Header";

export default function Layout({
  user,
  page,
  onNavigate,
  onLogout,
  children,
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        page={page}
        onNavigate={onNavigate}
        onLogout={onLogout}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      <main className="main-area">
        <Header
          user={user}
          page={page}
          onMenuClick={() => setMobileOpen(true)}
        />

        <div className="content">{children}</div>

        <footer className="footer">
          Ferdian Akbar Zuhudito &amp; Astyo Eso Mohosaso
          <span>·</span> HSE Dept. PT SPINDO Tbk.
          <span className="footer-right">Version 2.0.0</span>
        </footer>
      </main>
    </div>
  );
}
