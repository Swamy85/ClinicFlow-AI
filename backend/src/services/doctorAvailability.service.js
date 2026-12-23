
import mongoose from "mongoose";

import DoctorAvailability from "../models/DoctorAvailability.js";
import Appointment from "../models/Appointment.js";
import AppointmentSlotLock from "../models/AppointmentSlotLock.js";
import User from "../models/User.js";

import {
  USER_ROLES,
  ACCOUNT_STATUS,
} from "../constants/roles.js";

import {
  APPOINTMENT_STATUS,
  APPOINTMENT_DURATION_MINUTES,
} from "../constants/appointment.js";

import {
  DEFAULT_DOCTOR_TIMEZONE,
  findActiveLeaveForDate,
} from "../utils/scheduleTime.js";
import {
  getClinicRuntimeSettings,
  isSlotWithinClinicOperatingHours,
} from "./clinicRuntime.service.js";

const SLOT_INTERVAL_MINUTES = 15;
const SLOT_INTERVAL_MS = SLOT_INTERVAL_MINUTES * 60 * 1000;

const DEFAULT_DURATION =
  APPOINTMENT_DURATION_MINUTES.DEFAULT;

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const parseDate = (dateString) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    throw createServiceError(
      "Date must use YYYY-MM-DD format.",
      400
    );
  }

  const [year, month, day] = dateString.split("-").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw createServiceError("Invalid calendar date.", 400);
  }

  return { year, month, day, date };
};

const getTimeZoneFormatter = (timezone) => {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
  } catch {
    throw createServiceError(
      "Invalid doctor time zone configuration.",
      400
    );
  }
};

// Convert a local doctor date/time into a UTC Date.
// Iterative offset correction handles normal timezone offsets
// without relying on the server's local timezone.
const localDateTimeToUtc = (
  year,
  month,
  day,
  hour,
  minute,
  formatter
) => {
  const targetTimestamp = Date.UTC(
    year,
    month - 1,
    day,
    hour,
    minute
  );

  let guess = targetTimestamp;

  for (let iteration = 0; iteration < 4; iteration += 1) {
    const parts = formatter.formatToParts(new Date(guess));

    const values = Object.fromEntries(
      parts.map((part) => [part.type, part.value])
    );

    const representedTimestamp = Date.UTC(
      Number(values.year),
      Number(values.month) - 1,
      Number(values.day),
      Number(values.hour),
      Number(values.minute),
      Number(values.second)
    );

    guess += targetTimestamp - representedTimestamp;
  }

  const result = new Date(guess);

  const finalParts = formatter.formatToParts(result);
  const values = Object.fromEntries(
    finalParts.map((part) => [part.type, part.value])
  );

  if (
    Number(values.year) !== year ||
    Number(values.month) !== month ||
    Number(values.day) !== day ||
    Number(values.hour) !== hour ||
    Number(values.minute) !== minute
  ) {
    throw createServiceError(
      "This local appointment time is invalid or ambiguous because of a timezone transition.",
      400
    );
  }

  return result;
};

const parseTime = (time) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);

  if (!match) {
    throw createServiceError(
      "Invalid working-hours configuration.",
      500
    );
  }

  return Number(match[1]) * 60 + Number(match[2]);
};

const overlaps = (startA, endA, startB, endB) => {
  return startA < endB && endA > startB;
};

const getApplicableSchedule = (availability, dateString, dayOfWeek) => {
  const override = (availability.dateOverrides || []).find(
    (entry) => entry.date === dateString
  );

  if (override) {
    return override;
  }

  return (availability.weeklySchedule || []).find(
    (entry) => entry.dayOfWeek === dayOfWeek
  );
};

const verifyDoctor = async (doctorId) => {
  if (!mongoose.isValidObjectId(doctorId)) {
    throw createServiceError("Invalid doctor ID.", 400);
  }

  const doctor = await User.findById(doctorId)
    .select("_id role status isEmailVerified");

  if (
    !doctor ||
    doctor.role !== USER_ROLES.DOCTOR ||
    doctor.status !== ACCOUNT_STATUS.ACTIVE ||
    !doctor.isEmailVerified
  ) {
    throw createServiceError(
      "Doctor is not available.",
      404
    );
  }

  return doctor;
};

/**
 * Derive the doctor's live working state from the stored schedule.
 *
 * `isAcceptingAppointments` controls whether new bookings are allowed. It is
 * intentionally reported separately from this live state: a doctor can be
 * inside working hours while no longer accepting new appointments, or accept
 * appointments while currently outside working hours/on a break. This helper
 * never replaces the booking rules in getDoctorAvailableSlots.
 */
