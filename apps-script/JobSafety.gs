var HSE = typeof HSE === "undefined" ? { SCHEMA: {} } : HSE;
HSE.SCHEMA = HSE.SCHEMA || {};

var JSA_TABLE = "HSE_JSA_REGISTER";
var SIKA_TABLE = "HSE_SIKA_PERMITS";

var JobSafetyAPI = {
  list: function (user) {
    jobSafetyEnsureSchemas_();
    var internal = user.role === "HSE" || user.role === "ADMIN";
    var permits = {};
    DB.all(SIKA_TABLE).forEach(function (row) {
      permits[String(row.jsa_id)] = Object.assign(
        jobSafetyDecode_(row.permit_json, "permit_json"),
        {
          permit_id: String(row.permit_id || ""),
          status: String(row.status || "")
        }
      );
    });

    return DB.all(JSA_TABLE)
      .filter(function (row) {
        return internal || String(row.created_by) === String(user.user_id);
      })
      .map(function (row) {
        return {
          jsa_id: String(row.jsa_id || ""),
          jsa_no: String(row.jsa_no || ""),
          status: String(row.status || "DRAFT"),
          created_by: String(row.created_by || ""),
          created_at: row.created_at || "",
          updated_at: row.updated_at || "",
          review_comment: String(row.review_comment || ""),
          jsa: jobSafetyDecode_(row.jsa_json, "jsa_json"),
          permit: permits[String(row.jsa_id)] || null
        };
      })
      .sort(function (left, right) {
        return String(right.updated_at).localeCompare(String(left.updated_at));
      });
  },

  save: function (payload, user) {
    jobSafetyEnsureSchemas_();
    payload = payload || {};
    var jsa = jobSafetyNormalizeJsa_(payload.jsa);
    var jsaId = String(payload.jsa_id || "").trim();
    var matches = jsaId ? DB.find(JSA_TABLE, "jsa_id", jsaId) : [];
    if (jsaId && matches.length !== 1) {
      throw err_("NOT_FOUND", "JSA was not found or is not unique");
    }

    var existing = matches[0] || null;
    if (existing && ["DRAFT", "NEEDS_REVISION"].indexOf(String(existing.status)) < 0) {
      throw err_("STATE", "Only a draft or returned JSA can be edited");
    }
    if (
      existing &&
      String(existing.created_by) !== String(user.user_id) &&
      user.role !== "ADMIN" &&
      user.role !== "HSE"
    ) {
      throw err_("FORBIDDEN", "Only the JSA owner or HSE can edit this record");
    }

    var now = new Date().toISOString();
    var record = {
      jsa_id: existing ? existing.jsa_id : "JSA-" + Utilities.getUuid(),
      jsa_no: existing ? existing.jsa_no : jobSafetyNewNumber_(
        JSA_TABLE,
        jsa.jobDate || Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd"),
        "jsa_no",
        "JSA-SKF"
      ),
      jsa_json: JSON.stringify(jsa),
      status: existing ? existing.status : "DRAFT",
      review_comment: existing ? existing.review_comment : "",
      created_by: existing ? existing.created_by : user.user_id,
      created_at: existing ? existing.created_at : now,
      updated_at: now
    };

    if (existing) {
      DB.update(JSA_TABLE, "jsa_id", record.jsa_id, record);
    } else {
      DB.add(JSA_TABLE, record);
    }
    Audit.write(user.user_id, "JSA", existing ? "UPDATE" : "CREATE", record.jsa_id, {
      jsa_no: record.jsa_no
    });
    return jobSafetyDecodeJsaRow_(record);
  },

  submit: function (payload, user) {
    jobSafetyEnsureSchemas_();
    var row = jobSafetyGetJsa_(payload && payload.jsa_id);
    jobSafetyRequireOwnerOrHse_(row, user);
    if (["DRAFT", "NEEDS_REVISION"].indexOf(String(row.status)) < 0) {
      throw err_("STATE", "Only a draft or returned JSA can be submitted");
    }
    var jsa = jobSafetyDecode_(row.jsa_json, "jsa_json");
    jobSafetyValidateReadyJsa_(jsa);
    var now = new Date().toISOString();
    row.status = "SUBMITTED";
    row.review_comment = "";
    row.updated_at = now;
    DB.update(JSA_TABLE, "jsa_id", row.jsa_id, row);
    Audit.write(user.user_id, "JSA", "SUBMIT", row.jsa_id, { jsa_no: row.jsa_no });
    return jobSafetyDecodeJsaRow_(row);
  },

  review: function (payload, user) {
    jobSafetyRequireHse_(user);
    jobSafetyEnsureSchemas_();
    var row = jobSafetyGetJsa_(payload && payload.jsa_id);
    if (String(row.status) !== "SUBMITTED") {
      throw err_("STATE", "Only a submitted JSA can be returned for revision");
    }
    var comment = jobSafetyText_(payload.comment, "comment", 1500);
    if (!comment) {
      throw err_("VALIDATION", "A review comment is required");
    }
    row.status = "NEEDS_REVISION";
    row.review_comment = comment;
    row.updated_at = new Date().toISOString();
    DB.update(JSA_TABLE, "jsa_id", row.jsa_id, row);
    Audit.write(user.user_id, "JSA", "RETURN_FOR_REVISION", row.jsa_id, {
      jsa_no: row.jsa_no
    });
    return jobSafetyDecodeJsaRow_(row);
  },

  issuePermit: function (payload, user) {
    jobSafetyRequireHse_(user);
    jobSafetyEnsureSchemas_();
    payload = payload || {};
    var row = jobSafetyGetJsa_(payload.jsa_id);
    if (String(row.status) !== "SUBMITTED") {
      throw err_("STATE", "Only a submitted JSA can receive a SIKA permit");
    }
    if (DB.find(SIKA_TABLE, "jsa_id", row.jsa_id).length) {
      throw err_("DUPLICATE", "A SIKA permit has already been issued for this JSA");
    }

    var permit = jobSafetyNormalizePermit_(payload.permit);
    var issueDate = permit.issueDate || Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone(),
      "yyyy-MM-dd"
    );
    permit.issueDate = issueDate;
    permit.permitNo = jobSafetyNewNumber_(SIKA_TABLE, issueDate, "permit_no", "SIKA-SKF");
    permit.status = "OPEN";
    permit.issuedBy = String(user.full_name || user.username || user.user_id || "");
    permit.issuedAt = new Date().toISOString();

    var record = {
      permit_id: "SIKA-" + Utilities.getUuid(),
      jsa_id: row.jsa_id,
      permit_no: permit.permitNo,
      permit_json: JSON.stringify(permit),
      status: "OPEN",
      issued_by: user.user_id,
      created_at: permit.issuedAt,
      updated_at: permit.issuedAt
    };
    DB.add(SIKA_TABLE, record);

    row.status = "PERMIT_ISSUED";
    row.review_comment = "";
    row.updated_at = record.updated_at;
    DB.update(JSA_TABLE, "jsa_id", row.jsa_id, row);
    Audit.write(user.user_id, "SIKA", "ISSUE", record.permit_id, {
      permit_no: record.permit_no,
      jsa_no: row.jsa_no
    });
    return {
      jsa_id: row.jsa_id,
      jsa_no: row.jsa_no,
      status: row.status,
      permit: permit
    };
  },

  closePermit: function (payload, user) {
    jobSafetyRequireHse_(user);
    jobSafetyEnsureSchemas_();
    var permitId = String(payload && payload.permit_id || "").trim();
    var matches = permitId ? DB.find(SIKA_TABLE, "permit_id", permitId) : [];
    if (matches.length !== 1) {
      throw err_("NOT_FOUND", "SIKA permit was not found or is not unique");
    }
    var row = matches[0];
    if (String(row.status) !== "OPEN") {
      throw err_("STATE", "Only an open SIKA permit can be closed");
    }

    var completion = payload.completion || {};
    if (["COMPLETED", "CONTINUED"].indexOf(String(completion.outcome || "")) < 0) {
      throw err_("VALIDATION", "A valid work completion outcome is required");
    }
    var permit = jobSafetyDecode_(row.permit_json, "permit_json");
    permit.completion = {
      outcome: String(completion.outcome),
      date: jobSafetyValidateDate_(completion.date, "completion.date"),
      time: jobSafetyText_(completion.time, "completion.time", 10),
      reportedBy: jobSafetyText_(completion.reportedBy, "completion.reportedBy", 120),
      approvedBy: String(user.full_name || user.username || user.user_id || ""),
      notes: jobSafetyText_(completion.notes, "completion.notes", 1000)
    };
    permit.status = "CLOSED";
    var now = new Date().toISOString();
    DB.update(SIKA_TABLE, "permit_id", row.permit_id, {
      permit_id: row.permit_id,
      jsa_id: row.jsa_id,
      permit_no: row.permit_no,
      permit_json: JSON.stringify(permit),
      status: "CLOSED",
      issued_by: row.issued_by,
      created_at: row.created_at,
      updated_at: now
    });
    Audit.write(user.user_id, "SIKA", "CLOSE", row.permit_id, {
      permit_no: row.permit_no,
      outcome: permit.completion.outcome
    });
    return permit;
  }
};

