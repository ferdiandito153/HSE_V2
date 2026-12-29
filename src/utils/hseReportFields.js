export const HSE_REPORT_TYPES = [
  { key: "occupationalAccident", label: "Kecelakaan kerja", translation: "Occupational accident" },
  { key: "incident", label: "Insiden", translation: "Incident" },
  { key: "lalu lintas", label: "Lalu lintas", translation: "Traffic" },
  { key: "nearMiss", label: "Near miss", translation: "Near miss" },
];

export const HSE_REPORT_FIELDS = [
  { key: "location", label: "Lokasi Kejadian", translation: "Location of occurrence", type: "select", optionsKey: "locations", required: true },
  { key: "occurrenceDate", label: "Tanggal Kejadian", translation: "Date of occurrence", type: "date", required: true },
  { key: "shift", label: "Waktu Kejadian / Shift", translation: "Time of case / Shift" },
  { key: "victim", label: "Nama Korban / Obyek", translation: "Name of victim / Object" },
  { key: "employeeNumber", label: "Nomor Absen", translation: "Roll number" },
  { key: "department", label: "Dept. / Bagian", translation: "Dept. / Section", type: "select", optionsKey: "departments", required: true },
  { key: "employmentStatus", label: "Status Karyawan", translation: "Employee Status" },
  { key: "workInProgress", label: "Pekerjaan yang Sedang Dilakukan", translation: "Work in progress", italic: true },
  { key: "workEquipment", label: "Peralatan Kerja", translation: "Work equipment" },
  { key: "machine", label: "Mesin", translation: "Machine" },
  { key: "material", label: "Material", translation: "Material" },
  { key: "heavyEquipment", label: "Alat Berat", translation: "Heavy equipment" },
  { key: "witness", label: "Saksi", translation: "The witness" },
  { key: "reportedBy", label: "Nama Pelapor", translation: "Reported by", required: true },
];

export const HSE_REPORT_LOSS_FIELDS = [
  { key: "humanLoss", label: "Kerugian Manusia", translation: "Human loss" },
  { key: "equipmentLoss", label: "Kerugian Peralatan", translation: "Equipment loss" },
  { key: "materialLoss", label: "Kerugian Material", translation: "Material loss" },
  { key: "environmentalLoss", label: "Kerugian Lingkungan", translation: "Environmental loss" },
];

export const HSE_REPORT_SIGNATURES = [
  { label: "Pelapor", translation: "Reporter" },
  { label: "Saksi", translation: "The Witness" },
  { label: "Section Head", translation: "Section Head" },
  { label: "Dept. Head", translation: "Dept. Head" },
  { label: "HSE", translation: "HSE", defaultName: "Astyo Eso" },
  { label: "Dept. Head of HRGA&HSE", translation: "Dept. Head of HRGA&HSE", defaultName: "Zia Ulhaq" },
];
