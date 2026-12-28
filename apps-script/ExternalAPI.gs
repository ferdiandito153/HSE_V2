var ExternalAPI = {
  externalUser_: function () {
    return { user_id: "EXTERNAL", role: "HSE", full_name: "External Form", username: "EXTERNAL" };
  },

  hseReportOptions: function () {
    var master = Router.run("master.getAll", {}, ExternalAPI.externalUser_());
    if (!master || typeof master !== "object") {
      throw err_("DATA", "Master Data department/lokasi tidak tersedia");
    }
    return {
      departments: ExternalAPI.masterNames_(master.departments, "department_name"),
      locations: ExternalAPI.masterNames_(master.locations, "location_name")
    };
  },

  masterNames_: function (rows, nameField) {
    if (!Array.isArray(rows)) return [];
    var names = {};
    rows.forEach(function (row) {
      var active = String(row && row.is_active !== undefined ? row.is_active : "")
        .trim()
        .toLowerCase();
      if (["false", "0", "no", "n"].indexOf(active) >= 0) return;
      var name = String(row && row[nameField] || "").trim();
      if (name) names[name] = true;
    });
    return Object.keys(names).sort();
  },

  submitHseReport: function (payload) {
    payload = payload || {};

    var reportTypes = Array.isArray(payload.reportTypes) ? payload.reportTypes : [];
    var report = {
      reportTypes: reportTypes,
      location: String(payload.location || "").trim(),
      occurrenceDate: String(payload.occurrenceDate || payload.date || "").trim(),
      shift: String(payload.shift || ""),
      victim: String(payload.victim || payload.victimName || ""),
      employeeNumber: String(payload.employeeNumber || ""),
      department: String(payload.department || "").trim(),
      employmentStatus: String(payload.employmentStatus || ""),
      workInProgress: String(payload.workInProgress || ""),
      workEquipment: String(payload.workEquipment || ""),
      machine: String(payload.machine || ""),
      material: String(payload.material || ""),
      heavyEquipment: String(payload.heavyEquipment || ""),
      witness: String(payload.witness || ""),
      reportedBy: String(payload.reportedBy || payload.reporter || "").trim(),
      chronology: String(payload.chronology || payload.description || "").trim(),
      humanLoss: String(payload.humanLoss || ""),
      equipmentLoss: String(payload.equipmentLoss || ""),
      materialLoss: String(payload.materialLoss || ""),
      environmentalLoss: String(payload.environmentalLoss || "")
    };
    for (var index = 0; index < 6; index += 1) {
      report["signature" + index] = String(payload["signature" + index] || "");
    }
    if (
      !report.reportedBy ||
      !report.occurrenceDate ||
      !report.location ||
      !report.department ||
      !report.chronology ||
      !report.reportTypes.length
    ) {
      throw err_("VALIDATION", "Semua field wajib harus diisi");
    }

    var immediateAction = String(payload.immediateAction || "").trim();
    if (immediateAction) {
      report.chronology += "\n\nTindakan sementara yang sudah dilakukan: " + immediateAction;
    }

    return HSEReportsAPI.save({
      event_id: "",
      report: report
    }, ExternalAPI.externalUser_());
  },

  submitSafetyInspection: function (payload) {
    payload = payload || {};

    var inspector = String(payload.inspector || "").trim();
    var date = String(payload.date || "").trim();
    var department = String(payload.department || "").trim();
    var area = String(payload.area || "").trim();
    var finding = String(payload.finding || "").trim();
    if (!inspector || !date || !department || !area || !finding) {
      throw err_("VALIDATION", "Semua field wajib harus diisi");
    }

    return SafetyInspectionAPI.save({
      inspector: inspector,
      date: date,
      department: department,
      area: area,
      teamLead: String(payload.teamLead || ""),
      finding: finding,
      hazardType: String(payload.hazardType || ""),
      correctiveAction: String(payload.correctiveAction || ""),
      recommendation: "",
      category: "",
      risk: "",
      pic: String(payload.pic || ""),
      dueDate: "",
      status: "OPEN",
      reference: String(payload.reference || ""),
      resolvedMethod: String(payload.resolvedMethod || "Memperbaiki dan mengganti"),
      feedbackNote: "",
      feedbackDate: "",
      photoBefore: payload.photoBefore || null,
      photoAfter: payload.photoAfter || null
    }, ExternalAPI.externalUser_());
  },

  safetyInspectionOptions: function () {
    var areas = {};
    SafetyInspectionAPI.list().forEach(function (finding) {
      var area = String(finding.area || "").trim();
      if (area) areas[area] = true;
    });
    return { areas: Object.keys(areas).sort() };
  },

  aparOptions: function () {
    var result = APARAPI.list();
    var activeEquipment = result.equipment.filter(function (item) {
      var active = item.is_active;
      return active === true || active === 1 ||
        ["true", "1", "yes", "y"].indexOf(String(active).toLowerCase()) >= 0;
    });
    return {
      equipment: activeEquipment.map(function (item) {
        return {
          equipment_id: String(item.equipment_id || ""),
          equipment_no: String(item.equipment_no || ""),
          equipment_name: String(item.equipment_name || ""),
          actual_location: String(item.actual_location || ""),
          capacity: String(item.capacity || "")
        };
      }),
      schedules: result.schedules.map(function (schedule) {
        return {
          schedule_id: String(schedule.schedule_id || ""),
          equipment_id: String(schedule.equipment_id || ""),
          schedule_year: Number(schedule.schedule_year),
          planned_date: String(schedule.planned_date || ""),
          actual_date: String(schedule.actual_date || ""),
          status: String(schedule.status || "")
        };
      })
    };
  },

  submitAparReport: function (payload) {
    payload = payload || {};

    var reporter = String(payload.reporter || "").trim();
    var date = String(payload.actualDate || payload.date || "").trim();
    var equipmentId = String(payload.equipmentId || "").trim();
    var equipmentNo = String(payload.equipmentNo || "").trim();
    var condition = String(payload.condition || "").trim();
    var notes = String(payload.notes || "").trim();
    if (!reporter || !date || (!equipmentId && !equipmentNo) || !condition || !notes) {
      throw err_("VALIDATION", "Semua field wajib harus diisi");
    }

    var equipment = equipmentId
      ? ExternalAPI.findAparEquipmentById_(equipmentId)
      : ExternalAPI.findAparEquipment_(equipmentNo);
    if (!equipment) {
      throw err_("NOT_FOUND", "APAR yang dipilih tidak ditemukan atau tidak aktif");
    }

    var plannedDate = date;
    var scheduleId = String(payload.scheduleId || "");
    if (scheduleId && scheduleId !== "ADHOC") {
      var scheduleMatches = APARAPI.list().schedules.filter(function (schedule) {
        return String(schedule.schedule_id) === scheduleId &&
          String(schedule.equipment_id) === String(equipment.equipment_id);
      });
      if (scheduleMatches.length !== 1) {
        throw err_("NOT_FOUND", "Jadwal pemeriksaan APAR tidak ditemukan");
      }
      if (scheduleMatches[0].actual_date) {
        throw err_("STATE", "Jadwal APAR ini sudah diperiksa");
      }
      plannedDate = String(scheduleMatches[0].planned_date || "");
    }

    var actionTaken = String(payload.actionTaken || "").trim();
    var actualNotes = "[Laporan Operator: " + reporter + "] " + notes;
    if (actionTaken) {
      actualNotes += "\nTindakan yang sudah diambil: " + actionTaken;
    }
    var reportedLocation = String(payload.location || "").trim();
    if (reportedLocation && String(equipment.actual_location || "") !== reportedLocation) {
      actualNotes += "\nLokasi dilaporkan: " + reportedLocation;
    }

    return APARAPI.saveActual({
      equipment_id: equipment.equipment_id,
      schedule_year: Number(plannedDate.slice(0, 4)),
      planned_date: plannedDate,
      actual_date: date,
      condition_status: condition,
      actual_notes: actualNotes,
      evidencePhoto: payload.evidencePhoto || null
    }, ExternalAPI.externalUser_());
  },

  findAparEquipmentById_: function (equipmentId) {
    aparEnsureSchemas_();
    var matches = DB.find("APAR_EQUIPMENT", "equipment_id", equipmentId);
    if (matches.length > 1) {
      throw err_("DUPLICATE", "More than one APAR equipment uses " + equipmentId);
    }
    var equipment = matches[0] || null;
    if (equipment && !(
      equipment.is_active === true ||
      equipment.is_active === 1 ||
      ["true", "1", "yes", "y"].indexOf(String(equipment.is_active).toLowerCase()) >= 0
    )) {
      return null;
    }
    return equipment;
  },

  findAparEquipment_: function (equipmentNo) {
    aparEnsureSchemas_();
    var target = String(equipmentNo || "").trim().toLowerCase();
    var matches = DB.find("APAR_EQUIPMENT", "equipment_no", equipmentNo.trim());
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw err_("DUPLICATE", "More than one APAR equipment uses " + equipmentNo);
    }

    var candidates = DB.all("APAR_EQUIPMENT").filter(function (item) {
      return String(item.equipment_no || "").trim().toLowerCase() === target;
    });
    if (candidates.length > 1) {
      throw err_("DUPLICATE", "More than one APAR equipment uses " + equipmentNo);
    }
    return candidates[0] || null;
  },

  submitJsa: function (payload) {
    payload = payload || {};

    var jsa = payload.jsa;
    if (!jsa || typeof jsa !== "object" || Array.isArray(jsa)) {
      var submitter = String(payload.submitter || "").trim();
      var date = String(payload.date || "").trim();
      var jobDescription = String(payload.jobDescription || "").trim();
      var location = String(payload.location || "").trim();
      var hazards = String(payload.hazards || "").trim();
      var controls = String(payload.controls || "").trim();
      if (!submitter || !date || !jobDescription || !location || !hazards || !controls) {
        throw err_("VALIDATION", "Semua field wajib harus diisi");
      }

      var ppe = String(payload.ppe || "").trim();
      var controlText = controls;
      if (ppe) controlText += "\nAPD / Peralatan K3: " + ppe;
      var workers = [submitter];
      var supervisor = String(payload.supervisor || "").trim();
      if (supervisor && workers.indexOf(supervisor) < 0) workers.push(supervisor);
      jsa = {
        jobName: jobDescription,
        certification: "",
        workTypes: ["Lain-lain"],
        otherWorkType: "Laporan operator melalui formulir eksternal",
        company: String(payload.company || "Internal"),
        workers: workers,
        jobDate: date,
        location: location,
        steps: [{
          stage: jobDescription,
          hazard: hazards,
          control: controlText,
          responsible: submitter
        }],
        signoffs: {
          personInCharge: submitter,
          supervisor: supervisor,
          processOwner: "",
          positions: { personInCharge: "", supervisor: "", processOwner: "" }
        }
      };
    }

    var saved = JobSafetyAPI.save({ jsa_id: "", jsa: jsa }, ExternalAPI.externalUser_());
    return JobSafetyAPI.submit({ jsa_id: saved.jsa_id }, ExternalAPI.externalUser_());
  }
};
