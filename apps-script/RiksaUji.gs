var HSE = typeof HSE === "undefined" ? { SCHEMA: {} } : HSE;
HSE.SCHEMA = HSE.SCHEMA || {};

var RiksaUjiAPI = {
  listEquipment: function () {
    riksaUjiEnsureSchemas_();
    return DB.all("RIKSA_UJI_EQUIPMENT")
      .filter(function (equipment) {
        return equipment.is_active !== false &&
          String(equipment.is_active).toLowerCase() !== "false" &&
          String(equipment.is_active) !== "0";
      })
      .map(riksaUjiDecodeEquipment_);
  },

  createEquipment: function (payload, user) {
    riksaUjiEnsureSchemas_();
    if (!user || ["ADMIN", "HSE"].indexOf(String(user.role)) < 0) {
      throw err_("FORBIDDEN", "Only HSE or an admin can add Riksa Uji equipment");
    }
    payload = payload || {};

    var equipmentNo = String(payload.equipment_no || "").trim();
    var equipmentName = String(payload.equipment_name || "").trim();
    var brand = String(payload.brand || "").trim();
    var validity = String(payload.validity || "").trim();
    var capacity = String(payload.capacity || "").trim();
    var location = String(payload.actual_location || "").trim();
    var lastTest = String(payload.last_inspection_date || "").trim();

    if (!equipmentNo || !equipmentName || !location) {
      throw err_("VALIDATION", "equipment_no, equipment_name, and actual_location are required");
    }
    if (
      equipmentNo.length > 100 ||
      equipmentName.length > 200 ||
      brand.length > 150 ||
      validity.length > 100 ||
      capacity.length > 100 ||
      location.length > 200
    ) {
      throw err_("VALIDATION", "One or more equipment fields exceed the maximum length");
    }
    if (DB.find("RIKSA_UJI_EQUIPMENT", "equipment_no", equipmentNo).length) {
      throw err_("DUPLICATE", "Equipment number already exists");
    }
    if (lastTest) {
      riksaUjiValidateDate_(lastTest, "last_inspection_date");
    }

    var now = new Date().toISOString();
    var record = {
      equipment_id: "RUE-" + Utilities.getUuid(),
      equipment_no: equipmentNo,
      equipment_name: equipmentName,
      brand: brand,
      capacity: capacity,
      actual_location: location,
      notes: validity ? "Masa berlaku: " + validity : "",
      last_inspection_date: lastTest,
      is_active: true,
      created_at: now,
      updated_at: now
    };
    DB.add("RIKSA_UJI_EQUIPMENT", record);
    Audit.write(user.user_id, "RIKSA_UJI", "EQUIPMENT_CREATE", record.equipment_id, {
      equipment_no: equipmentNo,
      equipment_name: equipmentName
    });
    return riksaUjiDecodeEquipment_(record);
  },

  list: function () {
    riksaUjiEnsureSchemas_();

    var equipmentById = {};
    DB.all("RIKSA_UJI_EQUIPMENT").forEach(function (equipment) {
      equipmentById[String(equipment.equipment_id)] = equipment;
    });

    return DB.all("RIKSA_UJI_SCHEDULES").map(function (schedule) {
      var equipment = equipmentById[String(schedule.equipment_id)];
      if (!equipment) {
        throw err_("NOT_FOUND", "Equipment not found for schedule " + schedule.schedule_id);
      }

      var actualDate = riksaUjiDateOnly_(schedule.actual_date);
      return {
        schedule_id: String(schedule.schedule_id || ""),
        equipment_id: String(schedule.equipment_id || ""),
        equipment_no: String(equipment.equipment_no || ""),
        equipment_name: String(equipment.equipment_name || ""),
        schedule_year: Number(schedule.schedule_year),
        planned_date: riksaUjiDateOnly_(schedule.planned_date),
        actual_date: actualDate,
        status: String(schedule.status || (actualDate ? "COMPLETED" : "PLANNED")),
        schedule_notes: String(schedule.schedule_notes || ""),
        actual_notes: String(schedule.actual_notes || ""),
        created_at: schedule.created_at || "",
        updated_at: schedule.updated_at || ""
      };
    });
  },

  saveActual: function (payload, user) {
    riksaUjiEnsureSchemas_();
    payload = payload || {};

    var equipmentNo = String(payload.equipment_no || "").trim();
    var year = Number(payload.schedule_year);
    var plannedDate = riksaUjiValidateDate_(payload.planned_date, "planned_date");
    var actualDateInput = String(payload.actual_date || "").trim();
    var actualDate = actualDateInput
      ? riksaUjiValidateDate_(actualDateInput, "actual_date")
      : "";
    var actualNotes = String(payload.actual_notes || "").trim();

    if (!equipmentNo) {
      throw err_("VALIDATION", "equipment_no is required");
    }
    if (!isFinite(year) || Math.floor(year) !== year || year < 1900 || year > 9999) {
      throw err_("VALIDATION", "schedule_year must be a valid year");
    }
    if (Number(plannedDate.slice(0, 4)) !== year) {
      throw err_("VALIDATION", "planned_date must match schedule_year");
    }
    if (actualNotes.length > 2000) {
      throw err_("VALIDATION", "actual_notes must be 2000 characters or fewer");
    }

    var matchingEquipment = DB.find("RIKSA_UJI_EQUIPMENT", "equipment_no", equipmentNo);
    if (matchingEquipment.length !== 1) {
      throw err_("NOT_FOUND", "Equipment number was not found or is not unique");
    }

    var equipment = matchingEquipment[0];
    var matches = DB.all("RIKSA_UJI_SCHEDULES").filter(function (schedule) {
      return String(schedule.equipment_id) === String(equipment.equipment_id) &&
        Number(schedule.schedule_year) === year &&
        riksaUjiDateOnly_(schedule.planned_date) === plannedDate;
    });
    if (matches.length > 1) {
      throw err_("DUPLICATE", "More than one schedule exists for this planned date");
    }

    var now = new Date().toISOString();
    var schedule = matches[0];
    var record = {
      schedule_id: schedule ? schedule.schedule_id : "RUS-" + Utilities.getUuid(),
      equipment_id: equipment.equipment_id,
      schedule_year: year,
      planned_date: plannedDate,
      actual_date: actualDate,
      status: actualDate ? "COMPLETED" : "PLANNED",
      schedule_notes: schedule ? schedule.schedule_notes : "",
      actual_notes: actualNotes,
      created_at: schedule ? schedule.created_at : now,
      updated_at: now
    };

    if (schedule) {
      DB.update("RIKSA_UJI_SCHEDULES", "schedule_id", schedule.schedule_id, record);
    } else {
      DB.add("RIKSA_UJI_SCHEDULES", record);
    }

    Audit.write(user.user_id, "RIKSA_UJI", actualDate ? "ACTUAL_UPDATE" : "PLAN_CREATE", record.schedule_id, {
      equipment_no: equipmentNo,
      planned_date: plannedDate,
      actual_date: actualDate
    });

    record.equipment_no = equipmentNo;
    record.equipment_name = String(equipment.equipment_name || "");
    return record;
  }
};

