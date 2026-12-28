var HSE = typeof HSE === "undefined" ? { SCHEMA: {} } : HSE;
HSE.SCHEMA = HSE.SCHEMA || {};

var AUDIT_DOCUMENT_TABLE = "AUDIT_DOCUMENTS";
var AUDIT_DOCUMENT_FOLDER_PROPERTY = "AUDIT_DOCUMENT_FOLDER_ID";
var AUDIT_DOCUMENT_MAX_BYTES = 8 * 1024 * 1024;
var AUDIT_DOCUMENT_MIME_TYPES = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation"
};

var AuditDocumentAPI = {
  list: function () {
    auditDocumentEnsureSchema_();
    return DB.all(AUDIT_DOCUMENT_TABLE)
      .map(auditDocumentDecode_)
      .sort(function (left, right) {
        return String(right.audit_date).localeCompare(String(left.audit_date)) ||
          String(right.uploaded_at).localeCompare(String(left.uploaded_at));
      });
  },

  get: function (payload) {
    auditDocumentEnsureSchema_();
    payload = payload || {};
    var documentId = String(payload.document_id || "").trim();
    if (!documentId) throw err_("VALIDATION", "document_id is required");
    var matches = DB.find(AUDIT_DOCUMENT_TABLE, "document_id", documentId);
    if (matches.length !== 1) throw err_("NOT_FOUND", "Audit document was not found");

    var file = DriveApp.getFileById(String(matches[0].drive_file_id));
    return {
      fileName: String(matches[0].file_name || file.getName()),
      mimeType: String(matches[0].mime_type || file.getMimeType()),
      fileData: Utilities.base64Encode(file.getBlob().getBytes())
    };
  },

  upload: function (payload, user) {
    auditDocumentEnsureSchema_();
    if (!user || ["ADMIN", "HSE"].indexOf(String(user.role)) < 0) {
      throw err_("FORBIDDEN", "Only HSE or an admin can upload audit documents");
    }
    var upload = auditDocumentNormalize_(payload);
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      throw err_("BUSY", "Another audit document upload is in progress. Try again shortly.");
    }

    var file = null;
    var persisted = false;
    try {
      var folderId = PropertiesService.getScriptProperties()
        .getProperty(AUDIT_DOCUMENT_FOLDER_PROPERTY);
      if (!folderId) {
        throw err_("SETUP", "Run setupAuditDocumentSheets() before uploading audit documents");
      }

      file = DriveApp.getFolderById(folderId).createFile(
        Utilities.newBlob(upload.bytes, upload.mimeType, upload.fileName)
      );
      var now = new Date().toISOString();
      var record = {
        document_id: "AUD-" + Utilities.getUuid(),
        title: upload.title,
        category: upload.category,
        audit_date: upload.auditDate,
        notes: upload.notes,
        file_name: upload.fileName,
        mime_type: upload.mimeType,
        drive_file_id: file.getId(),
        uploaded_by: user.user_id,
        uploaded_at: now
      };
      DB.add(AUDIT_DOCUMENT_TABLE, record);
      persisted = true;
      Audit.write(user.user_id, "AUDIT_DOCUMENT", "UPLOAD", record.document_id, {
        title: record.title,
        category: record.category,
        file_name: record.file_name
      });
      return auditDocumentDecode_(record);
    } catch (error) {
      if (file && !persisted) {
        try {
          file.setTrashed(true);
        } catch (cleanupError) {
          console.error("Could not clean up an incomplete audit document upload:", cleanupError);
        }
      }
      throw error;
    } finally {
      lock.releaseLock();
    }
  }
};

