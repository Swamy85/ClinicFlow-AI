
import Appointment from "../models/Appointment.js";
import DoctorAvailability from "../models/DoctorAvailability.js";

import {
  APPOINTMENT_DURATION_MINUTES,
  APPOINTMENT_STATUS,
} from "../constants/appointment.js";

import {
  DEFAULT_DOCTOR_TIMEZONE,
  findScheduleEntry,
  getDatePartsInTimeZone,
  getLocalToday,
  isValidTimeZone,
  SUPPORTED_TIMEZONES,
  timeToMinutes,
} from "../utils/scheduleTime.js";

const WEEKDAYS = Object.freeze([
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
]);

const SCHEDULE_KEYS = Object.freeze([
  "timezone",
  "weeklySchedule",
  "dateOverrides",
  "slotDurationMinutes",
  "isAcceptingAppointments",
]);

const ACTIVE_APPOINTMENT_STATUSES = Object.freeze([
  APPOINTMENT_STATUS.PENDING,
  APPOINTMENT_STATUS.CONFIRMED,
]);

export const scheduleOptions = Object.freeze({
  weekdays: WEEKDAYS,
  timezones: SUPPORTED_TIMEZONES,
  defaultTimezone: DEFAULT_DOCTOR_TIMEZONE,
  slotDuration: {
    min: APPOINTMENT_DURATION_MINUTES.MINIMUM,
    max: APPOINTMENT_DURATION_MINUTES.MAXIMUM,
    default: APPOINTMENT_DURATION_MINUTES.DEFAULT,
  },
  leaveStatuses: ["active", "cancelled"],
  leavePolicy: "self_managed",
});

const isValidObjectId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const createScheduleError = (message, statusCode, extra = {}) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  Object.assign(error, extra);
  return error;
};

const serializeInterval = (interval) => ({
  startTime: interval.startTime,
  endTime: interval.endTime,
});

const serializeScheduleEntry = (entry) => ({
  dayOfWeek: entry.dayOfWeek,
  isAvailable: Boolean(entry.isAvailable),
  workingHours: (entry.workingHours || []).map(serializeInterval),
  breaks: (entry.breaks || []).map(serializeInterval),
});

const serializeDateOverride = (override) => ({
  date: override.date,
  isAvailable: Boolean(override.isAvailable),
  workingHours: (override.workingHours || []).map(serializeInterval),
  breaks: (override.breaks || []).map(serializeInterval),
  reason: override.reason || "",
});

export const serializeLeave = (leave) => ({
  id: leave._id ? String(leave._id) : null,
  startDate: leave.startDate,
  endDate: leave.endDate,
  reason: leave.reason || "",
  status: leave.status || "active",
  cancelledAt: leave.cancelledAt || null,
  createdAt: leave.createdAt || null,
  updatedAt: leave.updatedAt || null,
});

export const serializeDoctorAvailability = (availability) => {
  if (!availability) return null;

  return {
    id: availability._id ? String(availability._id) : null,
    timezone: availability.timezone || DEFAULT_DOCTOR_TIMEZONE,
    weeklySchedule: (availability.weeklySchedule || []).map(
      serializeScheduleEntry
    ),
    dateOverrides: (availability.dateOverrides || []).map(
      serializeDateOverride
    ),
    leaves: (availability.leaves || []).map(serializeLeave),
    slotDurationMinutes:
      availability.slotDurationMinutes ||
      APPOINTMENT_DURATION_MINUTES.DEFAULT,
    isAcceptingAppointments: Boolean(
      availability.isAcceptingAppointments
    ),
    createdAt: availability.createdAt || null,
    updatedAt: availability.updatedAt || null,
  };
};

const serializeAppointmentConflict = (appointment, timezone) => {
  const local = getDatePartsInTimeZone(
    new Date(appointment.scheduledAt),
    timezone
  );

  return {
    id: appointment._id ? String(appointment._id) : null,
    scheduledAt: appointment.scheduledAt,
    durationMinutes: appointment.durationMinutes,
    status: appointment.status,
    localDate: local.localDate,
    localTime: local.localTime,
  };
};

/**
 * Check whether a booked appointment still fits the supplied schedule.
 * Existing appointments keep their stored duration; only the schedule rules
 * change when the doctor edits availability.
 */
export const appointmentFitsSchedule = (
  appointment,
  { timezone, weeklySchedule = [], dateOverrides = [] }
) => {
  const { localDate, minutes, dayOfWeek } = getDatePartsInTimeZone(
    new Date(appointment.scheduledAt),
    timezone
  );
  const entry = findScheduleEntry(
    weeklySchedule,
    dateOverrides,
    localDate,
    dayOfWeek
  );

  if (!entry || !entry.isAvailable) return false;

  const durationMinutes =
    appointment.durationMinutes || APPOINTMENT_DURATION_MINUTES.DEFAULT;
  const endMinutes = minutes + durationMinutes;

  const withinWorkingHours = (entry.workingHours || []).some((interval) => {
    const start = timeToMinutes(interval.startTime);
    const end = timeToMinutes(interval.endTime);
    return (
      start !== null &&
      end !== null &&
      minutes >= start &&
      endMinutes <= end
    );
  });

  if (!withinWorkingHours) return false;

  const overlapsBreak = (entry.breaks || []).some((interval) => {
    const start = timeToMinutes(interval.startTime);
    const end = timeToMinutes(interval.endTime);
    return (
      start !== null &&
      end !== null &&
      minutes < end &&
      endMinutes > start
    );
  });

  return !overlapsBreak;
};

