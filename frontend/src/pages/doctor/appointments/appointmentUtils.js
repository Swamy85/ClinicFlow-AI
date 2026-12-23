export const APPOINTMENT_STATUS_OPTIONS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "confirmed", label: "Confirmed" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "no_show", label: "No-show" },
];

export const STATUS_LABELS = {
  pending: "Pending",
  confirmed: "Confirmed",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-show",
};

export const statusLabel = (status) => STATUS_LABELS[status] || status || "Unknown";

export const statusClass = (status) => `is-${String(status || "unknown").replaceAll("_", "-")}`;

export const typeLabel = (type) =>
  type === "video" ? "Video consultation" : "In-person consultation";

export const formatInTimezone = (value, timezone, options) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  try {
    return new Intl.DateTimeFormat(undefined, {
      timeZone: timezone || "UTC",
      ...options,
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat(undefined, options).format(date);
  }
};

export const formatAppointmentDateTime = (value, timezone) => {
  const date = formatInTimezone(value, timezone, { dateStyle: "full" });
  const time = formatInTimezone(value, timezone, {
    hour: "numeric",
    minute: "2-digit",
  });
  return date && time ? { date, time, timezone: timezone || "UTC" } : null;
};

export const formatShortDateTime = (value, timezone) => {
  const date = formatInTimezone(value, timezone, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
  const time = formatInTimezone(value, timezone, {
    hour: "numeric",
    minute: "2-digit",
  });
  return date && time ? `${date} · ${time}` : "Date unavailable";
};

const appointmentEndsAt = (appointment) => {
  const start = new Date(appointment?.scheduledAt);
  if (Number.isNaN(start.getTime())) return null;
  const duration = Number(appointment?.durationMinutes) || 0;
  return new Date(start.getTime() + duration * 60_000);
};

export const actionEligibility = (appointment, now = new Date()) => {
  if (!appointment?.scheduledAt) {
    return { confirm: false, cancel: false, complete: false, noShow: false };
  }

  const scheduledAt = new Date(appointment.scheduledAt);
  const active = ["pending", "confirmed"].includes(appointment.status);
  const future = scheduledAt > now;
  const started = scheduledAt <= now;
  const endsAt = appointmentEndsAt(appointment);
  const ended = Boolean(endsAt && endsAt <= now);

  return {
    confirm: appointment.status === "pending" && future,
    cancel: active && future,
    complete: active && started,
    noShow: active && ended,
    scheduledAt,
    endsAt,
  };
};

export const getActionError = (error, fallback) => {
  const issues = error.response?.data?.errors;
  if (Array.isArray(issues) && issues.length > 0) {
    const message = issues
      .map((issue) => issue.message)
      .filter(Boolean)
      .slice(0, 2)
      .join(" ");
    if (message) return message;
  }

  return error.response?.data?.message || fallback;
};
