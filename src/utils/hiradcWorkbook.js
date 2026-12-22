import readExcelFile from "read-excel-file/browser";

const maximumActivities = 500;
const maximumReferences = 200;

function cellText(value) {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).replace(/\r\n?/g, "\n").trim();
}

function normalizeHeader(value) {
  return cellText(value).toLowerCase().replace(/\s+/g, " ").trim();
}

function requireColumn(headers, predicate, label) {
  const index = headers.findIndex((value, position) => predicate(normalizeHeader(value), position));
  if (index < 0) throw new Error(`Kolom "${label}" tidak ditemukan pada template HIRADC.`);
  return index;
}

function normalizeDepartmentName(value) {
  const normalized = String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (normalized === "warehouse" || normalized === "warehouserawmaterial") {
    return "warehouserawmaterial";
  }
  return normalized;
}

function findDepartmentName(rows) {
  const departmentRow = rows.find((row) => normalizeHeader(row[0]) === "department");
  return cellText(departmentRow?.[2]).replace(/^:\s*/, "");
}

function findDocumentHeader(rows) {
  const updatedDateRow = rows.find((row) => normalizeHeader(row[34]) === "updated date");
  return {
    company: cellText(rows[0]?.[2]),
    formNo: cellText(rows[0]?.[36]),
    revision: cellText(rows[1]?.[36]),
    documentDate: cellText(rows[2]?.[36]),
    page: cellText(rows[3]?.[36]),
    updatedDate: cellText(updatedDateRow?.[36]),
  };
}

