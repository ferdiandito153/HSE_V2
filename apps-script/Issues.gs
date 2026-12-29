var HSE = typeof HSE === "undefined" ? { SCHEMA: {} } : HSE;
HSE.SCHEMA = HSE.SCHEMA || {};

var ISSUE_REGISTER_TABLE = "K3L_ISSUE_REGISTER";
var ISSUE_STATUSES = ["OPEN", "ON PROGRESS", "CLOSED"];
var ISSUE_EVIDENCE_MAX_FILES = 4;
var ISSUE_EVIDENCE_MAX_BYTES = 300 * 1024;
var ISSUE_EVIDENCE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"];
var ISSUE_EVIDENCE_FOLDER_PROPERTY = "K3L_ISSUE_EVIDENCE_FOLDER_ID";

var IssueAPI = {
  list: function () {
    issueEnsureSchema_();
    var items = DB.all(ISSUE_REGISTER_TABLE)
      .map(issueDecode_)
      .sort(function (left, right) {
        return String(right.reportedDate).localeCompare(String(left.reportedDate)) ||
          String(right.createdAt).localeCompare(String(left.createdAt));
      });
    return {
      items: items,
      summary: issueSummary_(items)
    };
  },

  save: function (payload, user) {
    issueEnsureSchema_();
    payload = payload || {};
    var normalized = issueNormalize_(payload);
    var lock = LockService.getScriptLock();
    lock.waitLock(10000);

    var createdFiles = [];
    var persisted = false;
    try {
      var issueId = String(payload.issue_id || "").trim();
      var matches = issueId
        ? DB.find(ISSUE_REGISTER_TABLE, "issue_id", issueId)
        : [];
      if (issueId && matches.length !== 1) {
        throw err_("NOT_FOUND", "Issue was not found or is not unique");
      }

      var existing = matches[0] || null;
      var previousEvidence = issueParseEvidence_(existing && existing.evidence_json);
      var retainedIds = issueRetainedEvidenceIds_(payload, previousEvidence);
      var retainedEvidence = previousEvidence.filter(function (item) {
        return retainedIds.indexOf(item.id) >= 0;
      });
      var uploads = Array.isArray(payload.evidenceFiles) ? payload.evidenceFiles : [];
      if (retainedEvidence.length + uploads.length > ISSUE_EVIDENCE_MAX_FILES) {
        throw err_("VALIDATION", "Maximum evidence count is " + ISSUE_EVIDENCE_MAX_FILES);
      }

      uploads.forEach(function (photo) {
        var stored = issueStoreEvidence_(photo, createdFiles);
        retainedEvidence.push(stored);
      });

      var now = new Date().toISOString();
      var record = {
        issue_id: existing ? existing.issue_id : "ISS-" + Utilities.getUuid(),
        issue: normalized.issue,
        reported_date: normalized.reportedDate,
        pic: normalized.pic,
        status: normalized.status,
        due_date: normalized.dueDate,
        action_plan: normalized.actionPlan,
        progress: normalized.progress,
        evidence_json: JSON.stringify(retainedEvidence),
        created_by: existing ? existing.created_by : String(user.user_id || ""),
        created_at: existing ? existing.created_at : now,
        updated_at: now
      };

      if (existing) {
        DB.update(ISSUE_REGISTER_TABLE, "issue_id", record.issue_id, record);
      } else {
        DB.add(ISSUE_REGISTER_TABLE, record);
      }
      persisted = true;

      Audit.write(
        user.user_id,
        "K3L_ISSUE",
        existing ? "UPDATE" : "CREATE",
        record.issue_id,
        { issue: record.issue, status: record.status }
      );

      var retainedEvidenceIds = retainedEvidence.map(function (item) { return item.id; });
      previousEvidence.forEach(function (item) {
        if (retainedEvidenceIds.indexOf(item.id) < 0) {
          issueTrashEvidence_(item.id);
        }
      });
      return issueDecode_(record);
    } catch (error) {
      if (!persisted) {
        createdFiles.forEach(function (file) {
          try {
            file.setTrashed(true);
          } catch (cleanupError) {
            console.error("Could not clean up an issue evidence file:", cleanupError);
          }
        });
      }
      throw error;
    } finally {
      lock.releaseLock();
    }
  },

  updateStatus: function (payload, user) {
    issueEnsureSchema_();
    payload = payload || {};
    var issueId = String(payload.issue_id || "").trim();
    var status = issueNormalizeStatus_(payload.status);
    if (!issueId) throw err_("VALIDATION", "issue_id is required");

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var matches = DB.find(ISSUE_REGISTER_TABLE, "issue_id", issueId);
      if (matches.length !== 1) {
        throw err_("NOT_FOUND", "Issue was not found or is not unique");
      }
      var record = matches[0];
      record.status = status;
      record.updated_at = new Date().toISOString();
      DB.update(ISSUE_REGISTER_TABLE, "issue_id", issueId, record);
      Audit.write(user.user_id, "K3L_ISSUE", "STATUS_UPDATE", issueId, { status: status });
      return issueDecode_(record);
    } finally {
      lock.releaseLock();
    }
  },

  getEvidence: function (payload) {
    issueEnsureSchema_();
    payload = payload || {};
    var issueId = String(payload.issue_id || "").trim();
    var evidenceId = String(payload.evidence_id || "").trim();
    if (!issueId || !evidenceId) {
      throw err_("VALIDATION", "issue_id and evidence_id are required");
    }
    var matches = DB.find(ISSUE_REGISTER_TABLE, "issue_id", issueId);
    if (matches.length !== 1) {
      throw err_("NOT_FOUND", "Issue was not found or is not unique");
    }
    var evidence = issueParseEvidence_(matches[0].evidence_json).filter(function (item) {
      return item.id === evidenceId;
    })[0];
    if (!evidence) throw err_("NOT_FOUND", "Evidence was not found for this issue");

    var file = DriveApp.getFileById(evidence.id);
    var mimeType = file.getMimeType();
    if (ISSUE_EVIDENCE_MIME_TYPES.indexOf(mimeType) < 0) {
      throw err_("DATA", "Issue evidence is not a supported image");
    }
    return {
      fileName: evidence.name || file.getName(),
      mimeType: mimeType,
      fileData: Utilities.base64Encode(file.getBlob().getBytes())
    };
  }
};

