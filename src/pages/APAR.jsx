import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  Flame,
  FileUp,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { api } from "../api";
import { APAR_FORM_URL } from "../utils/constants";
import { SafetyProgress } from "../components/SafetyWidgets";

function normalizeDate(value) {
  return value ? String(value).slice(0, 10) : "";
}

function formatDate(value) {
  const date = normalizeDate(value);
  if (!date) return "Belum tercatat";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function getResponsiblePerson(equipment) {
  const responsiblePerson = String(equipment.responsible_person || "").trim();
  const notesOwner = String(equipment.notes || "").match(
    /Penanggung jawab:\s*(.*?)(?:\.\s*(?=Catatan denah:|$)|;\s*|$)/i
  );
  const ownerFromNotes = notesOwner ? notesOwner[1].trim() : "";

  if (ownerFromNotes && (
    !responsiblePerson ||
    ownerFromNotes.toLowerCase().startsWith(responsiblePerson.toLowerCase())
  )) {
    return ownerFromNotes;
  }
  return responsiblePerson;
}

function getEquipmentNotes(notes) {
  const equipmentNotes = String(notes || "").trim();
  if (!equipmentNotes.startsWith("[DENAH APAR]")) return equipmentNotes;

  const layoutNote = equipmentNotes.match(/Catatan denah:\s*(.*)$/i);
  return layoutNote ? layoutNote[1].trim().replace(/\.$/, "") : "";
}

function equipmentIsActive(value) {
  return value === true || value === 1 || ["true", "1", "yes", "y"].includes(String(value).toLowerCase());
}

function scheduleSortValue(schedule) {
  return `${schedule.schedule_year || ""}-${normalizeDate(schedule.planned_date)}`;
}

function latestSchedule(schedules) {
  return [...schedules].sort((left, right) => (
    scheduleSortValue(right).localeCompare(scheduleSortValue(left))
  ))[0] || null;
}

function latestInspection(schedules) {
  return [...schedules]
    .filter((schedule) => normalizeDate(schedule.actual_date))
    .sort((left, right) => (
      normalizeDate(right.actual_date).localeCompare(normalizeDate(left.actual_date))
    ))[0] || null;
}

function getConditionClass(status) {
  if (status === "Baik" || status === "Baik / Good") return "good";
  if (status === "Rusak" || status === "Rusak / Damaged" || status === "Expired" || status === "Expire") return "damaged";
  return "attention";
}

function getEquipmentStatus(equipment, inspection) {
  const expirationDate = normalizeDate(equipment.expiration_date);
  const today = new Date();
  const todayDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const inspectionStatus = String(inspection?.condition_status || "").trim().toLowerCase();
  if (["expire", "expired"].includes(inspectionStatus) || (expirationDate && expirationDate <= todayDate)) {
    return "Expired";
  }
  if (["rusak", "rusak / damaged", "damaged"].includes(inspectionStatus)) return "Rusak";
  if (["baik", "baik / good", "good"].includes(inspectionStatus)) return "Baik";
  return "Belum diperiksa";
}

const STATUS_LABELS = {
  Baik: "Baik",
  Rusak: "Rusak",
  Expired: "Kedaluwarsa",
  "Belum diperiksa": "Belum diperiksa",
};

function displayStatus(status) {
  return STATUS_LABELS[status] || status || "Belum diperiksa";
}

function getUnitNumberLabel(equipment) {
  const equipmentNo = String(equipment?.equipment_no || "").trim();
  const numberMatch = equipmentNo.match(/(\d+)\s*$/);
  return numberMatch ? numberMatch[1] : "";
}

function formatScheduleStatus(status) {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "completed" || normalized === "complete") return "Selesai";
  if (normalized === "planned") return "Terjadwal";
  if (normalized === "overdue" || normalized === "late") return "Terlambat";
  return status || "Belum ada jadwal";
}

const conditionFilters = [
  { value: "Semua", label: "Semua", tone: "all" },
  { value: "Baik", label: "Baik", tone: "good" },
  { value: "Rusak", label: "Rusak", tone: "damaged" },
  { value: "Expired", label: "Kedaluwarsa", tone: "expired" },
  { value: "Belum diperiksa", label: "Belum diperiksa", tone: "attention" },
];

