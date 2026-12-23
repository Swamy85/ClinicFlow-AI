export const dateInTimeZone = (value, timeZone = "Asia/Kolkata") => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts.map(({ type, value: partValue }) => [type, partValue])
  );
  return `${values.year}-${values.month}-${values.day}`;
};

export const shiftDate = (dateString, days) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const readableDate = (dateString) => {
  if (!dateString) return "";
  return new Intl.DateTimeFormat(undefined, {
    timeZone: "UTC",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date(`${dateString}T12:00:00.000Z`));
};

export const formatDateTime = (value, timeZone, options) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    timeZone,
    ...options,
  }).format(date);
};

export const formatAppointmentTime = (value, timeZone) =>
  formatDateTime(value, timeZone, {
    dateStyle: "medium",
    timeStyle: "short",
  });

export const formatTimeOnly = (value, timeZone) =>
  formatDateTime(value, timeZone, {
    hour: "numeric",
    minute: "2-digit",
  });

export const formatDuration = (minutes) => {
  if (!minutes) return "—";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining ? `${hours} hr ${remaining} min` : `${hours} hr`;
};

export const APPOINTMENT_STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  completed: "Completed",
  no_show: "No show",
};

export const QUEUE_STATUS_LABELS = {
  waiting: "Waiting",
  called: "Called",
  in_consultation: "In consultation",
  completed: "Completed",
  removed: "Removed",
};

export const statusLabel = (status) =>
  APPOINTMENT_STATUS_LABELS[status] || status || "Unknown";

export const queueStatusLabel = (status) =>
  QUEUE_STATUS_LABELS[status] || status || "Unknown";

export const badgeClass = (prefix, status) =>
  `receptionist-badge receptionist-badge--${prefix}-${String(status).replaceAll("_", "-")}`;

export const waitingMinutesLabel = (minutes) => {
  if (minutes === null || minutes === undefined) return "—";
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining ? `${hours} hr ${remaining} min` : `${hours} hr`;
};

export const patientDisplayName = (patient) =>
  patient?.name || patient?.fullName || "Patient";

export const doctorDisplayName = (doctor) =>
  doctor?.name || doctor?.fullName || "Doctor";

export const createRequestId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
};