function issueEnsureSchema_() {
  if (typeof HSE === "undefined" || !HSE.SCHEMA) {
    throw err_("SCHEMA", "HSE.SCHEMA is not configured");
  }

  var headers = [
    "issue_id",
    "issue",
    "reported_date",
    "pic",
    "status",
    "due_date",
    "action_plan",
    "progress",
    "evidence_json",
    "created_by",
    "created_at",
    "updated_at"
  ];
  var existingSchema = HSE.SCHEMA[ISSUE_REGISTER_TABLE];
  if (existingSchema && existingSchema.join("|") !== headers.join("|")) {
    throw err_("SCHEMA", "Header definition mismatch: " + ISSUE_REGISTER_TABLE);
  }
  HSE.SCHEMA[ISSUE_REGISTER_TABLE] = headers;

  var spreadsheet = ss_();
  var sheet = spreadsheet.getSheetByName(ISSUE_REGISTER_TABLE) ||
    spreadsheet.insertSheet(ISSUE_REGISTER_TABLE);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    var currentHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    if (currentHeaders.join("|") !== headers.join("|")) {
      throw err_("SCHEMA", "Header mismatch: " + ISSUE_REGISTER_TABLE);
    }
  }
  sheet.setFrozenRows(1);
}

function issueNormalize_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw err_("VALIDATION", "Issue data must be an object");
  }

  var fields = {
    issue: 3000,
    pic: 200,
    actionPlan: 4000,
    progress: 4000
  };
  var normalized = {};
  Object.keys(fields).forEach(function (field) {
    var value = input[field];
    if (value !== undefined && value !== null && typeof value !== "string") {
      throw err_("VALIDATION", field + " must be text");
    }
    value = String(value || "").trim();
    if (value.length > fields[field]) {
      throw err_("VALIDATION", field + " exceeds the maximum length");
    }
    normalized[field] = value;
  });

  normalized.reportedDate = issueValidateDate_(input.reportedDate, "reportedDate");
  normalized.dueDate = input.dueDate
    ? issueValidateDate_(input.dueDate, "dueDate")
    : "";
  normalized.status = issueNormalizeStatus_(input.status);
  if (!normalized.issue) throw err_("VALIDATION", "Issue description is required");
  if (!normalized.reportedDate) throw err_("VALIDATION", "reportedDate is required");
  if (JSON.stringify(input).length > 2100000) {
    throw err_("VALIDATION", "Issue data and evidence are too large");
  }
  return normalized;
}

function issueNormalizeStatus_(value) {
  var status = String(value || "OPEN").trim().toUpperCase();
  if (ISSUE_STATUSES.indexOf(status) < 0) {
    throw err_("VALIDATION", "status must be OPEN, ON PROGRESS, or CLOSED");
  }
  return status;
}

function issueValidateDate_(value, fieldName) {
  var date = String(value || "").trim();
  var match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw err_("VALIDATION", fieldName + " must use YYYY-MM-DD format");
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

function issueDecode_(record) {
  return {
    issue_id: String(record.issue_id || ""),
    issue: String(record.issue || ""),
    reportedDate: issueDateOnly_(record.reported_date),
    pic: String(record.pic || ""),
    status: issueNormalizeStatus_(record.status || "OPEN"),
    dueDate: record.due_date ? issueDateOnly_(record.due_date) : "",
    actionPlan: String(record.action_plan || ""),
    progress: String(record.progress || ""),
    evidence: issueParseEvidence_(record.evidence_json),
    createdBy: String(record.created_by || ""),
    createdAt: record.created_at || "",
    updatedAt: record.updated_at || ""
  };
}

function issueDateOnly_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, ss_().getSpreadsheetTimeZone(), "yyyy-MM-dd");
  }
  var match = String(value || "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function issueParseEvidence_(value) {
  if (!value) return [];
  try {
    var parsed = JSON.parse(String(value));
    if (!Array.isArray(parsed)) throw new Error("Evidence must be an array");
    return parsed.filter(function (item) {
      return item && typeof item.id === "string" && typeof item.name === "string";
    });
  } catch (error) {
    throw err_("DATA", "Stored issue evidence is invalid");
  }
}

