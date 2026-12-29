import { Component, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  Flame,
  FileUp,
  Image,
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

const MAX_LAYOUT_FILE_BYTES = 8 * 1024 * 1024;
const APAR_MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const LAYOUT_MIME_TYPES = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const separator = dataUrl.indexOf(",");
      if (separator < 0) {
        reject(new Error("File layout tidak dapat dibaca."));
        return;
      }
      resolve(dataUrl.slice(separator + 1));
    };
    reader.onerror = () => reject(new Error("Gagal membaca file layout."));
    reader.readAsDataURL(file);
  });
}

function createLayoutObjectUrl(fileData, mimeType) {
  const binary = atob(fileData);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return URL.createObjectURL(new Blob([bytes], { type: mimeType }));
}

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

function getEquipmentLocation(equipment) {
  return String(equipment?.actual_location ?? "").trim() || "Lokasi belum diisi";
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

function latestScheduleIsChecked(equipment, schedules) {
  const schedule = latestSchedule(schedules);
  if (schedule) return Boolean(normalizeDate(schedule.actual_date));
  return Boolean(normalizeDate(equipment.last_inspection_date));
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

class APARErrorBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("APAR page render failed:", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="apar-api-error" role="alert">
          <span>
            Halaman Monitoring APAR gagal dimuat: {this.state.error.message}
          </span>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => window.location.reload()}
          >
            Muat ulang halaman
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function APARPage({ token, notify }) {
  const currentYear = new Date().getFullYear();
  const [equipment, setEquipment] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [orphanedSchedules, setOrphanedSchedules] = useState([]);
  const [calendarYear, setCalendarYear] = useState(currentYear);
  const [search, setSearch] = useState("");
  const [conditionFilter, setConditionFilter] = useState("Semua");
  const [inspectionFilter, setInspectionFilter] = useState("Semua");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null);
  const [saving, setSaving] = useState(false);
  const [layoutLoadingId, setLayoutLoadingId] = useState("");
  const [layoutPreview, setLayoutPreview] = useState(null);
  const [inspectionPhotoLoadingId, setInspectionPhotoLoadingId] = useState("");
  const [inspectionPhotoPreview, setInspectionPhotoPreview] = useState(null);
  const [modalError, setModalError] = useState("");
  const [importingInventory, setImportingInventory] = useState(false);
  const [cleaningDemo, setCleaningDemo] = useState(false);
  const [detailTab, setDetailTab] = useState("list"); // "list" | "denah"

  useEffect(() => () => {
    if (layoutPreview?.url) URL.revokeObjectURL(layoutPreview.url);
  }, [layoutPreview]);

  useEffect(() => () => {
    if (inspectionPhotoPreview?.url) URL.revokeObjectURL(inspectionPhotoPreview.url);
  }, [inspectionPhotoPreview]);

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
    sortLocations([...new Set(activeEquipment.map(getEquipmentLocation))])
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
  const checkedByEquipment = useMemo(() => new Map(activeEquipment.map((item) => {
    const itemSchedules = schedulesByEquipment[String(item.equipment_id)] || [];
    return [
      String(item.equipment_id),
      latestScheduleIsChecked(item, itemSchedules),
    ];
  })), [activeEquipment, schedulesByEquipment]);
  const calendarYears = useMemo(() => {
    const years = new Set([currentYear]);
    activeEquipment.forEach((item) => {
      const year = Number(normalizeDate(item.last_inspection_date).slice(0, 4));
      if (Number.isInteger(year) && year >= 1900 && year <= 9999) years.add(year);
    });
    schedules.forEach((schedule) => {
      [
        schedule.schedule_year,
        normalizeDate(schedule.planned_date).slice(0, 4),
        normalizeDate(schedule.actual_date).slice(0, 4),
      ].forEach((value) => {
        const year = Number(value);
        if (Number.isInteger(year) && year >= 1900 && year <= 9999) years.add(year);
      });
    });
    return [...years].sort((left, right) => right - left);
  }, [activeEquipment, currentYear, schedules]);
  const monthlyChecksByEquipment = useMemo(() => {
    const monthsByEquipment = new Map(activeEquipment.map((item) => [
      String(item.equipment_id),
      new Set(),
    ]));
    schedules.forEach((schedule) => {
      const actualDate = normalizeDate(schedule.actual_date);
      const equipmentMonths = monthsByEquipment.get(String(schedule.equipment_id || ""));
      if (!actualDate || Number(actualDate.slice(0, 4)) !== calendarYear || !equipmentMonths) return;
      equipmentMonths.add(Number(actualDate.slice(5, 7)));
    });
    activeEquipment.forEach((item) => {
      const lastInspectionDate = normalizeDate(item.last_inspection_date);
      const equipmentMonths = monthsByEquipment.get(String(item.equipment_id));
      if (lastInspectionDate && Number(lastInspectionDate.slice(0, 4)) === calendarYear) {
        equipmentMonths.add(Number(lastInspectionDate.slice(5, 7)));
      }
    });
    return monthsByEquipment;
  }, [activeEquipment, calendarYear, schedules]);
  const calendarEquipment = useMemo(() => (
    [...activeEquipment].sort((left, right) => (
      String(left.equipment_no || left.equipment_id).localeCompare(
        String(right.equipment_no || right.equipment_id),
        "id",
        { numeric: true }
      )
    ))
  ), [activeEquipment]);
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
      const location = getEquipmentLocation(item);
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
      const isChecked = checkedByEquipment.get(String(item.equipment_id));
      const matchesInspection = inspectionFilter === "Semua" ||
        (inspectionFilter === "Sudah dicek" && isChecked) ||
        (inspectionFilter === "Belum dicek" && !isChecked);
      return matchesSearch && matchesStatus && matchesInspection;
    });
  }, [activeEquipment, conditionFilter, inspectionFilter, search, statusByEquipment, checkedByEquipment]);
  const visibleLocations = useMemo(() => (
    sortLocations([...new Set(filteredEquipment.map((item) => (
      getEquipmentLocation(item)
    )))])
  ), [filteredEquipment]);
  const currentLocation = visibleLocations.includes(selectedLocation)
    ? selectedLocation
    : visibleLocations[0] || "";
  const locationEquipment = filteredEquipment.filter((item) => (
    getEquipmentLocation(item) === currentLocation
  ));
  const inspectedCount = [...checkedByEquipment.values()].filter(Boolean).length;
  const uncheckedCount = activeEquipment.length - inspectedCount;
  const hasFilters = Boolean(search.trim()) ||
    conditionFilter !== "Semua" ||
    inspectionFilter !== "Semua";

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
      actualLocation: String(item.actual_location ?? ""),
      notes: item.notes || "",
      layoutFile: null,
      layoutFileMimeType: "",
      layoutFileName: item.layout_file_name || "",
    });
    setModalError("");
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
      layoutFile: null,
      layoutFileMimeType: "",
      layoutFileName: "",
    });
    setModalError("");
  }

  function updateModal(field, value) {
    setModal((current) => ({ ...current, [field]: value }));
  }

  function chooseLayoutFile(event) {
    const file = event.target.files?.[0] || null;
    if (!file) {
      updateModal("layoutFile", null);
      updateModal("layoutFileMimeType", "");
      setModalError("");
      return;
    }

    const extension = file.name.split(".").pop()?.toLowerCase() || "";
    const mimeType = LAYOUT_MIME_TYPES[extension];
    if (file.size > MAX_LAYOUT_FILE_BYTES) {
      updateModal("layoutFile", null);
      updateModal("layoutFileMimeType", "");
      setModalError("Ukuran file layout maksimal 8 MB.");
      event.target.value = "";
      return;
    }
    if (!mimeType || (file.type && file.type !== mimeType)) {
      updateModal("layoutFile", null);
      updateModal("layoutFileMimeType", "");
      setModalError("Format file layout harus PDF, JPG, PNG, atau WebP.");
      event.target.value = "";
      return;
    }

    setModalError("");
    updateModal("layoutFile", file);
    updateModal("layoutFileMimeType", mimeType);
  }

  async function toggleLayoutPreview(item) {
    if (layoutPreview?.equipmentId === item.equipment_id) {
      setLayoutPreview(null);
      return;
    }
    setLayoutLoadingId(item.equipment_id);
    try {
      const result = await api("apar.layout.get", {
        equipment_id: item.equipment_id,
      }, token);
      if (!result?.fileData || !result?.mimeType) {
        throw new Error("Respons file layout dari backend tidak valid.");
      }
      const url = createLayoutObjectUrl(result.fileData, result.mimeType);
      setLayoutPreview({
        equipmentId: item.equipment_id,
        fileName: result.fileName || item.layout_file_name,
        mimeType: result.mimeType,
        url,
      });
    } catch (layoutError) {
      if (notify) notify(layoutError.message);
    } finally {
      setLayoutLoadingId("");
    }
  }

  async function toggleInspectionPhoto(schedule) {
    const scheduleId = String(schedule?.schedule_id || "");
    if (!scheduleId) return;
    if (inspectionPhotoPreview?.scheduleId === scheduleId) {
      setInspectionPhotoPreview(null);
      return;
    }
    setInspectionPhotoLoadingId(scheduleId);
    try {
      const result = await api("apar.inspection.photo", { schedule_id: scheduleId }, token);
      if (
        !result?.fileData ||
        !["image/jpeg", "image/png", "image/webp"].includes(result.mimeType)
      ) {
        throw new Error("Respons foto bukti pemeriksaan dari backend tidak valid.");
      }
      setInspectionPhotoPreview({
        scheduleId: scheduleId,
        fileName: result.fileName || schedule.evidence_file_name,
        url: createLayoutObjectUrl(result.fileData, result.mimeType),
      });
    } catch (photoError) {
      if (notify) notify(photoError.message);
    } finally {
      setInspectionPhotoLoadingId("");
    }
  }

  async function saveEquipment(event) {
    event.preventDefault();
    if (!modal) return;
    if (modalError) return;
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
      if (modal.layoutFile) {
        payload.layoutFile = {
          name: modal.layoutFile.name,
          mimeType: modal.layoutFileMimeType,
          data: await readFileAsBase64(modal.layoutFile),
        };
      }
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
      setSelectedLocation(String(saved.actual_location ?? ""));
      setModal(null);
      if (notify) notify(isNew ? "APAR berhasil ditambahkan." : "Data APAR berhasil diperbarui.");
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

      <section className="apar-calendar-panel" aria-label="Kalender pemeriksaan APAR">
        <div className="apar-calendar-heading">
          <div>
            <span className="section-kicker">PEMANTAUAN BULANAN</span>
            <h2>Kalender Pemeriksaan APAR</h2>
            <p>Centang berarti hasil pemeriksaan sudah tercatat pada bulan tersebut; silang berarti belum diperiksa.</p>
          </div>
          <label className="apar-calendar-year">
            <span>Tahun</span>
            <select
              value={calendarYear}
              onChange={(event) => setCalendarYear(Number(event.target.value))}
              aria-label="Tahun kalender pemeriksaan APAR"
            >
              {calendarYears.map((year) => <option key={year} value={year}>{year}</option>)}
            </select>
          </label>
        </div>

        <div className="apar-calendar-legend" aria-label="Keterangan kalender">
          <span className="checked"><Check size={14} /> Sudah diperiksa</span>
          <span className="pending"><X size={14} /> Belum diperiksa</span>
        </div>

        <div className="apar-calendar-scroll">
          <table className="apar-calendar-table" aria-label={`Pemeriksaan APAR tahun ${calendarYear}`}>
            <colgroup>
              <col className="apar-calendar-col-number" />
              <col className="apar-calendar-col-equipment" />
              <col className="apar-calendar-col-location" />
              {APAR_MONTHS.map((month) => <col className="apar-calendar-col-month" key={month} />)}
            </colgroup>
            <thead>
              <tr>
                <th rowSpan={2} scope="col">No.</th>
                <th rowSpan={2} scope="col">Item APAR</th>
                <th rowSpan={2} scope="col">Lokasi</th>
                <th colSpan={APAR_MONTHS.length} scope="colgroup">{calendarYear}</th>
              </tr>
              <tr>
                {APAR_MONTHS.map((month) => <th key={month} scope="col">{month}</th>)}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={APAR_MONTHS.length + 3} className="apar-calendar-empty">Memuat data APAR...</td></tr>
              ) : calendarEquipment.length ? calendarEquipment.map((item, index) => {
                const checkedMonths = monthlyChecksByEquipment.get(String(item.equipment_id)) || new Set();
                return (
                  <tr key={item.equipment_id}>
                    <td className="apar-calendar-number">{index + 1}</td>
                    <th scope="row">
                      <b>{item.equipment_no || item.equipment_id}</b>
                      <small>{item.equipment_name || "APAR"}</small>
                    </th>
                    <td>{getEquipmentLocation(item)}</td>
                    {APAR_MONTHS.map((month, monthIndex) => {
                      const isChecked = checkedMonths.has(monthIndex + 1);
                      const monthLabel = `${month} ${calendarYear}`;
                      return (
                        <td
                          key={month}
                          className={`apar-calendar-status${isChecked ? " checked" : " pending"}`}
                          title={`${item.equipment_no || item.equipment_id} · ${monthLabel}: ${isChecked ? "sudah diperiksa" : "belum diperiksa"}`}
                          aria-label={`${monthLabel}: ${isChecked ? "sudah diperiksa" : "belum diperiksa"}`}
                        >
                          {isChecked ? <Check size={15} aria-hidden="true" /> : <X size={15} aria-hidden="true" />}
                        </td>
                      );
                    })}
                  </tr>
                );
              }) : (
                <tr>
                  <td colSpan={APAR_MONTHS.length + 3} className="apar-calendar-empty">
                    {error ? "Data APAR tidak tersedia." : "Belum ada APAR aktif untuk ditampilkan."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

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
          <div><small>Sudah dicek</small><strong>{loading ? "—" : inspectedCount}</strong><span>jadwal pemeriksaan terbaru sudah direalisasikan</span></div>
        </article>
        <article className="apar-summary-card">
          <span className="apar-summary-icon damaged"><CalendarDays size={17} /></span>
          <div><small>Belum dicek</small><strong>{loading ? "—" : uncheckedCount}</strong><span>belum ada hasil pada jadwal terbaru</span></div>
        </article>
      </section>

      <section className="safety-compliance-panel" aria-label="Progres pemeriksaan APAR">
        <div className="safety-compliance-copy">
          <span className="section-kicker">KETERLAKSANAAN</span>
          <h2>Pemeriksaan APAR</h2>
          <p>Status dihitung dari jadwal pemeriksaan terbaru setiap unit.</p>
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

          <div className="apar-check-filters" role="group" aria-label="Filter status pemeriksaan">
            {[
              { value: "Semua", label: "Semua status", count: activeEquipment.length },
              { value: "Sudah dicek", label: "Sudah dicek", count: inspectedCount },
              { value: "Belum dicek", label: "Belum dicek", count: uncheckedCount },
            ].map(({ value, label, count }) => (
              <button
                type="button"
                key={value}
                className={`apar-check-filter${value === "Sudah dicek" ? " checked" : value === "Belum dicek" ? " pending" : ""}${inspectionFilter === value ? " active" : ""}`}
                onClick={() => setInspectionFilter(value)}
                aria-pressed={inspectionFilter === value}
                disabled={loading}
              >
                <span>{label}</span>
                <b>{loading ? "—" : count}</b>
              </button>
            ))}
          </div>

          <div className="apar-location-list">
            {loading ? (
              <div className="apar-empty-location">Memuat daftar APAR...</div>
            ) : visibleLocations.length ? visibleLocations.map((location) => {
              const items = activeEquipment.filter((item) => (
                getEquipmentLocation(item) === location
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
                    </div>
                  </div>
                  <div className="apar-unit-list">
                    {locationEquipment.map((item, unitIndex) => {
                      const itemSchedules = schedulesByEquipment[String(item.equipment_id)] || [];
                      const currentSchedule = latestSchedule(itemSchedules);
                      const currentInspection = latestInspection(itemSchedules);
                      const hasInspectionPhotoPreview = Boolean(
                        currentInspection?.schedule_id != null &&
                        inspectionPhotoPreview?.scheduleId &&
                        inspectionPhotoPreview.scheduleId === String(currentInspection.schedule_id)
                      );
                      const hasLayoutPreview = Boolean(
                        item.equipment_id != null &&
                        String(item.equipment_id) !== "" &&
                        layoutPreview &&
                        String(layoutPreview.equipmentId) === String(item.equipment_id)
                      );
                      const conditionStatus = statusByEquipment.get(String(item.equipment_id));
                      const conditionClass = getConditionClass(conditionStatus);
                      const isChecked = Boolean(checkedByEquipment.get(String(item.equipment_id)));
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
                          <div className={`apar-inspection-state${isChecked ? " checked" : " pending"}`}>
                            <ClipboardCheck size={14} />
                            <b>{isChecked ? "Sudah dicek" : "Belum dicek"}</b>
                            {isChecked
                              ? <span>Aktual: {formatDate(currentSchedule?.actual_date || item.last_inspection_date)}</span>
                              : <span>{currentSchedule?.planned_date
                                ? `Rencana: ${formatDate(currentSchedule.planned_date)}`
                                : "Belum ada hasil pemeriksaan"}</span>}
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
                          {currentInspection?.evidence_file_name && (
                            <div className="apar-layout-attachment">
                              <div>
                                <small>Bukti foto pemeriksaan</small>
                                <b>{currentInspection.evidence_file_name}</b>
                              </div>
                              <button
                                type="button"
                                className="text-action"
                                onClick={() => toggleInspectionPhoto(currentInspection)}
                                disabled={inspectionPhotoLoadingId === currentInspection.schedule_id}
                              >
                                <Image size={13} />
                                {inspectionPhotoLoadingId === currentInspection.schedule_id
                                  ? "Memuat foto..."
                                  : hasInspectionPhotoPreview
                                    ? "Tutup foto"
                                    : "Lihat foto"}
                              </button>
                            </div>
                          )}
                          {hasInspectionPhotoPreview && (
                            <div className="apar-layout-preview">
                              <img
                                src={inspectionPhotoPreview.url}
                                alt={`Bukti pemeriksaan ${item.equipment_no}`}
                              />
                            </div>
                          )}
                          {item.layout_file_name && (
                            <div className="apar-layout-attachment">
                              <div>
                                <small>File layout APAR</small>
                                <b>{item.layout_file_name}</b>
                              </div>
                              <button
                                type="button"
                                className="text-action"
                                onClick={() => toggleLayoutPreview(item)}
                                disabled={layoutLoadingId === item.equipment_id}
                              >
                                <ExternalLink size={13} />
                                {layoutLoadingId === item.equipment_id
                                  ? "Memuat layout..."
                                  : hasLayoutPreview
                                    ? "Tutup layout"
                                    : "Lihat layout"}
                              </button>
                            </div>
                          )}
                          {hasLayoutPreview && (
                            <div className="apar-layout-preview">
                              {layoutPreview.mimeType.startsWith("image/") ? (
                                <img src={layoutPreview.url} alt={`Layout ${item.equipment_no}`} />
                              ) : (
                                <iframe
                                  src={layoutPreview.url}
                                  title={`Layout ${item.equipment_no}`}
                                />
                              )}
                            </div>
                          )}
                          <div className="apar-unit-actions">
                            <button type="button" className="text-action" onClick={() => openEquipmentEditor(item)}>
                              <Pencil size={13} /> Edit data APAR
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  <div className="apar-detail-footnote">
                    <AlertTriangle size={15} />
                    <span>“Sudah dicek” berarti jadwal terbaru memiliki tanggal aktual. “Belum dicek” berarti jadwal terbaru belum direalisasikan. Status kondisi APAR tetap ditampilkan terpisah.</span>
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
            onSubmit={saveEquipment}
            role="dialog"
            aria-modal="true"
            aria-labelledby="apar-modal-title"
          >
            <div className="table-toolbar">
              <div>
                <h3 id="apar-modal-title">
                  {modal.type === "new-equipment" ? "Tambah APAR" : "Edit Data APAR"}
                </h3>
                <p className="muted">{modal.equipmentNo}{modal.equipmentName ? ` · ${modal.equipmentName}` : ""}</p>
              </div>
              <button type="button" className="icon-btn" aria-label="Tutup form" onClick={() => setModal(null)} disabled={saving}>
                <X size={18} />
              </button>
            </div>

            <>
                <label>
                  Nomor APAR *
                  <input
                    value={modal.equipmentNo}
                    onChange={(event) => updateModal("equipmentNo", event.target.value)}
                    maxLength={100}
                    required
                  />
                </label>
                <label>
                  Jenis APAR *
                  <input
                    value={modal.equipmentName}
                    onChange={(event) => updateModal("equipmentName", event.target.value)}
                    maxLength={200}
                    required
                  />
                </label>
                <label>
                  Penanggung jawab{modal.type === "new-equipment" ? " *" : ""}
                  <input
                    value={modal.responsiblePerson}
                    onChange={(event) => updateModal("responsiblePerson", event.target.value)}
                    maxLength={200}
                    required={modal.type === "new-equipment"}
                  />
                </label>
                <div className="apar-form-grid">
                  <label>
                    Merk{modal.type === "new-equipment" ? " *" : ""}
                    <input
                      value={modal.brand}
                      onChange={(event) => updateModal("brand", event.target.value)}
                      maxLength={150}
                      required={modal.type === "new-equipment"}
                    />
                  </label>
                  <label>
                    Volume{modal.type === "new-equipment" ? " *" : ""}
                    <input
                      value={modal.capacity}
                      onChange={(event) => updateModal("capacity", event.target.value)}
                      maxLength={100}
                      required={modal.type === "new-equipment"}
                    />
                  </label>
                  <label>
                    Tanggal refill{modal.type === "new-equipment" ? " *" : ""}
                    <input
                      type="date"
                      value={modal.refillDate}
                      onChange={(event) => updateModal("refillDate", event.target.value)}
                      required={modal.type === "new-equipment"}
                    />
                  </label>
                  <label>
                    Tanggal kedaluwarsa{modal.type === "new-equipment" ? " *" : ""}
                    <input
                      type="date"
                      value={modal.expirationDate}
                      onChange={(event) => updateModal("expirationDate", event.target.value)}
                      required={modal.type === "new-equipment"}
                    />
                  </label>
                </div>
                <label>
                  Lokasi aktual *
                  <input
                    value={modal.actualLocation}
                    onChange={(event) => updateModal("actualLocation", event.target.value)}
                    maxLength={200}
                    required
                  />
                </label>
                <label>
                  Catatan alat{modal.type === "new-equipment" ? " *" : ""}
                  <textarea
                    rows={3}
                    value={modal.notes}
                    onChange={(event) => updateModal("notes", event.target.value)}
                    maxLength={2000}
                    required={modal.type === "new-equipment"}
                  />
                </label>
                <label className="apar-layout-file-field">
                  File layout / denah APAR{modal.type === "new-equipment" ? " *" : ""}
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                    onChange={chooseLayoutFile}
                    disabled={saving}
                    required={modal.type === "new-equipment"}
                  />
                  <small>
                    {modal.layoutFile?.name ||
                      (modal.layoutFileName
                        ? `File tersimpan: ${modal.layoutFileName}`
                        : "PDF, JPG, PNG, atau WebP · maksimal 8 MB")}
                  </small>
                </label>
                {modalError && <div className="apar-api-error" role="alert">{modalError}</div>}
            </>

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

export default function APAR(props) {
  return (
    <APARErrorBoundary>
      <APARPage {...props} />
    </APARErrorBoundary>
  );
}
