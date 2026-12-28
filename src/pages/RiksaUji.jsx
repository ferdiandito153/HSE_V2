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

function computeLastTest(record, savedSchedules, year) {
  const actualDates = savedSchedules
    .filter((schedule) => String(schedule.equipment_no) === String(record.id))
    .map((schedule) => normalizeDate(schedule.actual_date))
    .filter(Boolean);

  Object.entries(record.schedule || {}).forEach(([scheduleYear, schedule]) => {
    Object.entries(schedule.actual || {}).forEach(([month, day]) => {
      actualDates.push(formatInputDate(Number(scheduleYear), Number(month), day));
    });
  });

  if (record.lastTest) actualDates.push(normalizeDate(record.lastTest));

  return actualDates
    .filter((date) => date && Number(date.slice(0, 4)) <= year)
    .sort()
    .reverse()[0] || "";
}

function getScheduleData(record, year, savedSchedules) {
  const source = record.schedule?.[String(year)] || { planned: {}, actual: {} };
  const planned = { ...source.planned };
  const actual = { ...source.actual };
  const completedPlanMonths = new Set(
    Object.keys(planned).filter((month) => actual[month])
  );
  const actualDates = Object.fromEntries(
    Object.entries(source.actual).map(([month, day]) => [
      month,
      formatInputDate(year, Number(month), day),
    ])
  );
  const planMonths = Object.keys(planned);
  if (planMonths.length === 1 && Object.keys(actual).length > 0) {
    completedPlanMonths.add(planMonths[0]);
  }

  const recordsForYear = savedSchedules.filter((saved) =>
    String(saved.equipment_no) === String(record.id) &&
    Number(saved.schedule_year) === year &&
    normalizeDate(saved.planned_date)
  );

  recordsForYear.forEach((saved) => {
    const plannedDate = normalizeDate(saved.planned_date);
    const plannedMonth = Number(plannedDate.slice(5, 7));
    const plannedDay = Number(plannedDate.slice(8, 10));
    planned[String(plannedMonth)] = plannedDay;

    const currentActual = normalizeDate(saved.actual_date);
    if (currentActual) {
      completedPlanMonths.add(String(plannedMonth));
      const [actualYear, actualMonth, actualDay] = currentActual.split("-");
      actual[String(Number(actualMonth))] = Number(actualDay);
      actualDates[String(Number(actualMonth))] = `${actualYear}-${actualMonth}-${actualDay}`;
    }
  });

  return { planned, actual, actualDates, completedPlanMonths };
}

