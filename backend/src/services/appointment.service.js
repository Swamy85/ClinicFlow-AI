
import mongoose from "mongoose";

import Appointment from "../models/Appointment.js";
import AppointmentSlotLock from "../models/AppointmentSlotLock.js";
import Consultation from "../models/Consultation.js";
import User from "../models/User.js";
import DoctorAvailability from "../models/DoctorAvailability.js";
import logger from "../config/logger.js";

import {
  USER_ROLES,
  ACCOUNT_STATUS,
} from "../constants/roles.js";

import {
  APPOINTMENT_DURATION_MINUTES,
  APPOINTMENT_STATUS,
} from "../constants/appointment.js";

import {
  getDoctorAvailableSlots,
} from "./doctorAvailability.service.js";
import {
  evaluatePatientAppointmentAction,
  getClinicRuntimeSettings,
} from "./clinicRuntime.service.js";
import {
  createAppointmentBookedNotification,
  createAppointmentConfirmedNotification,
  createAppointmentRescheduledNotification,
  createAppointmentCancelledNotification,
  createAppointmentCompletedNotification,
  createAppointmentNoShowNotification,
} from "./notification.service.js";

const SLOT_INTERVAL_MS = 15 * 60 * 1000;
const MILLISECONDS_PER_MINUTE = 60 * 1000;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const RESCHEDULE_LEASE_MS = 2 * 60 * 1000;

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

/**
 * Generate every 15-minute slot required by an appointment.
 * Example: a 45-minute appointment reserves 3 consecutive slots.
 */
const getRequiredSlots = (scheduledAt, durationMinutes) => {
  const startTime = scheduledAt.getTime();

  if (startTime % SLOT_INTERVAL_MS !== 0) {
    throw createServiceError(
      "Appointment time must be aligned to a 15-minute interval.",
      400
    );
  }

  const slotCount = Math.ceil(
    (durationMinutes * MILLISECONDS_PER_MINUTE) / SLOT_INTERVAL_MS
  );

  return Array.from(
    { length: slotCount },
    (_, index) => new Date(startTime + index * SLOT_INTERVAL_MS)
  );
};

/**
 * Verify that both patient and doctor accounts are eligible.
 */
const verifyAccounts = async (patientId, doctorId) => {
  const [patient, doctor] = await Promise.all([
    User.findById(patientId).select(
      "_id role status isEmailVerified"
    ),
    User.findById(doctorId).select(
      "_id role status isEmailVerified"
    ),
  ]);

  if (
    !patient ||
    patient.role !== USER_ROLES.PATIENT ||
    patient.status !== ACCOUNT_STATUS.ACTIVE ||
    !patient.isEmailVerified
  ) {
    throw createServiceError(
      "Patient account is not eligible to book appointments.",
      403
    );
  }

  if (
    !doctor ||
    doctor.role !== USER_ROLES.DOCTOR ||
    doctor.status !== ACCOUNT_STATUS.ACTIVE ||
    !doctor.isEmailVerified
  ) {
    throw createServiceError(
      "Selected doctor is not available for appointments.",
      404
    );
  }

  return { patient, doctor };
};

/**
 * Convert a UTC date into the doctor's local calendar date.
 */
const getDoctorLocalDate = (date, timezone) => {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const parts = formatter.formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
};

/**
 * Create an appointment with temporary slot reservations.
 */
export const createAppointment = async ({
  patientId,
  doctorId,
  scheduledAt,
  type,
  reason,
  createdBy = null,
}) => {
  // 1. Validate account IDs.
  if (
    !mongoose.isValidObjectId(patientId) ||
    !mongoose.isValidObjectId(doctorId)
  ) {
    throw createServiceError(
      "Invalid patient or doctor ID.",
      400
    );
  }

  // 2. Validate appointment date.
  const appointmentDate = new Date(scheduledAt);

  if (
    Number.isNaN(appointmentDate.getTime()) ||
    appointmentDate <= new Date()
  ) {
    throw createServiceError(
      "Appointment must be scheduled in the future.",
      400
    );
  }

  // 3. Verify patient and doctor accounts.
  await verifyAccounts(patientId, doctorId);

  // 4. Retrieve doctor's availability configuration.
  const availability = await DoctorAvailability.findOne({
    doctorId,
  }).lean();

  if (!availability) {
    throw createServiceError(
      "Doctor has not configured appointment availability.",
      409
    );
  }

  if (!availability.isAcceptingAppointments) {
    throw createServiceError(
      "Doctor is currently not accepting appointments.",
      409
    );
  }

  // 5. Determine appointment duration.
  const durationMinutes =
    availability.slotDurationMinutes ||
    APPOINTMENT_DURATION_MINUTES.DEFAULT;

  // 6. Determine the appointment date in the doctor's timezone.
  const doctorLocalDate = getDoctorLocalDate(
    appointmentDate,
    availability.timezone
  );

  // 7. Confirm that the requested time is actually available.
  const availabilityResult = await getDoctorAvailableSlots({
    doctorId,
    date: doctorLocalDate,
  });

  const requestedSlot = availabilityResult.slots.find(
    (slot) => slot.start === appointmentDate.toISOString()
  );

  if (!requestedSlot) {
    throw createServiceError(
      "The selected appointment time slot is unavailable. Please choose another time.",
      409
    );
  }

  // 8. Generate all required 15-minute slots.
  const slots = getRequiredSlots(
    appointmentDate,
    durationMinutes
  );

  // 9. Generate a unique reservation key.
  const reservationKey = new mongoose.Types.ObjectId();

  // Keep reservations until the appointment ends, plus a cleanup buffer.
  const expiresAt = new Date(
    appointmentDate.getTime() +
      durationMinutes * MILLISECONDS_PER_MINUTE +
      MILLISECONDS_PER_DAY
  );

  const lockDocuments = slots.map((slotStart) => ({
    doctorId,
    slotStart,
    reservationKey,
    expiresAt,
  }));

  // 10. Remove expired locks for these exact slots.
  // MongoDB TTL deletion is asynchronous, so do not rely on TTL alone.
  try {
    await AppointmentSlotLock.deleteMany({
      doctorId,
      slotStart: { $in: slots },
      expiresAt: { $lte: new Date() },
    });

    // 11. Reserve all required slots.
    // The unique doctorId + slotStart index prevents double booking.
    await AppointmentSlotLock.insertMany(lockDocuments, {
      ordered: true,
    });
  } catch (error) {
    // Remove any partially inserted locks belonging to this request.
    await AppointmentSlotLock.deleteMany({
      reservationKey,
    });

    if (error.code === 11000) {
      throw createServiceError(
        "This appointment time is no longer available. Please select another time.",
        409
      );
    }

    throw error;
  }

  // 12. Create the appointment after successfully reserving its slots.
  let appointment;

  try {
    appointment = await Appointment.create({
      patientId,
      doctorId,
      scheduledAt: appointmentDate,
      durationMinutes,
      type,
      reason,
      createdBy: createdBy || patientId,
      slotReservationKey: reservationKey,
    });
  } catch (error) {
    // If appointment creation fails, release this request's reservations.
    await AppointmentSlotLock.deleteMany({
      reservationKey,
    });

    throw error;
  }

  await createAppointmentBookedNotification({
    patientId,
    appointmentId: appointment._id,
    scheduledAt: appointment.scheduledAt,
  });

  // 13. Return the created appointment.
  return appointment;
};

