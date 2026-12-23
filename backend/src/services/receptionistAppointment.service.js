import mongoose from "mongoose";

import Appointment from "../models/Appointment.js";
import DoctorAvailability from "../models/DoctorAvailability.js";
import QueueEntry from "../models/QueueEntry.js";
import User from "../models/User.js";
import {
  ACCOUNT_STATUS,
  USER_ROLES,
} from "../constants/roles.js";
import {
  APPOINTMENT_STATUS,
} from "../constants/appointment.js";
import {
  ACTIVE_QUEUE_STATUSES,
  QUEUE_STATUS,
} from "../constants/receptionist.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";
import {
  createAppointment,
  reschedulePatientAppointment,
} from "./appointment.service.js";
import { getDoctorAvailableSlots } from "./doctorAvailability.service.js";
import { recordStaffActivity } from "./staff.service.js";
import {
  DEFAULT_DOCTOR_TIMEZONE,
  getDatePartsInTimeZone,
  getLocalDayRange,
} from "../utils/scheduleTime.js";
import { normalizePhoneDigits } from "../utils/phone.js";

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

export const serializeReceptionistAppointment = (
  appointment,
  queueEntry = null
) => ({
  id: appointment._id.toString(),
  patient: appointment.patientId
    ? {
        id: (appointment.patientId._id || appointment.patientId).toString(),
        name: appointment.patientId.fullName || null,
        phone: appointment.patientId.phone || null,
      }
    : null,
  doctor: appointment.doctorId
    ? {
        id: (appointment.doctorId._id || appointment.doctorId).toString(),
        name: appointment.doctorId.fullName || null,
        designation: appointment.doctorId.designation || null,
      }
    : null,
  scheduledAt: appointment.scheduledAt,
  durationMinutes: appointment.durationMinutes,
  type: appointment.type,
  status: appointment.status,
  checkedInAt: appointment.checkedInAt || null,
  createdAt: appointment.createdAt || null,
  queue: queueEntry
    ? {
        id: queueEntry._id.toString(),
        status: queueEntry.status,
        checkedInAt: queueEntry.checkedInAt,
        calledAt: queueEntry.calledAt || null,
      }
    : null,
});

const appointmentSelect =
  "_id patientId doctorId scheduledAt durationMinutes type status checkedInAt createdAt";
const appointmentPopulate = [
  { path: "patientId", select: "fullName phone" },
  { path: "doctorId", select: "fullName designation" },
];

const findPatientIdsBySearch = async (query) => {
  const trimmed = query.trim();
  const filters = [];

  if (mongoose.isValidObjectId(trimmed)) {
    filters.push({ _id: new mongoose.Types.ObjectId(trimmed) });
  }

  if (trimmed.includes("@")) {
    filters.push({
      email: new RegExp(`^${escapeRegex(trimmed)}$`, "i"),
    });
  } else {
    filters.push({ fullName: new RegExp(escapeRegex(trimmed), "i") });
  }

  const digits = normalizePhoneDigits(trimmed);
  if (digits.length >= 3) {
    filters.push({
      phoneNormalized: new RegExp(`^${escapeRegex(digits)}`),
    });
  }

  const patients = await User.find({
    role: USER_ROLES.PATIENT,
    $or: filters,
  })
    .select("_id")
    .limit(100)
    .lean();

  return patients.map((patient) => patient._id);
};

