var HSE = typeof HSE === "undefined" ? { SCHEMA: {} } : HSE;
HSE.SCHEMA = HSE.SCHEMA || {};

var APARAPI = {
  list: function () {
    aparEnsureSchemas_();

    var equipment = DB.all("APAR_EQUIPMENT").map(function (item) {
      var responsiblePerson = String(item.responsible_person || "");
      if (!responsiblePerson) {
        responsiblePerson = aparResponsiblePersonFromNotes_(item.notes);
      }
      return Object.assign({}, item, {
        responsible_person: responsiblePerson,
        refill_date: aparDateOnly_(item.refill_date),
        expiration_date: aparDateOnly_(item.expiration_date),
        last_inspection_date: aparDateOnly_(item.last_inspection_date)
      });
    });
    var equipmentById = {};
    equipment.forEach(function (item) {
      var id = String(item.equipment_id || "");
      equipmentById[id] = item;
    });

    var orphanedSchedules = [];
    var schedules = DB.all("APAR_SCHEDULES").map(function (schedule) {
      var equipmentId = String(schedule.equipment_id || "");
      if (!equipmentById[equipmentId]) {
        orphanedSchedules.push({
          schedule_id: String(schedule.schedule_id || ""),
          equipment_id: equipmentId
        });
        return null;
      }

      return {
        schedule_id: String(schedule.schedule_id || ""),
        equipment_id: equipmentId,
        schedule_year: Number(schedule.schedule_year),
        planned_date: aparDateOnly_(schedule.planned_date),
        actual_date: aparDateOnly_(schedule.actual_date),
        status: String(schedule.status || ""),
        condition_status: String(schedule.condition_status || ""),
        schedule_notes: String(schedule.schedule_notes || ""),
        actual_notes: String(schedule.actual_notes || ""),
        created_at: schedule.created_at || "",
        updated_at: schedule.updated_at || ""
      };
    }).filter(function (schedule) {
      return schedule !== null;
    });

    return {
      equipment: equipment,
      schedules: schedules,
      orphaned_schedules: orphanedSchedules
    };
  },

  updateEquipment: function (payload, user) {
    aparEnsureSchemas_();
    payload = payload || {};

    var equipmentId = String(payload.equipment_id || "").trim();
    var equipmentNo = String(payload.equipment_no || "").trim();
    var equipmentName = String(payload.equipment_name || "").trim();
    var responsiblePerson = String(payload.responsible_person || "").trim();
    var brand = String(payload.brand || "").trim();
    var capacity = String(payload.capacity || "").trim();
    var refillDate = aparOptionalDate_(payload.refill_date, "refill_date");
    var expirationDate = aparOptionalDate_(payload.expiration_date, "expiration_date");
    var actualLocation = String(payload.actual_location || "").trim();
    var notes = String(payload.notes || "").trim();

    if (!equipmentId) {
      throw err_("VALIDATION", "equipment_id is required");
    }
    aparValidateEquipmentFields_(equipmentNo, equipmentName, responsiblePerson, brand, capacity, actualLocation, notes);

    var equipmentNumberMatches = DB.find("APAR_EQUIPMENT", "equipment_no", equipmentNo);
    if (equipmentNumberMatches.some(function (item) {
      return String(item.equipment_id) !== equipmentId;
    })) {
      throw err_("DUPLICATE", "equipment_no already exists");
    }

    var matches = DB.find("APAR_EQUIPMENT", "equipment_id", equipmentId);
    if (matches.length !== 1) {
      throw err_("NOT_FOUND", "Equipment was not found or is not unique");
    }
    if (payload.responsible_person === undefined) {
      responsiblePerson = String(matches[0].responsible_person || "");
    }
    if (payload.refill_date === undefined) {
      refillDate = aparDateOnly_(matches[0].refill_date);
    }
    if (payload.expiration_date === undefined) {
      expirationDate = aparDateOnly_(matches[0].expiration_date);
    }

    var record = {
      equipment_id: equipmentId,
      equipment_no: equipmentNo,
      equipment_name: equipmentName,
      responsible_person: responsiblePerson,
      brand: brand,
      capacity: capacity,
      refill_date: refillDate,
      expiration_date: expirationDate,
      actual_location: actualLocation,
      notes: notes,
      updated_at: new Date().toISOString()
    };
    DB.update("APAR_EQUIPMENT", "equipment_id", equipmentId, record);
    Audit.write(user.user_id, "APAR_EQUIPMENT", "UPDATE", equipmentId, {
      equipment_no: equipmentNo,
      actual_location: actualLocation
    });

    return Object.assign({}, matches[0], record);
  },

  createEquipment: function (payload, user) {
    aparEnsureSchemas_();
    payload = payload || {};

    var equipmentNo = String(payload.equipment_no || "").trim();
    var equipmentName = String(payload.equipment_name || "").trim();
    var responsiblePerson = String(payload.responsible_person || "").trim();
    var brand = String(payload.brand || "").trim();
    var capacity = String(payload.capacity || "").trim();
    var refillDate = aparOptionalDate_(payload.refill_date, "refill_date");
    var expirationDate = aparOptionalDate_(payload.expiration_date, "expiration_date");
    var actualLocation = String(payload.actual_location || "").trim();
    var notes = String(payload.notes || "").trim();

    aparValidateEquipmentFields_(equipmentNo, equipmentName, responsiblePerson, brand, capacity, actualLocation, notes);

    if (DB.find("APAR_EQUIPMENT", "equipment_no", equipmentNo).length) {
      throw err_("DUPLICATE", "equipment_no already exists");
    }

    var now = new Date().toISOString();
    var record = {
      equipment_id: "APE-" + Utilities.getUuid(),
      equipment_no: equipmentNo,
      equipment_name: equipmentName,
      responsible_person: responsiblePerson,
      brand: brand,
      capacity: capacity,
      refill_date: refillDate,
      expiration_date: expirationDate,
      actual_location: actualLocation,
      notes: notes,
      last_inspection_date: "",
      is_active: true,
      created_at: now,
      updated_at: now
    };
    DB.add("APAR_EQUIPMENT", record);
    Audit.write(user.user_id, "APAR_EQUIPMENT", "CREATE", record.equipment_id, {
      equipment_no: equipmentNo,
      actual_location: actualLocation
    });

    return record;
  },

  importLayoutInventory: function (user) {
    aparEnsureSchemas_();

    var areas = [
      { code: "OE-LT2", location: "Office Ekspansi LT-2", person: "Suripto", numbers: ["27", "30"] },
      { code: "OE-LT1", location: "Office Ekspansi LT-1", person: "Suripto", numbers: ["25", "26", "28", "29", "61"] },
      { code: "OX-LT2", location: "Office Eksisting LT-2", person: "Erik", numbers: ["72", "73", "81", "82"] },
      { code: "OX-LT1", location: "Office Eksisting LT-1", person: "Erik", numbers: ["02", "03", "04", "05", "06", "07", "67", "74", "76", "77", "88"] },
      { code: "GD14", location: "Gudang 14 Ekspansi", person: "Edi Supriyadi", numbers: ["46", "47", "48", "49", "50", "51", "52", "53", "54"] },
      { code: "GD13", location: "Gudang 13 Ekspansi", person: "Tarko", numbers: ["45"] },
      { code: "GD12", location: "Gudang 12 Ekspansi", person: "Suhendi Koswara", numbers: ["44", "55", "58", "59"] },
      { code: "GD11", location: "Gudang 11 Ekspansi", person: "Wahyudin", numbers: ["32", "33", "43", "86"] },
      { code: "GD10", location: "Gudang 10 Ekspansi", person: "Slamet Riyadi", numbers: ["36", "37", "38", "39", "42", "62", "84", "85"] },
      { code: "GD789", location: "Gudang 7-8-9 Ekspansi", person: "Iman Maulana", numbers: ["21", "22", "23", "24", "31", "34", "35", "56", "57", "60"] },
      { code: "GD6", location: "Gudang 6 Eksisting", person: "Tarko", numbers: ["20"] },
      { code: "GD5", location: "Gudang 5 Eksisting", person: "Sugeng Ismail", numbers: ["09", "10", "11", "12", "63", "64", "65"] },
      { code: "GD3", location: "Gudang 3 Eksisting", person: "Edy Suharno", numbers: ["13", "14", "15", "66", "71"] },
      { code: "GD2", location: "Gudang 2 Eksisting", person: "Nasoka", numbers: ["02", "16", "17", "18", "70"] },
      { code: "GD1", location: "Gudang 1 Eksisting", person: "Mustofal Anam", numbers: ["01", "19", "41", "69", "83"] }
    ];
    var existingByNumber = {};
    DB.all("APAR_EQUIPMENT").forEach(function (item) {
      var number = String(item.equipment_no || "");
      if (!existingByNumber[number]) existingByNumber[number] = [];
      existingByNumber[number].push(item);
    });

    var candidates = [];
    areas.forEach(function (area) {
      area.numbers.forEach(function (drawingNumber) {
        var equipmentNo = area.code + "-" + drawingNumber;
        var notes = "[DENAH APAR] Nomor pada denah: " + drawingNumber +
          "; Penanggung jawab: " + area.person + ".";
        if (area.code === "OX-LT1" && drawingNumber === "03") {
          notes += " Catatan denah: masuk checklist HSE.";
        }
        candidates.push({
          equipment_id: "APE-" + Utilities.getUuid(),
          equipment_no: equipmentNo,
          equipment_name: "APAR",
          responsible_person: area.person,
          brand: "",
          capacity: "",
          refill_date: "",
          expiration_date: "",
          actual_location: area.location,
          notes: notes,
          last_inspection_date: "",
          is_active: true,
          created_at: "",
          updated_at: ""
        });
      });
    });

    var rowsToAdd = [];
    var rowsToUpdate = [];
    var existingCount = 0;
    candidates.forEach(function (candidate) {
      var matches = existingByNumber[candidate.equipment_no] || [];
      if (matches.length > 1) {
        throw err_("DUPLICATE", "More than one APAR equipment uses " + candidate.equipment_no);
      }
      if (matches.length === 1) {
        var current = matches[0];
        if (
          String(current.actual_location || "") !== candidate.actual_location ||
          String(current.notes || "").indexOf("[DENAH APAR]") !== 0
        ) {
          throw err_("CONFLICT", "Existing APAR data conflicts with layout inventory " + candidate.equipment_no);
        }
        var currentNotes = String(current.notes || "");
        var drawingNumber = candidate.equipment_no.slice(candidate.equipment_no.lastIndexOf("-") + 1);
        var currentNotePrefix = "[DENAH APAR] Nomor pada denah: " + drawingNumber +
          "; Penanggung jawab: " + String(current.responsible_person || "") + ".";
        var additionalNotes = currentNotes.indexOf(currentNotePrefix) === 0
          ? currentNotes.slice(currentNotePrefix.length).trim()
          : "";
        var legacyHseNote = currentNotes.match(/(?:\.\s*)(Catatan denah:.*)$/);
        if (!additionalNotes && legacyHseNote) additionalNotes = legacyHseNote[1];
        if (additionalNotes && candidate.notes.indexOf(additionalNotes) === -1) {
          candidate.notes += " " + additionalNotes;
        }
        if (
          String(current.responsible_person || "") !== candidate.responsible_person ||
          currentNotes !== candidate.notes
        ) {
          rowsToUpdate.push({
            equipment_id: current.equipment_id,
            responsible_person: candidate.responsible_person,
            notes: candidate.notes
          });
        }
        existingCount += 1;
        return;
      }
      rowsToAdd.push(candidate);
    });

    var now = new Date().toISOString();
    rowsToUpdate.forEach(function (item) {
      DB.update("APAR_EQUIPMENT", "equipment_id", item.equipment_id, {
        responsible_person: item.responsible_person,
        notes: item.notes,
        updated_at: now
      });
    });
    var headers = HSE.SCHEMA.APAR_EQUIPMENT;
    var sheet = DB.sheet("APAR_EQUIPMENT");
    var values = rowsToAdd.map(function (item) {
      item.created_at = now;
      item.updated_at = now;
      return headers.map(function (header) {
        return item[header] === undefined ? "" : item[header];
      });
    });
    if (values.length) {
      sheet.getRange(sheet.getLastRow() + 1, 1, values.length, headers.length).setValues(values);
    }
    if (values.length || rowsToUpdate.length) {
      Audit.write(user.user_id, "APAR_EQUIPMENT", "LAYOUT_IMPORT", "APAR_EQUIPMENT", {
        source: "APAR layout PDFs",
        added: rowsToAdd.length,
        updated: rowsToUpdate.length,
        existing: existingCount
      });
    }

    return {
      total_inventory: candidates.length,
      added_equipment: rowsToAdd.length,
      updated_equipment: rowsToUpdate.length,
      existing_equipment: existingCount
    };
  },

  cleanupDemoData: function (user) {
    aparEnsureSchemas_();

    var demoEquipment = DB.all("APAR_EQUIPMENT").filter(function (item) {
      return String(item.notes || "").indexOf("[DATA DUMMY]") !== -1;
    });
    var equipmentIdCounts = {};
    DB.all("APAR_EQUIPMENT").forEach(function (item) {
      var id = String(item.equipment_id || "");
      equipmentIdCounts[id] = (equipmentIdCounts[id] || 0) + 1;
    });

    var allSchedules = DB.all("APAR_SCHEDULES");
    var nonDemoSchedulesByEquipment = {};
    allSchedules.forEach(function (schedule) {
      var id = String(schedule.equipment_id || "");
      var isDemoSchedule = String(schedule.schedule_notes || "").indexOf("[DATA DUMMY]") !== -1 ||
        String(schedule.actual_notes || "").indexOf("[DATA DUMMY]") !== -1;
      if (!isDemoSchedule) {
        nonDemoSchedulesByEquipment[id] = true;
      }
    });

    var removableEquipmentIds = {};
    var protectedEquipment = 0;
    demoEquipment.forEach(function (item) {
      var id = String(item.equipment_id || "");
      if (!id || equipmentIdCounts[id] !== 1 || nonDemoSchedulesByEquipment[id]) {
        protectedEquipment += 1;
        return;
      }
      removableEquipmentIds[id] = true;
    });

    var removedSchedules = aparDeleteRowsMatching_("APAR_SCHEDULES", function (row) {
      var id = String(row.equipment_id || "");
      var isDemoSchedule = String(row.schedule_notes || "").indexOf("[DATA DUMMY]") !== -1 ||
        String(row.actual_notes || "").indexOf("[DATA DUMMY]") !== -1;
      return isDemoSchedule || Boolean(removableEquipmentIds[id]);
    });
    var removedEquipment = aparDeleteRowsMatching_("APAR_EQUIPMENT", function (row) {
      var id = String(row.equipment_id || "");
      return Boolean(removableEquipmentIds[id]) &&
        String(row.notes || "").indexOf("[DATA DUMMY]") !== -1;
    });

    if (removedEquipment || removedSchedules) {
      Audit.write(user.user_id, "APAR_EQUIPMENT", "DEMO_CLEANUP", "APAR_EQUIPMENT", {
        removed_equipment: removedEquipment,
        removed_schedules: removedSchedules,
        protected_equipment: protectedEquipment
      });
    }

    return {
      removed_equipment: removedEquipment,
      removed_schedules: removedSchedules,
      protected_equipment: protectedEquipment
    };
  },

  seedDemo: function (user) {
    aparEnsureSchemas_();

    var areas = [
      { department: "Warehouse", location: "Warehouse - Incoming Material" },
      { department: "Warehouse", location: "Warehouse - Slitting Line" },
      { department: "Warehouse", location: "Warehouse - Coil Storage" },
      { department: "Produksi", location: "Produksi - Rolling Mill" },
      { department: "Produksi", location: "Produksi - Finishing" },
      { department: "Maintenance", location: "Maintenance - Workshop" },
      { department: "Office", location: "Office - Gedung Utama Lantai 1" },
      { department: "Utility", location: "Utility - Boiler Room" }
    ];
    var media = [
      { brand: "Yamato", equipment_name: "APAR Dry Chemical Powder ABC", capacity: "6 kg" },
      { brand: "Chubb", equipment_name: "APAR CO2", capacity: "5 kg" },
      { brand: "Servvo", equipment_name: "APAR Foam", capacity: "9 L" },
      { brand: "Gunnebo", equipment_name: "APAR Dry Chemical Powder ABC", capacity: "9 kg" }
    ];
    var inspectionNotes = [
      "Kondisi contoh: baik; tekanan normal; pin dan segel terpasang.",
      "Kondisi contoh: perlu tindak lanjut; tekanan rendah.",
      "Kondisi contoh: baik; akses APAR tidak terhalang.",
      "Kondisi contoh: baik; label instruksi terbaca."
    ];
    var addedEquipment = 0;
    var existingDemoEquipment = 0;
    var skippedEquipment = 0;
    var addedSchedules = 0;
    var existingSchedules = 0;
    var now = new Date().toISOString();
    var equipmentByNumber = {};
    DB.all("APAR_EQUIPMENT").forEach(function (item) {
      var number = String(item.equipment_no || "");
      if (!equipmentByNumber[number]) equipmentByNumber[number] = [];
      equipmentByNumber[number].push(item);
    });
    var scheduleRows = DB.all("APAR_SCHEDULES").slice();

    for (var index = 0; index < 32; index += 1) {
      var equipmentNo = "DUMMY-APAR-" + String(index + 1).padStart(3, "0");
      var matches = equipmentByNumber[equipmentNo] || [];
      if (matches.length > 1) {
        throw err_("DUPLICATE", "More than one APAR equipment uses " + equipmentNo);
      }

      var area = areas[Math.floor(index / 4) % areas.length];
      var mediaItem = media[index % media.length];
      var equipment;
      if (matches.length === 1) {
        equipment = matches[0];
        if (String(equipment.notes || "").indexOf("[DATA DUMMY]") === -1) {
          skippedEquipment += 1;
          continue;
        }
        existingDemoEquipment += 1;
      } else {
        equipment = {
          equipment_id: "APE-" + Utilities.getUuid(),
          equipment_no: equipmentNo,
          equipment_name: mediaItem.equipment_name,
          brand: mediaItem.brand,
          capacity: mediaItem.capacity,
          actual_location: area.location,
          notes: "[DATA DUMMY] " + area.department + " · contoh inventaris APAR, bukan data aktual.",
          last_inspection_date: "",
          is_active: true,
          created_at: now,
          updated_at: now
        };
        DB.add("APAR_EQUIPMENT", equipment);
        equipmentByNumber[equipmentNo] = [equipment];
        Audit.write(user.user_id, "APAR_EQUIPMENT", "DEMO_CREATE", equipment.equipment_id, {
          equipment_no: equipmentNo
        });
        addedEquipment += 1;
      }

      var isPlanned = index % 4 === 0;
      var scheduleYear = isPlanned ? 2027 : 2026;
      var month = String((index % 12) + 1).padStart(2, "0");
      var plannedDate = scheduleYear + "-" + month + "-05";
      var actualDate = isPlanned ? "" : scheduleYear + "-" + month + "-07";
      var scheduleMatches = scheduleRows.filter(function (schedule) {
        return String(schedule.equipment_id) === String(equipment.equipment_id) &&
          Number(schedule.schedule_year) === scheduleYear &&
          aparDateOnly_(schedule.planned_date) === plannedDate;
      });
      if (scheduleMatches.length > 1) {
        throw err_("DUPLICATE", "Duplicate dummy schedule for " + equipmentNo);
      }
      if (scheduleMatches.length === 1) {
        existingSchedules += 1;
        continue;
      }

      var schedule = {
        schedule_id: "APS-" + Utilities.getUuid(),
        equipment_id: equipment.equipment_id,
        schedule_year: scheduleYear,
        planned_date: plannedDate,
        actual_date: actualDate,
        status: isPlanned ? "PLANNED" : "COMPLETED",
        schedule_notes: "[DATA DUMMY] Jadwal simulasi; bukan jadwal operasional.",
        actual_notes: isPlanned
          ? ""
          : "[DATA DUMMY] " + inspectionNotes[index % inspectionNotes.length],
        created_at: now,
        updated_at: now
      };
      DB.add("APAR_SCHEDULES", schedule);
      scheduleRows.push(schedule);
      Audit.write(user.user_id, "APAR_SCHEDULES", "DEMO_CREATE", schedule.schedule_id, {
        equipment_id: equipment.equipment_id,
        planned_date: plannedDate
      });
      addedSchedules += 1;

      if (actualDate) {
        equipment.last_inspection_date = actualDate;
        equipment.updated_at = now;
        DB.update("APAR_EQUIPMENT", "equipment_id", equipment.equipment_id, {
          equipment_id: equipment.equipment_id,
          last_inspection_date: actualDate,
          updated_at: now
        });
      }
    }

    return {
      total_demo_equipment: 32,
      added_equipment: addedEquipment,
      existing_demo_equipment: existingDemoEquipment,
      skipped_equipment: skippedEquipment,
      added_schedules: addedSchedules,
      existing_schedules: existingSchedules
    };
  },

  saveActual: function (payload, user) {
    aparEnsureSchemas_();
    payload = payload || {};

    var equipmentId = String(payload.equipment_id || "").trim();
    var year = Number(payload.schedule_year);
    var plannedDate = aparValidateDate_(payload.planned_date, "planned_date");
    var actualDate = aparValidateDate_(payload.actual_date, "actual_date");
    var conditionStatus = String(payload.condition_status || "").trim();
    var actualNotes = String(payload.actual_notes || "").trim();

    if (!equipmentId) {
      throw err_("VALIDATION", "equipment_id is required");
    }
    if (!isFinite(year) || Math.floor(year) !== year || year < 1900 || year > 9999) {
      throw err_("VALIDATION", "schedule_year must be a valid year");
    }
    if (Number(plannedDate.slice(0, 4)) !== year) {
      throw err_("VALIDATION", "planned_date must match schedule_year");
    }
    if (["Baik / Good", "Rusak / Damaged", "Expire"].indexOf(conditionStatus) < 0) {
      throw err_("VALIDATION", "condition_status must be Baik / Good, Rusak / Damaged, or Expire");
    }
    if (actualNotes.length > 2000) {
      throw err_("VALIDATION", "actual_notes must be 2000 characters or fewer");
    }

    var equipmentMatches = DB.find("APAR_EQUIPMENT", "equipment_id", equipmentId);
    if (equipmentMatches.length !== 1) {
      throw err_("NOT_FOUND", "Equipment was not found or is not unique");
    }

    var matches = DB.all("APAR_SCHEDULES").filter(function (schedule) {
      return String(schedule.equipment_id) === equipmentId &&
        Number(schedule.schedule_year) === year &&
        aparDateOnly_(schedule.planned_date) === plannedDate;
    });
    if (matches.length > 1) {
      throw err_("DUPLICATE", "More than one APAR schedule exists for this planned date");
    }

    var existing = matches[0];
    var now = new Date().toISOString();
    var record = {
      schedule_id: existing ? existing.schedule_id : "APS-" + Utilities.getUuid(),
      equipment_id: equipmentId,
      schedule_year: year,
      planned_date: plannedDate,
      actual_date: actualDate,
      status: "COMPLETED",
      schedule_notes: existing ? existing.schedule_notes : "",
      condition_status: conditionStatus,
      actual_notes: actualNotes,
      created_at: existing ? existing.created_at : now,
      updated_at: now
    };

    if (existing) {
      DB.update("APAR_SCHEDULES", "schedule_id", existing.schedule_id, record);
    } else {
      DB.add("APAR_SCHEDULES", record);
    }

    var equipment = equipmentMatches[0];
    DB.update("APAR_EQUIPMENT", "equipment_id", equipmentId, {
      equipment_id: equipmentId,
      last_inspection_date: actualDate,
      updated_at: now
    });
    Audit.write(user.user_id, "APAR_SCHEDULES", "ACTUAL_UPDATE", record.schedule_id, {
      equipment_id: equipmentId,
      planned_date: plannedDate,
      actual_date: actualDate,
      condition_status: conditionStatus
    });

    return Object.assign({}, record, {
      equipment_no: String(equipment.equipment_no || ""),
      equipment_name: String(equipment.equipment_name || "")
    });
  }
};