function auditDocumentEnsureSchema_() {
  var headers = [
    "document_id",
    "title",
    "category",
    "audit_date",
    "notes",
    "file_name",
    "mime_type",
    "drive_file_id",
    "uploaded_by",
    "uploaded_at"
  ];
  if (HSE.SCHEMA[AUDIT_DOCUMENT_TABLE] &&
      HSE.SCHEMA[AUDIT_DOCUMENT_TABLE].join("|") !== headers.join("|")) {
    throw err_("SCHEMA", "Header definition mismatch: " + AUDIT_DOCUMENT_TABLE);
  }
  HSE.SCHEMA[AUDIT_DOCUMENT_TABLE] = headers;

  var spreadsheet = ss_();
  var sheet = spreadsheet.getSheetByName(AUDIT_DOCUMENT_TABLE) ||
    spreadsheet.insertSheet(AUDIT_DOCUMENT_TABLE);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  } else {
    var currentHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
    if (currentHeaders.join("|") !== headers.join("|")) {
      throw err_("SCHEMA", "Header mismatch: " + AUDIT_DOCUMENT_TABLE);
    }
  }
  sheet.setFrozenRows(1);
}

function auditDocumentNormalize_(payload) {
  payload = payload || {};
  var title = String(payload.title || "").trim();
  var category = String(payload.category || "").trim();
  var auditDate = String(payload.auditDate || "").trim();
  var notes = String(payload.notes || "").trim();
  if (!title || !category || !auditDate || !payload.fileData) {
    throw err_("VALIDATION", "title, category, auditDate, and fileData are required");
  }
  if (title.length > 200 || category.length > 120 || notes.length > 2000) {
    throw err_("VALIDATION", "Audit document metadata exceeds the maximum length");
  }
  riksaUjiValidateDate_(auditDate, "auditDate");

  var fileName = String(payload.fileName || "").split(/[\\/]/).pop().trim();
  var extensionMatch = fileName.match(/\.([a-z0-9]+)$/i);
  var extension = extensionMatch ? extensionMatch[1].toLowerCase() : "";
  var mimeType = AUDIT_DOCUMENT_MIME_TYPES[extension];
  var claimedMimeType = String(payload.mimeType || "").trim();
  if (!mimeType || (claimedMimeType && claimedMimeType !== mimeType)) {
    throw err_("VALIDATION", "File type must be PDF, Word, Excel, or PowerPoint");
  }

  var bytes;
  try {
    bytes = Utilities.base64Decode(String(payload.fileData));
  } catch (error) {
    throw err_("VALIDATION", "File data is not valid base64");
  }
  if (!bytes.length || bytes.length > AUDIT_DOCUMENT_MAX_BYTES) {
    throw err_("VALIDATION", "File size must be between 1 byte and 8 MB");
  }
  return {
    title: title,
    category: category,
    auditDate: auditDate,
    notes: notes,
    fileName: fileName,
    mimeType: mimeType,
    bytes: bytes
  };
}

function auditDocumentDecode_(record) {
  return {
    document_id: String(record.document_id || ""),
    title: String(record.title || ""),
    category: String(record.category || ""),
    audit_date: auditDocumentDateOnly_(record.audit_date),
    notes: String(record.notes || ""),
    file_name: String(record.file_name || ""),
    mime_type: String(record.mime_type || ""),
    uploaded_by: String(record.uploaded_by || ""),
    uploaded_at: record.uploaded_at || ""
  };
}

function auditDocumentDateOnly_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, ss_().getSpreadsheetTimeZone(), "yyyy-MM-dd");
  }
  var match = String(value || "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function setupAuditDocumentSheets() {
  auditDocumentEnsureSchema_();
  var properties = PropertiesService.getScriptProperties();
  var folderId = properties.getProperty(AUDIT_DOCUMENT_FOLDER_PROPERTY);
  if (!folderId) {
    var folder = DriveApp.createFolder("HSE Audit Documents");
    properties.setProperty(AUDIT_DOCUMENT_FOLDER_PROPERTY, folder.getId());
  }
  return {
    success: true,
    sheets: [AUDIT_DOCUMENT_TABLE],
    privateDriveStorage: true
  };
}
