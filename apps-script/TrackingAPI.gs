var TrackingAPI = {
  updateStatus: function(payload, user) {
    var source = String(payload.source || "").trim(); // "hse"|"inspection"|"apar"
    var id = String(payload.id || "").trim();
    var newStatus = String(payload.status || "").trim().toUpperCase();

    if (!source || !id) throw err_("VALIDATION", "source dan id wajib diisi");

    var allowed = ["OPEN","IN PROGRESS","CLOSED"];
    if (allowed.indexOf(newStatus) < 0) throw err_("VALIDATION", "Status tidak valid");

    // Only ADMIN and HSE can change status
    if (["ADMIN","HSE","OHS","Asst. Dept Head HSE"].indexOf(user.role) < 0) {
      throw err_("FORBIDDEN", "Tidak memiliki akses mengubah status");
    }

    var now = new Date().toISOString();

    if (source === "hse") {
      var events = DB.find("SAFETY_EVENTS", "event_id", id);
      if (!events.length) throw err_("NOT_FOUND", "Laporan tidak ditemukan");
      DB.update("SAFETY_EVENTS", "event_id", id, { status: newStatus, updated_at: now });
      Audit.write(user.user_id, "SAFETY_EVENTS", "STATUS_UPDATE", id, { status: newStatus });
      return { id: id, status: newStatus };
    }

    if (source === "inspection") {
      var inspections = DB.find("SAFETY_INSPECTION_REGISTER", "inspection_id", id);
      if (!inspections.length) throw err_("NOT_FOUND", "Inspeksi tidak ditemukan");
      DB.update("SAFETY_INSPECTION_REGISTER", "inspection_id", id, { status: newStatus, updated_at: now });
      Audit.write(user.user_id, "SAFETY_INSPECTION_REGISTER", "STATUS_UPDATE", id, { status: newStatus });
      return { id: id, status: newStatus };
    }

    if (source === "apar") {
      var schedules = DB.find("APAR_SCHEDULES", "schedule_id", id);
      if (!schedules.length) throw err_("NOT_FOUND", "Jadwal APAR tidak ditemukan");
      DB.update("APAR_SCHEDULES", "schedule_id", id, { status: newStatus === "CLOSED" ? "COMPLETED" : "PLANNED", updated_at: now });
      Audit.write(user.user_id, "APAR_SCHEDULES", "STATUS_UPDATE", id, { status: newStatus });
      return { id: id, status: newStatus };
    }

    throw err_("VALIDATION", "source tidak dikenal");
  },

  deleteRecord: function(payload, user) {
    var source = String(payload.source || "").trim();
    var id = String(payload.id || "").trim();

    if (!source || !id) throw err_("VALIDATION", "source dan id wajib diisi");

    // Only ADMIN or HSE can delete
    if (user.role !== "ADMIN" && user.role !== "HSE") {
      throw err_("FORBIDDEN", "Hanya ADMIN atau HSE yang dapat menghapus riwayat");
    }

    var now = new Date().toISOString();

    if (source === "hse") {
      // Soft delete — set status to DELETED
      var events = DB.find("SAFETY_EVENTS", "event_id", id);
      if (!events.length) throw err_("NOT_FOUND", "Laporan tidak ditemukan");
      DB.update("SAFETY_EVENTS", "event_id", id, { status: "DELETED", updated_at: now });
      Audit.write(user.user_id, "SAFETY_EVENTS", "DELETE", id, {});
      return { id: id, deleted: true };
    }

    if (source === "inspection") {
      // Find and delete row from sheet using hard-delete pattern
      var sheet = DB.sheet("SAFETY_INSPECTION_REGISTER");
      var headers = HSE.SCHEMA["SAFETY_INSPECTION_REGISTER"] || [];
      var lastRow = sheet.getLastRow();
      if (lastRow < 2) throw err_("NOT_FOUND", "Tidak ada data inspeksi");
      var rows = sheet.getRange(2, 1, lastRow - 1, headers.length || sheet.getLastColumn()).getValues();
      var idCol = headers.indexOf("inspection_id");
      if (idCol < 0) idCol = 0;
      var rowsToDelete = [];
      rows.forEach(function(row, i) { if (String(row[idCol]) === id) rowsToDelete.push(i + 2); });
      if (!rowsToDelete.length) throw err_("NOT_FOUND", "Inspeksi tidak ditemukan");
      rowsToDelete.sort(function(a,b){return b-a;}).forEach(function(r){ sheet.deleteRow(r); });
      Audit.write(user.user_id, "SAFETY_INSPECTION_REGISTER", "DELETE", id, {});
      return { id: id, deleted: true };
    }

    if (source === "apar") {
      // Soft delete APAR schedule
      var schedules = DB.find("APAR_SCHEDULES", "schedule_id", id);
      if (!schedules.length) throw err_("NOT_FOUND", "Jadwal APAR tidak ditemukan");
      DB.update("APAR_SCHEDULES", "schedule_id", id, { status: "DELETED", updated_at: now });
      Audit.write(user.user_id, "APAR_SCHEDULES", "DELETE", id, {});
      return { id: id, deleted: true };
    }

    throw err_("VALIDATION", "source tidak dikenal");
  }
};
