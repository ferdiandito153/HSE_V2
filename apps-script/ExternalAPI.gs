var ExternalAPI = {
  externalUser_: function () {
    return { user_id: "EXTERNAL", role: "HSE", full_name: "External Form", username: "EXTERNAL" };
  },

  submitHseReport: function (payload) {
    payload = payload || {};

    var reporter = String(payload.reporter || "").trim();
    var date = String(payload.date || "").trim();
    var location = String(payload.location || "").trim();
    var department = String(payload.department || "").trim();
    var description = String(payload.description || "").trim();
    var reportTypes = Array.isArray(payload.reportTypes) ? payload.reportTypes : [];
    if (!reporter || !date || !location || !department || !description || !reportTypes.length) {
      throw err_("VALIDATION", "Semua field wajib harus diisi");
    }

    var chronology = description;
    var immediateAction = String(payload.immediateAction || "").trim();
    if (immediateAction) {
      chronology += "\n\nTindakan sementara yang sudah dilakukan: " + immediateAction;
    }

    return HSEReportsAPI.save({
      event_id: "",
      report: {
        reportTypes: reportTypes,
        location: location,
        occurrenceDate: date,
        shift: String(payload.shift || ""),
        victim: String(payload.victimName || reporter),
        department: department,
        chronology: chronology,
        employeeNumber: "",
        employmentStatus: "",
        workInProgress: "",
        workEquipment: "",
        machine: "",
        material: "",
        heavyEquipment: "",
        witness: "",
        humanLoss: "",
        equipmentLoss: "",
        materialLoss: "",
        environmentalLoss: ""
      }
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
      finding: finding,
      hazardType: String(payload.hazardType || ""),
      correctiveAction: String(payload.correctiveAction || ""),
      recommendation: "",
      category: "",
      risk: "",
      pic: String(payload.pic || ""),
      dueDate: String(payload.dueDate || ""),
      status: "OPEN"
    }, ExternalAPI.externalUser_());
  },

  submitAparReport: function (payload) {
    payload = payload || {};

    var reporter = String(payload.reporter || "").trim();
    var date = String(payload.date || "").trim();
    var equipmentNo = String(payload.equipmentNo || "").trim();
    var location = String(payload.location || "").trim();
    var condition = String(payload.condition || "").trim();
    var notes = String(payload.notes || "").trim();
    if (!reporter || !date || !equipmentNo || !location || !condition || !notes) {
      throw err_("VALIDATION", "Semua field wajib harus diisi");
    }

    var equipment = ExternalAPI.findAparEquipment_(equipmentNo);
    if (!equipment) {
      throw err_("NOT_FOUND", "Nomor APAR tidak ditemukan: " + equipmentNo);
    }

    var actionTaken = String(payload.actionTaken || "").trim();
    var actualNotes = "[Laporan Operator: " + reporter + "] " + notes;
    if (actionTaken) {
      actualNotes += "\nTindakan yang sudah diambil: " + actionTaken;
    }
    if (String(equipment.actual_location || "") !== location) {
      actualNotes += "\nLokasi dilaporkan: " + location;
    }

    return APARAPI.saveActual({
      equipment_id: equipment.equipment_id,
      schedule_year: Number(date.slice(0, 4)),
      planned_date: date,
      actual_date: date,
      condition_status: condition,
      actual_notes: actualNotes
    }, ExternalAPI.externalUser_());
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
    var workerCount = Number(payload.workerCount || 0);
    var controlText = controls;
    if (ppe) controlText += "\nAPD / Peralatan K3: " + ppe;
    if (workerCount > 0) controlText += "\nJumlah pekerja: " + workerCount;

    var workers = [submitter];
    var supervisor = String(payload.supervisor || "").trim();
    if (supervisor && workers.indexOf(supervisor) < 0) {
      workers.push(supervisor);
    }

    return JobSafetyAPI.save({
      jsa_id: "",
      jsa: {
        jobName: jobDescription,
        certification: "",
        workTypes: ["Lain-lain"],
        otherWorkType: "Laporan operator melalui formulir eksternal",
        company: String(payload.company || "Internal"),
        workers: workers,
        jobDate: date,
        location: location,
        steps: [
          {
            stage: jobDescription,
            hazard: hazards,
            control: controlText,
            responsible: submitter
          }
        ],
        signoffs: {
          personInCharge: submitter,
          supervisor: supervisor,
          processOwner: "",
          positions: {
            personInCharge: "",
            supervisor: "",
            processOwner: ""
          }
        }
      }
    }, ExternalAPI.externalUser_());
  }
};
