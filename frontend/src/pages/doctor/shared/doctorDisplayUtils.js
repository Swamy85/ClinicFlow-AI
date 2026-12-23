export const formatDate = (value, fallback = "Not recorded") => {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};

export const formatDateTime = (value, fallback = "Not recorded") => {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
};

export const formatTime = (value, fallback = "Time unavailable") => {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

export const formatDateOnly = (value, fallback = "Not specified") => {
  if (!value) return fallback;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(date);
};

export const formatAge = (age, dateOfBirth) => {
  if (Number.isInteger(age)) return `${age} yrs`;
  if (!dateOfBirth) return "Age unavailable";
  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return "Age unavailable";
  const now = new Date();
  let value = now.getUTCFullYear() - birth.getUTCFullYear();
  const monthDifference = now.getUTCMonth() - birth.getUTCMonth();
  if (
    monthDifference < 0 ||
    (monthDifference === 0 && now.getUTCDate() < birth.getUTCDate())
  ) {
    value -= 1;
  }
  return value >= 0 ? `${value} yrs` : "Age unavailable";
};

export const formatReference = (value) => {
  if (!value) return "Not available";
  const text = String(value);
  return text.length > 10 ? text.slice(-8).toUpperCase() : text.toUpperCase();
};

export const prescriptionStatusLabels = {
  draft: "Draft",
  pending: "Pending",
  active: "Finalized",
  completed: "Completed",
  cancelled: "Cancelled",
  expired: "Expired",
  withheld: "Withheld",
};

export const prescriptionStatusLabel = (status) =>
  prescriptionStatusLabels[status] || status || "Unknown";

export const prescriptionStatusClass = (status) =>
  `is-${String(status || "unknown").replaceAll("_", "-")}`;

export const lifecycleLabel = (lifecycle) =>
  lifecycle === "finalized" ? "Finalized" : "Draft";

export const accountStatusLabels = {
  active: "Active",
  inactive: "Inactive",
  suspended: "Suspended",
  pending_verification: "Pending verification",
};

export const accountStatusLabel = (status) =>
  accountStatusLabels[status] || "Status unavailable";

export const accountStatusClass = (status) =>
  `is-${String(status || "unknown").replaceAll("_", "-")}`;

export const relationshipLabel = (relationship) =>
  relationship === "upcoming" ? "Upcoming appointment" : "Past appointment";

export const appointmentStatusLabels = {
  pending: "Pending",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

export const appointmentStatusLabel = (status) =>
  appointmentStatusLabels[status] || status || "Unknown";

export const appointmentStatusClass = (status) =>
  `is-${String(status || "unknown").replaceAll("_", "-")}`;