function aparValidateEquipmentFields_(equipmentNo, equipmentName, responsiblePerson, brand, capacity, actualLocation, notes) {
  if (!equipmentNo) {
    throw err_("VALIDATION", "equipment_no is required");
  }
  if (!equipmentName) {
    throw err_("VALIDATION", "equipment_name is required");
  }
  if (!actualLocation) {
    throw err_("VALIDATION", "actual_location is required");
  }
  if (equipmentNo.length > 100 || equipmentName.length > 200) {
    throw err_("VALIDATION", "Equipment number or name is too long");
  }
  if (responsiblePerson.length > 200 || brand.length > 150 || capacity.length > 100 || actualLocation.length > 200) {
    throw err_("VALIDATION", "Responsible person, brand, volume, or location is too long");
  }
  if (notes.length > 2000) {
    throw err_("VALIDATION", "notes must be 2000 characters or fewer");
  }
}

function aparDeleteRowsMatching_(table, predicate) {
  var headers = HSE.SCHEMA[table];
  var sheet = DB.sheet(table);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;

  var rows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var rowNumbers = [];
  rows.forEach(function (values, index) {
    var record = {};
    headers.forEach(function (header, column) {
      record[header] = values[column];
    });
    if (predicate(record)) rowNumbers.push(index + 2);
  });

  rowNumbers.sort(function (left, right) {
    return right - left;
  }).forEach(function (rowNumber) {
    sheet.deleteRow(rowNumber);
  });
  return rowNumbers.length;
}

