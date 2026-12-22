var HSE = typeof HSE === "undefined" ? { SCHEMA: {} } : HSE;
HSE.SCHEMA = HSE.SCHEMA || {};

var HIRADC_UPLOAD_TABLES = {
  documents: "HIRADC_UPLOAD_DOCUMENTS",
  activities: "HIRADC_UPLOAD_ACTIVITIES",
  references: "HIRADC_UPLOAD_REFERENCES"
};
var HIRADC_SOURCE_FOLDER_PROPERTY = "HIRADC_SOURCE_FOLDER_ID";

var HIRADCUploadAPI = {
  listDocuments: function () {
    hiradcUploadEnsureSchemas_();
    var latestByDepartment = {};

    DB.all(HIRADC_UPLOAD_TABLES.documents).forEach(function (document) {
      if (!hiradcUploadIsCurrent_(document.is_current)) return;
      var key = hiradcUploadDepartmentKey_(document.department);
      var current = latestByDepartment[key];
      if (!current || Number(document.version) > Number(current.version)) {
        latestByDepartment[key] = document;
      }
    });

    return Object.keys(latestByDepartment).map(function (key) {
      var document = latestByDepartment[key];
      return hiradcUploadDecodeDocument_(document);
    }).sort(function (left, right) {
      return left.department.localeCompare(right.department);
    });
  },

  get: function (payload) {
    hiradcUploadEnsureSchemas_();
    payload = payload || {};
    var department = String(payload.department || "").trim();
    if (!department) throw err_("VALIDATION", "department is required");

    var departmentKey = hiradcUploadDepartmentKey_(department);
    var documents = DB.all(HIRADC_UPLOAD_TABLES.documents)
      .filter(function (document) {
        return hiradcUploadIsCurrent_(document.is_current) &&
          hiradcUploadDepartmentKey_(document.department) === departmentKey;
      })
      .sort(function (left, right) {
        return Number(right.version) - Number(left.version);
      });

    if (!documents.length) {
      return { document: null, records: [], references: [] };
    }

    var document = documents[0];
    var documentId = String(document.document_id);
    var records = DB.all(HIRADC_UPLOAD_TABLES.activities)
      .filter(function (row) { return String(row.document_id) === documentId; })
      .sort(function (left, right) { return Number(left.no) - Number(right.no); })
      .map(hiradcUploadDecodeActivity_);
    var references = DB.all(HIRADC_UPLOAD_TABLES.references)
      .filter(function (row) { return String(row.document_id) === documentId; })
      .sort(function (left, right) { return Number(left.no) - Number(right.no); })
      .map(hiradcUploadDecodeReference_);

    return {
      document: hiradcUploadDecodeDocument_(document),
      records: records,
      references: references
    };
  },

  upload: function (payload, user) {
    hiradcUploadEnsureSchemas_();
    if (!user || user.role !== "ADMIN") {
      throw err_("FORBIDDEN", "Only an admin can upload HIRADC workbooks");
    }
    var upload = hiradcUploadNormalize_(payload);
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      throw err_("BUSY", "Another HIRADC upload is in progress. Try again shortly.");
    }

    var file = null;
    var persisted = false;
    try {
      var properties = PropertiesService.getScriptProperties();
      var folderId = properties.getProperty(HIRADC_SOURCE_FOLDER_PROPERTY);
      if (!folderId) {
        throw err_("SETUP", "Run setupHIRADCSheets() before uploading workbooks");
      }

      file = DriveApp.getFolderById(folderId).createFile(
        Utilities.newBlob(upload.fileBytes, upload.mimeType, upload.safeFileName)
      );

      var allDocuments = DB.all(HIRADC_UPLOAD_TABLES.documents);
      var departmentKey = hiradcUploadDepartmentKey_(upload.department);
      var sameDepartment = allDocuments.filter(function (document) {
        return hiradcUploadDepartmentKey_(document.department) === departmentKey;
      });
      var version = sameDepartment.reduce(function (highest, document) {
        return Math.max(highest, Number(document.version) || 0);
      }, 0) + 1;
      var now = new Date().toISOString();
      var documentId = "HIR-" + Utilities.getUuid();
      var documentRecord = {
        document_id: documentId,
        department: upload.department,
        version: version,
        document_date: upload.documentDate,
        file_name: upload.safeFileName,
        drive_file_id: file.getId(),
        uploaded_by: user.user_id,
        uploaded_at: now,
        is_current: false,
        activity_count: upload.records.length,
        reference_count: upload.references.length
      };

      DB.add(HIRADC_UPLOAD_TABLES.documents, documentRecord);
      upload.records.forEach(function (record) {
        DB.add(HIRADC_UPLOAD_TABLES.activities, hiradcUploadEncodeActivity_(
          documentId,
          record
        ));
      });
      upload.references.forEach(function (record) {
        DB.add(HIRADC_UPLOAD_TABLES.references, hiradcUploadEncodeReference_(
          documentId,
          record
        ));
      });

      documentRecord.is_current = true;
      DB.update(
        HIRADC_UPLOAD_TABLES.documents,
        "document_id",
        documentId,
        documentRecord
      );
      persisted = true;

      sameDepartment.forEach(function (previous) {
        if (!hiradcUploadIsCurrent_(previous.is_current)) return;
        var oldRecord = {};
        Object.keys(previous).forEach(function (key) {
          oldRecord[key] = previous[key];
        });
        oldRecord.is_current = false;
        DB.update(
          HIRADC_UPLOAD_TABLES.documents,
          "document_id",
          previous.document_id,
          oldRecord
        );
      });

      Audit.write(user.user_id, "HIRADC", "UPLOAD", documentId, {
        department: upload.department,
        version: version,
        activity_count: upload.records.length,
        reference_count: upload.references.length
      });

      return hiradcUploadDecodeDocument_(documentRecord);
    } catch (error) {
      if (file && !persisted) {
        try {
          file.setTrashed(true);
        } catch (cleanupError) {
          console.error("Could not clean up an incomplete HIRADC upload:", cleanupError);
        }
      }
      throw error;
    } finally {
      lock.releaseLock();
    }
  }
};

