var HSE = typeof HSE === "undefined" ? { SCHEMA: {} } : HSE;
HSE.SCHEMA = HSE.SCHEMA || {};
var SAFETY_INSPECTION_TABLE = "SAFETY_INSPECTION_REGISTER";

var SafetyInspectionAPI = {
  list: function () {
    safetyInspectionEnsureSchemas_();
    return DB.all(SAFETY_INSPECTION_TABLE)
      .map(safetyInspectionDecode_)
      .sort(function (left, right) {
        return right.date.localeCompare(left.date) ||
          String(right.created_at).localeCompare(String(left.created_at));
      });
  },

  save: function (payload, user) {
    safetyInspectionEnsureSchemas_();
    payload = payload || {};

    var inspection = safetyInspectionNormalize_(payload);
    var inspectionId = String(payload.inspection_id || "").trim();
    var matches = inspectionId
      ? DB.find(SAFETY_INSPECTION_TABLE, "inspection_id", inspectionId)
      : [];
    if (inspectionId && matches.length !== 1) {
      throw err_("NOT_FOUND", "Inspection was not found or is not unique");
    }

    var existing = matches[0] || null;
    if (
      existing &&
      String(existing.reported_by) !== String(user.user_id) &&
      user.role !== "ADMIN"
    ) {
      throw err_("FORBIDDEN", "Only the inspection owner or an admin can edit this record");
    }

    var createdFiles = [];
    var persisted = false;
    try {
      var photoBeforeId = existing ? String(existing.photo_before_file_id || "") : "";
      var photoAfterId = existing ? String(existing.photo_after_file_id || "") : "";

      if (payload.photoBefore) {
        photoBeforeId = safetyInspectionStorePhoto_(payload.photoBefore, "before", createdFiles);
      }
      if (payload.photoAfter) {
        photoAfterId = safetyInspectionStorePhoto_(payload.photoAfter, "after", createdFiles);
      }

      var now = new Date().toISOString();
      var record = {
        inspection_id: existing ? existing.inspection_id : "INS-" + Utilities.getUuid(),
        inspection_no: existing ? existing.inspection_no : safetyInspectionNewNumber_(inspection.date),
        inspection_date: inspection.date,
        department: inspection.department,
        area: inspection.area,
        category: inspection.category,
        risk: inspection.risk,
        finding: inspection.finding,
        recommendation: inspection.recommendation,
        corrective_action: inspection.correctiveAction,
        pic: inspection.pic,
        due_date: inspection.dueDate,
        status: inspection.status,
        photo_before_file_id: photoBeforeId,
        photo_after_file_id: photoAfterId,
        reported_by: existing ? existing.reported_by : user.user_id,
        created_at: existing ? existing.created_at : now,
        updated_at: now,
        inspector: inspection.inspector,
        team_lead: inspection.teamLead,
        reference: inspection.reference,
        resolved_method: inspection.resolvedMethod,
        feedback_note: inspection.feedbackNote,
        feedback_date: inspection.feedbackDate,
        hazard_type: inspection.hazardType
      };

      if (existing) {
        DB.update(SAFETY_INSPECTION_TABLE, "inspection_id", record.inspection_id, record);
      } else {
        DB.add(SAFETY_INSPECTION_TABLE, record);
      }
      persisted = true;

      Audit.write(
        user.user_id,
        "SAFETY_INSPECTION",
        existing ? "UPDATE" : "CREATE",
        record.inspection_id,
        { inspection_no: record.inspection_no, date: record.inspection_date }
      );

      return safetyInspectionDecode_(record);
    } catch (error) {
      if (!persisted) {
        createdFiles.forEach(function (file) {
          try {
            file.setTrashed(true);
          } catch (cleanupError) {
            console.error("Could not clean up an inspection photo:", cleanupError);
          }
        });
      }
      throw error;
    }
  },

  photo: function (payload) {
    safetyInspectionEnsureSchemas_();
    payload = payload || {};
    var inspectionId = String(payload.inspection_id || "").trim();
    var photoType = String(payload.type || "").trim();
    if (!inspectionId || ["before", "after"].indexOf(photoType) < 0) {
      throw err_("VALIDATION", "inspection_id and a valid photo type are required");
    }

    var matches = DB.find(SAFETY_INSPECTION_TABLE, "inspection_id", inspectionId);
    if (matches.length !== 1) {
      throw err_("NOT_FOUND", "Inspection was not found or is not unique");
    }

    var fileId = String(
      photoType === "before"
        ? matches[0].photo_before_file_id || ""
        : matches[0].photo_after_file_id || ""
    );
    if (!fileId) {
      throw err_("NOT_FOUND", "This inspection does not have that photo");
    }

    var file = DriveApp.getFileById(fileId);
    var mimeType = file.getMimeType();
    if (["image/jpeg", "image/png", "image/webp"].indexOf(mimeType) < 0) {
      throw err_("DATA", "Inspection evidence is not a supported image");
    }

    return {
      mimeType: mimeType,
      data: Utilities.base64Encode(file.getBlob().getBytes())
    };
  }
};

