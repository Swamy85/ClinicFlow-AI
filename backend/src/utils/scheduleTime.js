
/**
 * Shared date/time helpers for doctor scheduling.
 *
 * Schedule dates are stored as doctor-local YYYY-MM-DD strings. Appointment
 * timestamps remain UTC Dates and are converted with the doctor's IANA
 * timezone before they are compared with schedule entries.
 */

export const DEFAULT_DOCTOR_TIMEZONE = "Asia/Kolkata";

// Shared, deliberately small IANA timezone catalogue used by doctor schedules
// and clinic configuration. Scheduling still validates arbitrary valid IANA
// timezones stored on legacy records; this list only powers pickers.
export const SUPPORTED_TIMEZONES = Object.freeze([
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "Africa/Johannesburg",
  "UTC",
]);

const formatterCache = new Map();

const getFormatter = (timezone) => {
  if (formatterCache.has(timezone)) return formatterCache.get(timezone);

  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });

  formatterCache.set(timezone, formatter);
  return formatter;
};

export const isValidTimeZone = (timezone) => {
  if (typeof timezone !== "string" || timezone.trim() === "") return false;

  try {
    getFormatter(timezone);
    return true;
  } catch {
    return false;
  }
};

export const getDatePartsInTimeZone = (date, timezone) => {
  const values = Object.fromEntries(
    getFormatter(timezone)
      .formatToParts(date)
      .map(({ type, value }) => [type, value])
  );

  const localDate = `${values.year}-${values.month}-${values.day}`;
  const hours = Number(values.hour);
  const minutes = Number(values.minute);

  return {
    localDate,
    localTime: `${values.hour}:${values.minute}`,
    minutes: hours * 60 + minutes,
    dayOfWeek: new Date(
      Date.UTC(
        Number(values.year),
        Number(values.month) - 1,
        Number(values.day)
      )
    ).getUTCDay(),
  };
};

export const getLocalToday = (timezone, now = new Date()) =>
  getDatePartsInTimeZone(now, timezone).localDate;

export const timeToMinutes = (time) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

export const isDateWithinLeave = (leave, dateString) =>
  leave?.status === "active" &&
  leave.startDate <= dateString &&
  leave.endDate >= dateString;

export const findActiveLeaveForDate = (leaves = [], dateString) =>
  leaves.find((leave) => isDateWithinLeave(leave, dateString)) || null;

export const findScheduleEntry = (
  weeklySchedule = [],
  dateOverrides = [],
  localDate,
  dayOfWeek
) => {
  const override = dateOverrides.find((entry) => entry.date === localDate);
  if (override) return override;
  return weeklySchedule.find((entry) => entry.dayOfWeek === dayOfWeek) || null;
};

export const addCalendarDays = (dateString, days) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

export const localMidnightToUtc = (dateString, timezone) => {
  const [year, month, day] = dateString.split("-").map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  let candidate = targetUtc;

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(candidate));
    const values = Object.fromEntries(
      parts.map(({ type, value }) => [type, value])
    );
    const representedUtc = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
      Number(values.second)
    );
    const difference = targetUtc - representedUtc;
    candidate += difference;
    if (difference === 0) break;
  }

  return new Date(candidate);
};

export const getLocalDayRange = (timezone, now = new Date()) => {
  const { localDate } = getDatePartsInTimeZone(now, timezone);
  return {
    date: localDate,
    start: localMidnightToUtc(localDate, timezone),
    end: localMidnightToUtc(addCalendarDays(localDate, 1), timezone),
  };
};