const serializeLeave = (leave) => ({
  id:
    leave?._id || leave?.id
      ? String(leave._id || leave.id)
      : null,
  startDate: leave?.startDate || null,
  endDate: leave?.endDate || null,
  reason: leave?.reason || "",
  status: leave?.status || "active",
});

export const getCurrentAvailability = (availability, now = new Date()) => {
  const checkedAt = now.toISOString();

  if (!availability) {
    return {
      isConfigured: false,
      hasSchedule: false,
      isAcceptingAppointments: false,
      isWithinWorkingHours: false,
      isOnBreak: false,
      isOnLeave: false,
      status: "not_configured",
      statusLabel: "Availability not configured",
      timezone: null,
      localDate: null,
      localTime: null,
      dayOfWeek: null,
      source: null,
      workingHours: [],
      breaks: [],
      leave: null,
      checkedAt,
    };
  }

  const timezone = availability.timezone || DEFAULT_DOCTOR_TIMEZONE;
  const isAcceptingAppointments = Boolean(
    availability.isAcceptingAppointments
  );

  const base = {
    isConfigured: true,
    hasSchedule: false,
    isAcceptingAppointments,
    isOnLeave: false,
    timezone,
    source: null,
    workingHours: [],
    breaks: [],
    leave: null,
    checkedAt,
  };

  let localDate;
  let localTime;
  let dayOfWeek;
  let currentMinutes;

  try {
    const formatter = getTimeZoneFormatter(timezone);
    const values = Object.fromEntries(
      formatter
        .formatToParts(now)
        .map((part) => [part.type, part.value])
    );

    localDate = `${values.year}-${values.month}-${values.day}`;
    localTime = `${values.hour}:${values.minute}`;
    dayOfWeek = new Date(
      Date.UTC(
        Number(values.year),
        Number(values.month) - 1,
        Number(values.day)
      )
    ).getUTCDay();
    currentMinutes =
      Number(values.hour) * 60 + Number(values.minute);
  } catch {
    return {
      ...base,
      isWithinWorkingHours: false,
      isOnBreak: false,
      status: "unknown",
      statusLabel: "Live availability unavailable",
      localDate: null,
      localTime: null,
      dayOfWeek: null,
    };
  }

  const override = (availability.dateOverrides || []).find(
    (entry) => entry.date === localDate
  );

  const schedule = override || (availability.weeklySchedule || []).find(
    (entry) => entry.dayOfWeek === dayOfWeek
  );

  const workingHours = schedule?.workingHours || [];
  const breaks = schedule?.breaks || [];
  const source = override ? "date_override" : "weekly_schedule";
  const activeLeave = findActiveLeaveForDate(
    availability.leaves || [],
    localDate
  );

  const result = {
    ...base,
    hasSchedule: Boolean(schedule),
    localDate,
    localTime,
    dayOfWeek,
    source,
    workingHours,
    breaks,
    leave: activeLeave ? serializeLeave(activeLeave) : null,
  };

  if (activeLeave) {
    return {
      ...result,
      isWithinWorkingHours: false,
      isOnBreak: false,
      isOnLeave: true,
      status: "on_leave",
      statusLabel: "On leave",
    };
  }

  if (!schedule || !schedule.isAvailable) {
    return {
      ...result,
      isWithinWorkingHours: false,
      isOnBreak: false,
      status: "not_scheduled",
      statusLabel: "Not scheduled today",
    };
  }

  const activeWindow = workingHours.find(
    (interval) =>
      currentMinutes >= parseTime(interval.startTime) &&
      currentMinutes < parseTime(interval.endTime)
  );

  if (!activeWindow) {
    return {
      ...result,
      isWithinWorkingHours: false,
      isOnBreak: false,
      status: "outside_working_hours",
      statusLabel: "Outside working hours",
    };
  }

  const isOnBreak = breaks.some(
    (interval) =>
      currentMinutes >= parseTime(interval.startTime) &&
      currentMinutes < parseTime(interval.endTime)
  );

  return {
    ...result,
    isWithinWorkingHours: true,
    isOnBreak,
    status: isOnBreak ? "on_break" : "available",
    statusLabel: isOnBreak ? "On a break" : "Within working hours",
  };
};