const getFutureActiveAppointments = async (doctorId, now) =>
  Appointment.find({
    doctorId,
    scheduledAt: { $gt: now },
    status: { $in: ACTIVE_APPOINTMENT_STATUSES },
  })
    .select("_id scheduledAt durationMinutes status")
    .sort({ scheduledAt: 1 })
    .lean();

export const findScheduleAppointmentConflicts = async (
  doctorId,
  schedule,
  now = new Date()
) => {
  const appointments = await getFutureActiveAppointments(doctorId, now);

  return appointments
    .filter((appointment) => !appointmentFitsSchedule(appointment, schedule))
    .map((appointment) =>
      serializeAppointmentConflict(appointment, schedule.timezone)
    );
};

export const findLeaveAppointmentConflicts = async (
  doctorId,
  { startDate, endDate, timezone },
  now = new Date()
) => {
  const appointments = await getFutureActiveAppointments(doctorId, now);

  return appointments
    .filter((appointment) => {
      const { localDate } = getDatePartsInTimeZone(
        new Date(appointment.scheduledAt),
        timezone
      );
      return localDate >= startDate && localDate <= endDate;
    })
    .map((appointment) => serializeAppointmentConflict(appointment, timezone));
};

const conflictError = (message, conflicts) =>
  createScheduleError(message, 409, { conflicts });

const throwsForScheduleConflicts = async (doctorId, schedule, now) => {
  const conflicts = await findScheduleAppointmentConflicts(
    doctorId,
    schedule,
    now
  );

  if (conflicts.length > 0) {
    throw conflictError(
      `This schedule change conflicts with ${conflicts.length} existing ${
        conflicts.length === 1 ? "appointment" : "appointments"
      }. Resolve or reschedule ${conflicts.length === 1 ? "it" : "them"} before saving.`,
      conflicts
    );
  }
};

const throwsForLeaveConflicts = async (doctorId, range, now) => {
  const conflicts = await findLeaveAppointmentConflicts(
    doctorId,
    range,
    now
  );

  if (conflicts.length > 0) {
    throw conflictError(
      `This leave period conflicts with ${conflicts.length} existing ${
        conflicts.length === 1 ? "appointment" : "appointments"
      }. Resolve or reschedule ${conflicts.length === 1 ? "it" : "them"} before applying for leave.`,
      conflicts
    );
  }
};

const findOverlappingActiveLeave = (leaves = [], startDate, endDate, ignoreId) =>
  leaves.find(
    (leave) =>
      leave.status === "active" &&
      (!ignoreId || String(leave._id) !== String(ignoreId)) &&
      leave.startDate <= endDate &&
      leave.endDate >= startDate
  );