function hiradcUploadEnsureSchemas_() {
  if (typeof HSE === "undefined" || !HSE.SCHEMA) {
    throw err_("SCHEMA", "HSE.SCHEMA is not configured");
  }

  var schemas = {};
  schemas[HIRADC_UPLOAD_TABLES.documents] = [
    "document_id",
    "department",
    "version",
    "document_date",
    "file_name",
    "drive_file_id",
    "uploaded_by",
    "uploaded_at",
    "is_current",
    "activity_count",
    "reference_count"
  ];
  schemas[HIRADC_UPLOAD_TABLES.activities] = [
    "activity_id",
    "document_id",
    "no",
    "area",
    "activity",
    "hse_aspect",
    "condition",
    "hazards",
    "regulations",
    "impacts",
    "initial_probability",
    "initial_severity",
    "initial_risk_score",
    "initial_risk_category",
    "existing_controls",
    "residual_probability",
    "residual_severity",
    "residual_risk_score",
    "residual_risk_category",
    "additional_controls"
  ];
  schemas[HIRADC_UPLOAD_TABLES.references] = [
    "reference_id",
    "document_id",
    "no",
    "date",
    "location",
    "category",
    "summary",
    "root_cause",
    "hiradc_activity",
    "relevance"
  ];

  Object.keys(schemas).forEach(function (table) {
    var headers = schemas[table];
    var existingSchema = HSE.SCHEMA[table];
    if (existingSchema && existingSchema.join("|") !== headers.join("|")) {
      throw err_("SCHEMA", "Header definition mismatch: " + table);
    }
    HSE.SCHEMA[table] = headers;

    var spreadsheet = ss_();
    var sheet = spreadsheet.getSheetByName(table) || spreadsheet.insertSheet(table);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      var currentHeaders = sheet.getRange(1, 1, 1, headers.length).getValues()[0].map(String);
      if (currentHeaders.join("|") !== headers.join("|")) {
        throw err_("SCHEMA", "Header mismatch: " + table);
      }
    }
    sheet.setFrozenRows(1);
  });
}

function hiradcUploadNormalize_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw err_("VALIDATION", "Upload payload must be an object");
  }
  var department = String(input.department || "").trim();
  var fileName = String(input.fileName || "").trim();
  var documentDate = String(input.documentDate || "").trim();
  var fileData = String(input.fileData || "");

  if (!department || department.length > 120) {
    throw err_("VALIDATION", "A valid department is required");
  }
  if (!/\.xlsx$/i.test(fileName) || fileName.length > 180) {
    throw err_("VALIDATION", "Upload an .xlsx workbook with a file name under 180 characters");
  }
  hiradcUploadValidateDate_(documentDate);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(fileData) || fileData.length > 2800000) {
    throw err_("VALIDATION", "Workbook file data is invalid or too large");
  }

  var fileBytes;
  try {
    fileBytes = Utilities.base64Decode(fileData);
  } catch (error) {
    throw err_("VALIDATION", "Workbook file data is not valid base64");
  }
  if (!fileBytes.length || fileBytes.length > 2 * 1024 * 1024) {
    throw err_("VALIDATION", "Workbook must be 2 MB or smaller");
  }
  if (
    (fileBytes[0] & 255) !== 80 ||
    (fileBytes[1] & 255) !== 75
  ) {
    throw err_("VALIDATION", "The uploaded file is not a valid .xlsx workbook");
  }
  if (!Array.isArray(input.records) || input.records.length < 1 || input.records.length > 500) {
    throw err_("VALIDATION", "Workbook must contain between 1 and 500 HIRADC activities");
  }
  if (!Array.isArray(input.references) || input.references.length > 200) {
    throw err_("VALIDATION", "Workbook can contain up to 200 reference cases");
  }
  if (JSON.stringify(input).length > 5000000) {
    throw err_("VALIDATION", "Upload data is too large");
  }

  return {
    department: department,
    documentDate: documentDate,
    fileBytes: fileBytes,
    safeFileName: fileName.replace(/[^\w.-]/g, "_"),
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    records: input.records.map(hiradcUploadNormalizeActivity_),
    references: input.references.map(hiradcUploadNormalizeReference_)
  };
}

