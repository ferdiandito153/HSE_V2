var HSEReportsAPI = {
  list: function () {
    hseReportEnsureSchemas_();
    var detailsByEvent = {};

    DB.all("HSE_REPORT_DETAILS").forEach(function (detail) {
      var eventId = String(detail.event_id || "");
      if (detailsByEvent[eventId]) {
        throw err_("DUPLICATE", "More than one detail record exists for event " + eventId);
      }
      detailsByEvent[eventId] = detail;
    });

    return DB.all("SAFETY_EVENTS").map(function (event) {
      var detail = detailsByEvent[String(event.event_id)] || null;
      return {
        event_id: String(event.event_id || ""),
        event_no: String(event.event_no || ""),
        event_type: String(event.event_type || ""),
        event_date: hseReportDateOnly_(event.event_date),
        status: String(event.status || ""),
        reported_by: String(event.reported_by || ""),
        created_at: event.created_at || "",
        updated_at: event.updated_at || "",
        report: hseReportDecode_(event, detail)
      };
    }).sort(function (left, right) {
      return right.event_date.localeCompare(left.event_date) ||
        String(right.created_at).localeCompare(String(left.created_at));
    });
  },

  save: function (payload, user) {
    hseReportEnsureSchemas_();
    payload = payload || {};

    var report = hseReportNormalize_(payload.report);
    var eventId = String(payload.event_id || "").trim();
    var events = eventId
      ? DB.find("SAFETY_EVENTS", "event_id", eventId)
      : [];
    if (eventId && events.length !== 1) {
      throw err_("NOT_FOUND", "Report was not found or is not unique");
    }

    var event = events[0] || null;
    if (event && String(event.reported_by) !== String(user.user_id) && user.role !== "ADMIN") {
      throw err_("FORBIDDEN", "Only the report owner or an admin can edit this report");
    }

    var detailMatches = event
      ? DB.find("HSE_REPORT_DETAILS", "event_id", eventId)
      : [];
    if (detailMatches.length > 1) {
      throw err_("DUPLICATE", "More than one detail record exists for this report");
    }

    var now = new Date().toISOString();
    var reportId = event ? event.event_id : "EVT-" + Utilities.getUuid();
    var reportNo = event ? event.event_no : hseReportNewNumber_();
    var eventRecord = {
      event_id: reportId,
      event_no: reportNo,
      event_type: report.reportTypes.join(","),
      event_date: report.occurrenceDate,
      event_time: report.shift,
      title: report.victim || "Incident and occupational accident report",
      description: report.chronology,
      location_id: event ? event.location_id : "",
      category_id: event ? event.category_id : "",
      department_id: event ? event.department_id : "",
      severity: event ? event.severity : "",
      potential_severity: event ? event.potential_severity : "",
      status: event ? event.status || "REPORTED" : "REPORTED",
      reported_by: event ? event.reported_by : user.user_id,
      created_at: event ? event.created_at : now,
      updated_at: now
    };
    var detailRecord = hseReportEncode_(reportId, report, event ? detailMatches[0] : null, now);

    if (event) {
      DB.update("SAFETY_EVENTS", "event_id", reportId, eventRecord);
    } else {
      DB.add("SAFETY_EVENTS", eventRecord);
    }

    if (detailMatches.length) {
      DB.update("HSE_REPORT_DETAILS", "event_id", reportId, detailRecord);
    } else {
      DB.add("HSE_REPORT_DETAILS", detailRecord);
    }

    Audit.write(user.user_id, "HSE_REPORT", event ? "UPDATE" : "CREATE", reportId, {
      event_no: reportNo,
      event_date: report.occurrenceDate
    });

    return {
      event_id: reportId,
      event_no: reportNo,
      event_type: eventRecord.event_type,
      event_date: report.occurrenceDate,
      status: eventRecord.status,
      reported_by: String(eventRecord.reported_by),
      created_at: eventRecord.created_at,
      updated_at: now,
      report: report
    };
  }
};

