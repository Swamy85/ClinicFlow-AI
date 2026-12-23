export const DISPENSING_STATUS_LABELS = {
  pending_dispensing: "Pending dispensing",
  partially_dispensed: "Partially dispensed",
  fully_dispensed: "Fully dispensed",
  cancelled: "Cancelled",
  expired: "Expired",
  ineligible: "Not dispensable",
};

export const BATCH_STATUS_LABELS = {
  active: "Active",
  near_expiry: "Near expiry",
  expired: "Expired",
  depleted: "Depleted",
};

export const STOCK_STATUS_LABELS = {
  available: "Available",
  insufficient_stock: "Insufficient stock",
  out_of_stock: "Out of stock",
  medicine_not_in_inventory: "Not in inventory",
  quantity_not_specified: "Quantity not dispensable",
  dispensed: "Fully dispensed",
};

export const STOCK_TRANSACTION_LABELS = {
  stock_received: "Stock received",
  dispensed: "Dispensed",
  adjustment_increase: "Adjustment increase",
  adjustment_decrease: "Adjustment decrease",
  expired_removal: "Expired stock removal",
  damaged_removal: "Damaged stock removal",
};

export const STOCK_TRANSACTION_OPTIONS = Object.entries(
  STOCK_TRANSACTION_LABELS,
).map(([value, label]) => ({ value, label }));

export const MEDICINE_CATEGORY_LABELS = {
  analgesic: "Analgesic",
  antibiotic: "Antibiotic",
  antiviral: "Antiviral",
  antifungal: "Antifungal",
  "anti-inflammatory": "Anti-inflammatory",
  antihistamine: "Antihistamine",
  cardiovascular: "Cardiovascular",
  diabetes: "Diabetes",
  respiratory: "Respiratory",
  gastrointestinal: "Gastrointestinal",
  dermatology: "Dermatology",
  vitamin: "Vitamin",
  vaccine: "Vaccine",
  other: "Other",
};

export const DOSAGE_FORM_LABELS = {
  tablet: "Tablet",
  capsule: "Capsule",
  syrup: "Syrup",
  suspension: "Suspension",
  injection: "Injection",
  ointment: "Ointment",
  cream: "Cream",
  drops: "Drops",
  inhaler: "Inhaler",
  sachet: "Sachet",
  powder: "Powder",
  other: "Other",
};

export const MEDICINE_UNIT_LABELS = {
  tablet: "Tablet",
  capsule: "Capsule",
  bottle: "Bottle",
  vial: "Vial",
  ampoule: "Ampoule",
  tube: "Tube",
  sachet: "Sachet",
  ml: "ml",
  mg: "mg",
  g: "g",
  piece: "Piece",
  unit: "Unit",
};

export const ALERT_TYPE_LABELS = {
  low_stock: "Low stock",
  near_expiry: "Near expiry",
  expired_stock: "Expired stock",
};

export const ALERT_TYPE_OPTIONS = Object.entries(ALERT_TYPE_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const MEDICINE_CATEGORY_OPTIONS = Object.entries(
  MEDICINE_CATEGORY_LABELS,
).map(([value, label]) => ({ value, label }));

export const DOSAGE_FORM_OPTIONS = Object.entries(DOSAGE_FORM_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const MEDICINE_UNIT_OPTIONS = Object.entries(MEDICINE_UNIT_LABELS).map(
  ([value, label]) => ({ value, label }),
);

export const ADJUSTMENT_TYPE_OPTIONS = [
  { value: "adjustment_increase", label: "Adjustment increase" },
  { value: "adjustment_decrease", label: "Adjustment decrease" },
  { value: "expired_removal", label: "Expired stock removal" },
  { value: "damaged_removal", label: "Damaged stock removal" },
];

export const labelFor = (map, value, fallback = "Unknown") =>
  map[value] || value || fallback;

export const formatDate = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    date,
  );
};

export const formatDateOnly = (value) => {
  if (!value) return "Not recorded";
  const date = value instanceof Date ? value : new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
    date,
  );
};

export const formatDateTime = (value) => {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const personName = (person, fallback = "Patient") =>
  person?.name || person?.fullName || fallback;

export const doctorName = (doctor, fallback = "Doctor") => {
  const name = doctor?.name || doctor?.fullName;
  if (!name) return fallback;
  return /^dr\.?\s/i.test(name) ? name : `Dr. ${name}`;
};

export const formatQuantity = (value, unit = "") => {
  const quantity = Number(value);
  if (!Number.isFinite(quantity)) return "—";
  return `${quantity}${unit ? ` ${unit}` : ""}`;
};

export const getApiError = (error, fallback) =>
  error?.response?.data?.message ||
  error?.message ||
  fallback ||
  "Something went wrong. Please try again.";

export const getFieldErrors = (error) => {
  const errors = {};
  (error?.response?.data?.errors || []).forEach((item) => {
    if (!item?.field) return;
    errors[item.field.split(".")[0]] = item.message;
  });
  return errors;
};

export const dispensingTone = (status) => {
  if (status === "fully_dispensed") return "completed";
  if (status === "partially_dispensed") return "in-progress";
  if (status === "pending_dispensing") return "pending";
  if (status === "cancelled" || status === "expired") return "cancelled";
  return "neutral";
};

export const batchTone = (status) => {
  if (status === "active") return "completed";
  if (status === "near_expiry") return "high";
  if (status === "expired") return "cancelled";
  return "neutral";
};

export const stockTone = (status) => {
  if (status === "available") return "completed";
  if (status === "insufficient_stock") return "high";
  if (status === "out_of_stock" || status === "medicine_not_in_inventory") {
    return "cancelled";
  }
  if (status === "quantity_not_specified") return "neutral";
  return "pending";
};

export const alertTone = (type) => {
  if (type === "expired_stock") return "cancelled";
  if (type === "near_expiry") return "high";
  return "pending";
};

export const toDateInput = (date = new Date()) => {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate(),
  )}`;
};

export const dateInputToIso = (value) => {
  if (!value) return undefined;
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
};

export const newIdempotencyKey = (prefix = "dispense") => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};

export const isWholeNumber = (value) =>
  typeof value === "number"
    ? Number.isInteger(value) && value > 0
    : /^\d+$/.test(String(value ?? "").trim()) && Number(value) > 0;