export const listReceptionistAppointments = async ({
  view,
  q,
  doctorId,
  page,
  limit,
}) => {
  const filter = {};
  const now = new Date();
  const today = getLocalDayRange(DEFAULT_DOCTOR_TIMEZONE);

  if (view === "today") {
    filter.scheduledAt = { $gte: today.start, $lt: today.end };
    filter.status = { $ne: APPOINTMENT_STATUS.CANCELLED };
  } else if (view === "upcoming") {
    filter.scheduledAt = { $gte: now };
    filter.status = {
      $in: [
        APPOINTMENT_STATUS.PENDING,
        APPOINTMENT_STATUS.CONFIRMED,
      ],
    };
  } else if (view === "checked_in") {
    filter.checkedInAt = { $ne: null };
    filter.status = {
      $in: [
        APPOINTMENT_STATUS.PENDING,
        APPOINTMENT_STATUS.CONFIRMED,
      ],
    };
  } else if (view === "waiting") {
    const queueEntries = await QueueEntry.find({
      status: { $in: ACTIVE_QUEUE_STATUSES },
    })
      .select("appointmentId")
      .lean();
    filter._id = {
      $in: queueEntries.map((entry) => entry.appointmentId),
    };
  } else if (view === "completed") {
    filter.status = APPOINTMENT_STATUS.COMPLETED;
  }

  if (doctorId) {
    filter.doctorId = new mongoose.Types.ObjectId(doctorId);
  }

  if (q) {
    const patientIds = await findPatientIdsBySearch(q);
    const searchFilters = [{ patientId: { $in: patientIds } }];
    if (mongoose.isValidObjectId(q.trim())) {
      searchFilters.push({ _id: new mongoose.Types.ObjectId(q.trim()) });
    }
    filter.$or = searchFilters;
  }

  const skip = (page - 1) * limit;
  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .select(appointmentSelect)
      .populate(appointmentPopulate)
      .sort({ scheduledAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  const queueEntries = appointments.length
    ? await QueueEntry.find({
        appointmentId: { $in: appointments.map((item) => item._id) },
      }).lean()
    : [];
  const queueByAppointment = new Map(
    queueEntries.map((entry) => [entry.appointmentId.toString(), entry])
  );

  return {
    timezone: DEFAULT_DOCTOR_TIMEZONE,
    appointments: appointments.map((appointment) =>
      serializeReceptionistAppointment(
        appointment,
        queueByAppointment.get(appointment._id.toString()) || null
      )
    ),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const getReceptionistAppointmentById = async (appointmentId) => {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const appointment = await Appointment.findById(appointmentId)
    .select(`${appointmentSelect} confirmedAt cancelledAt completedAt noShowAt`)
    .populate(appointmentPopulate)
    .lean();

  if (!appointment) {
    throw createServiceError("Appointment not found.", 404);
  }

  const queueEntry = await QueueEntry.findOne({
    appointmentId: appointment._id,
  }).lean();

  return {
    appointment: {
      ...serializeReceptionistAppointment(appointment, queueEntry),
      canCheckIn:
        !appointment.checkedInAt &&
        [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED].includes(
          appointment.status
        ),
      canReschedule:
        !appointment.checkedInAt &&
        [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED].includes(
          appointment.status
        ) &&
        appointment.scheduledAt > new Date(),
    },
  };
};

export const listReceptionistDoctors = async ({ search, page, limit }) => {
  const match = {
    role: USER_ROLES.DOCTOR,
    status: ACCOUNT_STATUS.ACTIVE,
    isEmailVerified: true,
  };
  if (search) {
    match.fullName = new RegExp(escapeRegex(search), "i");
  }

  const skip = (page - 1) * limit;
  const pipeline = [
    { $match: match },
    {
      $lookup: {
        from: DoctorAvailability.collection.name,
        localField: "_id",
        foreignField: "doctorId",
        as: "availability",
      },
    },
    { $unwind: { path: "$availability", preserveNullAndEmptyArrays: true } },
    { $sort: { fullName: 1, _id: 1 } },
    { $skip: skip },
    { $limit: limit },
    {
      $project: {
        _id: 1,
        fullName: 1,
        designation: 1,
        "doctorProfile.department": 1,
        "doctorProfile.specialties.primary": 1,
        "doctorProfile.consultationFees": 1,
        "availability.isAcceptingAppointments": 1,
        "availability.timezone": 1,
        "availability.slotDurationMinutes": 1,
      },
    },
  ];

  const [doctors, total] = await Promise.all([
    User.aggregate(pipeline),
    User.countDocuments(match),
  ]);

  return {
    doctors: doctors.map((doctor) => ({
      id: doctor._id.toString(),
      fullName: doctor.fullName,
      designation: doctor.designation || null,
      department: doctor.doctorProfile?.department || null,
      specialty: doctor.doctorProfile?.specialties?.primary || null,
      consultationFees: doctor.doctorProfile?.consultationFees || [],
      acceptingAppointments:
        typeof doctor.availability?.isAcceptingAppointments === "boolean"
          ? doctor.availability.isAcceptingAppointments
          : null,
      timezone: doctor.availability?.timezone || "Asia/Kolkata",
      slotDurationMinutes:
        doctor.availability?.slotDurationMinutes || null,
    })),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const getReceptionistDoctorAvailability = async ({
  doctorId,
  date,
}) =>
  getDoctorAvailableSlots({
    doctorId,
    date,
  });

export const bookAppointmentForPatient = async ({
  staffId,
  patientId,
  doctorId,
  scheduledAt,
  type,
  reason,
}) => {
  const appointment = await createAppointment({
    patientId,
    doctorId,
    scheduledAt,
    type,
    reason,
    createdBy: staffId,
  });

  await recordStaffActivity({
    actorId: staffId,
    category: STAFF_ACTIVITY_CATEGORY.APPOINTMENT,
    action: "appointment_booked",
    description: "Booked an appointment on behalf of a patient.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.APPOINTMENT,
    referenceId: appointment._id,
  });

  const populated = await Appointment.findById(appointment._id)
    .select(appointmentSelect)
    .populate(appointmentPopulate)
    .lean();

  return {
    appointment: serializeReceptionistAppointment(populated || appointment),
  };
};

export const checkInAppointment = async ({ staffId, appointmentId }) => {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const appointment = await Appointment.findById(appointmentId)
    .select("_id patientId doctorId scheduledAt status checkedInAt")
    .lean();

  if (!appointment) {
    throw createServiceError("Appointment not found.", 404);
  }

  if (appointment.checkedInAt) {
    throw createServiceError("This patient is already checked in.", 409);
  }

  if (appointment.status === APPOINTMENT_STATUS.CANCELLED) {
    throw createServiceError(
      "A cancelled appointment cannot be checked in.",
      409
    );
  }

  if (appointment.status === APPOINTMENT_STATUS.COMPLETED) {
    throw createServiceError(
      "A completed appointment cannot be checked in.",
      409
    );
  }

  if (appointment.status === APPOINTMENT_STATUS.NO_SHOW) {
    throw createServiceError(
      "A no-show appointment cannot be checked in.",
      409
    );
  }

  if (
    ![APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED].includes(
      appointment.status
    )
  ) {
    throw createServiceError(
      "This appointment is not eligible for check-in.",
      409
    );
  }

  const availability = await DoctorAvailability.findOne({
    doctorId: appointment.doctorId,
  })
    .select("timezone")
    .lean();
  const timezone = availability?.timezone || "Asia/Kolkata";
  const today = getLocalDayRange(timezone);
  const appointmentDate = getDatePartsInTimeZone(
    appointment.scheduledAt,
    timezone
  ).localDate;

  if (appointmentDate !== today.date) {
    throw createServiceError(
      "Check-in is available only on the appointment day.",
      409
    );
  }

  const checkedInAt = new Date();
  let updated;
  try {
    updated = await Appointment.findOneAndUpdate(
      {
        _id: appointment._id,
        checkedInAt: null,
        status: {
          $in: [
            APPOINTMENT_STATUS.PENDING,
            APPOINTMENT_STATUS.CONFIRMED,
          ],
        },
      },
      {
        $set: {
          checkedInAt,
          checkedInBy: staffId,
        },
      },
      { new: true, runValidators: true }
    );
  } catch (error) {
    const current = await Appointment.findById(appointment._id)
      .select("checkedInAt")
      .lean();
    if (current?.checkedInAt) {
      throw createServiceError("This patient is already checked in.", 409);
    }
    throw error;
  }

  if (!updated) {
    const current = await Appointment.findById(appointment._id)
      .select("checkedInAt status")
      .lean();
    if (current?.checkedInAt) {
      throw createServiceError("This patient is already checked in.", 409);
    }
    throw createServiceError(
      "Appointment changed and can no longer be checked in.",
      409
    );
  }

  let queueEntry;
  try {
    queueEntry = await QueueEntry.create({
      appointmentId: updated._id,
      status: QUEUE_STATUS.WAITING,
      checkedInAt,
      updatedBy: staffId,
    });
  } catch (error) {
    if (error.code === 11000) {
      queueEntry = await QueueEntry.findOne({
        appointmentId: updated._id,
      }).lean();
    } else {
      await Appointment.updateOne(
        { _id: updated._id, checkedInAt },
        { $unset: { checkedInAt: 1, checkedInBy: 1 } }
      ).catch(() => {});
      throw error;
    }
  }

  await recordStaffActivity({
    actorId: staffId,
    category: STAFF_ACTIVITY_CATEGORY.QUEUE,
    action: "patient_checked_in",
    description: "Checked in a patient and added them to the waiting queue.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.APPOINTMENT,
    referenceId: updated._id,
  });

  const populated = await Appointment.findById(updated._id)
    .select(appointmentSelect)
    .populate(appointmentPopulate)
    .lean();

  return {
    appointment: serializeReceptionistAppointment(
      populated || updated,
      queueEntry
    ),
  };
};

export const rescheduleAppointmentForReception = async ({
  staffId,
  appointmentId,
  scheduledAt,
}) => {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const appointment = await Appointment.findById(appointmentId)
    .select("_id patientId checkedInAt")
    .lean();

  if (!appointment) {
    throw createServiceError("Appointment not found.", 404);
  }

  if (appointment.checkedInAt) {
    throw createServiceError(
      "A checked-in appointment cannot be rescheduled. Please remove it from the waiting queue first.",
      409
    );
  }

  const result = await reschedulePatientAppointment({
    patientId: appointment.patientId,
    appointmentId: appointment._id,
    scheduledAt,
  });

  await recordStaffActivity({
    actorId: staffId,
    category: STAFF_ACTIVITY_CATEGORY.APPOINTMENT,
    action: "appointment_rescheduled",
    description: "Rescheduled a patient appointment.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.APPOINTMENT,
    referenceId: appointment._id,
  });

  const populated = await Appointment.findById(appointment._id)
    .select(appointmentSelect)
    .populate(appointmentPopulate)
    .lean();

  return {
    appointment: serializeReceptionistAppointment(populated || result.appointment),
    timezone: result.timezone,
  };
};