/**
 * Move an existing patient appointment after reserving its replacement slot.
 * The appointment document is conditionally updated only after all required
 * locks exist, so failures before that point leave its scheduled fields intact.
 */
export const reschedulePatientAppointment = async ({
  patientId,
  appointmentId,
  scheduledAt,
}) => {
  if (
    !mongoose.isValidObjectId(patientId) ||
    !mongoose.isValidObjectId(appointmentId)
  ) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const appointmentDate = new Date(scheduledAt);
  if (Number.isNaN(appointmentDate.getTime()) || appointmentDate <= new Date()) {
    throw createServiceError("Appointment must be scheduled in the future.", 400);
  }

  const original = await Appointment.findOne({
    _id: appointmentId,
    patientId,
  })
    .select("+slotReservationKey +rescheduleLockToken +rescheduleLockExpiresAt")
    .lean();

  if (!original) {
    throw createServiceError("Appointment not found.", 404);
  }

  if (original.checkedInAt) {
    throw createServiceError(
      "A checked-in appointment cannot be rescheduled. Please remove it from the waiting queue first.",
      409
    );
  }

  const eligibleStatuses = [
    APPOINTMENT_STATUS.PENDING,
    APPOINTMENT_STATUS.CONFIRMED,
  ];
  if (
    !eligibleStatuses.includes(original.status) ||
    original.scheduledAt <= new Date()
  ) {
    throw createServiceError("This appointment can no longer be rescheduled.", 409);
  }

  if (appointmentDate.getTime() === original.scheduledAt.getTime()) {
    throw createServiceError("Choose a different appointment time.", 409);
  }

  // Clinic policy applies to patient-initiated reschedules only. Staff and
  // doctor workflows continue to use their own unrestricted endpoints.
  const clinicSettings = await getClinicRuntimeSettings();
  const reschedulePolicy = evaluatePatientAppointmentAction({
    settings: clinicSettings.appointmentSettings,
    scheduledAt: original.scheduledAt,
    action: "reschedule",
  });
  if (!reschedulePolicy.allowed) {
    throw createServiceError(reschedulePolicy.message, 409);
  }

  const operationId = new mongoose.Types.ObjectId();
  const leaseExpiresAt = new Date(Date.now() + RESCHEDULE_LEASE_MS);
  const leasedAppointment = await Appointment.findOneAndUpdate(
    {
      _id: original._id,
      patientId,
      scheduledAt: original.scheduledAt,
      status: { $in: eligibleStatuses },
      $or: [
        { rescheduleLockToken: null },
        { rescheduleLockExpiresAt: { $lte: new Date() } },
      ],
    },
    {
      $set: {
        rescheduleLockToken: operationId,
        rescheduleLockExpiresAt: leaseExpiresAt,
      },
    },
    { new: true, timestamps: false }
  );

  if (!leasedAppointment) {
    throw createServiceError(
      "This appointment is being updated or is no longer eligible to reschedule.",
      409
    );
  }

  let insertedSlotStarts = [];
  let previousLockExpiries = [];
  let reservationKey = original.slotReservationKey || null;
  let updateOutcomeUncertain = false;
  let updatedAppointment;

  const releaseLease = async () => {
    await Appointment.updateOne(
      { _id: original._id, patientId, rescheduleLockToken: operationId },
      {
        $unset: {
          rescheduleLockToken: 1,
          rescheduleLockExpiresAt: 1,
        },
      },
      { timestamps: false }
    );
  };

  try {
    await verifyAccounts(patientId, original.doctorId);

    const availability = await DoctorAvailability.findOne({
      doctorId: original.doctorId,
    }).lean();

    if (!availability || !availability.isAcceptingAppointments) {
      throw createServiceError(
        "Doctor is currently not accepting appointments.",
        409
      );
    }

    const durationMinutes =
      original.durationMinutes ||
      availability.slotDurationMinutes ||
      APPOINTMENT_DURATION_MINUTES.DEFAULT;
    reservationKey ||= new mongoose.Types.ObjectId();
    const originalSlots = getRequiredSlots(
      original.scheduledAt,
      durationMinutes
    );
    if (original.slotReservationKey) {
      // A process may have stopped after acquiring a replacement lock but
      // before updating the appointment. Once this appointment lease is held,
      // remove its stale extra locks while retaining its current reservation.
      await AppointmentSlotLock.deleteMany({
        doctorId: original.doctorId,
        reservationKey,
        slotStart: { $nin: originalSlots },
      });
    }
    const doctorLocalDate = getDoctorLocalDate(
      appointmentDate,
      availability.timezone
    );
    const availabilityResult = await getDoctorAvailableSlots({
      doctorId: original.doctorId,
      date: doctorLocalDate,
      durationMinutes,
      excludeAppointmentId: original._id,
      excludeReservationKey: original.slotReservationKey,
    });

    const requestedSlot = availabilityResult.slots.find(
      (slot) => slot.start === appointmentDate.toISOString()
    );
    if (!requestedSlot) {
      throw createServiceError(
        "The selected appointment time slot is unavailable. Please choose another time.",
        409
      );
    }

    const slots = getRequiredSlots(appointmentDate, durationMinutes);
    const expiresAt = new Date(
      appointmentDate.getTime() +
        durationMinutes * MILLISECONDS_PER_MINUTE +
        MILLISECONDS_PER_DAY
    );

    await AppointmentSlotLock.deleteMany({
      doctorId: original.doctorId,
      slotStart: { $in: slots },
      expiresAt: { $lte: new Date() },
    });

    const currentLocks = original.slotReservationKey
      ? await AppointmentSlotLock.find({
          doctorId: original.doctorId,
          slotStart: { $in: slots },
          reservationKey,
          expiresAt: { $gt: new Date() },
        })
          .select("slotStart expiresAt")
          .lean()
      : [];
    const currentLockTimes = new Set(
      currentLocks.map((lock) => lock.slotStart.getTime())
    );
    const missingSlots = slots.filter(
      (slot) => !currentLockTimes.has(slot.getTime())
    );

    previousLockExpiries = currentLocks.map((lock) => ({
      slotStart: lock.slotStart,
      expiresAt: lock.expiresAt,
    }));
    if (currentLocks.length > 0) {
      await AppointmentSlotLock.updateMany(
        {
          doctorId: original.doctorId,
          reservationKey,
          slotStart: { $in: currentLocks.map((lock) => lock.slotStart) },
        },
        { $set: { expiresAt } }
      );
    }

    if (missingSlots.length > 0) {
      const lockDocuments = missingSlots.map((slotStart) => ({
        doctorId: original.doctorId,
        slotStart,
        reservationKey,
        expiresAt,
      }));
      try {
        await AppointmentSlotLock.insertMany(lockDocuments, { ordered: true });
        insertedSlotStarts = missingSlots;
      } catch (error) {
        // insertMany may partially insert before an ordered unique-key failure.
        insertedSlotStarts = missingSlots;
        if (error.code === 11000) {
          throw createServiceError(
            "This appointment time is no longer available. Please choose another time.",
            409
          );
        }
        throw error;
      }
    }

    try {
      updatedAppointment = await Appointment.findOneAndUpdate(
        {
          _id: original._id,
          patientId,
          scheduledAt: original.scheduledAt,
          status: { $in: eligibleStatuses },
          rescheduleLockToken: operationId,
        },
        {
          $set: {
            scheduledAt: appointmentDate,
            slotReservationKey: reservationKey,
          },
          $unset: {
            rescheduleLockToken: 1,
            rescheduleLockExpiresAt: 1,
          },
        },
        { new: true, runValidators: true }
      );
    } catch (error) {
      // A network error can make the outcome of a write uncertain. Keep the
      // replacement locks unless a primary read confirms the write did not land.
      try {
        updatedAppointment = await Appointment.findOne({
          _id: original._id,
          patientId,
          scheduledAt: appointmentDate,
          slotReservationKey: reservationKey,
        })
          .select("+slotReservationKey")
          .lean();
      } catch {
        updateOutcomeUncertain = true;
        throw error;
      }
      if (!updatedAppointment) throw error;
    }

    if (!updatedAppointment) {
      throw createServiceError(
        "Appointment changed while rescheduling. Your original appointment is unchanged.",
        409
      );
    }

    // The appointment now owns the replacement slots. Old slots can be
    // released after the conditional appointment update succeeds.
    try {
      await AppointmentSlotLock.deleteMany({
        doctorId: original.doctorId,
        reservationKey,
        slotStart: { $nin: slots },
      });
    } catch (error) {
      logger.warn(
        { errorName: error.name, errorCode: error.code },
        "Could not release old appointment slot locks after rescheduling"
      );
    }

    await createAppointmentRescheduledNotification({
      patientId,
      appointmentId: original._id,
      operationId,
      scheduledAt: updatedAppointment.scheduledAt,
    });

    return {
      appointment: updatedAppointment,
      timezone: availability.timezone,
    };
  } catch (error) {
    if (!updatedAppointment) {
      // If the write outcome was uncertain, the nested handler throws before
      // setting updatedAppointment only when its confirmation read also failed.
      // In that case keep locks to avoid unreserving a possibly moved visit.
      if (!updateOutcomeUncertain) {
        if (insertedSlotStarts.length > 0) {
          try {
            await AppointmentSlotLock.deleteMany({
              doctorId: original.doctorId,
              reservationKey,
              slotStart: { $in: insertedSlotStarts },
            });
          } catch {
            logger.warn(
              { appointmentId: original._id.toString() },
              "Could not clean temporary locks after failed reschedule"
            );
          }
        }
        for (const lock of previousLockExpiries) {
          try {
            await AppointmentSlotLock.updateOne(
              {
                doctorId: original.doctorId,
                reservationKey: original.slotReservationKey,
                slotStart: lock.slotStart,
              },
              { $set: { expiresAt: lock.expiresAt } }
            );
          } catch {
            logger.warn(
              { appointmentId: original._id.toString() },
              "Could not restore a slot lock after failed reschedule"
            );
          }
        }
      }
    }
    throw error;
  } finally {
    try {
      await releaseLease();
    } catch {
      // The lease expires automatically, allowing recovery after transient DB errors.
      logger.warn(
        { appointmentId: original._id.toString() },
        "Could not release appointment reschedule lease"
      );
    }
  }
};