function aparEnsureSchemas_() {
  if (typeof HSE === "undefined" || !HSE.SCHEMA) {
    throw err_("SCHEMA", "HSE.SCHEMA is not configured");
  }

  var schemas = {
    APAR_EQUIPMENT: [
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
      "updated_at",
      "responsible_person",
      "refill_date",
      "expiration_date"
    ],
    APAR_SCHEDULES: [
      "schedule_id",
      "equipment_id",
      "schedule_year",
      "planned_date",
      "actual_date",
      "status",
      "schedule_notes",
      "actual_notes",
      "created_at",
      "updated_at",
      "condition_status"
    ]
  };

  aparEnsureEquipmentHeaders_(schemas.APAR_EQUIPMENT);
  Object.keys(schemas).forEach(function (table) {
    var existing = HSE.SCHEMA[table];
    if (existing && existing.join("|") !== schemas[table].join("|")) {
      var isLegacyEquipmentSchema = table === "APAR_EQUIPMENT" &&
        existing.join("|") === schemas[table].slice(0, 11).join("|");
      var isLegacyScheduleSchema = table === "APAR_SCHEDULES" &&
        existing.join("|") === schemas[table].slice(0, 10).join("|");
      if (!isLegacyEquipmentSchema && !isLegacyScheduleSchema) {
        throw err_("SCHEMA", "Header definition mismatch: " + table);
      }
    }
    HSE.SCHEMA[table] = schemas[table];
  });

  aparEnsureScheduleHeaders_(schemas.APAR_SCHEDULES);
}