function hseReportEnsureSchemas_() {
  if (typeof HSE === "undefined" || !HSE.SCHEMA) {
    throw err_("SCHEMA", "HSE.SCHEMA is not configured");
  }

  var schemas = {
    SAFETY_EVENTS: [
      "event_id",
      "event_no",
      "event_type",
      "event_date",
      "event_time",
      "title",
      "description",
      "location_id",
      "category_id",
      "department_id",
      "severity",
      "potential_severity",
      "status",
      "reported_by",
      "created_at",
      "updated_at"
    ],
    HSE_REPORT_DETAILS: [
      "event_id",
      "report_types",
      "location",
      "occurrence_date",
      "shift",
      "victim",
      "employee_number",
      "department",
      "employment_status",
      "work_in_progress",
      "work_equipment",
      "machine",
      "material",
      "heavy_equipment",
      "witness",
      "chronology",
      "human_loss",
      "equipment_loss",
      "material_loss",
      "environmental_loss",
      "signature0",
      "signature1",
      "signature2",
      "signature3",
      "signature4",
      "signature5",
      "created_at",
      "updated_at",
      "reported_by_name"
    ]
  };

  Object.keys(schemas).forEach(function (table) {
    var existing = HSE.SCHEMA[table];
    var legacy = table === "HSE_REPORT_DETAILS" ? schemas[table].slice(0, -1) : null;
    if (
      existing &&
      existing.join("|") !== schemas[table].join("|") &&
      (!legacy || existing.join("|") !== legacy.join("|"))
    ) {
      throw err_("SCHEMA", "Header definition mismatch: " + table);
    }
    HSE.SCHEMA[table] = schemas[table];
  });
}

function hseReportNormalize_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw err_("VALIDATION", "report must be an object");
  }

  var allowedTypes = ["occupationalAccident", "incident", "lalu lintas", "nearMiss", "unsafeCondition", "unsafeAction"];
  var reportTypes = input.reportTypes === undefined ? [] : input.reportTypes;
  if (!Array.isArray(reportTypes) || reportTypes.some(function (type) {
    return allowedTypes.indexOf(type) < 0;
  })) {
    throw err_("VALIDATION", "reportTypes contains an unsupported type");
  }

  var textFields = [
    "location",
    "shift",
    "victim",
    "employeeNumber",
    "department",
    "employmentStatus",
    "workInProgress",
    "workEquipment",
    "machine",
    "material",
    "heavyEquipment",
    "witness",
    "reportedBy",
    "chronology",
    "humanLoss",
    "equipmentLoss",
    "materialLoss",
    "environmentalLoss",
    "signature0",
    "signature1",
    "signature2",
    "signature3",
    "signature4",
    "signature5"
  ];
  var normalized = { reportTypes: reportTypes.filter(function (type, index) {
    return reportTypes.indexOf(type) === index;
  }) };

  textFields.forEach(function (field) {
    var value = input[field];
    if (value !== undefined && value !== null && typeof value !== "string") {
      throw err_("VALIDATION", field + " must be text");
    }
    normalized[field] = String(value || "").trim();
  });

  var occurrenceDate = String(input.occurrenceDate || "").trim();
  if (occurrenceDate) {
    var match = occurrenceDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) {
      throw err_("VALIDATION", "occurrenceDate must use YYYY-MM-DD format");
    }
    var parsed = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
    if (
      parsed.getUTCFullYear() !== Number(match[1]) ||
      parsed.getUTCMonth() !== Number(match[2]) - 1 ||
      parsed.getUTCDate() !== Number(match[3])
    ) {
      throw err_("VALIDATION", "occurrenceDate is not a valid date");
    }
  }
  normalized.occurrenceDate = occurrenceDate;

  if (JSON.stringify(normalized).length > 45000) {
    throw err_("VALIDATION", "Report data is too large to save");
  }

  return normalized;
}

function hseReportEncode_(eventId, report, existing, now) {
  return {
    event_id: eventId,
    report_types: JSON.stringify(report.reportTypes),
    location: report.location,
    occurrence_date: report.occurrenceDate,
    shift: report.shift,
    victim: report.victim,
    employee_number: report.employeeNumber,
    department: report.department,
    employment_status: report.employmentStatus,
    work_in_progress: report.workInProgress,
    work_equipment: report.workEquipment,
    machine: report.machine,
    material: report.material,
    heavy_equipment: report.heavyEquipment,
    witness: report.witness,
    reported_by_name: report.reportedBy,
    chronology: report.chronology,
    human_loss: report.humanLoss,
    equipment_loss: report.equipmentLoss,
    material_loss: report.materialLoss,
    environmental_loss: report.environmentalLoss,
    signature0: report.signature0,
    signature1: report.signature1,
    signature2: report.signature2,
    signature3: report.signature3,
    signature4: report.signature4,
    signature5: report.signature5,
    created_at: existing ? existing.created_at : now,
    updated_at: now
  };
}