function jobSafetyEnsureSchemas_() {
  var schemas = {};
  schemas[JSA_TABLE] = [
    "jsa_id", "jsa_no", "jsa_json", "status", "review_comment",
    "created_by", "created_at", "updated_at"
  ];
  schemas[SIKA_TABLE] = [
    "permit_id", "jsa_id", "permit_no", "permit_json", "status",
    "issued_by", "created_at", "updated_at"
  ];

  Object.keys(schemas).forEach(function (table) {
    var headers = schemas[table];
    var existing = HSE.SCHEMA[table];
    if (existing && existing.join("|") !== headers.join("|")) {
      throw err_("SCHEMA", "Header definition mismatch: " + table);
    }
    HSE.SCHEMA[table] = headers;
    var sheet = ss_().getSheetByName(table) || ss_().insertSheet(table);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      var current = sheet.getRange(1, 1, 1, headers.length).getValues()[0].map(String);
      if (current.join("|") !== headers.join("|")) {
        throw err_("SCHEMA", "Header mismatch: " + table);
      }
    }
    sheet.setFrozenRows(1);
  });
}

function jobSafetyNormalizeJsa_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw err_("VALIDATION", "JSA data must be an object");
  }
  var workTypes = jobSafetyList_(input.workTypes, "workTypes", 10, 80);
  var allowedTypes = [
    "Kerja panas", "Kerja dingin", "Galian", "Ruang terbatas",
    "Instalasi listrik atau mesin", "Bekerja di ketinggian", "Lain-lain"
  ];
  if (workTypes.some(function (item) { return allowedTypes.indexOf(item) < 0; })) {
    throw err_("VALIDATION", "workTypes contains an unsupported type");
  }

  var workers = jobSafetyList_(input.workers, "workers", 30, 120);
  var steps = input.steps;
  if (!Array.isArray(steps) || steps.length > 30) {
    throw err_("VALIDATION", "steps must contain no more than 30 entries");
  }
  steps = steps.map(function (step, index) {
    step = step || {};
    return {
      stage: jobSafetyText_(step.stage, "steps[" + index + "].stage", 500),
      hazard: jobSafetyText_(step.hazard, "steps[" + index + "].hazard", 1000),
      control: jobSafetyText_(step.control, "steps[" + index + "].control", 1000),
      responsible: jobSafetyText_(step.responsible, "steps[" + index + "].responsible", 120)
    };
  });

  var signoffs = input.signoffs || {};
  return {
    jobName: jobSafetyText_(input.jobName, "jobName", 250),
    certification: jobSafetyText_(input.certification, "certification", 250),
    workTypes: workTypes,
    otherWorkType: jobSafetyText_(input.otherWorkType, "otherWorkType", 250),
    company: jobSafetyText_(input.company, "company", 200),
    workers: workers,
    jobDate: input.jobDate ? jobSafetyValidateDate_(input.jobDate, "jobDate") : "",
    location: jobSafetyText_(input.location, "location", 250),
    steps: steps,
    signoffs: {
      personInCharge: jobSafetyText_(signoffs.personInCharge, "signoffs.personInCharge", 120),
      supervisor: jobSafetyText_(signoffs.supervisor, "signoffs.supervisor", 120),
      processOwner: jobSafetyText_(signoffs.processOwner, "signoffs.processOwner", 120),
      positions: {
        personInCharge: jobSafetyText_(signoffs.positions && signoffs.positions.personInCharge, "position", 120),
        supervisor: jobSafetyText_(signoffs.positions && signoffs.positions.supervisor, "position", 120),
        processOwner: jobSafetyText_(signoffs.positions && signoffs.positions.processOwner, "position", 120)
      }
    },
    sika: input.sika ? jobSafetyNormalizeSikaJsa_(input.sika) : null
  };
}