/** Cancel a future pending or confirmed appointment owned by the patient. */
export const cancelPatientAppointment = async ({
  patientId,
  appointmentId,
  cancellationReason = "",
}) => {
  if (!mongoose.isValidObjectId(patientId) || !mongoose.isValidObjectId(appointmentId)) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const original = await Appointment.findOne({ _id: appointmentId, patientId })
    .select("+slotReservationKey")
    .lean();
  if (!original) throw createServiceError("Appointment not found.", 404);

  const eligibleStatuses = [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED];
  if (!eligibleStatuses.includes(original.status) || original.scheduledAt <= new Date()) {
    throw createServiceError("This appointment can no longer be cancelled.", 409);
  }

  const clinicSettings = await getClinicRuntimeSettings();
  const cancellationPolicy = evaluatePatientAppointmentAction({
    settings: clinicSettings.appointmentSettings,
    scheduledAt: original.scheduledAt,
    action: "cancel",
  });
  if (!cancellationPolicy.allowed) {
    throw createServiceError(cancellationPolicy.message, 409);
  }

  const cancellationOperationId = new mongoose.Types.ObjectId();
  const cancelledAt = new Date();
  let cancelled;
  try {
    cancelled = await Appointment.findOneAndUpdate(
      {
        _id: original._id,
        patientId,
        scheduledAt: { $eq: original.scheduledAt, $gt: cancelledAt },
        status: { $in: eligibleStatuses },
      },
      {
        $set: {
          status: APPOINTMENT_STATUS.CANCELLED,
          cancellationReason,
          cancelledAt,
          cancellationOperationId,
        },
      },
      { new: true, runValidators: true }
    );
  } catch (error) {
    // A network failure can make the write outcome uncertain. Confirm the
    // operation token before touching its lock or emitting a success event.
    try {
      cancelled = await Appointment.findOne({
        _id: original._id,
        patientId,
        cancellationOperationId,
        status: APPOINTMENT_STATUS.CANCELLED,
      }).lean();
    } catch {
      throw error;
    }
    if (!cancelled) throw error;
  }

  if (!cancelled) {
    throw createServiceError("Appointment changed and can no longer be cancelled.", 409);
  }

  if (original.slotReservationKey) {
    try {
      await AppointmentSlotLock.deleteMany({
        doctorId: original.doctorId,
        reservationKey: original.slotReservationKey,
      });
    } catch (error) {
      logger.warn(
        { appointmentId: original._id.toString(), errorName: error.name, errorCode: error.code },
        "Could not release appointment slot locks after cancellation"
      );
    }
  }

  await createAppointmentCancelledNotification({
    patientId,
    appointmentId: original._id,
    scheduledAt: original.scheduledAt,
  });

  return cancelled;
};