function hseReportDecode_(event, detail) {
  if (!detail) {
    return {
      reportTypes: String(event.event_type || "").split(",").filter(Boolean),
      location: "",
      occurrenceDate: hseReportDateOnly_(event.event_date),
      shift: String(event.event_time || ""),
      victim: String(event.title || ""),
      employeeNumber: "",
      department: "",
      employmentStatus: "",
      workInProgress: "",
      workEquipment: "",
      machine: "",
      material: "",
      heavyEquipment: "",
      witness: "",
      reportedBy: "",
      chronology: String(event.description || ""),
      humanLoss: "",
      equipmentLoss: "",
      materialLoss: "",
      environmentalLoss: "",
      signature0: "",
      signature1: "",
      signature2: "",
      signature3: "",
      signature4: "",
      signature5: ""
    };
  }

  var reportTypes;
  try {
    reportTypes = JSON.parse(String(detail.report_types || "[]"));
  } catch (error) {
    throw err_("DATA", "Invalid report types for event " + event.event_id);
  }
  if (!Array.isArray(reportTypes)) {
    throw err_("DATA", "Invalid report types for event " + event.event_id);
  }

  return {
    reportTypes: reportTypes,
    location: String(detail.location || ""),
    occurrenceDate: hseReportDateOnly_(detail.occurrence_date),
    shift: String(detail.shift || ""),
    victim: String(detail.victim || ""),
    employeeNumber: String(detail.employee_number || ""),
    department: String(detail.department || ""),
    employmentStatus: String(detail.employment_status || ""),
    workInProgress: String(detail.work_in_progress || ""),
    workEquipment: String(detail.work_equipment || ""),
    machine: String(detail.machine || ""),
    material: String(detail.material || ""),
    heavyEquipment: String(detail.heavy_equipment || ""),
    witness: String(detail.witness || ""),
    reportedBy: String(detail.reported_by_name || ""),
    chronology: String(detail.chronology || ""),
    humanLoss: String(detail.human_loss || ""),
    equipmentLoss: String(detail.equipment_loss || ""),
    materialLoss: String(detail.material_loss || ""),
    environmentalLoss: String(detail.environmental_loss || ""),
    signature0: String(detail.signature0 || ""),
    signature1: String(detail.signature1 || ""),
    signature2: String(detail.signature2 || ""),
    signature3: String(detail.signature3 || ""),
    signature4: String(detail.signature4 || ""),
    signature5: String(detail.signature5 || "")
  };
}

function hseReportNewNumber_() {
  for (var attempt = 0; attempt < 5; attempt += 1) {
    var reportNo = "HSE-" + Utilities.getUuid().replace(/-/g, "").slice(0, 10).toUpperCase();
    if (!DB.find("SAFETY_EVENTS", "event_no", reportNo).length) {
      return reportNo;
    }
  }
  throw err_("ID", "Unable to generate a unique HSE report number");
}

function hseReportDateOnly_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, ss_().getSpreadsheetTimeZone(), "yyyy-MM-dd");
  }
  var match = String(value || "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function setupHSEReportSheets() {
  hseReportEnsureSchemas_();
  var spreadsheet = ss_();
  var tables = ["SAFETY_EVENTS", "HSE_REPORT_DETAILS"];

  tables.forEach(function (table) {
    var sheet = spreadsheet.getSheetByName(table) || spreadsheet.insertSheet(table);
    var headers = HSE.SCHEMA[table];

    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      var existingColumnCount = sheet.getLastColumn();
      var existing = sheet
        .getRange(1, 1, 1, existingColumnCount)
        .getValues()[0]
        .map(String);
      var legacy = table === "HSE_REPORT_DETAILS" ? headers.slice(0, -1) : null;
      if (existing.join("|") === headers.join("|")) {
        // Sheet already uses the latest schema.
      } else if (legacy && existing.join("|") === legacy.join("|")) {
        sheet
          .getRange(1, existingColumnCount + 1, 1, 1)
          .setValue(headers[headers.length - 1]);
      } else {
        throw err_("SCHEMA", "Header mismatch: " + table);
      }
    }
    sheet.setFrozenRows(1);
  });

  return { success: true, sheets: tables };
}
