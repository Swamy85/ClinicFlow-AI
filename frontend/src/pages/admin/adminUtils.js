export const APPOINTMENT_STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  completed: "Completed",
  no_show: "No show",
};

export const PAYMENT_STATUS_LABELS = {
  pending: "Pending",
  processing: "Processing",
  successful: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
};

export const ACCOUNT_STATUS_LABELS = {
  active: "Active",
  inactive: "Inactive",
  suspended: "Suspended",
  pending_verification: "Pending verification",
};

export const DESIGNATION_LABELS = {
  receptionist: "Receptionist",
  nurse: "Nurse",
  lab_technician: "Lab Technician",
  lab_supervisor: "Lab Supervisor",
  billing_executive: "Billing Executive",
  pharmacist: "Pharmacist",
  clinic_coordinator: "Clinic Coordinator",
};

export const DEPARTMENT_LABELS = {
  reception: "Reception",
  nursing: "Nursing",
  laboratory: "Laboratory",
  billing: "Billing",
  pharmacy: "Pharmacy",
  unassigned: "Unassigned",
};

export const ACTIVITY_CATEGORY_LABELS = {
  task: "Tasks",
  profile: "Profile",
  patient: "Patients",
  appointment: "Appointments",
  queue: "Queue",
  communication: "Communication",
  nursing: "Nursing",
  lab: "Laboratory",
  billing: "Billing",
  pharmacy: "Pharmacy",
};

export const ACTIVITY_CATEGORY_OPTIONS = Object.entries(
  ACTIVITY_CATEGORY_LABELS,
).map(([value, label]) => ({ value, label }));

export const RANGE_OPTIONS = [
  { value: 30, label: "Last 30 days" },
  { value: 60, label: "Last 60 days" },
  { value: 90, label: "Last 90 days" },
];

export const labelFor = (map, value, fallback = "Unknown") =>
  map[value] || value || fallback;

export const formatMoney = (value, currency = "INR") => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "—";

  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "INR",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency || ""} ${amount.toFixed(2)}`.trim();
  }
};

export const formatNumber = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return "0";
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: 0,
  }).format(number);
};

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const parseDate = (value) => {
  if (!value) return null;
  if (DATE_ONLY_PATTERN.test(value)) {
    return new Date(`${value}T00:00:00.000Z`);
  }
  return new Date(value);
};

export const formatDate = (value) => {
  const date = parseDate(value);
  if (!date || Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeZone: DATE_ONLY_PATTERN.test(value) ? "UTC" : undefined,
  }).format(date);
};

export const formatDateTime = (value) => {
  const date = parseDate(value);
  if (!date || Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const formatRange = (range) => {
  if (!range?.from || !range?.to) return "";
  if (range.from === range.to) return formatDate(range.from);
  return `${formatDate(range.from)} – ${formatDate(range.to)}`;
};

export const getApiError = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

export const accountStatusTone = (status) =>
  ({
    active: "completed",
    inactive: "neutral",
    suspended: "cancelled",
    pending_verification: "pending",
  })[status] || "neutral";

export const appointmentStatusTone = (status) =>
  ({
    pending: "pending",
    confirmed: "in-progress",
    completed: "completed",
    cancelled: "cancelled",
    no_show: "urgent",
  })[status] || "neutral";

export const paymentStatusTone = (status) =>
  ({
    successful: "completed",
    partially_refunded: "in-progress",
    refunded: "in-progress",
    pending: "pending",
    processing: "in-progress",
    failed: "cancelled",
    cancelled: "cancelled",
  })[status] || "neutral";