function jobSafetyValidateReadyJsa_(jsa) {
  ["jobName", "company", "location", "jobDate"].forEach(function (field) {
    if (!jsa[field]) throw err_("VALIDATION", field + " is required before submission");
  });
  if (
    (!jsa.workTypes.length && !(jsa.sika && jsa.sika.otherWorkType)) ||
    !jsa.workers.length
  ) {
    throw err_("VALIDATION", "Select at least one work type and enter one worker");
  }
  if (jsa.sika) {
    jobSafetyValidateLocalDateTime_(jsa.sika.jobStart, "jobStart");
    jobSafetyValidateLocalDateTime_(jsa.sika.jobEnd, "jobEnd");
    if (jsa.sika.jobEnd < jsa.sika.jobStart) {
      throw err_("VALIDATION", "Job end cannot be earlier than job start");
    }
    if (!jsa.sika.hazards.length && !jsa.sika.otherHazard) {
      throw err_("VALIDATION", "Select or describe at least one potential hazard");
    }
    if (!jsa.sika.workerDetails.some(function (worker) { return worker.name; })) {
      throw err_("VALIDATION", "Enter at least one named worker in the SIKA worker list");
    }
    return;
  }
  if (!jsa.steps.length || jsa.steps.some(function (step) {
    return !step.stage || !step.hazard || !step.control || !step.responsible;
  })) {
    throw err_("VALIDATION", "Each JSA step needs a task, hazard, control, and responsible person");
  }
}

