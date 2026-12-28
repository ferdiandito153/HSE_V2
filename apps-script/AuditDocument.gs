var HSE = typeof HSE === "undefined" ? { SCHEMA: {} } : HSE;
HSE.SCHEMA = HSE.SCHEMA || {};
var AUDIT_DOCUMENT_TABLE = "AUDIT_DOCUMENTS";
var AUDIT_DOCUMENT_FOLDERS_TABLE = "AUDIT_DOCUMENT_FOLDERS";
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

  listFolders: function () {
    auditDocumentEnsureSchema_();
    return DB.all(AUDIT_DOCUMENT_FOLDERS_TABLE)
      .map(auditDocumentFolderDecode_)
      .sort(function (left, right) {
        return left.name.localeCompare(right.name);
      });
  },

  createFolder: function (payload, user) {
    auditDocumentEnsureSchema_();
    if (!user || ["ADMIN", "HSE"].indexOf(String(user.role)) < 0) {
      throw err_("FORBIDDEN", "Only HSE or an admin can create audit folders");
    }

    payload = payload || {};
    var name = String(payload.name || "").trim();
    var parentFolderId = String(payload.parent_folder_id || "").trim();
    if (!name) throw err_("VALIDATION", "Folder name is required");
    if (name.length > 100 || /[\\/]/.test(name) || name === "." || name === "..") {
      throw err_("VALIDATION", "Folder name must be 1-100 characters and cannot contain slashes");
    }

    var parentMatches = parentFolderId
      ? DB.find(AUDIT_DOCUMENT_FOLDERS_TABLE, "folder_id", parentFolderId)
      : [];
    if (parentFolderId && parentMatches.length !== 1) {
      throw err_("NOT_FOUND", "Parent audit folder was not found");
    }
    var lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      throw err_("BUSY", "Another audit folder operation is in progress. Try again shortly.");
    }

    var driveFolder = null;
    var persisted = false;
    try {
      var duplicate = DB.all(AUDIT_DOCUMENT_FOLDERS_TABLE).some(function (folder) {
        return String(folder.parent_folder_id || "") === parentFolderId &&
          String(folder.name || "").toLowerCase() === name.toLowerCase();
      });
      if (duplicate) throw err_("DUPLICATE", "A folder with this name already exists here");

      var parentDriveFolder = parentFolderId
        ? DriveApp.getFolderById(String(parentMatches[0].drive_folder_id))
        : auditDocumentEnsureDriveRoot_();
      driveFolder = parentDriveFolder.createFolder(name);
      var record = {
        folder_id: "AUF-" + Utilities.getUuid(),
        name: name,
        parent_folder_id: parentFolderId,
        drive_folder_id: driveFolder.getId(),
        created_by: user.user_id,
        created_at: new Date().toISOString()
      };
      DB.add(AUDIT_DOCUMENT_FOLDERS_TABLE, record);
      persisted = true;
      Audit.write(user.user_id, "AUDIT_DOCUMENT_FOLDER", "CREATE", record.folder_id, {
        name: name,
        parent_folder_id: parentFolderId
      });
      return auditDocumentFolderDecode_(record);
    } catch (error) {
      if (driveFolder && !persisted) {
        try {
          driveFolder.setTrashed(true);
        } catch (cleanupError) {
          console.error("Could not clean up an incomplete audit folder:", cleanupError);
        }
      }
      throw error;
    } finally {
      lock.releaseLock();
    }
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
      var targetFolderId = String(upload.folderId || "");
      var targetFolder;
      if (targetFolderId) {
        var folderMatches = DB.find(AUDIT_DOCUMENT_FOLDERS_TABLE, "folder_id", targetFolderId);
        if (folderMatches.length !== 1) {
          throw err_("NOT_FOUND", "Audit document folder was not found");
        }
        targetFolder = DriveApp.getFolderById(String(folderMatches[0].drive_folder_id));
      } else {
        targetFolder = folderId
          ? DriveApp.getFolderById(folderId)
          : auditDocumentEnsureDriveRoot_();
      }

      file = targetFolder.createFile(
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
        folder_id: targetFolderId,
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
  var documentHeaders = [
    "document_id",
    "title",
    "category",
    "audit_date",
    "notes",
    "file_name",
    "mime_type",
    "drive_file_id",
    "uploaded_by",
    "uploaded_at",
    "folder_id"
  ];
  var folderHeaders = [
    "folder_id",
    "name",
    "parent_folder_id",
    "drive_folder_id",
    "created_by",
    "created_at"
  ];
  auditDocumentEnsureTable_(AUDIT_DOCUMENT_TABLE, documentHeaders);
  auditDocumentEnsureTable_(AUDIT_DOCUMENT_FOLDERS_TABLE, folderHeaders);
}

function auditDocumentEnsureTable_(tableName, headers) {
  var schema = HSE.SCHEMA[tableName];
  if (schema && !auditDocumentIsHeaderPrefix_(schema, headers)) {
    throw err_("SCHEMA", "Header definition mismatch: " + tableName);
  }
  HSE.SCHEMA[tableName] = headers;

  var spreadsheet = ss_();
  var sheet = spreadsheet.getSheetByName(tableName) || spreadsheet.insertSheet(tableName);
  var lastColumn = sheet.getLastColumn();
  var currentHeaders = lastColumn
    ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(String)
    : [];
  if (currentHeaders.length && !auditDocumentIsHeaderPrefix_(currentHeaders, headers)) {
    throw err_("SCHEMA", "Header mismatch: " + tableName);
  }
  if (currentHeaders.length < headers.length) {
    sheet.getRange(1, currentHeaders.length + 1, 1, headers.length - currentHeaders.length)
      .setValues([headers.slice(currentHeaders.length)]);
  }
  sheet.setFrozenRows(1);
}

function auditDocumentIsHeaderPrefix_(existing, expected) {
  return existing.length <= expected.length && existing.every(function (header, index) {
    return String(header) === expected[index];
  });
}

function auditDocumentNormalize_(payload) {
  payload = payload || {};
  var title = String(payload.title || "").trim();
  var category = String(payload.category || "").trim();
  var auditDate = String(payload.auditDate || "").trim();
  var notes = String(payload.notes || "").trim();
  var folderId = String(payload.folder_id || "").trim();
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
    folderId: folderId,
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
    folder_id: String(record.folder_id || ""),
    uploaded_by: String(record.uploaded_by || ""),
    uploaded_at: record.uploaded_at || ""
  };
}

function auditDocumentFolderDecode_(record) {
  return {
    folder_id: String(record.folder_id || ""),
    name: String(record.name || ""),
    parent_folder_id: String(record.parent_folder_id || ""),
    created_at: record.created_at || ""
  };
}

function auditDocumentEnsureDriveRoot_() {
  var properties = PropertiesService.getScriptProperties();
  var folderId = properties.getProperty(AUDIT_DOCUMENT_FOLDER_PROPERTY);
  if (folderId) return DriveApp.getFolderById(folderId);

  var folder = DriveApp.createFolder("HSE Audit Documents");
  properties.setProperty(AUDIT_DOCUMENT_FOLDER_PROPERTY, folder.getId());
  return folder;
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
  auditDocumentEnsureDriveRoot_();
  return {
    success: true,
    sheets: [AUDIT_DOCUMENT_TABLE],
    privateDriveStorage: true
  };
}