// Urutan tampilan lokasi: Office dulu (Eksisting LT-1, LT-2 → Ekspansi LT-1, LT-2),
// lalu Gudang 1–14. Lokasi yang tidak terdaftar di sini muncul paling akhir (abjad).
const LOCATION_ORDER = [
  "Office Eksisting LT-1",
  "Office Eksisting LT-2",
  "Office Ekspansi LT-1",
  "Office Ekspansi LT-2",
  "Gudang 1 Eksisting",
  "Gudang 2 Eksisting",
  "Gudang 3 Eksisting",
  "Gudang 5 Eksisting",
  "Gudang 6 Eksisting",
  "Gudang 7-8-9 Ekspansi",
  "Gudang 10 Ekspansi",
  "Gudang 11 Ekspansi",
  "Gudang 12 Ekspansi",
  "Gudang 13 Ekspansi",
  "Gudang 14 Ekspansi",
];

function sortLocations(locations) {
  return [...locations].sort((a, b) => {
    const ia = LOCATION_ORDER.indexOf(a);
    const ib = LOCATION_ORDER.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

// Mapping nama lokasi (actual_location) → file PDF denah
const LOCATION_LAYOUT_MAP = {
  "Gudang 14 Ekspansi":        "/denah/PJ-APAR-GD-14-Ekspansi-Edi-S.pdf",
  "Gudang 1 Eksisting":        "/denah/PJ-APAR-GD-1-Eksisting-M-Anam.pdf",
  "Gudang 2 Eksisting":        "/denah/PJ-APAR-GD-2-Eksisting-Nasoka.pdf",
  "Gudang 3 Eksisting":        "/denah/PJ-APAR-GD-3-Eksisting-Edi-Suharno.pdf",
  "Gudang 5 Eksisting":        "/denah/PJ-APAR-GD-5-Eksisting-Sugeng-I.pdf",
  "Gudang 6 Eksisting":        "/denah/PJ-APAR-GD-6-Eksisting-Tarko.pdf",
  "Gudang 7-8-9 Ekspansi":     "/denah/PJ-APAR-GD-7-8-9-Ekspansi-Iman-M.pdf",
  "Gudang 10 Ekspansi":        "/denah/PJ-APAR-GD-10-Ekspansi-Slamet-R.pdf",
  "Gudang 11 Ekspansi":        "/denah/PJ-APAR-GD-11-Ekspansi-Wahyudin.pdf",
  "Gudang 12 Ekspansi":        "/denah/PJ-APAR-GD-12-Ekspansi-Suhendi-K.pdf",
  "Gudang 13 Ekspansi":        "/denah/PJ-APAR-GD-13-Ekspansi-Tarko.pdf",
  "Office Eksisting LT-1":     "/denah/PJ-APAR-Office-Eksisting-LT-1-Erik.pdf",
  "Office Eksisting LT-2":     "/denah/PJ-APAR-Office-Eksisting-LT-2-Erik.pdf",
  "Office Ekspansi LT-1":      "/denah/PJ-APAR-Office-Ekspansi-LT-1-Suripto.pdf",
  "Office Ekspansi LT-2":      "/denah/PJ-APAR-Office-Ekspansi-LT-2-Suripto.pdf",
};

function getLayoutFile(location) {
  if (!location) return null;
  // Cek exact match dulu
  if (LOCATION_LAYOUT_MAP[location]) return LOCATION_LAYOUT_MAP[location];
  // Fuzzy match — cari key yang terkandung di nama lokasi
  const loc = location.toLowerCase();
  for (const [key, file] of Object.entries(LOCATION_LAYOUT_MAP)) {
    if (loc.includes(key.toLowerCase()) || key.toLowerCase().includes(loc)) return file;
  }
  return null;
}
export default function APAR({ token, notify }) {
  const [equipment, setEquipment] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [orphanedSchedules, setOrphanedSchedules] = useState([]);
  const [search, setSearch] = useState("");
  const [conditionFilter, setConditionFilter] = useState("Semua");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [importingInventory, setImportingInventory] = useState(false);
  const [cleaningDemo, setCleaningDemo] = useState(false);
  const [detailTab, setDetailTab] = useState("list"); // "list" | "denah"

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api("apar.list", {}, token);
      if (!result || !Array.isArray(result.equipment) || !Array.isArray(result.schedules)) {
        throw new Error("Format data APAR dari backend tidak valid.");
      }
      setEquipment(result.equipment);
      setSchedules(result.schedules);
      setOrphanedSchedules(Array.isArray(result.orphaned_schedules) ? result.orphaned_schedules : []);
      setError("");
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const activeEquipment = useMemo(
    () => equipment.filter((item) => equipmentIsActive(item.is_active)),
    [equipment]
  );
  const locationNames = useMemo(() => (
    sortLocations([...new Set(activeEquipment.map((item) => item.actual_location?.trim() || "Lokasi belum diisi"))])
  ), [activeEquipment]);
  const schedulesByEquipment = useMemo(() => {
    return schedules.reduce((result, schedule) => {
      const id = String(schedule.equipment_id || "");
      if (!result[id]) result[id] = [];
      result[id].push(schedule);
      return result;
    }, {});
  }, [schedules]);
  const statusByEquipment = useMemo(() => new Map(activeEquipment.map((item) => {
    const itemSchedules = schedulesByEquipment[String(item.equipment_id)] || [];
    return [
      String(item.equipment_id),
      getEquipmentStatus(item, latestInspection(itemSchedules)),
    ];
  })), [activeEquipment, schedulesByEquipment]);
  const statusCounts = useMemo(() => {
    const counts = {
      Baik: 0,
      Rusak: 0,
      Expired: 0,
      "Belum diperiksa": 0,
    };
    for (const status of statusByEquipment.values()) counts[status] += 1;
    return counts;
  }, [statusByEquipment]);
  const filteredEquipment = useMemo(() => {
    const query = search.trim().toLowerCase();
    return activeEquipment.filter((item) => {
      const location = item.actual_location?.trim() || "Lokasi belum diisi";
      const searchText = [
        location,
        item.equipment_no,
        item.equipment_name,
        getResponsiblePerson(item),
        item.brand,
        item.capacity,
      ].join(" ").toLowerCase();
      const matchesSearch = !query || searchText.includes(query);
      const matchesStatus = conditionFilter === "Semua" ||
        statusByEquipment.get(String(item.equipment_id)) === conditionFilter;
      return matchesSearch && matchesStatus;
    });
  }, [activeEquipment, conditionFilter, search, statusByEquipment]);
  const visibleLocations = useMemo(() => (
    sortLocations([...new Set(filteredEquipment.map((item) => (
      item.actual_location?.trim() || "Lokasi belum diisi"
    )))])
  ), [filteredEquipment]);
  const currentLocation = visibleLocations.includes(selectedLocation)
    ? selectedLocation
    : visibleLocations[0] || "";
  const locationEquipment = filteredEquipment.filter((item) => (
    (item.actual_location?.trim() || "Lokasi belum diisi") === currentLocation
  ));
  const inspectedCount = activeEquipment.filter((item) => (
    Boolean(normalizeDate(item.last_inspection_date)) ||
    (schedulesByEquipment[String(item.equipment_id)] || []).some((schedule) => normalizeDate(schedule.actual_date))
  )).length;
  const plannedCount = activeEquipment.filter((item) => (
    (schedulesByEquipment[String(item.equipment_id)] || []).some((schedule) => !normalizeDate(schedule.actual_date))
  )).length;
  const hasFilters = Boolean(search.trim()) || conditionFilter !== "Semua";

  function openEquipmentEditor(item) {
    setModal({
      type: "equipment",
      equipmentId: item.equipment_id,
      equipmentNo: item.equipment_no || "",
      equipmentName: item.equipment_name || "",
      responsiblePerson: getResponsiblePerson(item),
      brand: item.brand || "",
      capacity: item.capacity || "",
      refillDate: normalizeDate(item.refill_date),
      expirationDate: normalizeDate(item.expiration_date),
      actualLocation: item.actual_location || "",
      notes: item.notes || "",
    });
  }

  function openInspectionFormShortcut() {
    const target = locationEquipment[0] || activeEquipment[0];
    if (target) openInspectionEditor(target);
  }

  function openEquipmentCreator() {
    setModal({
      type: "new-equipment",
      equipmentNo: "",
      equipmentName: "",
      responsiblePerson: "",
      brand: "",
      capacity: "",
      refillDate: "",
      expirationDate: "",
      actualLocation: currentLocation === "Lokasi belum diisi" ? "" : currentLocation,
      notes: "",
    });
  }

  function openInspectionEditor(item) {
    const previous = latestSchedule(schedulesByEquipment[String(item.equipment_id)] || []);
    const today = new Date();
    const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
    setModal({
      type: "inspection",
      equipmentId: item.equipment_id,
      equipmentNo: item.equipment_no || "",
      equipmentName: item.equipment_name || "",
      scheduleYear: String(previous?.schedule_year || today.getFullYear()),
      plannedDate: normalizeDate(previous?.planned_date) || localDate,
      actualDate: normalizeDate(previous?.actual_date),
      conditionStatus: previous?.condition_status || "",
      actualNotes: previous?.actual_notes || "",
    });
  }

  function updateModal(field, value) {
    setModal((current) => ({ ...current, [field]: value }));
  }

  async function saveEquipment(event) {
    event.preventDefault();
    if (!modal) return;
    setSaving(true);
    try {
      const payload = {
        equipment_id: modal.equipmentId,
        equipment_no: modal.equipmentNo.trim(),
        equipment_name: modal.equipmentName.trim(),
        responsible_person: modal.responsiblePerson.trim(),
        brand: modal.brand.trim(),
        capacity: modal.capacity.trim(),
        refill_date: modal.refillDate,
        expiration_date: modal.expirationDate,
        actual_location: modal.actualLocation.trim(),
        notes: modal.notes.trim(),
      };
      const isNew = modal.type === "new-equipment";
      const saved = await api(
        isNew ? "apar.equipment.create" : "apar.equipment.update",
        payload,
        token
      );
      if (isNew) {
        setEquipment((current) => [...current, saved]);
      } else {
        setEquipment((current) => current.map((item) => (
          String(item.equipment_id) === String(saved.equipment_id) ? { ...item, ...saved } : item
        )));
      }
      setSelectedLocation(saved.actual_location || "");
      setModal(null);
      if (notify) notify(isNew ? "APAR berhasil ditambahkan." : "Data APAR berhasil diperbarui.");
    } catch (saveError) {
      if (notify) notify(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  async function saveInspection(event) {
    event.preventDefault();
    if (!modal) return;
    setSaving(true);
    try {
      const saved = await api("apar.actual.save", {
        equipment_id: modal.equipmentId,
        schedule_year: Number(modal.scheduleYear),
        planned_date: modal.plannedDate,
        actual_date: modal.actualDate,
        condition_status: modal.conditionStatus,
        actual_notes: modal.actualNotes.trim(),
      }, token);
      setSchedules((current) => [
        ...current.filter((item) => String(item.schedule_id) !== String(saved.schedule_id)),
        saved,
      ]);
      setEquipment((current) => current.map((item) => (
        String(item.equipment_id) === String(saved.equipment_id)
          ? { ...item, last_inspection_date: saved.actual_date }
          : item
      )));
      setModal(null);
      if (notify) notify("Catatan pemeriksaan APAR berhasil disimpan.");
    } catch (saveError) {
      if (notify) notify(saveError.message);
    } finally {
      setSaving(false);
    }
  }

  async function importLayoutInventory() {
    const confirmed = window.confirm(
      "Sinkronkan 81 inventaris berdasarkan denah APAR? Data APAR dari denah (lokasi, penanggung jawab, dan catatan sumber) akan diperbarui. Jenis, volume, tanggal refill/kedaluwarsa, dan data pemeriksaan tidak ditimpa."
    );
    if (!confirmed) return;

    setImportingInventory(true);
    try {
      const result = await api("apar.inventory.import", {}, token);
      await loadData();
      if (notify) {
        notify(
          `Sinkronisasi denah selesai: ${result.added_equipment} APAR ditambahkan, ${result.updated_equipment || 0} diperbarui, ${result.existing_equipment} sudah sesuai. Jenis, volume, tanggal, dan pemeriksaan tidak diubah.`
        );
      }
    } catch (importError) {
      if (notify) notify(importError.message);
    } finally {
      setImportingInventory(false);
    }
  }

  async function cleanupDemoData() {
    const confirmed = window.confirm(
      "Hapus APAR dan jadwal yang ditandai [DATA DUMMY]? Data baru tanpa tanda tersebut tidak dihapus. APAR dummy yang memiliki jadwal non-dummy akan dipertahankan."
    );
    if (!confirmed) return;

    setCleaningDemo(true);
    try {
      const result = await api("apar.demo.cleanup", {}, token);
      await loadData();
      if (notify) {
        notify(
          `${result.removed_equipment} APAR dummy dan ${result.removed_schedules} jadwal dihapus. ${result.protected_equipment} APAR dummy dipertahankan karena memiliki jadwal non-dummy atau ID bermasalah.`
        );
      }
    } catch (cleanupError) {
      if (notify) notify(cleanupError.message);
    } finally {
      setCleaningDemo(false);
    }
  }

  return (
    <>
      <div className="page-heading apar-heading">
        <div>
          <span className="eyebrow red">HSE MANAGEMENT</span>
          <h1>Monitoring APAR</h1>
          <p>Pilih lokasi untuk melihat data peralatan dan catatan pemeriksaannya.</p>
        </div>
        <div className="apar-heading-actions">
          <button type="button" className="secondary-btn" onClick={loadData} disabled={loading}>
            <RefreshCw size={14} /> {loading ? "Memuat..." : "Muat ulang"}
          </button>
          <button type="button" className="secondary-btn" onClick={importLayoutInventory} disabled={loading || importingInventory}>
            <FileUp size={14} /> {importingInventory ? "Menyinkronkan..." : "Sinkronkan 81 APAR Denah"}
          </button>
          <button type="button" className="secondary-btn" onClick={cleanupDemoData} disabled={loading || cleaningDemo}>
            <Trash2 size={14} /> {cleaningDemo ? "Menghapus..." : "Hapus Data Dummy"}
          </button>
          {APAR_FORM_URL && (
            <a
              className="secondary-btn"
              href={APAR_FORM_URL}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink size={14} /> Formulir Pendataan APAR
            </a>
          )}
          <button
            type="button"
            className="secondary-btn"
            onClick={openInspectionFormShortcut}
            disabled={loading || !activeEquipment.length}
          >
            <ClipboardCheck size={14} /> Formulir Inspeksi APAR
          </button>
          <button type="button" className="primary-btn compact" onClick={openEquipmentCreator} disabled={loading}>
            <Plus size={15} /> Tambah APAR
          </button>
        </div>
      </div>

      {error && (
        <div className="apar-api-error" role="alert">
          <span>Gagal memuat data APAR: {error}</span>
          <button type="button" className="secondary-btn" onClick={loadData} disabled={loading}>
            {loading ? "Memuat..." : "Coba lagi"}
          </button>
        </div>
      )}

      {orphanedSchedules.length > 0 && (
        <div className="apar-api-warning" role="alert">
          <span>
            {orphanedSchedules.length} jadwal tidak dapat dikaitkan karena equipment_id tidak ditemukan.
            Periksa baris di APAR_SCHEDULES:{" "}
            {orphanedSchedules.map((item) => `${item.schedule_id} (${item.equipment_id || "equipment_id kosong"})`).join(", ")}.
            Data inventaris lain tetap ditampilkan.
          </span>
        </div>
      )}

      <section className="apar-summary" aria-label="Ringkasan APAR">
        <article className="apar-summary-card">
          <span className="apar-summary-icon total"><Flame size={17} /></span>
          <div><small>APAR Aktif</small><strong>{loading ? "—" : activeEquipment.length}</strong><span>tercatat di sheet</span></div>
        </article>
        <article className="apar-summary-card">
          <span className="apar-summary-icon good"><MapPin size={17} /></span>
          <div><small>Lokasi</small><strong>{loading ? "—" : locationNames.length}</strong><span>berdasarkan lokasi aktual</span></div>
        </article>
        <article className="apar-summary-card">
          <span className="apar-summary-icon attention"><ClipboardCheck size={17} /></span>
          <div><small>Pernah diperiksa</small><strong>{loading ? "—" : inspectedCount}</strong><span>memiliki tanggal aktual</span></div>
        </article>
        <article className="apar-summary-card">
          <span className="apar-summary-icon damaged"><CalendarDays size={17} /></span>
          <div><small>Jadwal belum aktual</small><strong>{loading ? "—" : plannedCount}</strong><span>masih menunggu realisasi</span></div>
        </article>
      </section>

      <section className="safety-compliance-panel" aria-label="Progres pemeriksaan APAR">
        <div className="safety-compliance-copy">
          <span className="section-kicker">KETERLAKSANAAN</span>
          <h2>Pemeriksaan APAR</h2>
          <p>Unit dengan tanggal pemeriksaan aktual yang tercatat.</p>
        </div>
        <SafetyProgress
          label="Cakupan pemeriksaan"
          value={inspectedCount}
          total={activeEquipment.length}
          loading={loading}
          detail={`${inspectedCount} dari ${activeEquipment.length} APAR aktif memiliki tanggal pemeriksaan.`}
        />
      </section>

      <section className="apar-workspace">
        <div className="apar-location-panel">
          <div className="apar-panel-heading">
            <div>
              <span className="section-kicker">PETA AREA</span>
              <h2>Lokasi APAR</h2>
              <p>Pilih lokasi dari data aktual pada sheet.</p>
            </div>
            <span className="apar-location-total">{visibleLocations.length} lokasi</span>
          </div>

          <label className="searchbox apar-search">
            <Search size={16} />
            <input
              aria-label="Cari lokasi atau APAR"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari lokasi, nomor, jenis, atau penanggung jawab..."
            />
          </label>

          <div className="apar-condition-filters" role="group" aria-label="Filter kondisi APAR">
            {conditionFilters.map(({ value, label, tone }) => (
              <button
                type="button"
                key={value}
                className={`apar-condition-filter ${tone}${conditionFilter === value ? " active" : ""}`}
                onClick={() => setConditionFilter(value)}
                aria-pressed={conditionFilter === value}
                disabled={loading}
              >
                <span>{label}</span>
                <b>
                  {loading
                    ? "—"
                    : value === "Semua"
                      ? activeEquipment.length
                      : statusCounts[value]}
                </b>
              </button>
            ))}
          </div>

          <div className="apar-location-list">
            {loading ? (
              <div className="apar-empty-location">Memuat daftar APAR...</div>
            ) : visibleLocations.length ? visibleLocations.map((location) => {
              const items = activeEquipment.filter((item) => (
                (item.actual_location?.trim() || "Lokasi belum diisi") === location
              ));
              const isSelected = currentLocation === location;
              return (
                <button
                  type="button"
                  key={location}
                  className={`apar-location-card${isSelected ? " selected" : ""}`}
                  onClick={() => { setSelectedLocation(location); setDetailTab("list"); }}
                  aria-pressed={isSelected}
                >
                  <span className="apar-location-pin">
                    <MapPin size={17} />
                    <i className="apar-count-badge" aria-hidden="true">{items.length}</i>
                  </span>
                  <span className="apar-location-copy">
                    <span className="apar-location-department">Lokasi</span>
                    <b>{location}</b>
                    <small>{items.length} unit aktif</small>
                  </span>
                  <span className="apar-location-meta">
                    <b>{items.length} <small>unit</small></b>
                  </span>
                  <ChevronRight className="apar-location-chevron" size={16} />
                </button>
              );
            }) : (
              <div className="apar-empty-location">
                {error
                  ? "Data tidak tersedia karena gagal dimuat."
                  : hasFilters
                    ? "Tidak ada APAR yang sesuai dengan pencarian atau filter."
                    : "Belum ada APAR aktif."}
              </div>
            )}
          </div>

          <p className="apar-map-note">
            <MapPin size={14} /> Departemen tidak tersedia sebagai kolom terpisah pada sheet; daftar ini dikelompokkan memakai <b>actual_location</b>.
          </p>
        </div>

        <section className="apar-detail-panel" aria-live="polite">
          {loading ? (
            <div className="apar-no-selection">Memuat detail APAR...</div>
          ) : currentLocation ? (
            <>
              <div className="apar-detail-heading">
                <div className="apar-detail-icon"><ShieldCheck size={21} /></div>
                <div>
                  <span className="section-kicker">LOKASI AKTUAL</span>
                  <h2>{currentLocation}</h2>
                  <p><MapPin size={13} /> {locationEquipment.length} APAR aktif</p>
                </div>
              </div>

              {/* Tab switcher */}
              <div className="apar-detail-tabs">
                <button
                  type="button"
                  className={`apar-detail-tab${detailTab === "list" ? " active" : ""}`}
                  onClick={() => setDetailTab("list")}
                >
                  <Flame size={14} /> Daftar APAR
                </button>
                <button
                  type="button"
                  className={`apar-detail-tab${detailTab === "denah" ? " active" : ""}`}
                  onClick={() => setDetailTab("denah")}
                >
                  <MapPin size={14} /> Denah Lokasi
                </button>
              </div>

              {detailTab === "list" ? (
                <>
                  <div className="apar-detail-toolbar">
                    <div>
                      <b>Daftar APAR di lokasi ini</b>
                      <span>Data inventaris dan pemeriksaan dari Google Sheets</span>
                    </div>
                    <div className="apar-detail-toolbar-actions">
                      {APAR_FORM_URL && (
                        <a
                          className="text-action"
                          href={APAR_FORM_URL}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLink size={13} /> Formulir pendataan APAR
                        </a>
                      )}
                      <button type="button" className="text-action" onClick={openInspectionFormShortcut}>
                        <ClipboardCheck size={13} /> Buka formulir inspeksi
                      </button>
                    </div>
                  </div>
                  <div className="apar-unit-list">
                    {locationEquipment.map((item, unitIndex) => {
                      const itemSchedules = schedulesByEquipment[String(item.equipment_id)] || [];
                      const currentSchedule = latestSchedule(itemSchedules);
                      const currentInspection = latestInspection(itemSchedules);
                      const conditionStatus = statusByEquipment.get(String(item.equipment_id));
                      const conditionClass = getConditionClass(conditionStatus);
                      const seqNo = unitIndex + 1;
                      return (
                        <article className={`apar-unit-card ${conditionClass}`} key={item.equipment_id}>
                          <div className="apar-unit-main">
                            <span className="apar-unit-icon apar-unit-seq" aria-label={`Unit ${seqNo}`}>{seqNo}</span>
                            <div>
                              <b>{item.equipment_no || item.equipment_id} · APAR</b>
                              <span>{item.equipment_name || "Jenis belum diisi"} · Volume {item.capacity || "belum diisi"}</span>
                            </div>
                            <span className={`apar-condition ${conditionClass}`}>{displayStatus(conditionStatus)}</span>
                          </div>
                          <div className="apar-unit-facts">
                            <div><small>Penanggung jawab</small><b>{getResponsiblePerson(item) || "Belum diisi"}</b></div>
                            <div><small>Jenis</small><b>{item.equipment_name || "Belum diisi"}</b></div>
                            <div><small>Volume</small><b>{item.capacity || "Belum diisi"}</b></div>
                            <div><small>Tanggal refill</small><b>{formatDate(item.refill_date)}</b></div>
                            <div><small>Tanggal kedaluwarsa</small><b>{formatDate(item.expiration_date)}</b></div>
                            <div><small>Tanggal periksa</small><b>{formatDate(currentInspection?.actual_date || item.last_inspection_date)}</b></div>
                            <div><small>Status jadwal</small><b>{formatScheduleStatus(currentSchedule?.status)}</b></div>
                            <div className="apar-note-fact"><small>Keterangan</small><b>{currentInspection?.actual_notes || getEquipmentNotes(item.notes) || "Belum ada keterangan"}</b></div>
                          </div>
                          <div className="apar-unit-actions">
                            <button type="button" className="text-action" onClick={() => openEquipmentEditor(item)}>
                              <Pencil size={13} /> Edit data APAR
                            </button>
                            <button type="button" className="text-action" onClick={() => openInspectionEditor(item)}>
                              <Plus size={14} /> Catat pemeriksaan
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  <div className="apar-detail-footnote">
                    <AlertTriangle size={15} />
                    <span>Status kedaluwarsa ditentukan dari tanggal kedaluwarsa unit atau hasil pemeriksaan. Keterangan pemeriksaan menampilkan catatan hasil pemeriksaan.</span>
                  </div>
                </>
              ) : (
                /* Tab Denah */
                <div className="apar-denah-panel">
                  {(() => {
                    const layoutFile = getLayoutFile(currentLocation);
                    return layoutFile ? (
                      <>
                        <div className="apar-denah-toolbar">
                          <span><MapPin size={13} /> Denah penempatan APAR - {currentLocation}</span>
                          <a
                            href={layoutFile}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="secondary-btn apar-denah-open"
                          >
                            Buka PDF ↗
                          </a>
                        </div>
                        <div className="apar-denah-embed">
                          <iframe
                            src={`${layoutFile}#toolbar=0&navpanes=0&scrollbar=0`}
                            title={`Denah APAR ${currentLocation}`}
                            className="apar-denah-iframe"
                          />
                        </div>
                      </>
                    ) : (
                      <div className="apar-denah-empty">
                        <MapPin size={30} />
                        <b>Denah belum tersedia</b>
                        <span>Belum ada file denah untuk lokasi <b>{currentLocation}</b>.</span>
                        <span className="apar-denah-hint">Tambahkan file PDF ke folder <code>/public/denah/</code> dan daftarkan di <code>LOCATION_LAYOUT_MAP</code>.</span>
                      </div>
                    );
                  })()}
                </div>
              )}
            </>
          ) : (
            <div className="apar-no-selection">
              <MapPin size={26} />
              <b>{hasFilters ? "Tidak ada APAR sesuai filter" : "Belum ada lokasi APAR"}</b>
              <span>
                {hasFilters
                  ? "Coba ubah pencarian atau reset filter kondisi."
                  : "Pastikan APAR_EQUIPMENT memiliki data aktif dengan actual_location."}
              </span>
              {hasFilters && (
                <button
                  type="button"
                  className="secondary-btn"
                  onClick={() => {
                    setSearch("");
                    setConditionFilter("Semua");
                  }}
                >
                  Reset filter
                </button>
              )}
            </div>
          )}
        </section>
      </section>

      {modal && (
        <div className="apar-modal-backdrop">
          <form
            className="user-form apar-modal"
            onSubmit={modal.type === "inspection" ? saveInspection : saveEquipment}
            role="dialog"
            aria-modal="true"
            aria-labelledby="apar-modal-title"
          >
            <div className="table-toolbar">
              <div>
                <h3 id="apar-modal-title">
                  {modal.type === "new-equipment"
                    ? "Tambah APAR"
                    : modal.type === "equipment"
                      ? "Edit Data APAR"
                      : "Catat Pemeriksaan APAR"}
                </h3>
                <p className="muted">{modal.equipmentNo}{modal.equipmentName ? ` · ${modal.equipmentName}` : ""}</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Tutup form" onClick={() => setModal(null)} disabled={saving}>
                <X size={18} />
              </button>
            </div>

            {modal.type === "equipment" || modal.type === "new-equipment" ? (
              <>
                <label>
                  Nomor APAR
                  <input
                    value={modal.equipmentNo}
                    onChange={(event) => updateModal("equipmentNo", event.target.value)}
                    maxLength={100}
                    required
                  />
                </label>
                <label>
                  Jenis APAR
                  <input
                    value={modal.equipmentName}
                    onChange={(event) => updateModal("equipmentName", event.target.value)}
                    maxLength={200}
                    required
                  />
                </label>
                <label>
                  Penanggung jawab
                  <input
                    value={modal.responsiblePerson}
                    onChange={(event) => updateModal("responsiblePerson", event.target.value)}
                    maxLength={200}
                  />
                </label>
                <div className="apar-form-grid">
                  <label>
                    Merk
                    <input
                      value={modal.brand}
                      onChange={(event) => updateModal("brand", event.target.value)}
                      maxLength={150}
                    />
                  </label>
                  <label>
                    Volume
                    <input
                      value={modal.capacity}
                      onChange={(event) => updateModal("capacity", event.target.value)}
                      maxLength={100}
                    />
                  </label>
                  <label>
                    Tanggal refill
                    <input
                      type="date"
                      value={modal.refillDate}
                      onChange={(event) => updateModal("refillDate", event.target.value)}
                    />
                  </label>
                  <label>
                    Tanggal kedaluwarsa
                    <input
                      type="date"
                      value={modal.expirationDate}
                      onChange={(event) => updateModal("expirationDate", event.target.value)}
                    />
                  </label>
                </div>
                <label>
                  Lokasi aktual
                  <input
                    value={modal.actualLocation}
                    onChange={(event) => updateModal("actualLocation", event.target.value)}
                    maxLength={200}
                    required
                  />
                </label>
                <label>
                  Catatan alat
                  <textarea
                    rows={3}
                    value={modal.notes}
                    onChange={(event) => updateModal("notes", event.target.value)}
                    maxLength={2000}
                  />
                </label>
              </>
            ) : (
              <>
                <div className="apar-form-grid">
                  <label>
                    Tahun jadwal
                    <input
                      type="number"
                      min="1900"
                      max="9999"
                      value={modal.scheduleYear}
                      onChange={(event) => updateModal("scheduleYear", event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Tanggal rencana
                    <input
                      type="date"
                      value={modal.plannedDate}
                      onChange={(event) => updateModal("plannedDate", event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Tanggal pemeriksaan aktual
                    <input
                      type="date"
                      value={modal.actualDate}
                      onChange={(event) => updateModal("actualDate", event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    Kondisi APAR
                    <select
                      value={modal.conditionStatus}
                      onChange={(event) => updateModal("conditionStatus", event.target.value)}
                      required
                    >
                      <option value="">Pilih kondisi...</option>
                      <option value="Baik / Good">Baik / Good</option>
                      <option value="Rusak / Damaged">Rusak / Damaged</option>
                      <option value="Expire">Kedaluwarsa (Expire)</option>
                    </select>
                  </label>
                </div>
                <label>
                  Catatan aktual / detail kondisi
                  <textarea
                    rows={4}
                    value={modal.actualNotes}
                    onChange={(event) => updateModal("actualNotes", event.target.value)}
                    maxLength={2000}
                    placeholder="Jelaskan temuan, misalnya tekanan rendah, segel rusak, atau tanggal kedaluwarsa"
                  />
                </label>
              </>
            )}

            <div className="form-actions">
              <button type="button" className="secondary-btn" onClick={() => setModal(null)} disabled={saving}>Batal</button>
              <button type="submit" className="primary-btn compact" disabled={saving}>
                {saving ? "Menyimpan..." : "Simpan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