function jobSafetyNormalizeSikaJsa_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw err_("VALIDATION", "SIKA JSA data must be an object");
  }
  var allowedWorkTypes = [
    "Kerja panas (hot work)", "Kerja dingin (cold work)", "Galian (excavation)",
    "Ruang terbatas (confined space)", "Instalasi listrik / mesin",
    "Bekerja di ketinggian", "Pengangkatan (lifting)"
  ];
  var allowedHazards = [
    "Tekanan gas", "Ledakan", "Kebakaran", "Arus listrik", "Kebisingan",
    "Korosif", "Radiasi", "Keracunan", "Kekurangan oksigen", "Bahaya terjepit",
    "Bahaya jatuh", "Perancah", "Peralatan bergerak", "Pengangkatan beban",
    "Cuaca", "Terpeleset", "Kecelakaan lalu lintas", "Tumpahan B3/LB3",
    "Iritasi kulit/mata", "Kejatuhan/tertimpa benda", "Permukaan panas/percikan",
    "Benda tajam/berputar", "Debu/asap las"
  ];
  var allowedPpe = [
    "Helm Safety", "Sepatu Safety", "Kacamata Safety", "Sarung Safety",
    "Pelindung Telinga", "Masker/respirator", "Pelindung Wajah/las",
    "Full Body Harness", "Alat Bantu Pernapasan", "Apron/baju pelindung",
    "Rompi Reflektif"
  ];
  var allowedRequirements = [
    "Job Safety Analysis", "Rencana HSE", "Toolbox Meeting", "APAR (pemadam api)",
    "Kepesertaan BPJS TK", "MSDS/SDS bahan kimia", "Alat Kerja Layak Pakai",
    "Pembatas dan Rambu", "Fire Watch", "Stand by Man", "Scaffolding Diperiksa",
    "Ventilasi", "LOTO", "Grounding", "Pembilasan Dengan Air", "Pasokan Udara",
    "Inert Purging", "Sertifikat Kompetensi"
  ];
  var workTypes = jobSafetyList_(input.workTypes || [], "sika.workTypes", 10, 100);
  var hazards = jobSafetyList_(input.hazards || [], "sika.hazards", 30, 120);
  var ppe = jobSafetyList_(input.ppe || [], "sika.ppe", 20, 120);
  var requirements = jobSafetyList_(input.requirements || [], "sika.requirements", 25, 120);
  if (
    workTypes.some(function (item) { return allowedWorkTypes.indexOf(item) < 0; }) ||
    hazards.some(function (item) { return allowedHazards.indexOf(item) < 0; }) ||
    ppe.some(function (item) { return allowedPpe.indexOf(item) < 0; }) ||
    requirements.some(function (item) { return allowedRequirements.indexOf(item) < 0; })
  ) {
    throw err_("VALIDATION", "SIKA JSA contains an unsupported checklist item");
  }

  var gas = input.gasMeasurement || {};
  var emergency = input.emergency || {};
  var approvals = input.approvals || {};
  var stoppage = input.stoppage || {};
  var completion = input.completion || {};
  var workerDetails = input.workerDetails || [];
  if (!Array.isArray(workerDetails) || workerDetails.length > 8) {
    throw err_("VALIDATION", "SIKA JSA supports up to 8 workers");
  }
  workerDetails = workerDetails.map(function (worker, index) {
    worker = worker || {};
    return {
      name: jobSafetyText_(worker.name, "workerDetails[" + index + "].name", 120),
      position: jobSafetyText_(worker.position, "workerDetails[" + index + "].position", 120),
      idNumber: jobSafetyText_(worker.idNumber, "workerDetails[" + index + "].idNumber", 80)
    };
  });

  var validations = input.dailyValidations || [];
  if (!Array.isArray(validations) || validations.length > 7) {
    throw err_("VALIDATION", "SIKA JSA supports up to 7 daily validations");
  }
  validations = validations.map(function (item, index) {
    item = item || {};
    var date = item.date ? jobSafetyValidateDate_(item.date, "dailyValidations[" + index + "].date") : "";
    return {
      date: date,
      time: jobSafetyText_(item.time, "dailyValidations[" + index + "].time", 10),
      validator: jobSafetyText_(item.validator, "dailyValidations[" + index + "].validator", 120),
      recipient: jobSafetyText_(item.recipient, "dailyValidations[" + index + "].recipient", 120),
      overtimeUntil: jobSafetyText_(item.overtimeUntil, "dailyValidations[" + index + "].overtimeUntil", 10),
      hseSignature: jobSafetyText_(item.hseSignature, "dailyValidations[" + index + "].hseSignature", 120),
      vendorSignature: jobSafetyText_(item.vendorSignature, "dailyValidations[" + index + "].vendorSignature", 120)
    };
  });

  return {
    jsaNumber: jobSafetyText_(input.jsaNumber, "sika.jsaNumber", 120),
    jobStart: jobSafetyText_(input.jobStart, "sika.jobStart", 30),
    jobEnd: jobSafetyText_(input.jobEnd, "sika.jobEnd", 30),
    workTypes: workTypes,
    otherWorkType: jobSafetyText_(input.otherWorkType, "sika.otherWorkType", 250),
    hazards: hazards,
    otherHazard: jobSafetyText_(input.otherHazard, "sika.otherHazard", 1000),
    ppe: ppe,
    otherPpe: jobSafetyText_(input.otherPpe, "sika.otherPpe", 250),
    requirements: requirements,
    otherRequirement: jobSafetyText_(input.otherRequirement, "sika.otherRequirement", 500),
    gasMeasurement: {
      oxygen: jobSafetyText_(gas.oxygen, "gasMeasurement.oxygen", 30),
      lel: jobSafetyText_(gas.lel, "gasMeasurement.lel", 30),
      h2s: jobSafetyText_(gas.h2s, "gasMeasurement.h2s", 30),
      co: jobSafetyText_(gas.co, "gasMeasurement.co", 30),
      officer: jobSafetyText_(gas.officer, "gasMeasurement.officer", 120),
      time: jobSafetyText_(gas.time, "gasMeasurement.time", 10)
    },
    emergency: {
      contact: jobSafetyText_(emergency.contact, "emergency.contact", 120),
      assemblyPoint: jobSafetyText_(emergency.assemblyPoint, "emergency.assemblyPoint", 250),
      notes: jobSafetyText_(emergency.notes, "emergency.notes", 500)
    },
    workerDetails: workerDetails,
    approvals: {
      vendor: jobSafetyNormalizeApproval_(approvals.vendor, "approvals.vendor"),
      processOwner: jobSafetyNormalizeApproval_(approvals.processOwner, "approvals.processOwner"),
      hse: jobSafetyNormalizeApproval_(approvals.hse, "approvals.hse")
    },
    dailyValidations: validations,
    stoppage: {
      reason: jobSafetyText_(stoppage.reason, "stoppage.reason", 500),
      dateTime: jobSafetyText_(stoppage.dateTime, "stoppage.dateTime", 30),
      stoppedBy: jobSafetyText_(stoppage.stoppedBy, "stoppage.stoppedBy", 120)
    },
    completion: {
      completed: completion.completed === true,
      continuedWithNewPermit: completion.continuedWithNewPermit === true,
      areaClean: completion.areaClean === true,
      equipmentRemoved: completion.equipmentRemoved === true,
      dateTime: jobSafetyText_(completion.dateTime, "completion.dateTime", 30),
      reportedBy: jobSafetyText_(completion.reportedBy, "completion.reportedBy", 120),
      approvedBy: jobSafetyText_(completion.approvedBy, "completion.approvedBy", 120)
    }
  };
}