function safetyInspectionEnsureSchemas_() {
  if (typeof HSE === "undefined" || !HSE.SCHEMA) {
    throw err_("SCHEMA", "HSE.SCHEMA is not configured");
  }

  var headers = [
    "inspection_id",
    "inspection_no",
    "inspection_date",
    "department",
    "area",
    "category",
    "risk",
    "finding",
    "recommendation",
    "corrective_action",
    "pic",
    "due_date",
    "status",
    "photo_before_file_id",
    "photo_after_file_id",
    "reported_by",
    "created_at",
    "updated_at",
    "inspector",
    "team_lead",
    "reference",
    "resolved_method",
    "feedback_note",
    "feedback_date",
    "hazard_type"
  ];
  var legacyHeaders = headers.slice(0, 18);

  var existingSchema = HSE.SCHEMA[SAFETY_INSPECTION_TABLE];
  if (
    existingSchema &&
    existingSchema.join("|") !== headers.join("|") &&
    existingSchema.join("|") !== legacyHeaders.join("|")
  ) {
    throw err_("SCHEMA", "Header definition mismatch: " + SAFETY_INSPECTION_TABLE);
  }
  HSE.SCHEMA[SAFETY_INSPECTION_TABLE] = headers;

  var spreadsheet = ss_();
  var sheet = spreadsheet.getSheetByName(SAFETY_INSPECTION_TABLE) ||
    spreadsheet.insertSheet(SAFETY_INSPECTION_TABLE);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    var lastColumn = sheet.getLastColumn();
    var currentHeaders = lastColumn
      ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(String)
      : [];
    if (currentHeaders.join("|") === headers.join("|")) {
      // Sheet already uses the new 25-column schema.
    } else if (currentHeaders.join("|") === legacyHeaders.join("|")) {
      // Legacy 18-column sheet: append the new buku besar columns in place.
      sheet
        .getRange(1, legacyHeaders.length + 1, 1, headers.length - legacyHeaders.length)
        .setValues([headers.slice(legacyHeaders.length)]);
    } else {
      throw err_("SCHEMA", "Header mismatch: " + SAFETY_INSPECTION_TABLE);
    }
  }
  sheet.setFrozenRows(1);
}

function safetyInspectionNormalize_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw err_("VALIDATION", "Inspection data must be an object");
  }

  var textFields = {
    department: 120,
    area: 200,
    category: 120,
    risk: 250,
    finding: 4000,
    recommendation: 4000,
    correctiveAction: 4000,
    pic: 200,
    inspector: 200,
    teamLead: 200,
    reference: 2000,
    resolvedMethod: 200,
    feedbackNote: 400,
    hazardType: 120
  };
  var normalized = {};

  Object.keys(textFields).forEach(function (field) {
    var value = input[field];
    if (value !== undefined && value !== null && typeof value !== "string") {
      throw err_("VALIDATION", field + " must be text");
    }
    value = String(value || "").trim();
    if (value.length > textFields[field]) {
      throw err_("VALIDATION", field + " exceeds the maximum length");
    }
    normalized[field] = value;
  });

  normalized.date = safetyInspectionValidateDate_(input.date, "date");
  normalized.dueDate = input.dueDate
    ? safetyInspectionValidateDate_(input.dueDate, "dueDate")
    : "";
  normalized.feedbackDate = input.feedbackDate
    ? safetyInspectionValidateDate_(input.feedbackDate, "feedbackDate")
    : "";
  normalized.status = String(input.status || "OPEN").trim().toUpperCase();

  if (!normalized.department) {
    throw err_("VALIDATION", "department is required");
  }
  if (!normalized.finding) {
    throw err_("VALIDATION", "finding is required");
  }
  if (["OPEN", "IN PROGRESS", "CLOSED"].indexOf(normalized.status) < 0) {
    throw err_("VALIDATION", "status is not supported");
  }
  if (JSON.stringify(input).length > 2000000) {
    throw err_("VALIDATION", "Inspection data and photos are too large");
  }

  return normalized;
}

function safetyInspectionValidateDate_(value, fieldName) {
  var date = String(value || "").trim();
  var match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    throw err_("VALIDATION", fieldName + " must use YYYY-MM-DD format");
  }

  var parsed = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (
    parsed.getUTCFullYear() !== Number(match[1]) ||
    parsed.getUTCMonth() !== Number(match[2]) - 1 ||
    parsed.getUTCDate() !== Number(match[3])
  ) {
    throw err_("VALIDATION", fieldName + " is not a valid date");
  }
  return date;
}

