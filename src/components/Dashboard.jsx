
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  AlertTriangle,
  ClipboardCheck,
  Eye,
  EyeOff,
  FileText,
  Flame,
  Gauge,
  RefreshCw,
  Shield,
} from "lucide-react";
import { api } from "../api";
import { SafetyActivityTimeline } from "./SafetyWidgets";
import {
  getMonthInputValue,
  getMonthlySafetyCalendar,
  safetyReportCategories,
} from "../utils/safetyDashboard";

const quickLinks = [
  {
    title: "HSE Reports",
    key: "reports",
    description: "Pelaporan kejadian HSE",
    icon: FileText,
  },
  {
    title: "Safety Inspection",
    key: "inspection",
    description: "Inspeksi dan temuan",
    icon: ClipboardCheck,
  },
  {
    title: "APAR",
    key: "apar",
    description: "Monitoring APAR",
    icon: Flame,
  },
  {
    title: "Riksa Uji",
    key: "riksa",
    description: "Sertifikasi peralatan",
    icon: Gauge,
  },
  {
    title: "HIRADC / IBPR",
    key: "hiradc",
    description: "Identifikasi risiko",
    icon: Shield,
  },
];

const stats = [
  { label: "Total Reports", value: "128", detail: "+12 bulan ini", icon: FileText },
  { label: "Open Findings", value: "7", detail: "Perlu tindak lanjut", icon: AlertTriangle },
  { label: "Safety Inspections", value: "42", detail: "Bulan ini", icon: ClipboardCheck },
  { label: "Active Equipment", value: "86", detail: "APAR dan peralatan", icon: Gauge },
];

const recentActivities = [
  {
    date: "07 Des 2026",
    activity: "Pemeriksaan APAR area Gudang A",
    module: "APAR",
    status: "Selesai",
    statusClass: "complete",
  },
  {
    date: "06 Des 2026",
    activity: "Lantai licin di koridor produksi",
    module: "HSE Report",
    status: "Ditindaklanjuti",
    statusClass: "progress",
  },
  {
    date: "05 Des 2026",
    activity: "Inspeksi keselamatan area Workshop",
    module: "Inspection",
    status: "Menunggu",
    statusClass: "pending",
  },
];

const inspectionDemoRows = [
  {
    id: "DEMO-SI-001",
    date: "07 Des 2026",
    department: "Warehouse (Raw Material)",
    area: "Gudang 1",
    category: "Housekeeping",
    finding: "Jalur pejalan kaki tertutup palet dan sisa kemasan.",
    risk: "Medium",
    pic: "Supervisor Warehouse",
    status: "Menunggu",
    statusClass: "pending",
  },
  {
    id: "DEMO-SI-002",
    date: "05 Des 2026",
    department: "MTC & ENG",
    area: "Workshop",
    category: "Machine Safety",
    finding: "Pelindung gerinda belum terpasang dengan baik.",
    risk: "High",
    pic: "Team Maintenance",
    status: "Dalam Proses",
    statusClass: "progress",
  },
  {
    id: "DEMO-SI-003",
    date: "03 Des 2026",
    department: "HRGA & HSE",
    area: "Kantor Produksi",
    category: "Emergency Equipment",
    finding: "Akses menuju APAR terhalang barang sementara.",
    risk: "Medium",
    pic: "GA Officer",
    status: "Selesai",
    statusClass: "complete",
  },
];

const hiradcRisks = [
  { label: "High risk", count: 4, color: "high" },
  { label: "Medium risk", count: 12, color: "medium" },
  { label: "Low risk", count: 18, color: "low" },
];

const monthFormatter = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
});
const dashboardDateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "full",
  timeZone: "Asia/Jakarta",
});
const dashboardClockFormatter = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
  timeZone: "Asia/Jakarta",
});