function riksaUjiDecodeEquipment_(equipment) {
  var notes = String(equipment.notes || "");
  var validityMatch = notes.match(/(?:^|\|\s*)Masa berlaku:\s*([^|]+)/i);
  return {
    id: String(equipment.equipment_no || ""),
    equipment: String(equipment.equipment_name || ""),
    brand: String(equipment.brand || ""),
    validity: validityMatch ? validityMatch[1].trim() : "",
    capacity: String(equipment.capacity || ""),
    location: String(equipment.actual_location || ""),
    lastTest: riksaUjiDateOnly_(equipment.last_inspection_date),
    equipment_id: String(equipment.equipment_id || "")
  };
}

function riksaUjiEnsureSchemas_() {
  if (typeof HSE === "undefined" || !HSE.SCHEMA) {
    throw err_("SCHEMA", "HSE.SCHEMA is not configured");
  }

  var schemas = {
    RIKSA_UJI_EQUIPMENT: [
      "equipment_id",
      "equipment_no",
      "equipment_name",
      "brand",
      "capacity",
      "actual_location",
      "notes",
      "last_inspection_date",
      "is_active",
      "created_at",
      "updated_at"
    ],
    RIKSA_UJI_SCHEDULES: [
      "schedule_id",
      "equipment_id",
      "schedule_year",
      "planned_date",
      "actual_date",
      "status",
      "schedule_notes",
      "actual_notes",
      "created_at",
      "updated_at"
    ]
  };

  Object.keys(schemas).forEach(function (table) {
    var existing = HSE.SCHEMA[table];
    if (existing && existing.join("|") !== schemas[table].join("|")) {
      throw err_("SCHEMA", "Header definition mismatch: " + table);
    }
    HSE.SCHEMA[table] = schemas[table];
  });
}

