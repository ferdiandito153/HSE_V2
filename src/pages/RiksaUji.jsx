import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock3, Save, Search, X } from "lucide-react";
import { api } from "../api";
import { SafetyProgress } from "../components/SafetyWidgets";
import scheduleRecords from "../data/riksaUjiData.json";

const currentYear = new Date().getFullYear();
const monthNames = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];
const availableYears = [...new Set(
  scheduleRecords.flatMap((record) => Object.keys(record.schedule).map(Number)),
)].sort((left, right) => right - left);
const initialYear = availableYears.includes(currentYear)
  ? currentYear
  : availableYears[0] || currentYear;

function formatPlanDate(day, month, year) {
  return `${String(day).padStart(2, "0")} ${monthNames[month - 1]} ${year}`;
}

function formatLastTest(value) {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

function formatInputDate(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function scheduleKey(equipmentNo, year, plannedDate) {
  return `${equipmentNo}|${year}|${normalizeDate(plannedDate)}`;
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

  savedSchedules
    .filter((saved) => (
      String(saved.equipment_no) === String(record.id) &&
      Number(saved.schedule_year) === year &&
      normalizeDate(saved.actual_date)
    ))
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

  return { planned: source.planned, actual, actualDates };
}

function FragmentMonthCells({
  actualDay,
  actualDate,
  isPlannedMonth,
  month,
  plannedDate,
  plannedDay,
  onOpenActual,
}) {
  return (
    <>
      <td
        className={`riksa-month-plan-cell${isPlannedMonth ? " planned" : ""}`}
        aria-label={isPlannedMonth ? `${month} rencana ${plannedDate}` : `${month} tidak ada tanggal rencana`}
      >
        {isPlannedMonth && (
          <button
            type="button"
            className="riksa-plan-entry"
            title={`Klik untuk input atau ubah tanggal aktual · Rencana: ${plannedDate}`}
            aria-label={`Input atau ubah tanggal aktual untuk rencana ${plannedDate}`}
            onClick={onOpenActual}
          >
            {plannedDay}
          </button>
        )}
      </td>
      <td
        className="riksa-month-actual-cell"
        aria-label={actualDay ? `${month} aktual ${formatLastTest(actualDate)}` : `${month} tanggal aktual belum tercatat`}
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
  const [saveTarget, setSaveTarget] = useState(null);
  const [actualDate, setActualDate] = useState("");
  const [actualNotes, setActualNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadSchedules = useCallback(async () => {
    setLoadingSchedules(true);
    try {
      const result = await api("riksa.schedule.list", {}, token);
      if (!Array.isArray(result)) {
        throw new Error("Format data jadwal dari backend tidak valid.");
      }
      setSavedSchedules(result);
      setScheduleError("");
    } catch (error) {
      setScheduleError(error.message);
    } finally {
      setLoadingSchedules(false);
    }
  }, [token]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();

    return scheduleRecords.filter((record) => {
      const searchableText = [
        record.id,
        record.equipment,
        record.brand,
        record.validity,
        record.capacity,
        record.note,
        record.location,
        record.lastTest,
      ].join(" ").toLowerCase();

      return !query || searchableText.includes(query);
    });
  }, [search]);

  const selectedYearData = (record) => getScheduleData(record, selectedYear, savedSchedules);
  const plannedCount = filteredRecords.filter((record) => (
    Object.keys(selectedYearData(record).planned).length > 0
  )).length;
  const actualCount = filteredRecords.filter((record) => (
    Object.keys(selectedYearData(record).actual).length > 0
  )).length;
  const waitingCount = filteredRecords.filter((record) => {
    const yearData = selectedYearData(record);
    return Object.keys(yearData.planned).length > 0 && Object.keys(yearData.actual).length === 0;
  }).length;
  const isCurrentYear = selectedYear === currentYear;

  function openActualForm(record, month, plannedDay) {
    const plannedDate = formatInputDate(selectedYear, month, plannedDay);
    const savedSchedule = savedSchedules.find((saved) => (
      scheduleKey(saved.equipment_no, saved.schedule_year, saved.planned_date) ===
      scheduleKey(record.id, selectedYear, plannedDate)
    ));
    const recordedDay = record.schedule[String(selectedYear)]?.actual[String(month)];

    setActualDate(
      normalizeDate(savedSchedule?.actual_date) ||
      (recordedDay ? formatInputDate(selectedYear, month, recordedDay) : "")
    );
    setActualNotes(savedSchedule?.actual_notes || "");
    setSaveTarget({ record, year: selectedYear, month, plannedDay, plannedDate });
  }

  function closeActualForm() {
    if (saving) return;
    setSaveTarget(null);
    setActualDate("");
    setActualNotes("");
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

      if (!saved?.schedule_id) {
        throw new Error("Backend tidak mengembalikan jadwal yang tersimpan.");
      }

      setSavedSchedules((current) => [
        ...current.filter((item) => item.schedule_id !== saved.schedule_id),
        saved,
      ]);
      setSaveTarget(null);
      setActualDate("");
      setActualNotes("");
      if (notify) notify("Tanggal aktual berhasil disimpan.");
      await loadSchedules();
    } catch (error) {
      if (notify) notify(error.message);
    } finally {
      setSaving(false);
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
          {isCurrentYear
            ? "Menampilkan jadwal tahun berjalan. Tahun sebelumnya tersedia di riwayat."
            : `Riwayat jadwal riksa uji tahun ${selectedYear}.`}
          {" "}Tanggal aktual ditampilkan jika tercatat; sel kosong menunggu pelaksanaan.
        </p>
      </section>

      <div className="riksa-year-toolbar">
        <label className="riksa-year-select">
          <CalendarDays size={17} />
          <span>Tahun jadwal</span>
          <select
            aria-label="Pilih tahun jadwal riksa uji"
            value={selectedYear}
            onChange={(event) => setSelectedYear(Number(event.target.value))}
          >
            {availableYears.map((year) => (
              <option key={year} value={year}>
                {year}{year === currentYear ? " (Tahun berjalan)" : " (Riwayat)"}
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
        <div className="stat-card">
          <span>Total Peralatan</span>
          <strong>{filteredRecords.length}</strong>
          <small>Peralatan dalam daftar</small>
        </div>
        <div className="stat-card">
          <span>Jadwal Direncanakan</span>
          <strong>{plannedCount}</strong>
          <small>Tanggal rencana tersedia</small>
        </div>
        <div className="stat-card">
          <span>Sudah Aktual</span>
          <strong>{actualCount}</strong>
          <small>Tanggal aktual terisi</small>
        </div>
        <div className="stat-card">
          <span>Menunggu Pelaksanaan</span>
          <strong>{waitingCount}</strong>
          <small>Memiliki rencana, belum aktual</small>
        </div>
      </div>

      <section className="safety-compliance-panel" aria-label="Progres realisasi riksa uji">
        <div className="safety-compliance-copy">
          <span className="section-kicker">KETERLAKSANAAN</span>
          <h2>Realisasi Riksa Uji</h2>
          <p>Peralatan dengan setidaknya satu tanggal uji aktual pada tahun terpilih.</p>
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
            <b>{isCurrentYear ? "Jadwal tahun berjalan" : `Riwayat tahun ${selectedYear}`}</b>
            <p className="muted">
              Klik tanggal rencana untuk input atau memperbarui tanggal aktual.
            </p>
          </div>
          <label className="searchbox riksa-search">
            <Search size={16} />
            <input
              aria-label="Cari peralatan"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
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
                <th rowSpan={2}>Catatan</th>
                <th rowSpan={2}>Lokasi Aktual</th>
                <th rowSpan={2}>Pengujian Terakhir</th>
                {monthNames.map((month) => (
                  <th className="riksa-month-heading" colSpan={2} key={month}>
                    {month}
                  </th>
                ))}
                <th rowSpan={2}>Status</th>
              </tr>
              <tr>
                {monthNames.map((month) => (
                  <th className="riksa-month-subheading" colSpan={2} key={`${month}-dates`}>
                    <span>R</span>
                    <span>A</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={9 + monthNames.length * 2} className="table-empty">
                    Tidak ada peralatan yang cocok dengan pencarian ini.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => {
                  const yearData = selectedYearData(record);
                  const hasPlan = Object.keys(yearData.planned).length > 0;
                  const hasActual = Object.keys(yearData.actual).length > 0;

                  return (
                    <tr key={record.id}>
                      <td>{record.id}</td>
                      <td><b>{record.equipment}</b></td>
                      <td>{record.brand}</td>
                      <td>{record.validity}</td>
                      <td>{record.capacity}</td>
                      <td>{record.note}</td>
                      <td>{record.location}</td>
                      <td>{formatLastTest(record.lastTest)}</td>
                      {monthNames.map((month, monthIndex) => {
                        const monthNumber = monthIndex + 1;
                        const plannedDay = yearData.planned[String(monthNumber)];
                        const actualDay = yearData.actual[String(monthNumber)];
                        const actualDate = yearData.actualDates[String(monthNumber)];
                        const plannedDate = plannedDay
                          ? formatPlanDate(plannedDay, monthNumber, selectedYear)
                          : "";

                        return (
                          <FragmentMonthCells
                            key={`${record.id}-${month}`}
                            actualDay={actualDay}
                            actualDate={actualDate}
                            isPlannedMonth={Boolean(plannedDay)}
                            month={month}
                            plannedDate={plannedDate}
                            plannedDay={plannedDay}
                            onOpenActual={() => openActualForm(record, monthNumber, plannedDay)}
                          />
                        );
                      })}
                      <td>
                        <span className={`riksa-status-${hasActual ? "complete" : hasPlan ? "pending" : "unscheduled"}`}>
                          {hasActual ? "Sudah aktual" : hasPlan ? "Menunggu pelaksanaan" : "Belum dijadwalkan"}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <p className="riksa-sample-note">
          <span className="riksa-legend">
            <b>R</b> Rencana <b>A</b> Aktual
          </span>
          Sumber: sheet JADWAL BARU ASTYO. Tanggal aktual yang belum tercatat tetap kosong.
        </p>
      </section>

      {saveTarget && (
        <div className="riksa-modal-backdrop">
          <form
            className="user-form riksa-actual-form"
            onSubmit={saveActual}
            role="dialog"
            aria-modal="true"
            aria-labelledby="riksa-actual-title"
          >
            <div className="table-toolbar">
              <div>
                <h3 id="riksa-actual-title">Input Tanggal Aktual</h3>
                <p className="muted">{saveTarget.record.equipment} · No. {saveTarget.record.id}</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                aria-label="Tutup form"
                onClick={closeActualForm}
                disabled={saving}
              >
                <X size={18} />
              </button>
            </div>

            <p className="riksa-actual-plan">
              Tanggal rencana: <b>{formatPlanDate(saveTarget.plannedDay, saveTarget.month, saveTarget.year)}</b>
            </p>

            <label>
              Tanggal pelaksanaan aktual
              <input
                type="date"
                required
                value={actualDate}
                onChange={(event) => setActualDate(event.target.value)}
              />
            </label>

            <label>
              Catatan aktual (opsional)
              <textarea
                rows={3}
                value={actualNotes}
                onChange={(event) => setActualNotes(event.target.value)}
                placeholder="Catatan hasil pelaksanaan"
              />
            </label>

            <div className="form-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={closeActualForm}
                disabled={saving}
              >
                Batal
              </button>
              <button className="primary-btn compact" disabled={saving || loadingSchedules}>
                <Save size={14} />
                {saving ? "Menyimpan..." : "Simpan Aktual"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