function jobSafetyNormalizeApproval_(input, field) {
  input = input || {};
  return {
    name: jobSafetyText_(input.name, field + ".name", 120),
    position: jobSafetyText_(input.position, field + ".position", 120),
    dateTime: jobSafetyText_(input.dateTime, field + ".dateTime", 30)
  };
}

function jobSafetyValidateLocalDateTime_(value, field) {
  var match = String(value || "").match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/);
  if (!match) throw err_("VALIDATION", field + " must use YYYY-MM-DDTHH:mm format");
  jobSafetyValidateDate_(match[1], field);
  if (Number(match[2]) > 23 || Number(match[3]) > 59) {
    throw err_("VALIDATION", field + " is not a valid date and time");
  }
}

function jobSafetyNormalizePermit_(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw err_("VALIDATION", "SIKA permit data must be an object");
  }
  var allowedWorkTypes = [
    "Kerja panas", "Kerja dingin", "Galian", "Ruang terbatas",
    "Instalasi listrik atau mesin", "Bekerja di ketinggian", "Lain-lain"
  ];
  var allowedHazards = [
    "Tekanan gas", "Ledakan", "Kebakaran", "Arus listrik", "Cuaca",
    "Kebisingan", "Korosif", "Radiasi", "Peralatan bergerak",
    "Bahaya jatuh", "Kekurangan oksigen", "Bahaya terjepit", "Keracunan",
    "Pengangkatan", "Perancah", "Pekerjaan pihak ke-3"
  ];
  var allowedRequirements = [
    "Job Safety Analysis", "Rencana HSE", "Pemadam Api",
    "Kelengkapan dan kesiapan alat kerja", "Pasokan udara", "Ventilasi",
    "Scaffolding", "APD", "Inert purging", "Stand by man",
    "Full body harness", "Pengawasan", "Pembatas",
    "Alat bantu pernafasan", "Pengukuran gas", "Pembilasan dengan air",
    "Grounding", "Persyaratan lainnya"
  ];
  var permit = {
    jobName: jobSafetyText_(input.jobName, "jobName", 250),
    company: jobSafetyText_(input.company, "company", 200),
    location: jobSafetyText_(input.location, "location", 250),
    description: jobSafetyText_(input.description, "description", 1500),
    startDate: jobSafetyValidateDate_(input.startDate, "startDate"),
    endDate: jobSafetyValidateDate_(input.endDate, "endDate"),
    workTypes: jobSafetyList_(input.workTypes, "workTypes", 10, 80),
    workers: jobSafetyList_(input.workers, "workers", 30, 120),
    hazards: jobSafetyList_(input.hazards, "hazards", 25, 120),
    otherHazard: jobSafetyText_(input.otherHazard, "otherHazard", 1000),
    requirements: jobSafetyList_(input.requirements, "requirements", 20, 120),
    otherRequirement: jobSafetyText_(input.otherRequirement, "otherRequirement", 500),
    supervision: jobSafetyText_(input.supervision, "supervision", 250),
    restriction: jobSafetyText_(input.restriction, "restriction", 250),
    applicantName: jobSafetyText_(input.applicantName, "applicantName", 120),
    processOwner: jobSafetyText_(input.processOwner, "processOwner", 120),
    hseApprover: jobSafetyText_(input.hseApprover, "hseApprover", 120),
    fieldValidation: jobSafetyText_(input.fieldValidation, "fieldValidation", 1000)
  };
  if (permit.endDate < permit.startDate) {
    throw err_("VALIDATION", "endDate cannot be earlier than startDate");
  }
  if (
    !permit.jobName ||
    !permit.company ||
    !permit.location ||
    !permit.description ||
    !permit.applicantName
  ) {
    throw err_("VALIDATION", "Job, vendor, location, description, and applicant are required");
  }
  if (
    permit.workTypes.some(function (item) { return allowedWorkTypes.indexOf(item) < 0; }) ||
    permit.hazards.some(function (item) { return allowedHazards.indexOf(item) < 0; }) ||
    permit.requirements.some(function (item) { return allowedRequirements.indexOf(item) < 0; })
  ) {
    throw err_("VALIDATION", "SIKA contains an unsupported work type, hazard, or requirement");
  }
  if (!permit.workTypes.length || !permit.requirements.length) {
    throw err_("VALIDATION", "Select at least one work type and one permit requirement");
  }
  return permit;
}