function riksaUjiValidateDate_(value, fieldName) {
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

function riksaUjiDateOnly_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, ss_().getSpreadsheetTimeZone(), "yyyy-MM-dd");
  }

  var match = String(value || "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function setupRiksaUjiSheets() {
  riksaUjiEnsureSchemas_();
  var spreadsheet = ss_();
  var tables = ["RIKSA_UJI_EQUIPMENT", "RIKSA_UJI_SCHEDULES"];

  tables.forEach(function (table) {
    var sheet = spreadsheet.getSheetByName(table) || spreadsheet.insertSheet(table);
    var headers = HSE.SCHEMA[table];

    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    } else {
      var existing = sheet.getRange(1, 1, 1, headers.length).getValues()[0].map(String);
      if (existing.join("|") !== headers.join("|")) {
        throw err_("SCHEMA", "Header mismatch: " + table);
      }
    }

    sheet.setFrozenRows(1);
  });

  return { success: true, sheets: tables };
}

var RIKSA_UJI_EQUIPMENT_SEED_BASE64 = [
  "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",
  "ykH2M1LJOK1t2m0cJLMqmR//AxsVeTL+JQAA"
].join("");

function importRiksaUjiEquipmentData() {
  setupRiksaUjiSheets();

  var compressed = Utilities.base64Decode(RIKSA_UJI_EQUIPMENT_SEED_BASE64);
  var seed = JSON.parse(
    Utilities.ungzip(Utilities.newBlob(compressed)).getDataAsString("UTF-8")
  );
  var existingByNumber = {};

  DB.all("RIKSA_UJI_EQUIPMENT").forEach(function (equipment) {
    var equipmentNo = String(equipment.equipment_no || "").trim();
    if (!existingByNumber[equipmentNo]) {
      existingByNumber[equipmentNo] = [];
    }
    existingByNumber[equipmentNo].push(equipment);
  });

  var added = 0;
  var skipped = 0;
  var now = new Date().toISOString();

  seed.forEach(function (item) {
    var equipmentNo = String(item[0]);
    var matches = existingByNumber[equipmentNo] || [];
    if (matches.length > 1) {
      throw err_("DUPLICATE", "Equipment number is not unique: " + equipmentNo);
    }
    if (matches.length === 1) {
      skipped += 1;
      return;
    }

    var notes = [];
    if (item[5]) {
      notes.push("Masa berlaku: " + item[5]);
    }
    if (item[6]) {
      notes.push(item[6]);
    }

    var record = {
      equipment_id: "RUE-" + Utilities.getUuid(),
      equipment_no: equipmentNo,
      equipment_name: item[1],
      brand: item[2],
      capacity: item[3],
      actual_location: item[4],
      notes: notes.join(" | "),
      last_inspection_date: item[7],
      is_active: true,
      created_at: now,
      updated_at: now
    };

    DB.add("RIKSA_UJI_EQUIPMENT", record);
    existingByNumber[equipmentNo] = [record];
    added += 1;
  });

  return {
    total: seed.length,
    added: added,
    skipped: skipped
  };
}