/**
 * Retrieve upcoming appointments for the authenticated patient.
 * Only pending and confirmed appointments are included.
 */
export const getUpcomingPatientAppointments = async (patientId) => {
  const appointments = await Appointment.find({
    patientId,
    scheduledAt: { $gte: new Date() },
    status: {
      $in: [
        APPOINTMENT_STATUS.PENDING,
        APPOINTMENT_STATUS.CONFIRMED,
      ],
    },
  })
    .populate({
      path: "doctorId",
      select: "fullName designation",
    })
    .sort({ scheduledAt: 1 })
    .lean();

  return appointments;
};

const getDatePartsInTimeZone = (date, timezone) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
};

const localMidnightToUtc = (dateString, timezone) => {
  const [year, month, day] = dateString.split("-").map(Number);
  const targetUtc = Date.UTC(year, month - 1, day);
  let candidate = targetUtc;

  // Adjust the initial UTC guess until its wall-clock representation matches
  // the target local midnight. This respects DST changes in the IANA zone.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = getDatePartsInTimeZone(new Date(candidate), timezone);
    const representedUtc = Date.UTC(
      Number(parts.year), Number(parts.month) - 1, Number(parts.day),
      Number(parts.hour), Number(parts.minute), Number(parts.second)
    );
    const difference = targetUtc - representedUtc;
    candidate += difference;
    if (difference === 0) break;
  }

  return new Date(candidate);
};

const nextCalendarDate = (dateString) => {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
};

const getDoctorCalendarContext = async (doctorId, now) => {
  if (!mongoose.isValidObjectId(doctorId)) {
    throw createServiceError("Invalid doctor ID.", 400);
  }

  const availability = await DoctorAvailability.findOne({ doctorId }).lean();
  // Asia/Kolkata matches the existing DoctorAvailability schema default.
  const timezone = availability?.timezone || "Asia/Kolkata";
  let localDate;
  let startOfDay;
  let startOfNextDay;

  try {
    const parts = getDatePartsInTimeZone(now, timezone);
    localDate = `${parts.year}-${parts.month}-${parts.day}`;
    startOfDay = localMidnightToUtc(localDate, timezone);
    startOfNextDay = localMidnightToUtc(nextCalendarDate(localDate), timezone);
  } catch {
    throw createServiceError("Doctor timezone configuration is invalid.", 500);
  }

  return { localDate, timezone, startOfDay, startOfNextDay };
};

/** Retrieve today's appointments for one doctor using the doctor's local day. */
export const getDoctorDailyAppointments = async (doctorId, now = new Date()) => {
  const { localDate, timezone, startOfDay, startOfNextDay } =
    await getDoctorCalendarContext(doctorId, now);
  const appointments = await Appointment.find({
    doctorId: new mongoose.Types.ObjectId(doctorId),
    scheduledAt: { $gte: startOfDay, $lt: startOfNextDay },
    // Keep all known lifecycle outcomes visible in the day list, including
    // cancellations, completed visits, and no-shows.
    status: { $in: Object.values(APPOINTMENT_STATUS) },
  })
    .select("_id patientId scheduledAt durationMinutes type status reason")
    .populate({ path: "patientId", select: "fullName" })
    .sort({ scheduledAt: 1, _id: 1 })
    .lean();

  return { appointments, localDate, timezone };
};

