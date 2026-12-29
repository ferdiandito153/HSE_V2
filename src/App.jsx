
import { useEffect, useState } from "react";
import { X } from "lucide-react";

import { api } from "./api";

import Login from "./pages/login.jsx";
import Dashboard from "./components/Dashboard.jsx";
import HSEReports from "./pages/HSEReports.jsx";
import IssueManagement from "./pages/IssueManagement.jsx";
import SafetyInspection from "./pages/SafetyInspection.jsx";
import FormTracking from "./pages/FormTracking.jsx";
import AuditDocument from "./pages/AuditDocument.jsx";
import APAR from "./pages/APAR.jsx";
import RiksaUji from "./pages/RiksaUji.jsx";
import HIRADC from "./pages/HIRADC.jsx";
import JobSafety from "./pages/JobSafety.jsx";
import UserManagement from "./pages/UserManagement.jsx";
import MasterData from "./pages/MasterData.jsx";
import AuditLogs from "./pages/AuditLogs.jsx";
import Settings from "./pages/Settings.jsx";
import UserGuide from "./pages/UserGuide.jsx";

import Layout from "./components/Layout.jsx";
import { canAccessPage } from "./utils/permissions.js";

const PAGE_COMPONENTS = {
  reports: HSEReports,
  issues: IssueManagement,
  inspection: SafetyInspection,
  tracking: FormTracking,
  auditDocuments: AuditDocument,
  apar: APAR,
  riksa: RiksaUji,
  hiradc: HIRADC,
  jsa: JobSafety,
  users: UserManagement,
  master: MasterData,
  audit: AuditLogs,
  settings: Settings,
  guide: UserGuide,
};

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("hse_session") || "null");
    } catch {
      return null;
    }
  });

  const [page, setPage] = useState("dashboard");
  const [toast, setToast] = useState("");
  const [checkingSession, setCheckingSession] = useState(true);
  const isHIRADCFullView = new URLSearchParams(window.location.search).get("hiradcView") === "full";

  useEffect(() => {
    if (session) {
      localStorage.setItem("hse_session", JSON.stringify(session));
    } else {
      localStorage.removeItem("hse_session");
    }
  }, [session]);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      if (!session?.token) {
        setCheckingSession(false);
        return;
      }

      try {
        const user = await api("auth.me", {}, session.token);

        if (active) {
          setSession((current) => ({
            ...current,
            user,
          }));
        }
      } catch {
        if (active) setSession(null);
      } finally {
        if (active) setCheckingSession(false);
      }
    }

    verifySession();

    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    try {
      if (session?.token) {
        await api("auth.logout", {}, session.token);
      }
    } catch (error) {
      console.error("Logout error:", error.message);
    }

    setSession(null);
    setPage("dashboard");
  }

  function handleNavigate(nextPage) {
    if (!canAccessPage(session?.user, nextPage)) {
      setToast("Kamu tidak memiliki akses ke halaman tersebut.");
      return;
    }

    setPage(nextPage);
  }

  if (checkingSession) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <p>Memeriksa sesi HSE V2...</p>
      </div>
    );
  }

  if (!session) {
    return <Login onLogin={setSession} />;
  }

  if (isHIRADCFullView) {
    if (!canAccessPage(session.user, "hiradc")) {
      return <div className="empty-state">Kamu tidak memiliki akses ke halaman tersebut.</div>;
    }

    return (
      <HIRADC
        user={session.user}
        token={session.token}
        notify={setToast}
        fullView
      />
    );
  }

  const PageComponent = PAGE_COMPONENTS[page];

  return (
    <>
      <Layout
        user={session.user}
        page={page}
        onNavigate={handleNavigate}
        onLogout={handleLogout}
      >
        {page === "dashboard" ? (
          <Dashboard
            user={session.user}
            token={session.token}
            onNavigate={handleNavigate}
          />
        ) : PageComponent ? (
          <PageComponent
            user={session.user}
            token={session.token}
            notify={setToast}
          />
        ) : (
          <div className="empty-state">
            Halaman tidak ditemukan.
          </div>
        )}
      </Layout>

      {toast && (
        <div className="toast">
          {toast}
          <button onClick={() => setToast("")}>
            <X size={14} />
          </button>
        </div>
      )}
    </>
  );
}
