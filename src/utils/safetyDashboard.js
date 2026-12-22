const CATEGORY_BY_TYPE = {
  occupationalaccident: "workplaceAccidents",
  kecelakaankerja: "workplaceAccidents",
  workplaceaccident: "workplaceAccidents",
  lalulintas: "trafficAccidents",
  traffic: "trafficAccidents",
  trafficaccident: "trafficAccidents",
  kecelakaanlalulintas: "trafficAccidents",
  incident: "incidents",
  insiden: "incidents",
  nearmiss: "nearMisses",
};

export const safetyReportCategories = [
  { key: "workplaceAccidents", label: "Jumlah KK Area Produksi" },
  { key: "trafficAccidents", label: "Jumlah KK Lantas" },
  { key: "incidents", label: "Jumlah Incident" },
  { key: "nearMisses", label: "Jumlah Near Miss" },
];

export function getMonthInputValue(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function getValidDateKey(value) {
  const dateKey = String(value || "").slice(0, 10);
  const match = dateKey.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return "";

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
    ? dateKey
    : "";
}

function reportTypesFor(report) {
  if (Array.isArray(report?.report?.reportTypes)) {
    return report.report.reportTypes;
  }
  return String(report?.event_type || "").split(",");
}

function categoryForType(type) {
  const normalized = String(type || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return CATEGORY_BY_TYPE[normalized] || "";
}

export function getMonthlySafetyCalendar(reports, monthValue, today = new Date()) {
  const match = String(monthValue || "").match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    throw new Error("Bulan dashboard tidak valid.");
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) {
    throw new Error("Bulan dashboard tidak valid.");
  }
  const firstDay = new Date(year, month - 1, 1);
  const daysInMonth = new Date(year, month, 0).getDate();
  const currentMonth = getMonthInputValue(today);
  const daysElapsed = monthValue > currentMonth
    ? 0
    : monthValue === currentMonth
      ? today.getDate()
      : daysInMonth;
  const countsByDay = Array.from({ length: daysInMonth }, (_, index) => ({
    day: index + 1,
    counts: {
      workplaceAccidents: 0,
      trafficAccidents: 0,
      incidents: 0,
      nearMisses: 0,
    },
  }));
  let latestEventDay = 0;

  (Array.isArray(reports) ? reports : []).forEach((report) => {
    const dateKey = getValidDateKey(report?.report?.occurrenceDate || report?.event_date);
    if (!dateKey.startsWith(`${monthValue}-`)) return;

    const day = Number(dateKey.slice(8, 10));
    if (day > daysElapsed) return;

    const categories = new Set(reportTypesFor(report).map(categoryForType).filter(Boolean));
    if (categories.size === 0) return;

    latestEventDay = Math.max(latestEventDay, day);
    categories.forEach((category) => {
      countsByDay[day - 1].counts[category] += 1;
    });
  });

  const totals = safetyReportCategories.reduce((result, category) => {
    result[category.key] = countsByDay.reduce(
      (total, entry) => total + entry.counts[category.key],
      0
    );
    return result;
  }, {});
  const daysSinceLastEvent = latestEventDay
    ? Math.max(0, daysElapsed - latestEventDay)
    : daysElapsed;
  const targetHours = daysInMonth * 24;
  const achievementHours = Math.min(targetHours, daysSinceLastEvent * 24);

  return {
    firstDay,
    daysInMonth,
    daysElapsed,
    targetHours,
    achievementHours,
    countsByDay,
    totals,
  };
}