function jobSafetyList_(value, field, maxItems, maxLength) {
  if (!Array.isArray(value)) throw err_("VALIDATION", field + " must be a list");
  if (value.length > maxItems) throw err_("VALIDATION", field + " has too many entries");
  return value.map(function (item, index) {
    return jobSafetyText_(item, field + "[" + index + "]", maxLength);
  }).filter(Boolean);
}

function jobSafetyText_(value, field, maxLength) {
  if (value !== undefined && value !== null && typeof value !== "string") {
    throw err_("VALIDATION", field + " must be text");
  }
  var text = String(value || "").trim();
  if (text.length > maxLength) throw err_("VALIDATION", field + " exceeds the maximum length");
  return text;
}

function jobSafetyValidateDate_(value, field) {
  var date = String(value || "").trim();
  var match = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) throw err_("VALIDATION", field + " must use YYYY-MM-DD format");
  var parsed = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (
    parsed.getUTCFullYear() !== Number(match[1]) ||
    parsed.getUTCMonth() !== Number(match[2]) - 1 ||
    parsed.getUTCDate() !== Number(match[3])
  ) {
    throw err_("VALIDATION", field + " is not a valid date");
  }
  return date;
}

function jobSafetyNewNumber_(table, date, numberField, suffix) {
  var month = date.slice(5, 7);
  var year = date.slice(0, 4);
  var roman = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"][Number(month) - 1];
  if (!roman) throw err_("VALIDATION", "A valid date is required to generate a document number");
  var marker = "/" + suffix + "/" + roman + "/" + year;
  var highest = DB.all(table).reduce(function (current, row) {
    var number = String(row[numberField] || "");
    if (number.slice(-marker.length) !== marker) return current;
    var serial = Number(number.slice(0, number.indexOf("/")));
    return isFinite(serial) && serial > current ? serial : current;
  }, 0);
  return String(highest + 1).padStart(3, "0") + marker;
}