function MonthCells({ monthNumber, planned, actual, actualDates, completedPlanMonths, year, onOpenActual }) {
  const plannedDay = planned[String(monthNumber)];
  const actualDay = actual[String(monthNumber)];
  const actualDate = actualDates[String(monthNumber)];
  const planIsComplete = completedPlanMonths.has(String(monthNumber));

  return (
    <>
      <td
        className={`riksa-month-plan-cell${plannedDay ? " planned" : ""}`}
        aria-label={plannedDay
          ? `${monthNamesFull[monthNumber - 1]} rencana ${plannedDay}, ${planIsComplete ? "sudah aktual" : "belum aktual"}`
          : `${monthNamesFull[monthNumber - 1]} tidak ada rencana`}
      >
        {plannedDay ? (
          <button
            type="button"
            className={`riksa-plan-entry${planIsComplete ? "" : " pending"}`}
            title={`${planIsComplete ? "Sudah aktual" : "Belum aktual"} · Klik untuk input aktual · Rencana: ${plannedDay} ${monthNamesFull[monthNumber - 1]} ${year}`}
            onClick={onOpenActual}
          >
            {plannedDay}
            {!planIsComplete && <span className="riksa-plan-indicator" aria-label="Belum aktual">×</span>}
          </button>
        ) : ""}
      </td>
      <td
        className={`riksa-month-actual-cell${actualDay ? " actual-filled" : ""}`}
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
  const [equipmentRecords, setEquipmentRecords] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [scheduleError, setScheduleError] = useState("");
  const [equipmentModal, setEquipmentModal] = useState(null);
  const [savingEquipment, setSavingEquipment] = useState(false);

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
      const [scheduleResult, equipmentResult] = await Promise.all([
        api("riksa.schedule.list", {}, token),
        api("riksa.equipment.list", {}, token),
      ]);
      if (!Array.isArray(scheduleResult)) throw new Error("Format data jadwal dari backend tidak valid.");
      if (!Array.isArray(equipmentResult)) throw new Error("Format data peralatan dari backend tidak valid.");
      setSavedSchedules(scheduleResult);
      setEquipmentRecords(equipmentResult);
      setScheduleError("");
    } catch (error) {
      setScheduleError(error.message);
    } finally {
      setLoadingSchedules(false);
    }
  }, [token]);

  useEffect(() => { loadSchedules(); }, [loadSchedules]);

  const combinedRecords = useMemo(() => {
    const existingIds = new Set(scheduleRecords.map((record) => String(record.id)));
    const addedRecords = equipmentRecords.filter((record) => !existingIds.has(String(record.id)));
    return [...scheduleRecords, ...addedRecords];
  }, [equipmentRecords]);

  const filteredRecords = useMemo(() => {
    const query = search.trim().toLowerCase();
    return combinedRecords.filter((record) => {
      const text = [record.id, record.equipment, record.brand, record.validity,
        record.capacity, record.note, record.location].join(" ").toLowerCase();
      return !query || text.includes(query);
    });
  }, [combinedRecords, search]);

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
    const recordedDay = record.schedule?.[String(selectedYear)]?.actual?.[String(month)];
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

  async function saveEquipment(event) {
    event.preventDefault();
    if (!equipmentModal) return;
    setSavingEquipment(true);
    try {
      const saved = await api("riksa.equipment.create", {
        equipment_no: equipmentModal.id.trim(),
        equipment_name: equipmentModal.equipment.trim(),
        brand: equipmentModal.brand.trim(),
        validity: equipmentModal.validity.trim(),
        capacity: equipmentModal.capacity.trim(),
        actual_location: equipmentModal.location.trim(),
        last_inspection_date: equipmentModal.lastTest,
      }, token);
      if (!saved?.id) throw new Error("Backend tidak mengembalikan item Riksa Uji yang tersimpan.");
      setEquipmentRecords((current) => [...current, saved]);
      setEquipmentModal(null);
      if (notify) notify("Item Riksa Uji berhasil ditambahkan.");
    } catch (error) {
      if (notify) notify(error.message);
    } finally {
      setSavingEquipment(false);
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
        <button
          type="button"
          className="primary-btn compact"
          onClick={() => setEquipmentModal({
            id: "", equipment: "", brand: "", validity: "",
            capacity: "", location: "", lastTest: "",
          })}
        >
          <Plus size={15} /> Tambah Item
        </button>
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
        <span className="riksa-legend-item riksa-legend-missed">■ Rencana belum aktual (×)</span>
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
            <p className="muted">Item baru tersimpan di backend · Klik tanggal rencana untuk input aktual</p>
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
                const lastTest = computeLastTest(record, savedSchedules, selectedYear);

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
                          completedPlanMonths={yearData.completedPlanMonths}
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
            <span className="riksa-legend-item riksa-legend-missed">■ Rencana belum aktual (×)</span>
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

      {equipmentModal && (
        <div className="riksa-modal-backdrop">
          <form className="user-form riksa-actual-form" onSubmit={saveEquipment} role="dialog" aria-modal="true">
            <div className="table-toolbar">
              <div>
                <h3>Tambah Item Riksa Uji</h3>
                <p className="muted">Item akan tersimpan di Google Sheets.</p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => !savingEquipment && setEquipmentModal(null)}
                disabled={savingEquipment}
                aria-label="Tutup form"
              >
                <X size={18} />
              </button>
            </div>
            <label>
              Nomor / ID Peralatan *
              <input
                value={equipmentModal.id}
                maxLength={100}
                required
                onChange={(event) => setEquipmentModal((current) => ({ ...current, id: event.target.value }))}
              />
            </label>
            <label>
              Nama Peralatan *
              <input
                value={equipmentModal.equipment}
                maxLength={200}
                required
                onChange={(event) => setEquipmentModal((current) => ({ ...current, equipment: event.target.value }))}
              />
            </label>
            <div className="apar-form-grid">
              <label>
                Merk
                <input
                  value={equipmentModal.brand}
                  maxLength={150}
                  onChange={(event) => setEquipmentModal((current) => ({ ...current, brand: event.target.value }))}
                />
              </label>
              <label>
                Kapasitas
                <input
                  value={equipmentModal.capacity}
                  maxLength={100}
                  onChange={(event) => setEquipmentModal((current) => ({ ...current, capacity: event.target.value }))}
                />
              </label>
              <label>
                Masa Berlaku
                <input
                  value={equipmentModal.validity}
                  maxLength={100}
                  placeholder="Contoh: 1 TAHUN"
                  onChange={(event) => setEquipmentModal((current) => ({ ...current, validity: event.target.value }))}
                />
              </label>
              <label>
                Pengujian Terakhir
                <input
                  type="date"
                  value={equipmentModal.lastTest}
                  onChange={(event) => setEquipmentModal((current) => ({ ...current, lastTest: event.target.value }))}
                />
              </label>
            </div>
            <label>
              Lokasi *
              <input
                value={equipmentModal.location}
                maxLength={200}
                required
                onChange={(event) => setEquipmentModal((current) => ({ ...current, location: event.target.value }))}
              />
            </label>
            <div className="form-actions">
              <button type="button" className="secondary-btn" onClick={() => setEquipmentModal(null)} disabled={savingEquipment}>
                Batal
              </button>
              <button type="submit" className="primary-btn compact" disabled={savingEquipment}>
                <Save size={14} /> {savingEquipment ? "Menyimpan..." : "Simpan Item"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