function hiradcUploadNormalizeActivity_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw err_("VALIDATION", "Each HIRADC activity must be an object");
  }
  var record = {
    no: hiradcUploadPositiveInteger_(input.no, "activity no"),
    area: hiradcUploadText_(input.area, "area", 500),
    activity: hiradcUploadText_(input.activity, "activity", 5000),
    hseAspect: hiradcUploadText_(input.hseAspect, "hseAspect", 120),
    condition: hiradcUploadText_(input.condition, "condition", 120),
    hazards: hiradcUploadText_(input.hazards, "hazards", 10000),
    regulations: hiradcUploadText_(input.regulations, "regulations", 10000),
    impacts: hiradcUploadText_(input.impacts, "impacts", 5000),
    initialProbability: hiradcUploadNumber_(input.initialProbability, "initialProbability"),
    initialSeverity: hiradcUploadNumber_(input.initialSeverity, "initialSeverity"),
    initialRiskScore: hiradcUploadNumber_(input.initialRiskScore, "initialRiskScore"),
    initialRiskCategory: hiradcUploadText_(input.initialRiskCategory, "initialRiskCategory", 80),
    existingControls: hiradcUploadText_(input.existingControls, "existingControls", 10000),
    residualProbability: hiradcUploadNumber_(input.residualProbability, "residualProbability"),
    residualSeverity: hiradcUploadNumber_(input.residualSeverity, "residualSeverity"),
    residualRiskScore: hiradcUploadNumber_(input.residualRiskScore, "residualRiskScore"),
    residualRiskCategory: hiradcUploadText_(input.residualRiskCategory, "residualRiskCategory", 80),
    additionalControls: hiradcUploadText_(input.additionalControls, "additionalControls", 10000)
  };
  if (!record.activity) {
    throw err_("VALIDATION", "Every HIRADC row must have an activity description");
  }
  return record;
}

function hiradcUploadNormalizeReference_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw err_("VALIDATION", "Each HIRADC reference must be an object");
  }
  return {
    no: hiradcUploadPositiveInteger_(input.no, "reference no"),
    date: hiradcUploadText_(input.date, "reference date", 120),
    location: hiradcUploadText_(input.location, "reference location", 500),
    category: hiradcUploadText_(input.category, "reference category", 200),
    summary: hiradcUploadText_(input.summary, "reference summary", 5000),
    rootCause: hiradcUploadText_(input.rootCause, "rootCause", 5000),
    hiradcActivity: hiradcUploadText_(input.hiradcActivity, "hiradcActivity", 2000),
    relevance: hiradcUploadText_(input.relevance, "relevance", 500)
  };
}

function hiradcUploadText_(value, field, maxLength) {
  if (value !== undefined && value !== null && typeof value !== "string" && typeof value !== "number") {
    throw err_("VALIDATION", field + " must be text");
  }
  var text = String(value === undefined || value === null ? "" : value)
    .replace(/\r\n?/g, "\n")
    .trim();
  if (text.length > maxLength) {
    throw err_("VALIDATION", field + " exceeds the maximum length");
  }
  return text;
}

function hiradcUploadNumber_(value, field) {
  if (value === undefined || value === null || value === "") return "";
  var number = Number(value);
  if (!isFinite(number) || number < 0 || number > 1000) {
    throw err_("VALIDATION", field + " must be a non-negative number");
  }
  return number;
}

function hiradcUploadPositiveInteger_(value, field) {
  var number = Number(value);
  if (!isFinite(number) || Math.floor(number) !== number || number < 1) {
    throw err_("VALIDATION", field + " must be a positive whole number");
  }
  return number;
}

