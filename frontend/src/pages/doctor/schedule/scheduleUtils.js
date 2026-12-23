export const WEEKDAYS = [
  { value: 1, label: "Monday", short: "Mon" },
  { value: 2, label: "Tuesday", short: "Tue" },
  { value: 3, label: "Wednesday", short: "Wed" },
  { value: 4, label: "Thursday", short: "Thu" },
  { value: 5, label: "Friday", short: "Fri" },
  { value: 6, label: "Saturday", short: "Sat" },
  { value: 0, label: "Sunday", short: "Sun" },
];

export const DURATION_PRESETS = [15, 20, 30, 45, 60, 90, 120];

export const getTimezone = (availability) => availability?.timezone || "UTC";

export const localToday = (timezone) => {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const values = Object.fromEntries(
      parts.map(({ type, value }) => [type, value])
    );
    return `${values.year}-${values.month}-${values.day}`;
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
};

export const formatDate = (dateString, options = {}) => {
  if (!dateString) return "—";
  const [year, month, day] = dateString.split("-").map(Number);
  if (!year || !month || !day) return dateString;
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...options,
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
};

export const formatPeriods = (periods = []) =>
  periods.length
    ? periods.map(({ startTime, endTime }) => `${startTime}–${endTime}`).join(", ")
    : "None configured";

export const toInterval = (interval = {}) => ({
  startTime: interval.startTime || "",
  endTime: interval.endTime || "",
});

export const toWeeklyDraft = (weeklySchedule = []) =>
  WEEKDAYS.map(({ value }) => {
    const entry = weeklySchedule.find((item) => item.dayOfWeek === value);
    return {
      dayOfWeek: value,
      isAvailable: Boolean(entry?.isAvailable),
      workingHours: (entry?.workingHours || []).map(toInterval),
      breaks: (entry?.breaks || []).map(toInterval),
    };
  });

export const toOverrideDraft = (override = null) => ({
  date: override?.date || "",
  isAvailable: override?.isAvailable ?? true,
  workingHours: (override?.workingHours || []).map(toInterval),
  breaks: (override?.breaks || []).map(toInterval),
  reason: override?.reason || "",
});

const timeToMinutes = (value) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours * 60 + minutes;
};

const validateIntervals = (intervals, label, prefix, errors) => {
  const minutes = intervals.map((interval) => ({
    start: timeToMinutes(interval.startTime),
    end: timeToMinutes(interval.endTime),
  }));

  minutes.forEach(({ start, end }, index) => {
    if (start === null || end === null) {
      errors.push(`${prefix} ${label} ${index + 1}: choose a start and end time.`);
    } else if (start >= end) {
      errors.push(`${prefix} ${label} ${index + 1}: end time must be after start time.`);
    }
  });

  const ordered = [...minutes].sort((a, b) => (a.start ?? 0) - (b.start ?? 0));
  for (let index = 1; index < ordered.length; index += 1) {
    if (
      ordered[index].start !== null &&
      ordered[index - 1].end !== null &&
      ordered[index].start < ordered[index - 1].end
    ) {
      errors.push(`${prefix} ${label} periods cannot overlap.`);
      break;
    }
  }
};

export const validateDaySchedule = (day) => {
  const errors = [];
  if (!day.isAvailable) {
    // Hours and breaks are stripped from the payload for disabled days, so a
    // disabled day is always valid even if previous edits are still retained.
    return errors;
  }

  if (day.workingHours.length === 0) {
    errors.push("Add at least one working session for an enabled day.");
  }

  validateIntervals(day.workingHours, "working", "", errors);
  validateIntervals(day.breaks, "break", "", errors);

  for (const breakInterval of day.breaks) {
    const breakStart = timeToMinutes(breakInterval.startTime);
    const breakEnd = timeToMinutes(breakInterval.endTime);
    if (breakStart === null || breakEnd === null) continue;
    const contained = day.workingHours.some((workingInterval) => {
      const start = timeToMinutes(workingInterval.startTime);
      const end = timeToMinutes(workingInterval.endTime);
      return start !== null && end !== null && breakStart >= start && breakEnd <= end;
    });
    if (!contained) {
      errors.push("Breaks must fall completely within a working session.");
      break;
    }
  }

  return errors;
};

export const validateWeeklyDraft = (draft) => {
  const errorsByDay = {};
  draft.forEach((day, index) => {
    const errors = validateDaySchedule(day);
    if (errors.length > 0) errorsByDay[index] = errors;
  });
  return errorsByDay;
};

export const validateOverride = (override, allOverrides, editingIndex) => {
  const errors = [];
  if (!override.date) errors.push("Choose a date for this override.");
  if (
    override.date &&
    allOverrides.some(
      (item, index) => index !== editingIndex && item.date === override.date
    )
  ) {
    errors.push("An override already exists for this date.");
  }

  if (override.isAvailable) {
    if (override.workingHours.length === 0) {
      errors.push("Add at least one working session, or mark the date unavailable.");
    }
    validateIntervals(override.workingHours, "working", "Override:", errors);
    validateIntervals(override.breaks, "break", "Override:", errors);

    for (const breakInterval of override.breaks) {
      const breakStart = timeToMinutes(breakInterval.startTime);
      const breakEnd = timeToMinutes(breakInterval.endTime);
      if (breakStart === null || breakEnd === null) continue;
      const contained = override.workingHours.some((workingInterval) => {
        const start = timeToMinutes(workingInterval.startTime);
        const end = timeToMinutes(workingInterval.endTime);
        return start !== null && end !== null && breakStart >= start && breakEnd <= end;
      });
      if (!contained) {
        errors.push("Breaks must fall completely within a working session.");
        break;
      }
    }
  }

  return errors;
};

export const toWeeklyPayload = (draft) =>
  draft.map((day) => ({
    dayOfWeek: day.dayOfWeek,
    isAvailable: day.isAvailable,
    workingHours: day.isAvailable ? day.workingHours : [],
    breaks: day.isAvailable ? day.breaks : [],
  }));

export const toOverridesPayload = (overrides) =>
  overrides.map((override) => ({
    date: override.date,
    isAvailable: override.isAvailable,
    workingHours: override.isAvailable ? override.workingHours : [],
    breaks: override.isAvailable ? override.breaks : [],
    reason: override.reason || "",
  }));

export const leavePhase = (leave, today) => {
  if (leave.status === "cancelled") return "cancelled";
  if (leave.endDate < today) return "past";
  if (leave.startDate > today) return "upcoming";
  return "current";
};

export const leavePhaseLabel = (phase) => {
  if (phase === "current") return "On leave now";
  if (phase === "upcoming") return "Upcoming";
  if (phase === "past") return "Past";
  return "Cancelled";
};

export const getScheduleErrorMessage = (error) => {
  const issues = error.response?.data?.errors;
  if (Array.isArray(issues) && issues.length > 0) {
    const message = issues
      .map((issue) => issue.message)
      .filter(Boolean)
      .slice(0, 2)
      .join(" ");
    if (message) return message;
  }
  return (
    error.response?.data?.message ||
    "We couldn't save your schedule. Please try again."
  );
};

export const getConflicts = (error) => {
  const conflicts = error.response?.data?.conflicts;
  return Array.isArray(conflicts) ? conflicts : [];
};

export const formatConflictTime = (conflict) => {
  if (!conflict?.scheduledAt) return "Scheduled appointment";
  try {
    return new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
    }).format(new Date(conflict.scheduledAt));
  } catch {
    return "Scheduled appointment";
  }
};

export const withInterval = (intervals, interval = {}) => [
  ...intervals,
  { startTime: "", endTime: "", ...interval },
];