function jobSafetyGetJsa_(jsaId) {
  var id = String(jsaId || "").trim();
  var matches = id ? DB.find(JSA_TABLE, "jsa_id", id) : [];
  if (matches.length !== 1) throw err_("NOT_FOUND", "JSA was not found or is not unique");
  return matches[0];
}

function jobSafetyRequireHse_(user) {
  if (!user || ["HSE", "ADMIN"].indexOf(String(user.role)) < 0) {
    throw err_("FORBIDDEN", "Only HSE can approve or close a SIKA permit");
  }
}

function jobSafetyRequireOwnerOrHse_(row, user) {
  if (
    String(row.created_by) !== String(user.user_id) &&
    ["HSE", "ADMIN"].indexOf(String(user.role)) < 0
  ) {
    throw err_("FORBIDDEN", "Only the JSA owner or HSE can submit this record");
  }
}

function jobSafetyDecode_(json, field) {
  try {
    var value = JSON.parse(String(json || ""));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid object");
    return value;
  } catch (error) {
    throw err_("DATA", "Stored " + field + " is not valid JSON");
  }
}

function jobSafetyDecodeJsaRow_(row) {
  return {
    jsa_id: String(row.jsa_id || ""),
    jsa_no: String(row.jsa_no || ""),
    status: String(row.status || ""),
    created_by: String(row.created_by || ""),
    created_at: row.created_at || "",
    updated_at: row.updated_at || "",
    review_comment: String(row.review_comment || ""),
    jsa: jobSafetyDecode_(row.jsa_json, "jsa_json")
  };
}
