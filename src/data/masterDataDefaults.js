export const DEFAULT_DEPARTMENTS = [
  "Warehouse (Raw Material)",
  "Warehouse (Short Tube)",
  "HRGA & HSE",
  "Reprocessing",
  "Tubing",
  "MTC & ENG",
  "PPIC & Delivery",
  "QA & QC",
  "Sales",
  "Purchasing",
  "FICO",
  "MPD",
  "PBS",
  "IT",
  "Security",
  "Ekspedisi",
  "Vendor",
];

export const DEFAULT_LOCATIONS = [
  ...Array.from({ length: 10 }, (_, index) => `Gudang ${index + 1}`),
  "Office Depan",
  "Office Belakang",
  "Area Pabrik",
  "Diluar Pabrik",
];