function hiradcUploadValidateDate_(value) {
  var match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw err_("VALIDATION", "documentDate must use YYYY-MM-DD format");
  var date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (
    date.getUTCFullYear() !== Number(match[1]) ||
    date.getUTCMonth() !== Number(match[2]) - 1 ||
    date.getUTCDate() !== Number(match[3])
  ) {
    throw err_("VALIDATION", "documentDate is not a valid date");
  }
  return value;
}

function hiradcUploadEncodeActivity_(documentId, record) {
  return {
    activity_id: "HDA-" + Utilities.getUuid(),
    document_id: documentId,
    no: record.no,
    area: record.area,
    activity: record.activity,
    hse_aspect: record.hseAspect,
    condition: record.condition,
    hazards: record.hazards,
    regulations: record.regulations,
    impacts: record.impacts,
    initial_probability: record.initialProbability,
    initial_severity: record.initialSeverity,
    initial_risk_score: record.initialRiskScore,
    initial_risk_category: record.initialRiskCategory,
    existing_controls: record.existingControls,
    residual_probability: record.residualProbability,
    residual_severity: record.residualSeverity,
    residual_risk_score: record.residualRiskScore,
    residual_risk_category: record.residualRiskCategory,
    additional_controls: record.additionalControls
  };
}

function hiradcUploadEncodeReference_(documentId, record) {
  return {
    reference_id: "HDR-" + Utilities.getUuid(),
    document_id: documentId,
    no: record.no,
    date: record.date,
    location: record.location,
    category: record.category,
    summary: record.summary,
    root_cause: record.rootCause,
    hiradc_activity: record.hiradcActivity,
    relevance: record.relevance
  };
}

function hiradcUploadDecodeActivity_(record) {
  return {
    no: Number(record.no),
    area: String(record.area || ""),
    activity: String(record.activity || ""),
    hseAspect: String(record.hse_aspect || ""),
    condition: String(record.condition || ""),
    hazards: String(record.hazards || ""),
    regulations: String(record.regulations || ""),
    impacts: String(record.impacts || ""),
    initialProbability: record.initial_probability === "" ? "" : Number(record.initial_probability),
    initialSeverity: record.initial_severity === "" ? "" : Number(record.initial_severity),
    initialRiskScore: record.initial_risk_score === "" ? "" : Number(record.initial_risk_score),
    initialRiskCategory: String(record.initial_risk_category || ""),
    existingControls: String(record.existing_controls || ""),
    residualProbability: record.residual_probability === "" ? "" : Number(record.residual_probability),
    residualSeverity: record.residual_severity === "" ? "" : Number(record.residual_severity),
    residualRiskScore: record.residual_risk_score === "" ? "" : Number(record.residual_risk_score),
    residualRiskCategory: String(record.residual_risk_category || ""),
    additionalControls: String(record.additional_controls || "")
  };
}

function hiradcUploadDecodeReference_(record) {
  return {
    no: Number(record.no),
    date: String(record.date || ""),
    location: String(record.location || ""),
    category: String(record.category || ""),
    summary: String(record.summary || ""),
    rootCause: String(record.root_cause || ""),
    hiradcActivity: String(record.hiradc_activity || ""),
    relevance: String(record.relevance || "")
  };
}

function hiradcUploadDecodeDocument_(document) {
  return {
    document_id: String(document.document_id || ""),
    department: String(document.department || ""),
    version: Number(document.version || 1),
    documentDate: String(document.document_date || ""),
    fileName: String(document.file_name || ""),
    uploaded_at: document.uploaded_at || "",
    activityCount: Number(document.activity_count || 0),
    referenceCount: Number(document.reference_count || 0)
  };
}

function hiradcUploadIsCurrent_(value) {
  return value === true || String(value).toUpperCase() === "TRUE";
}

function hiradcUploadDepartmentKey_(value) {
  var key = String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  if (key === "warehouse" || key === "warehouserawmaterial") {
    return "warehouserawmaterial";
  }
  return key;
}

function setupHIRADCSheets() {
  hiradcUploadEnsureSchemas_();
  var properties = PropertiesService.getScriptProperties();
  var folderId = properties.getProperty(HIRADC_SOURCE_FOLDER_PROPERTY);
  if (!folderId) {
    var folder = DriveApp.createFolder("HSE HIRADC Source Files");
    properties.setProperty(HIRADC_SOURCE_FOLDER_PROPERTY, folder.getId());
  }
  return {
    success: true,
    sheets: [
      HIRADC_UPLOAD_TABLES.documents,
      HIRADC_UPLOAD_TABLES.activities,
      HIRADC_UPLOAD_TABLES.references
    ],
    privateDriveStorage: true
  };
}