function parseNumeric(value, label, rowNumber) {
  if (value === null || value === undefined || value === "") return "";
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Nilai ${label} pada baris ${rowNumber} harus berupa angka.`);
  }
  return parsed;
}

function mapHIRADCActivities(sheetData) {
  const headerRowIndex = sheetData.findIndex((row) => (
    row.some((value) => normalizeHeader(value) === "no") &&
    row.some((value) => normalizeHeader(value).includes("area kerja")) &&
    row.some((value) => normalizeHeader(value).includes("aktivitas"))
  ));
  if (headerRowIndex < 0) {
    throw new Error("Sheet HIRADC tidak memiliki header No, Area Kerja, dan Aktivitas.");
  }

  const headers = sheetData[headerRowIndex];
  const columns = {
    no: requireColumn(headers, (value) => value === "no", "No"),
    area: requireColumn(headers, (value) => value.includes("area kerja"), "Area Kerja"),
    activity: requireColumn(headers, (value) => value.includes("aktivitas"), "Aktivitas"),
    hseAspect: requireColumn(headers, (value) => value === "k3/l" || value === "k3l", "K3/L"),
    condition: requireColumn(headers, (value) => value.includes("kondisi"), "Kondisi"),
    hazards: requireColumn(headers, (value) => value.includes("bahaya k3"), "Potensi Bahaya"),
    regulations: requireColumn(headers, (value) => value.includes("peraturan perundangan"), "Peraturan"),
    impacts: requireColumn(headers, (value) => value.includes("dampak") && value.includes("risiko"), "Dampak / Risiko"),
    initialProbability: requireColumn(headers, (value) => value.includes("kemungkinan"), "Kemungkinan (P)"),
    initialSeverity: requireColumn(headers, (value) => value.includes("keparahan"), "Keparahan (S)"),
    initialRiskScore: requireColumn(headers, (value) => value.includes("tingkat risiko awal"), "Tingkat Risiko Awal"),
    initialRiskCategory: requireColumn(headers, (value) => value.includes("kategori risiko"), "Kategori Risiko Awal"),
    existingControls: requireColumn(headers, (value) => value.includes("eliminasi") && value.includes("apd"), "Pengendalian Saat Ini"),
    residualGroup: requireColumn(headers, (value) => (
      value.includes("rest of the risk") || value.includes("risiko sisa")
    ), "Risiko Sisa"),
    additionalControls: requireColumn(headers, (value) => (
      value.includes("additional risk control") || value.includes("pengendalian tambahan")
    ), "Pengendalian Tambahan"),
  };
  const secondHeaderRow = sheetData[headerRowIndex + 1] || [];
  const columnHeaders = {
    no: cellText(headers[columns.no]),
    area: cellText(headers[columns.area]),
    activity: cellText(headers[columns.activity]),
    hseAspect: cellText(headers[columns.hseAspect]),
    condition: cellText(headers[columns.condition]),
    hazards: cellText(headers[columns.hazards]),
    regulations: cellText(headers[columns.regulations]),
    impacts: cellText(headers[columns.impacts]),
    initialProbability: cellText(headers[columns.initialProbability]),
    initialSeverity: cellText(headers[columns.initialSeverity]),
    initialRiskScore: cellText(headers[columns.initialRiskScore]),
    initialRiskCategory: cellText(headers[columns.initialRiskCategory]),
    existingControls: cellText(headers[columns.existingControls]),
    residualGroup: cellText(headers[columns.residualGroup]),
    residualProbability: cellText(secondHeaderRow[columns.residualGroup]),
    residualSeverity: cellText(secondHeaderRow[columns.residualGroup + 1]),
    residualRiskScore: cellText(secondHeaderRow[columns.residualGroup + 2]),
    residualRiskCategory: cellText(secondHeaderRow[columns.residualGroup + 3]),
    additionalControls: cellText(headers[columns.additionalControls]),
  };

  const records = [];
  let currentArea = "";
  sheetData.slice(headerRowIndex + 1).forEach((row, index) => {
    const rawNumber = row[columns.no];
    const rowNumber = headerRowIndex + index + 2;
    const no = Number(rawNumber);
    const activity = cellText(row[columns.activity]);
    if (!Number.isInteger(no) || no < 1 || !activity) return;

    currentArea = cellText(row[columns.area]) || currentArea;
    const residual = columns.residualGroup;
    records.push({
      no,
      area: currentArea,
      activity,
      hseAspect: cellText(row[columns.hseAspect]),
      condition: cellText(row[columns.condition]),
      hazards: cellText(row[columns.hazards]),
      regulations: cellText(row[columns.regulations]),
      impacts: cellText(row[columns.impacts]),
      initialProbability: parseNumeric(row[columns.initialProbability], "P awal", rowNumber),
      initialSeverity: parseNumeric(row[columns.initialSeverity], "S awal", rowNumber),
      initialRiskScore: parseNumeric(row[columns.initialRiskScore], "skor risiko awal", rowNumber),
      initialRiskCategory: cellText(row[columns.initialRiskCategory]),
      existingControls: cellText(row[columns.existingControls]),
      residualProbability: parseNumeric(row[residual], "P sisa", rowNumber),
      residualSeverity: parseNumeric(row[residual + 1], "S sisa", rowNumber),
      residualRiskScore: parseNumeric(row[residual + 2], "skor risiko sisa", rowNumber),
      residualRiskCategory: cellText(row[residual + 3]),
      additionalControls: cellText(row[columns.additionalControls]),
    });
  });

  if (records.length === 0) {
    throw new Error("Tidak ada baris aktivitas HIRADC yang dapat diimpor.");
  }
  if (records.length > maximumActivities) {
    throw new Error(`Jumlah aktivitas melebihi batas ${maximumActivities} baris.`);
  }
  return { records, headers: columnHeaders };
}

function mapHIRADCReferences(sheetData) {
  const headerRowIndex = sheetData.findIndex((row) => (
    row.some((value) => normalizeHeader(value).includes("tanggal kejadian")) &&
    row.some((value) => normalizeHeader(value).includes("ringkasan kejadian"))
  ));
  if (headerRowIndex < 0) {
    throw new Error("Sheet Referensi Kasus tidak memiliki header tanggal dan ringkasan kejadian.");
  }

  const headers = sheetData[headerRowIndex];
  const columns = {
    no: requireColumn(headers, (value) => value === "no" || value === "no.", "No referensi"),
    date: requireColumn(headers, (value) => value.includes("tanggal kejadian"), "Tanggal Kejadian"),
    location: requireColumn(headers, (value) => value === "lokasi", "Lokasi"),
    category: requireColumn(headers, (value) => value === "kategori", "Kategori"),
    summary: requireColumn(headers, (value) => value.includes("ringkasan kejadian"), "Ringkasan Kejadian"),
    rootCause: requireColumn(headers, (value) => value.includes("penyebab utama"), "Penyebab Utama"),
    hiradcActivity: requireColumn(headers, (value) => value.includes("aktivitas hiradc"), "Aktivitas HIRADC"),
    relevance: requireColumn(headers, (value) => value === "relevansi", "Relevansi"),
  };
  const columnHeaders = Object.keys(columns).reduce((result, key) => {
    result[key] = cellText(headers[columns[key]]);
    return result;
  }, {});

  const references = sheetData.slice(headerRowIndex + 1)
    .map((row) => {
      const no = Number(row[columns.no]);
      if (!Number.isInteger(no) || no < 1) return null;
      return {
        no,
        date: cellText(row[columns.date]),
        location: cellText(row[columns.location]),
        category: cellText(row[columns.category]),
        summary: cellText(row[columns.summary]),
        rootCause: cellText(row[columns.rootCause]),
        hiradcActivity: cellText(row[columns.hiradcActivity]),
        relevance: cellText(row[columns.relevance]),
      };
    })
    .filter(Boolean);

  if (references.length > maximumReferences) {
    throw new Error(`Jumlah referensi kasus melebihi batas ${maximumReferences} baris.`);
  }
  return {
    records: references,
    headers: columnHeaders,
    title: cellText(sheetData[0]?.[0]),
    subtitle: cellText(sheetData[1]?.[0]),
  };
}

export async function parseHIRADCWorkbook(file, expectedDepartment) {
  const sheets = await readExcelFile(file);
  const activitySheet = sheets.find(({ data }) => data.some((row) => (
    row.some((value) => normalizeHeader(value) === "no") &&
    row.some((value) => normalizeHeader(value).includes("area kerja")) &&
    row.some((value) => normalizeHeader(value).includes("aktivitas"))
  )));
  if (!activitySheet) {
    throw new Error("Sheet aktivitas HIRADC tidak ditemukan. Gunakan template Warehouse HIRADC.");
  }

  const sourceDepartment = findDepartmentName(activitySheet.data);
  if (
    sourceDepartment &&
    normalizeDepartmentName(sourceDepartment) !== normalizeDepartmentName(expectedDepartment)
  ) {
    throw new Error(
      `Departemen di workbook (${sourceDepartment}) berbeda dari pilihan (${expectedDepartment}).`
    );
  }

  const referenceSheet = sheets.find(({ data }) => data.some((row) => (
    row.some((value) => normalizeHeader(value).includes("tanggal kejadian")) &&
    row.some((value) => normalizeHeader(value).includes("ringkasan kejadian"))
  ))) || sheets.find(({ sheet }) => {
    const name = normalizeHeader(sheet);
    return name.includes("referensi kasus") || name.includes("case reference");
  });

  const activityData = mapHIRADCActivities(activitySheet.data);
  const referenceData = referenceSheet
    ? mapHIRADCReferences(referenceSheet.data)
    : { records: [], headers: {}, title: "", subtitle: "" };
  return {
    department: expectedDepartment,
    documentHeader: findDocumentHeader(activitySheet.data),
    records: activityData.records,
    headers: activityData.headers,
    references: referenceData.records,
    referenceHeaders: referenceData.headers,
    referenceTitle: referenceData.title,
    referenceSubtitle: referenceData.subtitle,
  };
}