function aparEnsureEquipmentHeaders_(headers) {
  var sheet = DB.sheet("APAR_EQUIPMENT");
  var lastColumn = sheet.getLastColumn();
  var existingHeaders = lastColumn
    ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(String)
    : [];
  var legacyHeaders = headers.slice(0, 11);
  if (existingHeaders.join("|") === headers.join("|")) return;
  if (existingHeaders.join("|") !== legacyHeaders.join("|")) {
    throw err_(
      "SCHEMA",
      "APAR_EQUIPMENT header mismatch. Keep the existing 11 columns and append responsible_person, refill_date, expiration_date."
    );
  }
  sheet.getRange(1, legacyHeaders.length + 1, 1, headers.length - legacyHeaders.length)
    .setValues([headers.slice(legacyHeaders.length)]);
}

function aparEnsureScheduleHeaders_(headers) {
  var sheet = DB.sheet("APAR_SCHEDULES");
  var lastColumn = sheet.getLastColumn();
  var existingHeaders = lastColumn
    ? sheet.getRange(1, 1, 1, lastColumn).getValues()[0].map(String)
    : [];
  var legacyHeaders = headers.slice(0, 10);
  if (existingHeaders.join("|") === headers.join("|")) return;
  if (existingHeaders.join("|") !== legacyHeaders.join("|")) {
    throw err_(
      "SCHEMA",
      "APAR_SCHEDULES header mismatch. Keep the existing 10 columns and append condition_status after updated_at."
    );
  }
  sheet.getRange(1, legacyHeaders.length + 1, 1, 1)
    .setValues([[headers[headers.length - 1]]]);
}

function aparValidateDate_(value, fieldName) {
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

function aparOptionalDate_(value, fieldName) {
  var date = String(value || "").trim();
  return date ? aparValidateDate_(date, fieldName) : "";
}

function aparDateOnly_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return Utilities.formatDate(value, ss_().getSpreadsheetTimeZone(), "yyyy-MM-dd");
  }

  var match = String(value || "").trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : "";
}

function aparResponsiblePersonFromNotes_(notes) {
  var match = String(notes || "").match(
    /Penanggung jawab:\s*(.*?)(?:\.\s*(?=Catatan denah:|$)|;\s*|$)/i
  );
  return match ? match[1].trim() : "";
}