export default function Dashboard({ user, token, onNavigate }) {
  const [clockNow, setClockNow] = useState(() => new Date());
  const [selectedMonth, setSelectedMonth] = useState(() => getMonthInputValue(new Date()));
  const [showDummyDashboard, setShowDummyDashboard] = useState(false);
  const [reports, setReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [reportError, setReportError] = useState("");

  useEffect(() => {
    const intervalId = window.setInterval(() => setClockNow(new Date()), 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  const loadReports = useCallback(async () => {
    setLoadingReports(true);
    try {
      const result = await api("hse.report.list", {}, token);
      if (!Array.isArray(result)) {
        throw new Error("Format data laporan dari backend tidak valid.");
      }
      setReports(result);
      setReportError("");
    } catch (error) {
      setReports([]);
      setReportError(error.message);
    } finally {
      setLoadingReports(false);
    }
  }, [token]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const calendar = useMemo(
    () => getMonthlySafetyCalendar(reports, selectedMonth),
    [reports, selectedMonth]
  );
  const displayedHiradcRisks = hiradcRisks.map((risk) => ({
    ...risk,
    count: showDummyDashboard ? risk.count : 0,
  }));
  const monthLabel = monthFormatter.format(calendar.firstDay).toLocaleUpperCase("id-ID");
  const today = dashboardDateFormatter.format(clockNow);
  const currentTime = dashboardClockFormatter.format(clockNow);
  const totalHiradcRisks = displayedHiradcRisks.reduce(
    (total, risk) => total + risk.count,
    0
  );

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">OVERVIEW</span>
          <h1>Dashboard</h1>
          <p>
            Selamat datang, {user?.full_name || user?.username}.
            Berikut ringkasan sistem HSE.
          </p>
        </div>

        <div className="dashboard-heading-actions">
          <button
            className="secondary-btn dashboard-demo-toggle"
            type="button"
            aria-pressed={showDummyDashboard}
            aria-label={showDummyDashboard ? "Matikan data dummy" : "Aktifkan data dummy"}
            onClick={() => setShowDummyDashboard((visible) => !visible)}
          >
            {showDummyDashboard ? <EyeOff size={15} /> : <Eye size={15} />}
            {showDummyDashboard ? "Matikan data dummy" : "Tampilkan data dummy"}
          </button>
        </div>
      </div>

      <section className="dashboard-command-hero" aria-label="HSE Operations Center">
        <div className="dashboard-command-copy">
          <span className="dashboard-command-kicker"><i /> HSE OPERATIONS / CONTROL ROOM</span>
          <h2>Budaya aman<br /><em>dimulai dari setiap tindakan.</em></h2>
          <p>
            Pantau pelaporan, inspeksi, dan peralatan keselamatan kerja
            dari satu ruang kendali.
          </p>
          <div className="dashboard-command-actions">
            <button type="button" onClick={() => onNavigate("reports")}>
              <FileText size={15} /> Buat laporan HSE <ArrowUpRight size={14} />
            </button>
            <button type="button" className="dashboard-command-secondary" onClick={() => onNavigate("apar")}>
              <Flame size={15} /> Monitoring APAR
            </button>
          </div>
        </div>

        <div className="dashboard-console">
          <div className="dashboard-console-top">
            <span><Activity size={13} /> STATUS LAPORAN</span>
            <span className={`dashboard-console-status${reportError ? " error" : ""}`}>
              <i />
              {loadingReports ? "MENYINKRONKAN" : reportError ? "PERLU DICEK" : "TERHUBUNG"}
            </span>
          </div>
          <time className="dashboard-console-clock" dateTime={clockNow.toISOString()}>
            {currentTime}<small>WIB</small>
          </time>
          <span className="dashboard-console-date">{today}</span>
          <div className="dashboard-console-bars" aria-hidden="true">
            <i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i /><i />
          </div>
          <div className="dashboard-console-footer">
            <span>HEALTH</span><span>SAFETY</span><span>ENVIRONMENT</span>
          </div>
        </div>
      </section>

      <div className="section-head">
        <div>
          <h3>Safety Overview</h3>
          <p>Ringkasan performa keselamatan kerja.</p>
        </div>
        <span className="data-pill">
          {showDummyDashboard ? "Data dummy · tidak disimpan" : "Tampilan kosong · nilai 0"}
        </span>
      </div>

      <div className="stats-grid">
        {stats.map(({ label, value, detail, icon: Icon }) => (
          <div className="stat-card" key={label}>
            <div className="stat-top">
              <span>{label}</span>
              <div className="stat-icon">
                <Icon size={19} />
              </div>
            </div>
            <strong>{showDummyDashboard ? value : "0"}</strong>
            <small>{showDummyDashboard ? detail : "Belum ada data"}</small>
          </div>
        ))}
      </div>

      <section className="zero-accident-card" aria-label="Zero accident monthly dashboard">
        <div className="zero-accident-heading">
          <div>
            <span className="eyebrow red">SAFETY PERFORMANCE</span>
            <h2>Zero Accident Daily</h2>
            <p>Monitoring kecelakaan kerja, insiden, dan near miss.</p>
          </div>
          <div className="zero-accident-controls">
            <label htmlFor="safety-calendar-month">Bulan</label>
            <input
              id="safety-calendar-month"
              className="safety-calendar-month"
              type="month"
              value={selectedMonth}
              onChange={(event) => {
                if (event.target.value) setSelectedMonth(event.target.value);
              }}
            />
            <button
              className="dashboard-refresh"
              type="button"
              onClick={loadReports}
              disabled={loadingReports}
              aria-label="Muat ulang laporan keselamatan"
              title="Muat ulang data"
            >
              <RefreshCw size={15} className={loadingReports ? "refreshing" : ""} />
            </button>
          </div>
        </div>

        {reportError && (
          <div className="dashboard-data-error" role="alert">
            Gagal memuat data laporan: {reportError}
          </div>
        )}

        <div className="safety-calendar-scroll">
          <table className="safety-calendar-table" aria-label={`Laporan keselamatan ${monthLabel}`}>
            <thead>
              <tr className="safety-calendar-month-row">
                <th colSpan={calendar.daysInMonth + 2}>{monthLabel}</th>
                <th colSpan={3} aria-hidden="true" />
              </tr>
              <tr>
                <th>No</th>
                <th>Tanggal</th>
                {calendar.countsByDay.map(({ day }) => (
                  <th className="safety-calendar-day-heading" key={day}>{day}</th>
                ))}
                <th className="safety-calendar-summary-heading">TARGET</th>
                <th className="safety-calendar-summary-heading">CAPAIAN</th>
                <th className="safety-calendar-summary-heading">AKUMULASI</th>
              </tr>
            </thead>
            <tbody>
              {safetyReportCategories.map((category, index) => (
                <tr key={category.key}>
                  <td className="safety-calendar-row-number">{index + 1}</td>
                  <th className="safety-calendar-row-label" scope="row">{category.label}</th>
                  {calendar.countsByDay.map(({ day, counts }) => (
                    <td className="safety-calendar-count" key={day}>
                      {loadingReports || reportError
                        ? "—"
                        : day <= calendar.daysElapsed
                          ? counts[category.key] || "-"
                          : "-"}
                    </td>
                  ))}
                  {index === 0 && (
                    <>
                      <td className="safety-calendar-metric target" rowSpan={safetyReportCategories.length + 1}>
                        <strong>{calendar.targetHours} Jam</strong>
                        <small>{calendar.daysInMonth} hari / bulan</small>
                      </td>
                      <td className="safety-calendar-metric achievement" rowSpan={safetyReportCategories.length + 1}>
                        <strong>
                          {loadingReports || reportError ? "—" : `${calendar.achievementHours} Jam`}
                        </strong>
                        <small>
                          {loadingReports ? "memuat laporan" : reportError ? "data tidak tersedia" : "sejak kejadian terakhir"}
                        </small>
                      </td>
                      <td className="safety-calendar-metric accumulation" rowSpan={safetyReportCategories.length + 1}>
                        <strong>—</strong>
                        <small>belum ditentukan</small>
                      </td>
                    </>
                  )}
                </tr>
              ))}
              <tr className="safety-calendar-total-row">
                <td />
                <th className="safety-calendar-row-label" scope="row">Total</th>
                {calendar.countsByDay.map(({ day, counts }) => {
                  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
                  return (
                    <td className="safety-calendar-count" key={day}>
                      {loadingReports || reportError
                        ? "—"
                        : day <= calendar.daysElapsed
                          ? total || "-"
                          : "-"}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="safety-calendar-note">
          Target = {calendar.daysInMonth} hari × 24 jam. Capaian dihitung dari tanggal 1 bulan terpilih,
          lalu dimulai ulang setelah kecelakaan kerja, kecelakaan lalu lintas, incident, atau near miss.
          Kolom akumulasi belum dihitung.
        </p>
      </section>

      <section className="dashboard-charts" aria-label="HIRADC risk summary">
        <article className="chart-card">
          <div className="chart-heading">
            <div>
              <h3>HIRADC Risk Levels</h3>
              <p>Ringkasan tingkat risiko HIRADC</p>
            </div>
            <span className="chart-sample-label">
              {showDummyDashboard ? "Data contoh" : "Belum ada data"}
            </span>
          </div>

          <div className="risk-chart">
            {displayedHiradcRisks.map(({ label, count, color }) => {
              const percentage = totalHiradcRisks
                ? Math.round((count / totalHiradcRisks) * 100)
                : 0;
              return (
                <div className="risk-row" key={label}>
                  <div className="risk-label">
                    <span>{label}</span>
                    <b>{count} <small>({percentage}%)</small></b>
                  </div>
                  <div
                    className="risk-track"
                    role="img"
                    aria-label={`${label}: ${count} of ${totalHiradcRisks}`}
                  >
                    <span
                      className={`risk-fill ${color}`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="risk-chart-note">{totalHiradcRisks} data risiko</p>
        </article>
      </section>

      <section className="table-card dashboard-inspection-demo" aria-labelledby="inspection-demo-title">
        <div className="table-toolbar dashboard-inspection-demo-toolbar">
          <div>
            <b id="inspection-demo-title">Safety Inspection</b>
            <p className="muted">
              {showDummyDashboard
                ? "Data contoh untuk uji coba; tidak diambil dari backend atau disimpan."
                : "Belum ada data inspeksi untuk ditampilkan."}
            </p>
          </div>
        </div>
        <div className="table-wrap">
          <table className="dashboard-inspection-demo-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Tanggal</th>
                <th>Department / Area</th>
                <th>Kategori</th>
                <th>Temuan</th>
                <th>Risiko</th>
                <th>PIC</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {showDummyDashboard ? inspectionDemoRows.map((item) => (
                <tr key={item.id}>
                  <td>{item.id}</td>
                  <td>{item.date}</td>
                  <td>{item.department}<br /><small>{item.area}</small></td>
                  <td>{item.category}</td>
                  <td>{item.finding}</td>
                  <td>
                    <span className={`dashboard-inspection-demo-risk ${item.risk.toLowerCase()}`}>
                      {item.risk}
                    </span>
                  </td>
                  <td>{item.pic}</td>
                  <td>
                    <span className={`activity-status ${item.statusClass}`}>{item.status}</span>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td className="table-empty" colSpan={8}>
                    0 temuan inspeksi
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="section-head quick-head">
        <div>
          <h3>Quick Access</h3>
          <p>Pilih modul untuk melanjutkan pekerjaan.</p>
        </div>
      </div>

      <div className="quick-grid">
        {quickLinks.map(({ title, key, description, icon: Icon }) => (
          <button
            className="quick-card"
            key={key}
            onClick={() => onNavigate(key)}
          >
            <div className="quick-icon">
              <Icon size={20} />
            </div>
            <div>
              <b>{title}</b>
              <small>{description}</small>
            </div>
            <span>→</span>
          </button>
        ))}
      </div>

      <section className="table-card dashboard-activity">
        <div className="table-toolbar">
          <div>
            <b>Recent Activity</b>
            <p className="muted">
              {showDummyDashboard
                ? "Data contoh untuk uji coba; tidak diambil dari backend atau disimpan."
                : "Belum ada aktivitas untuk ditampilkan."}
            </p>
          </div>
          <Activity size={20} />
        </div>
        <SafetyActivityTimeline
          items={showDummyDashboard ? recentActivities : []}
          emptyMessage="0 aktivitas"
        />
      </section>
    </>
  );
}
