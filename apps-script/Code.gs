function doGet() {
  return out_({ success: true, service: "HSE V2 API", version: "1.0.0" });
}

function doPost(e) {
  try {
    var q = JSON.parse(e.postData.contents || "{}");
    var action = String(q.action || "");
    var payload = q.payload || {};
    var token = String(q.token || "");

    if (action === "auth.login") {
      return out_({ success: true, data: Auth.login(payload) });
    }

    // External public submissions — no auth required
    if (action === "external.hse.report") {
      return out_({ success: true, data: ExternalAPI.submitHseReport(payload) });
    }
    if (action === "external.hse.report.options") {
      return out_({ success: true, data: ExternalAPI.hseReportOptions() });
    }
    if (action === "external.safety.inspection") {
      return out_({ success: true, data: ExternalAPI.submitSafetyInspection(payload) });
    }
    if (action === "external.safety.inspection.options") {
      return out_({ success: true, data: ExternalAPI.safetyInspectionOptions() });
    }
    if (action === "external.apar.report") {
      return out_({ success: true, data: ExternalAPI.submitAparReport(payload) });
    }
    if (action === "external.apar.options") {
      return out_({ success: true, data: ExternalAPI.aparOptions() });
    }
    if (action === "external.jsa") {
      return out_({ success: true, data: ExternalAPI.submitJsa(payload) });
    }

    if (action === "auth.logout") {
      var logoutUser = Auth.require(token);
      return out_({ success: true, data: Auth.logout(token, logoutUser) });
    }

    if (action === "audit.folders.list") {
      var folderListUser = Auth.require(token);
      Access.check(folderListUser, "audit.documents.list");
      return out_({ success: true, data: AuditDocumentAPI.listFolders() });
    }

    if (action === "audit.folder.create") {
      var folderCreateUser = Auth.require(token);
      Access.check(folderCreateUser, "audit.document.upload");
      return out_({ success: true, data: AuditDocumentAPI.createFolder(payload, folderCreateUser) });
    }

    if (action === "apar.inspection.photo") {
      var photoUser = Auth.require(token);
      Access.check(photoUser, "apar.list");
      return out_({ success: true, data: APARAPI.getInspectionPhoto(payload, photoUser) });
    }

    var user = Auth.require(token);
    Access.check(user, action);

    if (action === "riksa.schedule.list") {
      return out_({ success: true, data: RiksaUjiAPI.list() });
    }

    if (action === "riksa.equipment.list") {
      return out_({ success: true, data: RiksaUjiAPI.listEquipment() });
    }

    if (action === "riksa.equipment.create") {
      return out_({ success: true, data: RiksaUjiAPI.createEquipment(payload, user) });
    }

    if (action === "riksa.actual.save") {
      return out_({ success: true, data: RiksaUjiAPI.saveActual(payload, user) });
    }

    if (action === "apar.list") {
      return out_({ success: true, data: APARAPI.list() });
    }

    if (action === "apar.equipment.create") {
      return out_({ success: true, data: APARAPI.createEquipment(payload, user) });
    }

    if (action === "apar.layout.get") {
      return out_({ success: true, data: APARAPI.getLayout(payload) });
    }

    if (action === "apar.inventory.import") {
      return out_({ success: true, data: APARAPI.importLayoutInventory(user) });
    }

    if (action === "apar.demo.cleanup") {
      return out_({ success: true, data: APARAPI.cleanupDemoData(user) });
    }

    if (action === "apar.demo.seed") {
      return out_({ success: true, data: APARAPI.seedDemo(user) });
    }

    if (action === "apar.equipment.update") {
      return out_({ success: true, data: APARAPI.updateEquipment(payload, user) });
    }

    if (action === "apar.actual.save") {
      return out_({ success: true, data: APARAPI.saveActual(payload, user) });
    }

    if (action === "tracking.status.update") {
      return out_({ success: true, data: TrackingAPI.updateStatus(payload, user) });
    }

    if (action === "tracking.delete") {
      return out_({ success: true, data: TrackingAPI.deleteRecord(payload, user) });
    }

    if (action === "hse.report.list") {
      return out_({ success: true, data: HSEReportsAPI.list() });
    }

    if (action === "hse.report.save") {
      return out_({ success: true, data: HSEReportsAPI.save(payload, user) });
    }

    if (action === "safety.inspection.list") {
      return out_({ success: true, data: SafetyInspectionAPI.list() });
    }

    if (action === "safety.inspection.save") {
      return out_({ success: true, data: SafetyInspectionAPI.save(payload, user) });
    }

    if (action === "safety.inspection.photo") {
      return out_({ success: true, data: SafetyInspectionAPI.photo(payload) });
    }

    if (action === "issues.list") {
      return out_({ success: true, data: IssueAPI.list() });
    }

    if (action === "issues.save") {
      return out_({ success: true, data: IssueAPI.save(payload, user) });
    }

    if (action === "issues.status.update") {
      return out_({ success: true, data: IssueAPI.updateStatus(payload, user) });
    }

    if (action === "issues.evidence.get") {
      return out_({ success: true, data: IssueAPI.getEvidence(payload, user) });
    }

    if (action === "hiradc.documents.list") {
      return out_({ success: true, data: HIRADCUploadAPI.listDocuments() });
    }

    if (action === "hiradc.document.get") {
      return out_({ success: true, data: HIRADCUploadAPI.get(payload) });
    }

    if (action === "hiradc.document.upload") {
      return out_({ success: true, data: HIRADCUploadAPI.upload(payload, user) });
    }

    if (action === "audit.documents.list") {
      return out_({ success: true, data: AuditDocumentAPI.list() });
    }

    if (action === "audit.document.get") {
      return out_({ success: true, data: AuditDocumentAPI.get(payload) });
    }

    if (action === "audit.document.upload") {
      return out_({ success: true, data: AuditDocumentAPI.upload(payload, user) });
    }

    if (action === "jsa.list") {
      return out_({ success: true, data: JobSafetyAPI.list(user) });
    }

    if (action === "jsa.save") {
      return out_({ success: true, data: JobSafetyAPI.save(payload, user) });
    }

    if (action === "jsa.submit") {
      return out_({ success: true, data: JobSafetyAPI.submit(payload, user) });
    }

    if (action === "jsa.review") {
      return out_({ success: true, data: JobSafetyAPI.review(payload, user) });
    }

    if (action === "sika.issue") {
      return out_({ success: true, data: JobSafetyAPI.issuePermit(payload, user) });
    }

    if (action === "sika.close") {
      return out_({ success: true, data: JobSafetyAPI.closePermit(payload, user) });
    }

    return out_({ success: true, data: Router.run(action, payload, user) });
  } catch (error) {
    return out_({
      success: false,
      error: {
        code: error.code || "ERROR",
        message: error.message || "Server error"
      }
    });
  }
}

function out_(value) {
  return ContentService.createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}

function err_(code, message) {
  var error = new Error(message);
  error.code = code;
  return error;
}