function safetyInspectionStorePhoto_(photo, type, createdFiles) {
  if (!photo || typeof photo !== "object" || Array.isArray(photo)) {
    throw err_("VALIDATION", "Photo data must be an object");
  }

  var mimeType = String(photo.mimeType || "");
  var allowedTypes = ["image/jpeg", "image/png", "image/webp"];
  if (allowedTypes.indexOf(mimeType) < 0) {
    throw err_("VALIDATION", "Only JPEG, PNG, and WebP photos are allowed");
  }

  var encoded = String(photo.data || "");
  var maxEncodedLength = Math.ceil((700 * 1024) / 3) * 4;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length > maxEncodedLength) {
    throw err_("VALIDATION", "Photo must be smaller than 700 KB");
  }

  var bytes;
  try {
    bytes = Utilities.base64Decode(encoded);
  } catch (error) {
    throw err_("VALIDATION", "Photo data is not valid base64");
  }
  if (!bytes.length || bytes.length > 700 * 1024) {
    throw err_("VALIDATION", "Photo must be smaller than 700 KB");
  }
  safetyInspectionValidateImageBytes_(bytes, mimeType);

  var properties = PropertiesService.getScriptProperties();
  var folderId = properties.getProperty("SAFETY_INSPECTION_PHOTO_FOLDER_ID");
  if (!folderId) {
    throw err_("SETUP", "Run setupSafetyInspectionSheets() before uploading photos");
  }

  var originalName = String(photo.name || "inspection-photo").slice(0, 100);
  var safeName = originalName.replace(/[^\w.-]/g, "_");
  var fileName = "safety-inspection-" + type + "-" + Utilities.getUuid() + "-" + safeName;
  var blob = Utilities.newBlob(bytes, mimeType, fileName);
  var file = DriveApp.getFolderById(folderId).createFile(blob);
  createdFiles.push(file);
  return file.getId();
}

function safetyInspectionValidateImageBytes_(bytes, mimeType) {
  var matches = false;
  if (mimeType === "image/jpeg") {
    matches = bytes.length >= 3 &&
      (bytes[0] & 255) === 255 &&
      (bytes[1] & 255) === 216 &&
      (bytes[2] & 255) === 255;
  } else if (mimeType === "image/png") {
    var pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
    matches = bytes.length >= pngSignature.length &&
      pngSignature.every(function (value, index) {
        return (bytes[index] & 255) === value;
      });
  } else if (mimeType === "image/webp") {
    var header = Utilities.newBlob(bytes.slice(0, 12)).getDataAsString();
    matches = header.slice(0, 4) === "RIFF" && header.slice(8, 12) === "WEBP";
  }

  if (!matches) {
    throw err_("VALIDATION", "Photo contents do not match the selected image type");
  }
}

function safetyInspectionDecode_(record) {
  return {
    inspection_id: String(record.inspection_id || ""),
    inspection_no: String(record.inspection_no || ""),
    date: safetyInspectionDateOnly_(record.inspection_date),
    department: String(record.department || ""),
    area: String(record.area || ""),
    category: String(record.category || ""),
    risk: String(record.risk || ""),
    finding: String(record.finding || ""),
    recommendation: String(record.recommendation || ""),
    correctiveAction: String(record.corrective_action || ""),
    pic: String(record.pic || ""),
    dueDate: safetyInspectionDateOnly_(record.due_date),
    status: String(record.status || "OPEN"),
    hasPhotoBefore: Boolean(record.photo_before_file_id),
    hasPhotoAfter: Boolean(record.photo_after_file_id),
    reported_by: String(record.reported_by || ""),
    created_at: record.created_at || "",
    updated_at: record.updated_at || "",
    inspector: String(record.inspector || ""),
    teamLead: String(record.team_lead || ""),
    reference: String(record.reference || ""),
    resolvedMethod: String(record.resolved_method || ""),
    feedbackNote: String(record.feedback_note || ""),
    feedbackDate: safetyInspectionDateOnly_(record.feedback_date),
    hazardType: String(record.hazard_type || "")
  };
}

function safetyInspectionDateOnly_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, ss_().getSpreadsheetTimeZone(), "yyyy-MM-dd");
  }
  var match = String(value || "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function safetyInspectionNewNumber_(date) {
  return "SI-" + date.slice(0, 4) + "-" +
    Utilities.getUuid().replace(/-/g, "").slice(0, 8).toUpperCase();
}

function setupSafetyInspectionSheets() {
  safetyInspectionEnsureSchemas_();
  var properties = PropertiesService.getScriptProperties();
  var folderId = properties.getProperty("SAFETY_INSPECTION_PHOTO_FOLDER_ID");
  if (!folderId) {
    var folder = DriveApp.createFolder("HSE Safety Inspection Evidence");
    properties.setProperty("SAFETY_INSPECTION_PHOTO_FOLDER_ID", folder.getId());
  }
  return {
    success: true,
    sheets: [SAFETY_INSPECTION_TABLE],
    privatePhotoStorage: true
  };
}