export const getDoctorAvailableSlots = async ({
  doctorId,
  date: dateString,
  durationMinutes: requestedDuration,
  excludeAppointmentId,
  excludeReservationKey,
}) => {
  const { year, month, day, date } = parseDate(dateString);
  await verifyDoctor(doctorId);

  // Clinic-wide settings are resolved once per request. When no configuration
  // has been saved every value keeps the repository's original behavior:
  // no clinic-hours restriction, no buffer, no advance limits and a 30 minute
  // fallback duration.
  const clinicSettings = await getClinicRuntimeSettings();
  const appointmentSettings = clinicSettings.appointmentSettings || {};
  const clinicDefaultDuration =
    Number(appointmentSettings.defaultDurationMinutes) || DEFAULT_DURATION;
  const clinicOperatingHours = {
    ...(clinicSettings.operatingHours || {}),
    timezone:
      clinicSettings.profile?.timezone || DEFAULT_DOCTOR_TIMEZONE,
  };

  const availability = await DoctorAvailability.findOne({
    doctorId,
  }).lean();

  if (!availability || !availability.isAcceptingAppointments) {
    return {
      doctorId,
      date: dateString,
      timezone: availability?.timezone || DEFAULT_DOCTOR_TIMEZONE,
      durationMinutes:
        availability?.slotDurationMinutes || clinicDefaultDuration,
      slots: [],
    };
  }

  // Leave is a full-day unavailability block. It takes precedence over the
  // weekly schedule and any date override, and never cancels existing records.
  const activeLeave = findActiveLeaveForDate(
    availability.leaves || [],
    dateString
  );
  if (activeLeave) {
    return {
      doctorId,
      date: dateString,
      timezone: availability.timezone || DEFAULT_DOCTOR_TIMEZONE,
      durationMinutes: availability.slotDurationMinutes || DEFAULT_DURATION,
      isOnLeave: true,
      leave: serializeLeave(activeLeave),
      slots: [],
    };
  }

  const formatter = getTimeZoneFormatter(availability.timezone);

  const dayOfWeek = date.getUTCDay();

  const schedule = getApplicableSchedule(
    availability,
    dateString,
    dayOfWeek
  );

  if (!schedule || !schedule.isAvailable) {
    return {
      doctorId,
      date: dateString,
      timezone: availability.timezone,
      durationMinutes: availability.slotDurationMinutes || DEFAULT_DURATION,
      slots: [],
    };
  }

  const workingHours = schedule.workingHours || [];
  const breaks = schedule.breaks || [];

  const durationMinutes =
    requestedDuration || availability.slotDurationMinutes || clinicDefaultDuration;

  const slotDurationMs = durationMinutes * 60 * 1000;

  const now = new Date();
  const bufferMinutes = Math.max(
    0,
    Number(appointmentSettings.bufferMinutes) || 0
  );
  const bufferMs = bufferMinutes * 60 * 1000;
  const minimumAdvanceMinutes = Math.max(
    0,
    Number(appointmentSettings.minimumAdvanceMinutes) || 0
  );
  const earliestStartMs = now.getTime() + minimumAdvanceMinutes * 60 * 1000;
  const maximumAdvanceDays = Math.max(
    0,
    Number(appointmentSettings.maximumAdvanceDays) || 0
  );
  // The booking window is enforced only after an administrator saves
  // appointment settings. Before that, doctors remain bookable as far ahead as
  // their own weekly schedule allows, matching the original behavior.
  const latestStartMs =
    appointmentSettings.configured === true && maximumAdvanceDays > 0
      ? now.getTime() + maximumAdvanceDays * 24 * 60 * 60 * 1000
      : Number.POSITIVE_INFINITY;

  const dayStart = localDateTimeToUtc(
    year,
    month,
    day,
    0,
    0,
    formatter
  );

  const nextDay = new Date(
    Date.UTC(year, month - 1, day + 1)
  );

  const nextDayParts = {
    year: nextDay.getUTCFullYear(),
    month: nextDay.getUTCMonth() + 1,
    day: nextDay.getUTCDate(),
  };

  const dayEnd = localDateTimeToUtc(
    nextDayParts.year,
    nextDayParts.month,
    nextDayParts.day,
    0,
    0,
    formatter
  );

  const appointmentFilter = {
    doctorId,
    scheduledAt: {
      $gte: dayStart,
      $lt: dayEnd,
    },
    status: {
      $nin: [APPOINTMENT_STATUS.CANCELLED],
    },
  };
  if (excludeAppointmentId) {
    appointmentFilter._id = { $ne: new mongoose.Types.ObjectId(excludeAppointmentId) };
  }

  const existingAppointments = await Appointment.find(appointmentFilter)
    .select("scheduledAt durationMinutes")
    .lean();

  // The configured buffer is applied around existing appointments only when an
  // administrator has saved a non-zero value. Existing appointment records are
  // never modified by this calculation.
  const appointmentIntervals = existingAppointments.map(
    (appointment) => ({
      start: appointment.scheduledAt.getTime() - bufferMs,
      end:
        appointment.scheduledAt.getTime() +
        appointment.durationMinutes * 60 * 1000 +
        bufferMs,
    })
  );

  const candidateSlots = [];

  for (const interval of workingHours) {
    const intervalStart = parseTime(interval.startTime);
    const intervalEnd = parseTime(interval.endTime);

    for (
      let startMinute = intervalStart;
      startMinute + durationMinutes <= intervalEnd;
      startMinute += SLOT_INTERVAL_MINUTES
    ) {
      const startHour = Math.floor(startMinute / 60);
      const minute = startMinute % 60;

      const slotStart = localDateTimeToUtc(
        year,
        month,
        day,
        startHour,
        minute,
        formatter
      );

      const slotEnd = new Date(
        slotStart.getTime() + slotDurationMs
      );

      if (
        slotStart.getTime() < earliestStartMs ||
        slotStart.getTime() > latestStartMs
      ) {
        continue;
      }

      // Clinic operating hours are enforced only after an administrator saves
      // them with `configured: true`. Until then every doctor slot inside the
      // doctor's own schedule remains bookable exactly as before.
      if (
        !isSlotWithinClinicOperatingHours({
          start: slotStart,
          end: slotEnd,
          operatingHours: clinicOperatingHours,
        })
      ) {
        continue;
      }

      const overlapsBreak = breaks.some((breakInterval) => {
        const breakStartMinute = parseTime(
          breakInterval.startTime
        );

        const breakEndMinute = parseTime(
          breakInterval.endTime
        );

        return overlaps(
          startMinute,
          startMinute + durationMinutes,
          breakStartMinute,
          breakEndMinute
        );
      });

      if (overlapsBreak) {
        continue;
      }

      const overlapsAppointment = appointmentIntervals.some(
        (appointment) =>
          overlaps(
            slotStart.getTime(),
            slotEnd.getTime(),
            appointment.start,
            appointment.end
          )
      );

      if (overlapsAppointment) {
        continue;
      }

      candidateSlots.push({
        start: slotStart,
        end: slotEnd,
      });
    }
  }

  if (candidateSlots.length === 0) {
    return {
      doctorId,
      date: dateString,
      timezone: availability.timezone,
      durationMinutes,
      slots: [],
    };
  }

  // Check all 15-minute locks that would be needed
  // by each 30-minute appointment.
const requiredLockTimes = [
  ...new Set(
    candidateSlots.flatMap(({ start }) => {
      const slotCount = Math.ceil(
        durationMinutes / SLOT_INTERVAL_MINUTES
      );

      return Array.from(
        { length: slotCount },
        (_, index) =>
          start.getTime() + index * SLOT_INTERVAL_MS
      );
    })
  ),
].map((timestamp) => new Date(timestamp));

  const lockFilter = {
    doctorId,
    slotStart: { $in: requiredLockTimes },
    expiresAt: { $gt: now },
  };
  if (excludeReservationKey) {
    lockFilter.reservationKey = { $ne: excludeReservationKey };
  }

  const existingLocks = await AppointmentSlotLock.find(lockFilter)
    .select("slotStart")
    .lean();

  const lockedTimes = new Set(
    existingLocks.map((lock) => lock.slotStart.getTime())
  );

  const slots = candidateSlots

.filter(({ start }) => {
  const requiredSlotCount = Math.ceil(
    durationMinutes / SLOT_INTERVAL_MINUTES
  );

  return Array.from(
    { length: requiredSlotCount },
    (_, index) =>
      start.getTime() + index * SLOT_INTERVAL_MS
  ).every((slotTime) => !lockedTimes.has(slotTime));
})

    .map(({ start, end }) => ({
      start: start.toISOString(),
      end: end.toISOString(),
      localStart: `${dateString} ${start.toLocaleTimeString("en-GB", {
        timeZone: availability.timezone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })}`,
    }));

  return {
    doctorId,
    date: dateString,
    timezone: availability.timezone,
    durationMinutes,
    slots,
  };
};