/** Retrieve future consultations starting after the doctor's current local day. */
export const getDoctorUpcomingAppointments = async ({
  doctorId,
  page,
  limit,
  now = new Date(),
}) => {
  const { localDate, timezone, startOfNextDay } = await getDoctorCalendarContext(doctorId, now);
  const filter = {
    doctorId: new mongoose.Types.ObjectId(doctorId),
    scheduledAt: { $gt: now, $gte: startOfNextDay },
    status: {
      $in: [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED],
    },
  };
  const skip = (page - 1) * limit;
  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .select("_id patientId scheduledAt durationMinutes type status")
      .populate({ path: "patientId", select: "fullName" })
      .sort({ scheduledAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  return {
    appointments,
    timezone,
    fromDate: nextCalendarDate(localDate),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

/** Resolve the doctor's configured display and calendar timezone. */
const getDoctorTimezone = async (doctorId) => {
  const availability = await DoctorAvailability.findOne({
    doctorId: new mongoose.Types.ObjectId(doctorId),
  }).lean();

  // Asia/Kolkata matches the existing DoctorAvailability schema default.
  return availability?.timezone || "Asia/Kolkata";
};

/**
 * List appointments owned by the authenticated doctor.
 * The date filter selects one doctor-local calendar day; results are ordered
 * newest scheduled first so current and future visits stay near the top.
 */
export const getDoctorAppointments = async ({
  doctorId,
  page,
  limit,
  status,
  date,
}) => {
  if (!mongoose.isValidObjectId(doctorId)) {
    throw createServiceError("Invalid doctor ID.", 400);
  }

  const timezone = await getDoctorTimezone(doctorId);
  const filter = { doctorId: new mongoose.Types.ObjectId(doctorId) };

  if (status) filter.status = status;

  if (date) {
    let startOfDay;
    let startOfNextDay;
    try {
      startOfDay = localMidnightToUtc(date, timezone);
      startOfNextDay = localMidnightToUtc(nextCalendarDate(date), timezone);
    } catch {
      throw createServiceError("Doctor timezone configuration is invalid.", 500);
    }
    filter.scheduledAt = { $gte: startOfDay, $lt: startOfNextDay };
  }

  const skip = (page - 1) * limit;
  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .select(
        "_id patientId scheduledAt durationMinutes type status reason createdAt confirmedAt cancelledAt cancellationReason completedAt noShowAt"
      )
      .populate({ path: "patientId", select: "fullName" })
      .sort({ scheduledAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  return {
    appointments,
    timezone,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

/** Retrieve one appointment only when it belongs to the authenticated doctor. */
export const getDoctorAppointmentById = async ({ doctorId, appointmentId }) => {
  if (
    !mongoose.isValidObjectId(doctorId) ||
    !mongoose.isValidObjectId(appointmentId)
  ) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const [appointment, timezone] = await Promise.all([
    Appointment.findOne({
      _id: new mongoose.Types.ObjectId(appointmentId),
      doctorId: new mongoose.Types.ObjectId(doctorId),
    })
      .select(
        "_id patientId scheduledAt durationMinutes type status reason createdAt confirmedAt cancelledAt cancellationReason completedAt noShowAt"
      )
      .populate({ path: "patientId", select: "fullName" })
      .lean(),
    getDoctorTimezone(doctorId),
  ]);

  if (!appointment) throw createServiceError("Appointment not found.", 404);

  return { appointment, timezone };
};

/**
 * Confirm a pending, still-upcoming appointment owned by the doctor.
 * Repeating the operation returns the already-confirmed appointment without
 * emitting another notification. Slot reservations are intentionally untouched.
 */
export const confirmDoctorAppointment = async ({ doctorId, appointmentId }) => {
  if (
    !mongoose.isValidObjectId(doctorId) ||
    !mongoose.isValidObjectId(appointmentId)
  ) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const scopedDoctorId = new mongoose.Types.ObjectId(doctorId);
  const scopedAppointmentId = new mongoose.Types.ObjectId(appointmentId);
  const [original, timezone] = await Promise.all([
    Appointment.findOne({
      _id: scopedAppointmentId,
      doctorId: scopedDoctorId,
    }).lean(),
    getDoctorTimezone(doctorId),
  ]);

  if (!original) throw createServiceError("Appointment not found.", 404);

  if (original.status === APPOINTMENT_STATUS.CONFIRMED) {
    return { appointment: original, timezone, alreadyProcessed: true };
  }

  if (original.status !== APPOINTMENT_STATUS.PENDING) {
    throw createServiceError(
      "Only pending appointments can be confirmed.",
      409
    );
  }

  const confirmedAt = new Date();
  if (original.scheduledAt <= confirmedAt) {
    throw createServiceError(
      "Only upcoming appointments can be confirmed.",
      409
    );
  }

  let confirmed;
  try {
    confirmed = await Appointment.findOneAndUpdate(
      {
        _id: scopedAppointmentId,
        doctorId: scopedDoctorId,
        status: APPOINTMENT_STATUS.PENDING,
        scheduledAt: { $eq: original.scheduledAt, $gt: confirmedAt },
      },
      {
        $set: {
          status: APPOINTMENT_STATUS.CONFIRMED,
          confirmedAt,
        },
      },
      { new: true, runValidators: true }
    );
  } catch (error) {
    try {
      confirmed = await Appointment.findOne({
        _id: scopedAppointmentId,
        doctorId: scopedDoctorId,
        status: APPOINTMENT_STATUS.CONFIRMED,
      }).lean();
    } catch {
      throw error;
    }
    if (!confirmed) throw error;
  }

  if (!confirmed) {
    const current = await Appointment.findOne({
      _id: scopedAppointmentId,
      doctorId: scopedDoctorId,
    }).lean();

    if (current?.status === APPOINTMENT_STATUS.CONFIRMED) {
      return { appointment: current, timezone, alreadyProcessed: true };
    }

    throw createServiceError(
      "Appointment changed and can no longer be confirmed.",
      409
    );
  }

  await createAppointmentConfirmedNotification({
    patientId: original.patientId,
    appointmentId: original._id,
    scheduledAt: original.scheduledAt,
  });

  return { appointment: confirmed, timezone, alreadyProcessed: false };
};

/**
 * Cancel a future pending or confirmed appointment owned by the doctor.
 * Cancellation is conditional, keeps the record, releases its slot reservation
 * through the established lock store, and notifies the patient idempotently.
 */
export const cancelDoctorAppointment = async ({
  doctorId,
  appointmentId,
  cancellationReason = "",
}) => {
  if (
    !mongoose.isValidObjectId(doctorId) ||
    !mongoose.isValidObjectId(appointmentId)
  ) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const scopedDoctorId = new mongoose.Types.ObjectId(doctorId);
  const scopedAppointmentId = new mongoose.Types.ObjectId(appointmentId);
  const [original, timezone] = await Promise.all([
    Appointment.findOne({
      _id: scopedAppointmentId,
      doctorId: scopedDoctorId,
    })
      .select("+slotReservationKey")
      .lean(),
    getDoctorTimezone(doctorId),
  ]);

  if (!original) throw createServiceError("Appointment not found.", 404);

  const eligibleStatuses = [
    APPOINTMENT_STATUS.PENDING,
    APPOINTMENT_STATUS.CONFIRMED,
  ];
  if (
    !eligibleStatuses.includes(original.status) ||
    original.scheduledAt <= new Date()
  ) {
    throw createServiceError(
      "This appointment can no longer be cancelled.",
      409
    );
  }

  const cancellationOperationId = new mongoose.Types.ObjectId();
  const cancelledAt = new Date();
  let cancelled;
  try {
    cancelled = await Appointment.findOneAndUpdate(
      {
        _id: scopedAppointmentId,
        doctorId: scopedDoctorId,
        scheduledAt: { $eq: original.scheduledAt, $gt: cancelledAt },
        status: { $in: eligibleStatuses },
      },
      {
        $set: {
          status: APPOINTMENT_STATUS.CANCELLED,
          cancellationReason,
          cancelledAt,
          cancellationOperationId,
        },
      },
      { new: true, runValidators: true }
    );
  } catch (error) {
    try {
      cancelled = await Appointment.findOne({
        _id: scopedAppointmentId,
        doctorId: scopedDoctorId,
        cancellationOperationId,
        status: APPOINTMENT_STATUS.CANCELLED,
      }).lean();
    } catch {
      throw error;
    }
    if (!cancelled) throw error;
  }

  if (!cancelled) {
    throw createServiceError(
      "Appointment changed and can no longer be cancelled.",
      409
    );
  }

  if (original.slotReservationKey) {
    try {
      await AppointmentSlotLock.deleteMany({
        doctorId: original.doctorId,
        reservationKey: original.slotReservationKey,
      });
    } catch (error) {
      logger.warn(
        {
          appointmentId: original._id.toString(),
          errorName: error.name,
          errorCode: error.code,
        },
        "Could not release appointment slot locks after doctor cancellation"
      );
    }
  }

  await createAppointmentCancelledNotification({
    patientId: original.patientId,
    appointmentId: original._id,
    scheduledAt: original.scheduledAt,
  });

  return { appointment: cancelled, timezone };
};

/**
 * Complete a started appointment (pending or confirmed). Cancelled, no-show
 * and future appointments are rejected. The explicit completedAt timestamp is
 * stored separately from updatedAt and duplicates return the same result.
 */
export const completeDoctorAppointment = async ({ doctorId, appointmentId }) => {
  if (
    !mongoose.isValidObjectId(doctorId) ||
    !mongoose.isValidObjectId(appointmentId)
  ) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const scopedDoctorId = new mongoose.Types.ObjectId(doctorId);
  const scopedAppointmentId = new mongoose.Types.ObjectId(appointmentId);
  const [original, timezone] = await Promise.all([
    Appointment.findOne({
      _id: scopedAppointmentId,
      doctorId: scopedDoctorId,
    }).lean(),
    getDoctorTimezone(doctorId),
  ]);

  if (!original) throw createServiceError("Appointment not found.", 404);

  if (original.status === APPOINTMENT_STATUS.COMPLETED) {
    return { appointment: original, timezone, alreadyProcessed: true };
  }

  if (
    ![APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED].includes(
      original.status
    )
  ) {
    throw createServiceError(
      "Cancelled or no-show appointments cannot be completed.",
      409
    );
  }

  const completedAt = new Date();
  if (original.scheduledAt > completedAt) {
    throw createServiceError(
      "An appointment cannot be completed before its scheduled start time.",
      409
    );
  }

  let completed;
  try {
    completed = await Appointment.findOneAndUpdate(
      {
        _id: scopedAppointmentId,
        doctorId: scopedDoctorId,
        scheduledAt: original.scheduledAt,
        status: {
          $in: [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED],
        },
      },
      {
        $set: {
          status: APPOINTMENT_STATUS.COMPLETED,
          completedAt,
        },
      },
      { new: true, runValidators: true }
    );
  } catch (error) {
    try {
      completed = await Appointment.findOne({
        _id: scopedAppointmentId,
        doctorId: scopedDoctorId,
        status: APPOINTMENT_STATUS.COMPLETED,
      }).lean();
    } catch {
      throw error;
    }
    if (!completed) throw error;
  }

  if (!completed) {
    const current = await Appointment.findOne({
      _id: scopedAppointmentId,
      doctorId: scopedDoctorId,
    }).lean();

    if (current?.status === APPOINTMENT_STATUS.COMPLETED) {
      return { appointment: current, timezone, alreadyProcessed: true };
    }

    throw createServiceError(
      "Appointment changed and can no longer be completed.",
      409
    );
  }

  await createAppointmentCompletedNotification({
    patientId: original.patientId,
    appointmentId: original._id,
    scheduledAt: original.scheduledAt,
  });

  return { appointment: completed, timezone, alreadyProcessed: false };
};

/**
 * Mark an appointment as a no-show only after the visit has fully ended.
 * Rule: scheduledAt + durationMinutes must be at or before the current time.
 * No additional grace period is invented because the application defines none.
 */
export const markDoctorAppointmentNoShow = async ({
  doctorId,
  appointmentId,
}) => {
  if (
    !mongoose.isValidObjectId(doctorId) ||
    !mongoose.isValidObjectId(appointmentId)
  ) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const scopedDoctorId = new mongoose.Types.ObjectId(doctorId);
  const scopedAppointmentId = new mongoose.Types.ObjectId(appointmentId);
  const [original, timezone] = await Promise.all([
    Appointment.findOne({
      _id: scopedAppointmentId,
      doctorId: scopedDoctorId,
    }).lean(),
    getDoctorTimezone(doctorId),
  ]);

  if (!original) throw createServiceError("Appointment not found.", 404);

  if (original.status === APPOINTMENT_STATUS.NO_SHOW) {
    return { appointment: original, timezone, alreadyProcessed: true };
  }

  if (
    ![APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED].includes(
      original.status
    )
  ) {
    throw createServiceError(
      "Cancelled or completed appointments cannot be marked as a no-show.",
      409
    );
  }

  const now = new Date();
  const appointmentEndsAt = new Date(
    original.scheduledAt.getTime() +
      (original.durationMinutes || APPOINTMENT_DURATION_MINUTES.DEFAULT) *
        MILLISECONDS_PER_MINUTE
  );

  if (appointmentEndsAt > now) {
    throw createServiceError(
      "An appointment can only be marked as a no-show after its scheduled end time.",
      409
    );
  }

  const noShowAt = now;
  let noShow;
  try {
    noShow = await Appointment.findOneAndUpdate(
      {
        _id: scopedAppointmentId,
        doctorId: scopedDoctorId,
        scheduledAt: original.scheduledAt,
        status: {
          $in: [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED],
        },
      },
      {
        $set: {
          status: APPOINTMENT_STATUS.NO_SHOW,
          noShowAt,
        },
      },
      { new: true, runValidators: true }
    );
  } catch (error) {
    try {
      noShow = await Appointment.findOne({
        _id: scopedAppointmentId,
        doctorId: scopedDoctorId,
        status: APPOINTMENT_STATUS.NO_SHOW,
      }).lean();
    } catch {
      throw error;
    }
    if (!noShow) throw error;
  }

  if (!noShow) {
    const current = await Appointment.findOne({
      _id: scopedAppointmentId,
      doctorId: scopedDoctorId,
    }).lean();

    if (current?.status === APPOINTMENT_STATUS.NO_SHOW) {
      return { appointment: current, timezone, alreadyProcessed: true };
    }

    throw createServiceError(
      "Appointment changed and can no longer be marked as a no-show.",
      409
    );
  }

  await createAppointmentNoShowNotification({
    patientId: original.patientId,
    appointmentId: original._id,
    scheduledAt: original.scheduledAt,
  });

  return { appointment: noShow, timezone, alreadyProcessed: false };
};

/** Calculate all-time doctor appointment totals plus future consultations. */
export const getDoctorPatientStatistics = async (doctorId, now = new Date()) => {
  const { localDate, timezone, startOfNextDay } = await getDoctorCalendarContext(doctorId, now);
  const scopedDoctorId = new mongoose.Types.ObjectId(doctorId);

  const [summaryRows, patientRows] = await Promise.all([
    Appointment.aggregate([
      { $match: { doctorId: scopedDoctorId } },
      {
        $group: {
          _id: null,
          totalAppointments: { $sum: 1 },
          completedAppointments: {
            $sum: { $cond: [{ $eq: ["$status", APPOINTMENT_STATUS.COMPLETED] }, 1, 0] },
          },
          upcomingAppointments: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ["$status", [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED]] },
                    { $gt: ["$scheduledAt", now] },
                    { $gte: ["$scheduledAt", startOfNextDay] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          cancelledAppointments: {
            $sum: { $cond: [{ $eq: ["$status", APPOINTMENT_STATUS.CANCELLED] }, 1, 0] },
          },
        },
      },
      { $project: { _id: 0, totalAppointments: 1, completedAppointments: 1, upcomingAppointments: 1, cancelledAppointments: 1 } },
    ]),
    Appointment.aggregate([
      {
        $match: {
          doctorId: scopedDoctorId,
          patientId: { $type: "objectId" },
        },
      },
      { $group: { _id: "$patientId" } },
      { $count: "totalPatients" },
    ]),
  ]);

  return {
    statistics: {
      totalPatients: patientRows[0]?.totalPatients ?? 0,
      totalAppointments: summaryRows[0]?.totalAppointments ?? 0,
      completedAppointments: summaryRows[0]?.completedAppointments ?? 0,
      upcomingAppointments: summaryRows[0]?.upcomingAppointments ?? 0,
      cancelledAppointments: summaryRows[0]?.cancelledAppointments ?? 0,
    },
    timezone,
    upcomingFromDate: nextCalendarDate(localDate),
  };
};

/** Build recent doctor activity from timestamped appointment booking records only. */
export const getDoctorRecentActivity = async ({ doctorId, limit }) => {
  const { timezone } = await getDoctorCalendarContext(doctorId, new Date());
  const appointments = await Appointment.find({
    doctorId: new mongoose.Types.ObjectId(doctorId),
    createdAt: { $exists: true, $ne: null },
  })
    .select("_id patientId createdAt")
    .populate({ path: "patientId", select: "fullName" })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit)
    .lean();

  return {
    timezone,
    activities: appointments.map((appointment) => ({
      id: `appointment-booked-${appointment._id.toString()}`,
      type: "appointment_booked",
      title: "Appointment booked",
      occurredAt: appointment.createdAt,
      patientName: appointment.patientId?.fullName || null,
      appointment: { id: appointment._id.toString() },
    })),
  };
};

/** Retrieve one authenticated patient's appointments, newest scheduled date first. */
export const getPatientAppointmentHistory = async ({ patientId, page, limit, status }) => {
  if (!mongoose.isValidObjectId(patientId)) {
    throw createServiceError("Invalid patient ID.", 400);
  }

  const filter = { patientId: new mongoose.Types.ObjectId(patientId) };
  if (status) filter.status = status;
  const skip = (page - 1) * limit;
  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .select("_id doctorId scheduledAt durationMinutes type status cancellationReason cancelledAt")
      .populate({ path: "doctorId", select: "fullName designation" })
      .sort({ scheduledAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  return {
    appointments,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

/** Retrieve actual past appointments explicitly marked completed. */
export const getPatientVisitHistory = async ({ patientId, page, limit }) => {
  if (!mongoose.isValidObjectId(patientId)) {
    throw createServiceError("Invalid patient ID.", 400);
  }

  const filter = {
    patientId: new mongoose.Types.ObjectId(patientId),
    status: APPOINTMENT_STATUS.COMPLETED,
    scheduledAt: { $lte: new Date() },
  };
  const skip = (page - 1) * limit;
  const [visits, total] = await Promise.all([
    Appointment.find(filter)
      .select("_id doctorId scheduledAt durationMinutes type status")
      .populate({ path: "doctorId", select: "fullName designation" })
      .sort({ scheduledAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  // Visit history is enriched only with consultations the clinician explicitly
  // released. Draft consultations and unreleased sections never appear here.
  const visitIds = visits.map((visit) => visit._id);
  const releasedConsultations = visitIds.length > 0
    ? await Consultation.find({
        patientId: new mongoose.Types.ObjectId(patientId),
        appointmentId: { $in: visitIds },
        releasedAt: { $ne: null },
      })
        .select("appointmentId symptoms diagnosis treatmentPlan followUp releasedAt")
        .lean()
    : [];
  const consultationByAppointment = new Map(
    releasedConsultations.map((consultation) => [
      String(consultation.appointmentId),
      consultation,
    ])
  );

  return {
    visits: visits.map((visit) => ({
      ...visit,
      consultation: consultationByAppointment.get(String(visit._id)) || null,
    })),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

/** Retrieve a single appointment only when it belongs to the authenticated patient. */
export const getPatientAppointmentById = async ({ patientId, appointmentId }) => {
  if (!mongoose.isValidObjectId(patientId) || !mongoose.isValidObjectId(appointmentId)) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const appointment = await Appointment.findOne({
    _id: appointmentId,
    patientId: new mongoose.Types.ObjectId(patientId),
  })
    .select("_id doctorId scheduledAt durationMinutes type status reason cancellationReason cancelledAt createdAt")
    .populate({ path: "doctorId", select: "fullName designation" })
    .lean();

  if (!appointment) throw createServiceError("Appointment not found.", 404);
  return appointment;
};

/**
 * Aggregate appointment counts for one authenticated patient.
 * Upcoming uses the same future-date and pending/confirmed rules as the list.
 */
export const getPatientAppointmentStatistics = async (patientId) => {
  const now = new Date();
  const [statistics] = await Appointment.aggregate([
    {
      $match: {
        patientId: new mongoose.Types.ObjectId(patientId),
      },
    },
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        upcoming: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gte: ["$scheduledAt", now] },
                  {
                    $in: [
                      "$status",
                      [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED],
                    ],
                  },
                ],
              },
              1,
              0,
            ],
          },
        },
        completed: {
          $sum: {
            $cond: [
              { $eq: ["$status", APPOINTMENT_STATUS.COMPLETED] },
              1,
              0,
            ],
          },
        },
        cancelled: {
          $sum: {
            $cond: [
              { $eq: ["$status", APPOINTMENT_STATUS.CANCELLED] },
              1,
              0,
            ],
          },
        },
      },
    },
    { $project: { _id: 0, upcoming: 1, completed: 1, cancelled: 1, total: 1 } },
  ]);

  return {
    upcoming: statistics?.upcoming ?? 0,
    completed: statistics?.completed ?? 0,
    cancelled: statistics?.cancelled ?? 0,
    total: statistics?.total ?? 0,
  };
};

/**
 * Build a recent feed from reliably timestamped booking records only.
 * Appointment.updatedAt is intentionally not used to infer lifecycle events.
 */
export const getPatientRecentActivity = async (patientId) => {
  const appointments = await Appointment.find({
    patientId: new mongoose.Types.ObjectId(patientId),
    createdAt: { $exists: true, $ne: null },
  })
    .select("_id doctorId scheduledAt createdAt")
    .populate({ path: "doctorId", select: "fullName" })
    .sort({ createdAt: -1, _id: -1 })
    .limit(8)
    .lean();

  return appointments.map((appointment) => ({
    id: `appointment-booked-${appointment._id.toString()}`,
    type: "appointment_booked",
    title: "Appointment booked",
    occurredAt: appointment.createdAt,
    appointment: {
      id: appointment._id.toString(),
      scheduledAt: appointment.scheduledAt,
      doctor: appointment.doctorId
        ? { name: appointment.doctorId.fullName }
        : null,
    },
  }));
};