export const updateDoctorSchedule = async (
  doctorId,
  updates,
  now = new Date()
) => {
  if (!isValidObjectId(doctorId)) {
    throw createScheduleError(
      "Authenticated doctor identity is invalid.",
      401
    );
  }

  const providedKeys = SCHEDULE_KEYS.filter((key) =>
    Object.hasOwn(updates || {}, key)
  );

  if (providedKeys.length === 0) {
    throw createScheduleError(
      "Provide at least one schedule setting to update.",
      400
    );
  }

  const existing = await DoctorAvailability.findOne({ doctorId }).lean();
  const timezone =
    updates.timezone || existing?.timezone || DEFAULT_DOCTOR_TIMEZONE;

  if (!isValidTimeZone(timezone)) {
    throw createScheduleError("Please provide a valid IANA time zone.", 400);
  }

  const scheduleDefiningChange = providedKeys.some((key) =>
    ["timezone", "weeklySchedule", "dateOverrides"].includes(key)
  );

  if (scheduleDefiningChange) {
    await throwsForScheduleConflicts(
      doctorId,
      {
        timezone,
        weeklySchedule:
          updates.weeklySchedule || existing?.weeklySchedule || [],
        dateOverrides:
          updates.dateOverrides || existing?.dateOverrides || [],
      },
      now
    );
  }

  const update = {};
  for (const key of providedKeys) {
    update[key] = updates[key];
  }

  const availability = await DoctorAvailability.findOneAndUpdate(
    { doctorId },
    {
      $set: update,
      $setOnInsert: { doctorId },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  return serializeDoctorAvailability(availability);
};

export const createDoctorLeave = async (
  doctorId,
  { startDate, endDate, reason = "" },
  now = new Date()
) => {
  if (!isValidObjectId(doctorId)) {
    throw createScheduleError(
      "Authenticated doctor identity is invalid.",
      401
    );
  }

  const existing = await DoctorAvailability.findOne({ doctorId }).lean();
  const timezone = existing?.timezone || DEFAULT_DOCTOR_TIMEZONE;

  if (!isValidTimeZone(timezone)) {
    throw createScheduleError("Doctor time zone configuration is invalid.", 400);
  }

  if (startDate > endDate) {
    throw createScheduleError(
      "Leave end date cannot be earlier than the start date.",
      400
    );
  }

  const today = getLocalToday(timezone, now);

  if (startDate < today) {
    throw createScheduleError("Leave cannot start in the past.", 400);
  }

  if (
    findOverlappingActiveLeave(
      existing?.leaves || [],
      startDate,
      endDate
    )
  ) {
    throw createScheduleError(
      "This leave period overlaps an existing leave record.",
      409
    );
  }

  await throwsForLeaveConflicts(
    doctorId,
    { startDate, endDate, timezone },
    now
  );

  const availability = await DoctorAvailability.findOneAndUpdate(
    { doctorId },
    {
      $push: {
        leaves: {
          startDate,
          endDate,
          reason,
          status: "active",
          cancelledAt: null,
        },
      },
      $setOnInsert: { doctorId },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    }
  );

  return serializeDoctorAvailability(availability);
};

export const updateDoctorLeave = async (
  doctorId,
  leaveId,
  updates,
  now = new Date()
) => {
  if (!isValidObjectId(doctorId)) {
    throw createScheduleError(
      "Authenticated doctor identity is invalid.",
      401
    );
  }

  if (!isValidObjectId(leaveId)) {
    throw createScheduleError("Invalid leave identifier.", 400);
  }

  const existing = await DoctorAvailability.findOne({ doctorId }).lean();
  if (!existing) {
    throw createScheduleError("Leave record not found.", 404);
  }

  const leave = (existing.leaves || []).find(
    (entry) => String(entry._id) === String(leaveId)
  );

  if (!leave) {
    throw createScheduleError("Leave record not found.", 404);
  }

  if (leave.status !== "active") {
    throw createScheduleError(
      "Cancelled leave records cannot be edited.",
      409
    );
  }

  const startDate = updates.startDate || leave.startDate;
  const endDate = updates.endDate || leave.endDate;
  const reason =
    updates.reason === undefined ? leave.reason || "" : updates.reason;
  const timezone = existing.timezone || DEFAULT_DOCTOR_TIMEZONE;

  if (startDate > endDate) {
    throw createScheduleError(
      "Leave end date cannot be earlier than the start date.",
      400
    );
  }

  const today = getLocalToday(timezone, now);

  if (endDate < today) {
    throw createScheduleError("Completed leave cannot be edited.", 409);
  }

  if (
    findOverlappingActiveLeave(
      existing.leaves || [],
      startDate,
      endDate,
      leaveId
    )
  ) {
    throw createScheduleError(
      "This leave period overlaps another leave record.",
      409
    );
  }

  await throwsForLeaveConflicts(
    doctorId,
    { startDate, endDate, timezone },
    now
  );

  const leaves = existing.leaves.map((entry) =>
    String(entry._id) === String(leaveId)
      ? {
          ...entry,
          startDate,
          endDate,
          reason,
        }
      : entry
  );

  const availability = await DoctorAvailability.findOneAndUpdate(
    { doctorId },
    { $set: { leaves } },
    { new: true, runValidators: true }
  );

  return serializeDoctorAvailability(availability);
};

export const cancelDoctorLeave = async (
  doctorId,
  leaveId,
  now = new Date()
) => {
  if (!isValidObjectId(doctorId)) {
    throw createScheduleError(
      "Authenticated doctor identity is invalid.",
      401
    );
  }

  if (!isValidObjectId(leaveId)) {
    throw createScheduleError("Invalid leave identifier.", 400);
  }

  const existing = await DoctorAvailability.findOne({ doctorId }).lean();
  if (!existing) {
    throw createScheduleError("Leave record not found.", 404);
  }

  const leave = (existing.leaves || []).find(
    (entry) => String(entry._id) === String(leaveId)
  );

  if (!leave) {
    throw createScheduleError("Leave record not found.", 404);
  }

  if (leave.status === "cancelled") {
    return serializeDoctorAvailability(existing);
  }

  const timezone = existing.timezone || DEFAULT_DOCTOR_TIMEZONE;
  const today = getLocalToday(timezone, now);

  if (leave.endDate < today) {
    throw createScheduleError("Completed leave cannot be cancelled.", 409);
  }

  const leaves = existing.leaves.map((entry) =>
    String(entry._id) === String(leaveId)
      ? {
          ...entry,
          status: "cancelled",
          cancelledAt: now,
        }
      : entry
  );

  const availability = await DoctorAvailability.findOneAndUpdate(
    { doctorId },
    { $set: { leaves } },
    { new: true, runValidators: true }
  );

  return serializeDoctorAvailability(availability);
};