function issueRetainedEvidenceIds_(payload, previousEvidence) {
  if (payload.retainedEvidenceIds === undefined) {
    return previousEvidence.map(function (item) { return item.id; });
  }
  if (!Array.isArray(payload.retainedEvidenceIds)) {
    throw err_("VALIDATION", "retainedEvidenceIds must be an array");
  }
  var ids = payload.retainedEvidenceIds.map(function (id) { return String(id || "").trim(); });
  if (new Set(ids).size !== ids.length) {
    throw err_("VALIDATION", "retainedEvidenceIds must not contain duplicates");
  }
  var previousIds = previousEvidence.map(function (item) { return item.id; });
  if (ids.some(function (id) { return previousIds.indexOf(id) < 0; })) {
    throw err_("VALIDATION", "retainedEvidenceIds contains an unknown file");
  }
  return ids;
}

function issueStoreEvidence_(photo, createdFiles) {
  if (!photo || typeof photo !== "object" || Array.isArray(photo)) {
    throw err_("VALIDATION", "Evidence file data is invalid");
  }
  var mimeType = String(photo.mimeType || "");
  if (ISSUE_EVIDENCE_MIME_TYPES.indexOf(mimeType) < 0) {
    throw err_("VALIDATION", "Evidence must be JPEG, PNG, or WebP");
  }

  var encoded = String(photo.data || "");
  var maxEncodedLength = Math.ceil(ISSUE_EVIDENCE_MAX_BYTES / 3) * 4;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length > maxEncodedLength) {
    throw err_("VALIDATION", "Each evidence image must be at most 300 KB");
  }
  var bytes;
  try {
    bytes = Utilities.base64Decode(encoded);
  } catch (error) {
    throw err_("VALIDATION", "Evidence data is not valid base64");
  }
  if (!bytes.length || bytes.length > ISSUE_EVIDENCE_MAX_BYTES) {
    throw err_("VALIDATION", "Each evidence image must be at most 300 KB");
  }
  issueValidateImageBytes_(bytes, mimeType);

  var properties = PropertiesService.getScriptProperties();
  var folderId = properties.getProperty(ISSUE_EVIDENCE_FOLDER_PROPERTY);
  var folder = folderId
    ? DriveApp.getFolderById(folderId)
    : DriveApp.createFolder("HSE K3L Issue Evidence");
  if (!folderId) properties.setProperty(ISSUE_EVIDENCE_FOLDER_PROPERTY, folder.getId());

  var name = String(photo.name || "issue-evidence").slice(0, 100).replace(/[^\w.-]/g, "_");
  var file = folder.createFile(Utilities.newBlob(
    bytes,
    mimeType,
    "k3l-issue-" + Utilities.getUuid() + "-" + name
  ));
  createdFiles.push(file);
  return { id: file.getId(), name: file.getName(), mimeType: mimeType };
}

function issueValidateImageBytes_(bytes, mimeType) {
  var valid = false;
  if (mimeType === "image/jpeg") {
    valid = bytes.length >= 3 &&
      (bytes[0] & 255) === 255 &&
      (bytes[1] & 255) === 216 &&
      (bytes[2] & 255) === 255;
  } else if (mimeType === "image/png") {
    var signature = [137, 80, 78, 71, 13, 10, 26, 10];
    valid = bytes.length >= signature.length &&
      signature.every(function (value, index) {
        return (bytes[index] & 255) === value;
      });
  } else if (mimeType === "image/webp") {
    var header = Utilities.newBlob(bytes.slice(0, 12)).getDataAsString();
    valid = header.slice(0, 4) === "RIFF" && header.slice(8, 12) === "WEBP";
  }
  if (!valid) throw err_("VALIDATION", "Evidence contents do not match the selected image type");
}

function issueTrashEvidence_(fileId) {
  try {
    DriveApp.getFileById(fileId).setTrashed(true);
  } catch (error) {
    console.error("Could not remove an issue evidence file:", error);
  }
}

function issueSummary_(items) {
  return items.reduce(function (summary, item) {
    summary.total += 1;
    if (item.status === "OPEN") summary.open += 1;
    if (item.status === "ON PROGRESS") summary.onProgress += 1;
    if (item.status === "CLOSED") summary.closed += 1;
    return summary;
  }, { total: 0, open: 0, onProgress: 0, closed: 0 });
}
