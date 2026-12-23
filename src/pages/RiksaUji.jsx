import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, Plus, Save, Search, X } from "lucide-react";
import { api } from "../api";
import { SafetyProgress } from "../components/SafetyWidgets";
import scheduleRecords from "../data/riksaUjiData.json";

const currentYear = new Date().getFullYear();
const monthNames = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Ags", "Sep", "Okt", "Nov", "Des",
];
const monthNamesFull = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const availableYears = [...new Set(
  scheduleRecords.flatMap((r) => Object.keys(r.schedule).map(Number)),
)].sort((a, b) => b - a);

// Tambahkan tahun berjalan & tahun depan jika belum ada
[currentYear, currentYear + 1].forEach((y) => {
  if (!availableYears.includes(y)) availableYears.unshift(y);
});
availableYears.sort((a, b) => b - a);

const initialYear = availableYears.includes(currentYear) ? currentYear : availableYears[0] || currentYear;

function formatLastTest(value) {
  if (!value) return "-";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
}

function formatInputDate(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

// Hitung tanggal pengujian terakhir:
// - Jika ada actual tahun ini → pakai yang terbaru
// - Jika tidak ada → pakai lastTest dari data
function computeLastTest(record, savedSchedules) {
  const thisYearActuals = savedSchedules.filter((s) =>
    String(s.equipment_no) === String(record.id) &&
    normalizeDate(s.actual_date).startsWith(String(currentYear))
  );
  if (thisYearActuals.length > 0) {
    const latest = thisYearActuals
      .map((s) => normalizeDate(s.actual_date))
      .filter(Boolean)
      .sort()
      .reverse()[0];
    return latest;
  }
  // Cek juga actual dari JSON data tahun ini
  const jsonActual = record.schedule[String(currentYear)]?.actual || {};
  const jsonActualDates = Object.entries(jsonActual).map(([m, d]) =>
    formatInputDate(currentYear, Number(m), d)
  );
  if (jsonActualDates.length > 0) {
    return jsonActualDates.sort().reverse()[0];
  }
  return record.lastTest || "";
}

function getScheduleData(record, year, savedSchedules) {
  const source = record.schedule[String(year)] || { planned: {}, actual: {} };
  const actual = { ...source.actual };
  const actualDates = Object.fromEntries(
    Object.entries(source.actual).map(([month, day]) => [
      month,
      formatInputDate(year, Number(month), day),
    ])
  );

  // Overlay saved schedules dari backend
  savedSchedules
    .filter((saved) =>
      String(saved.equipment_no) === String(record.id) &&
      Number(saved.schedule_year) === year &&
      normalizeDate(saved.actual_date)
    )
    .forEach((saved) => {
      const plannedMonth = Number(normalizeDate(saved.planned_date).slice(5, 7));
      const currentActual = normalizeDate(saved.actual_date);
      const [actualYear, actualMonth, actualDay] = currentActual.split("-");

      if (actual[String(plannedMonth)]) {
        delete actual[String(plannedMonth)];
        delete actualDates[String(plannedMonth)];
      }
      actual[String(Number(actualMonth))] = Number(actualDay);
      actualDates[String(Number(actualMonth))] = `${actualYear}-${actualMonth}-${actualDay}`;
    });

  // Overlay planned dari backend (untuk tahun yang ditambah manual)
  savedSchedules
    .filter((saved) =>
      String(saved.equipment_no) === String(record.id) &&
      Number(saved.schedule_year) === year &&
      normalizeDate(saved.planned_date) &&
      !normalizeDate(saved.actual_date)
    )
    .forEach((saved) => {
      const plannedMonth = Number(normalizeDate(saved.planned_date).slice(5, 7));
      const plannedDay = Number(normalizeDate(saved.planned_date).slice(8, 10));
      if (!source.planned[String(plannedMonth)]) {
        source.planned[String(plannedMonth)] = plannedDay;
      }
    });

  return { planned: source.planned, actual, actualDates };
}

// Tidak dipakai lagi - dihapus
function MonthCells({ monthNumber, planned, actual, actualDates, year, onOpenActual }) {
  const plannedDay = planned[String(monthNumber)];
  const actualDay = actual[String(monthNumber)];
  const actualDate = actualDates[String(monthNumber)];

  const today = new Date();
  const isPast = year < currentYear ||
    (year === currentYear && monthNumber < today.getMonth() + 1);

  // Status untuk warna
  let planCellClass = "riksa-month-plan-cell";
  let entryClass = "riksa-plan-entry";
  if (plannedDay) {
    if (actualDay) {
      planCellClass += " planned actual-done";
      entryClass += " entry-actual";      // kuning
    } else if (isPast) {
      planCellClass += " planned missed";
      entryClass += " entry-missed";      // merah
    } else {
      planCellClass += " planned";
      entryClass += " entry-planned";     // biru
    }
  }

  return (
    <>
      <td
        className={planCellClass}
        aria-label={plannedDay
          ? `${monthNamesFull[monthNumber - 1]} rencana ${plannedDay}`
          : `${monthNamesFull[monthNumber - 1]} tidak ada rencana`}
      >
        {plannedDay ? (
          <button
            type="button"
            className={entryClass}
            title={`Klik untuk input aktual · Rencana: ${plannedDay} ${monthNamesFull[monthNumber - 1]} ${year}`}
            onClick={onOpenActual}
          >
            {plannedDay}
          </button>
        ) : ""}
      </td>
      <td
        className="riksa-month-actual-cell"
        aria-label={actualDay
          ? `${monthNamesFull[monthNumber - 1]} aktual ${formatLastTest(actualDate)}`
          : `${monthNamesFull[monthNumber - 1]} belum aktual`}
      >
        {actualDay || ""}
      </td>
    </>
  );
}

export default function RiksaUji({ token, notify }) {
  const [selectedYear, setSelectedYear] = useState(initialYear);
  const [search, setSearch] = useState("");
  const [savedSchedules, setSavedSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [scheduleError, setScheduleError] = useState("");

  // Modal input aktual
  const [saveTarget, setSaveTarget] = useState(null);
  const [actualDate, setActualDate] = useState("");
  const [actualNotes, setActualNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Modal tambah rencana tahun baru
  const [planModal, setPlanModal] = useState(null); // { record }
  const [planMonth, setPlanMonth] = useState("1");
  const [planDay, setPlanDay] = useState("");
  const [savingPlan, setSavingPlan] = useState(false);

  const loadSchedules = useCallback(async () => {
    setLoadingSchedules(true);
    try {
      const result = await api("riksa.schedule.list", {}, token);
      if (!Array.isArray(result)) throw new Error("Format data jadwal dari backend tidak valid.");
      setSavedSchedules(result);
      setScheduleError("");
    } catch (error) {
      setScheduleError(error.message);
    } finally {
      setLoadingSchedules(false);
    }
  }, [token]);

  useEffect(() => { loadSchedules(); }, [loadSchedules]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return scheduleRecords.filter((record) => {
      const text = [record.id, record.equipment, record.brand, record.validity,
        record.capacity, record.note, record.location].join(" ").toLowerCase();
      return !query || text.includes(query);
    });
  }, [search]);

  const getYearData = (record) => getScheduleData(record, selectedYear, savedSchedules);
  const plannedCount = filteredRecords.filter((r) => Object.keys(getYearData(r).planned).length > 0).length;
  const actualCount = filteredRecords.filter((r) => Object.keys(getYearData(r).actual).length > 0).length;
  const waitingCount = filteredRecords.filter((r) => {
    const d = getYearData(r);
    return Object.keys(d.planned).length > 0 && Object.keys(d.actual).length === 0;
  }).length;

  function openActualForm(record, month, plannedDay) {
    const plannedDate = formatInputDate(selectedYear, month, plannedDay);
    const saved = savedSchedules.find((s) =>
      String(s.equipment_no) === String(record.id) &&
      Number(s.schedule_year) === selectedYear &&
      normalizeDate(s.planned_date) === normalizeDate(plannedDate)
    );
    const recordedDay = record.schedule[String(selectedYear)]?.actual[String(month)];
    setActualDate(
      normalizeDate(saved?.actual_date) ||
      (recordedDay ? formatInputDate(selectedYear, month, recordedDay) : "")
    );
    setActualNotes(saved?.actual_notes || "");
    setSaveTarget({ record, year: selectedYear, month, plannedDay, plannedDate });
  }

  async function saveActual(event) {
    event.preventDefault();
    if (!saveTarget || !actualDate) return;
    setSaving(true);
    try {
      const saved = await api("riksa.actual.save", {
        equipment_no: saveTarget.record.id,
        schedule_year: saveTarget.year,
        planned_date: saveTarget.plannedDate,
        actual_date: actualDate,
        actual_notes: actualNotes.trim(),
      }, token);
      if (!saved?.schedule_id) throw new Error("Backend tidak mengembalikan jadwal yang tersimpan.");
      setSavedSchedules((prev) => [...prev.filter((i) => i.schedule_id !== saved.schedule_id), saved]);
      setSaveTarget(null);
      setActualDate(""); setActualNotes("");
      if (notify) notify("Tanggal aktual berhasil disimpan.");
      await loadSchedules();
    } catch (error) {
      if (notify) notify(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function savePlan(event) {
    event.preventDefault();
    if (!planModal || !planDay) return;
    const dayNum = Number(planDay);
    if (dayNum < 1 || dayNum > 31) return;
    setSavingPlan(true);
    try {
      const plannedDate = formatInputDate(selectedYear, Number(planMonth), dayNum);
      const saved = await api("riksa.actual.save", {
        equipment_no: planModal.record.id,
        schedule_year: selectedYear,
        planned_date: plannedDate,
        actual_date: "",
        actual_notes: "",
      }, token);
      setSavedSchedules((prev) => [...prev.filter((i) => i.schedule_id !== saved?.schedule_id), ...(saved ? [saved] : [])]);
      setPlanModal(null); setPlanMonth("1"); setPlanDay("");
      if (notify) notify("Rencana berhasil ditambahkan.");
      await loadSchedules();
    } catch (error) {
      if (notify) notify(error.message);
    } finally {
      setSavingPlan(false);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>Riksa Uji</h1>
          <p>Rencana dan realisasi jadwal riksa uji peralatan.</p>
        </div>
        <span className="data-pill">Rencana workbook · realisasi via backend</span>
      </div>

      {scheduleError && (
        <div className="riksa-api-alert" role="alert">
          <span>Gagal memuat realisasi dari backend: {scheduleError}</span>
          <button type="button" className="secondary-btn" onClick={loadSchedules} disabled={loadingSchedules}>
            {loadingSchedules ? "Memuat..." : "Coba lagi"}
          </button>
        </div>
      )}

      <section className="module-intro">
        <h3>Jadwal Riksa Uji {selectedYear}</h3>
        <p>
          {selectedYear === currentYear
            ? "Menampilkan jadwal tahun berjalan."
            : `Riwayat / rencana tahun ${selectedYear}.`}
          {" "}Klik tanggal rencana untuk input aktual. Klik <b>+</b> untuk tambah rencana baru.
        </p>
      </section>

      {/* Legend warna */}
      <div className="riksa-legend-bar">
        <span className="riksa-legend-item riksa-legend-planned">■ Rencana</span>
        <span className="riksa-legend-item riksa-legend-actual">■ Aktual</span>
        <span className="riksa-legend-item riksa-legend-missed">■ Tidak Terlaksana</span>
        <span className="riksa-legend-item riksa-legend-empty">■ Tidak Dijadwalkan</span>
      </div>

      <div className="riksa-year-toolbar">
        <label className="riksa-year-select">
          <CalendarDays size={17} />
          <span>Tahun jadwal</span>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
          >
            {availableYears.map((year) => (
              <option key={year} value={year}>
                {year}{year === currentYear ? " (Tahun berjalan)" : year > currentYear ? " (Mendatang)" : " (Riwayat)"}
              </option>
            ))}
          </select>
        </label>
        <div className="riksa-history-label">
          <Clock3 size={15} />
          Tahun sebelumnya ditampilkan sebagai riwayat
        </div>
      </div>

      <div className="module-summary-grid riksa-summary-grid">
        <div className="stat-card"><span>Total Peralatan</span><strong>{filteredRecords.length}</strong><small>Dalam daftar</small></div>
        <div className="stat-card"><span>Jadwal Direncanakan</span><strong>{plannedCount}</strong><small>Tanggal rencana tersedia</small></div>
        <div className="stat-card"><span>Sudah Aktual</span><strong>{actualCount}</strong><small>Tanggal aktual terisi</small></div>
        <div className="stat-card"><span>Menunggu Pelaksanaan</span><strong>{waitingCount}</strong><small>Rencana, belum aktual</small></div>
      </div>

      <section className="safety-compliance-panel">
        <div className="safety-compliance-copy">
          <span className="section-kicker">KETERLAKSANAAN</span>
          <h2>Realisasi Riksa Uji</h2>
          <p>Peralatan dengan tanggal uji aktual pada tahun terpilih.</p>
        </div>
        <SafetyProgress
          label={`Realisasi tahun ${selectedYear}`}
          value={actualCount}
          total={filteredRecords.length}
          loading={loadingSchedules}
          detail={`${actualCount} dari ${filteredRecords.length} peralatan memiliki jadwal aktual.`}
        />
      </section>

      <section className="table-card riksa-schedule-card">
        <div className="riksa-table-toolbar">
          <div>
            <b>{selectedYear === currentYear ? "Jadwal tahun berjalan" : `Jadwal tahun ${selectedYear}`}</b>
            <p className="muted">Klik tanggal rencana untuk input aktual · Klik + untuk tambah rencana baru</p>
          </div>
          <label className="searchbox riksa-search">
            <Search size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, merk, lokasi..."
            />
          </label>
        </div>

        <div className="table-wrap">
          <table className="riksa-schedule-table">
            <thead>
              <tr>
                <th rowSpan={2}>No.</th>
                <th rowSpan={2}>Nama Peralatan</th>
                <th rowSpan={2}>Merk</th>
                <th rowSpan={2}>Masa Berlaku</th>
                <th rowSpan={2}>Kapasitas</th>
                <th rowSpan={2}>Lokasi</th>
                <th rowSpan={2}>Pengujian Terakhir</th>
                {monthNames.map((m) => (
                  <th className="riksa-month-heading" colSpan={2} key={m}>{m}</th>
                ))}
                <th rowSpan={2}>Tambah Rencana</th>
                <th rowSpan={2}>Status</th>
              </tr>
              <tr>
                {monthNames.map((m) => (
                  <th className="riksa-month-subheading" colSpan={2} key={`${m}-sub`}>
                    <span>R</span><span>A</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8 + monthNames.length * 2 + 2} className="table-empty">
                    Tidak ada peralatan yang cocok.
                  </td>
                </tr>
              ) : filteredRecords.map((record) => {
                const yearData = getYearData(record);
                const hasPlan = Object.keys(yearData.planned).length > 0;
                const hasActual = Object.keys(yearData.actual).length > 0;
                const lastTest = computeLastTest(record, savedSchedules);

                return (
                  <tr key={record.id}>
                    <td>{record.id}</td>
                    <td><b>{record.equipment}</b></td>
                    <td>{record.brand}</td>
                    <td>{record.validity}</td>
                    <td>{record.capacity}</td>
                    <td>{record.location}</td>
                    <td className="riksa-lasttest">{formatLastTest(lastTest)}</td>
                    {monthNames.map((_, idx) => {
                      const monthNum = idx + 1;
                      return (
                        <MonthCells
                          key={`${record.id}-${monthNum}`}
                          monthNumber={monthNum}
                          planned={yearData.planned}
                          actual={yearData.actual}
                          actualDates={yearData.actualDates}
                          year={selectedYear}
                          onOpenActual={() => {
                            const pd = yearData.planned[String(monthNum)];
                            if (pd) openActualForm(record, monthNum, pd);
                          }}
                        />
                      );
                    })}
                    <td className="riksa-add-plan-cell">
                      <button
                        type="button"
                        className="riksa-add-plan-btn"
                        title="Tambah rencana baru"
                        onClick={() => { setPlanModal({ record }); setPlanMonth("1"); setPlanDay(""); }}
                      >
                        <Plus size={14} />
                      </button>
                    </td>
                    <td>
                      <span className={`riksa-status-${hasActual ? "complete" : hasPlan ? "pending" : "unscheduled"}`}>
                        {hasActual ? "Sudah aktual" : hasPlan ? "Menunggu" : "Belum dijadwalkan"}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="riksa-table-footer">
          <div className="riksa-legend">
            <span className="riksa-legend-item riksa-legend-planned">■ Rencana (biru)</span>
            <span className="riksa-legend-item riksa-legend-actual">■ Aktual (kuning)</span>
            <span className="riksa-legend-item riksa-legend-missed">■ Tidak terlaksana (merah)</span>
          </div>
          <span className="riksa-sample-note">Sumber: JADWAL BARU ASTYO · Aktual via backend</span>
        </div>
      </section>

      {/* Modal input aktual */}
      {saveTarget && (
        <div className="riksa-modal-backdrop">
          <form className="user-form riksa-actual-form" onSubmit={saveActual} role="dialog" aria-modal="true">
            <div className="table-toolbar">
              <div>
                <h3>Input Tanggal Aktual</h3>
                <p className="muted">{saveTarget.record.equipment} · No. {saveTarget.record.id}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => { if (!saving) { setSaveTarget(null); setActualDate(""); setActualNotes(""); } }} disabled={saving}>
                <X size={18} />
              </button>
            </div>
            <p className="riksa-actual-plan">
              Tanggal rencana: <b>{saveTarget.plannedDay} {monthNamesFull[saveTarget.month - 1]} {saveTarget.year}</b>
            </p>
            <label>
              Tanggal pelaksanaan aktual
              <input type="date" required value={actualDate} onChange={(e) => setActualDate(e.target.value)} />
            </label>
            <label>
              Catatan aktual (opsional)
              <textarea rows={3} value={actualNotes} onChange={(e) => setActualNotes(e.target.value)} placeholder="Catatan hasil pelaksanaan" />
            </label>
            <div className="form-actions">
              <button type="button" className="secondary-btn" onClick={() => { setSaveTarget(null); setActualDate(""); setActualNotes(""); }} disabled={saving}>Batal</button>
              <button className="primary-btn compact" disabled={saving}>
                <Save size={14} /> {saving ? "Menyimpan..." : "Simpan Aktual"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal tambah rencana */}
      {planModal && (
        <div className="riksa-modal-backdrop">
          <form className="user-form riksa-actual-form" onSubmit={savePlan} role="dialog" aria-modal="true">
            <div className="table-toolbar">
              <div>
                <h3>Tambah Rencana Riksa Uji</h3>
                <p className="muted">{planModal.record.equipment} · No. {planModal.record.id} · Tahun {selectedYear}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => { if (!savingPlan) { setPlanModal(null); setPlanDay(""); } }} disabled={savingPlan}>
                <X size={18} />
              </button>
            </div>
            <div className="apar-form-grid">
              <label>
                Bulan rencana
                <select value={planMonth} onChange={(e) => setPlanMonth(e.target.value)} required>
                  {monthNamesFull.map((m, i) => (
                    <option key={i} value={String(i + 1)}>{m}</option>
                  ))}
                </select>
              </label>
              <label>
                Tanggal rencana (1-31)
                <input
                  type="number"
                  min="1" max="31"
                  required
                  value={planDay}
                  onChange={(e) => setPlanDay(e.target.value)}
                  placeholder="Contoh: 15"
                />
              </label>
            </div>
            <p className="muted" style={{ fontSize: 11, margin: "8px 0 0" }}>
              Rencana ini akan tersimpan ke Google Sheets. Aktual diisi saat pelaksanaan.
            </p>
            <div className="form-actions">
              <button type="button" className="secondary-btn" onClick={() => { setPlanModal(null); setPlanDay(""); }} disabled={savingPlan}>Batal</button>
              <button className="primary-btn compact" disabled={savingPlan || !planDay}>
                <Save size={14} /> {savingPlan ? "Menyimpan..." : "Simpan Rencana"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
