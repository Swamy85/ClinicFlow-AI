import mongoose from "mongoose";

import Appointment from "../models/Appointment.js";
import QueueEntry from "../models/QueueEntry.js";
import User from "../models/User.js";
import { USER_ROLES, ACCOUNT_STATUS } from "../constants/roles.js";
import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import {
  ACTIVE_QUEUE_STATUSES,
  QUEUE_STATUS,
  RECEPTIONIST_QUEUE_TRANSITIONS,
} from "../constants/receptionist.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";
import { recordStaffActivity } from "./staff.service.js";
import { normalizePhoneDigits } from "../utils/phone.js";

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const appointmentSelect =
  "_id patientId doctorId scheduledAt durationMinutes type status checkedInAt completedAt";
const appointmentPopulate = [
  { path: "patientId", select: "fullName phone" },
  { path: "doctorId", select: "fullName designation" },
];

const reconcileQueueEntries = async () => {
  const activeEntries = await QueueEntry.find({
    status: { $in: ACTIVE_QUEUE_STATUSES },
  })
    .select("_id appointmentId status")
    .lean();

  if (activeEntries.length === 0) return;

  const appointments = await Appointment.find({
    _id: { $in: activeEntries.map((entry) => entry.appointmentId) },
  })
    .select("_id status completedAt cancelledAt noShowAt")
    .lean();
  const appointmentById = new Map(
    appointments.map((appointment) => [
      appointment._id.toString(),
      appointment,
    ])
  );

  const operations = [];
  const now = new Date();

  for (const entry of activeEntries) {
    const appointment = appointmentById.get(entry.appointmentId.toString());
    let nextStatus = null;
    let setFields = {};

    if (!appointment || appointment.status === APPOINTMENT_STATUS.CANCELLED) {
      nextStatus = QUEUE_STATUS.REMOVED;
      setFields = {
        removedAt: appointment?.cancelledAt || now,
        removedReason: appointment
          ? "Appointment cancelled"
          : "Appointment no longer exists",
      };
    } else if (appointment.status === APPOINTMENT_STATUS.NO_SHOW) {
      nextStatus = QUEUE_STATUS.REMOVED;
      setFields = {
        removedAt: appointment.noShowAt || now,
        removedReason: "Appointment marked as no-show",
      };
    } else if (appointment.status === APPOINTMENT_STATUS.COMPLETED) {
      nextStatus = QUEUE_STATUS.COMPLETED;
      setFields = {
        completedAt: appointment.completedAt || now,
      };
    }

    if (nextStatus) {
      operations.push({
        updateOne: {
          filter: { _id: entry._id, status: entry.status },
          update: { $set: { status: nextStatus, ...setFields } },
        },
      });
    }
  }

  if (operations.length > 0) {
    await QueueEntry.bulkWrite(operations);
  }
};

const findAppointmentIdsByDoctor = async (doctorId) => {
  const appointments = await Appointment.find({
    doctorId: new mongoose.Types.ObjectId(doctorId),
  })
    .select("_id")
    .lean();
  return appointments.map((appointment) => appointment._id);
};

const findAppointmentIdsByPatientSearch = async (query) => {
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
    status: ACCOUNT_STATUS.ACTIVE,
    $or: filters,
  })
    .select("_id")
    .limit(100)
    .lean();

  const appointments = await Appointment.find({
    patientId: { $in: patients.map((patient) => patient._id) },
  })
    .select("_id")
    .lean();

  return appointments.map((appointment) => appointment._id);
};

const activePositionsByDoctor = async (appointments) => {
  const doctorIds = [
    ...new Set(
      appointments
        .map((item) => item.doctorId?._id?.toString())
        .filter(Boolean)
    ),
  ];

  if (doctorIds.length === 0) return new Map();

  const doctorAppointmentIds = await Appointment.find({
    doctorId: { $in: doctorIds.map((id) => new mongoose.Types.ObjectId(id)) },
  })
    .select("_id")
    .lean();

  const activeEntries = await QueueEntry.find({
    appointmentId: {
      $in: doctorAppointmentIds.map((appointment) => appointment._id),
    },
    status: { $in: ACTIVE_QUEUE_STATUSES },
  })
    .select("_id appointmentId checkedInAt")
    .populate({ path: "appointmentId", select: "doctorId" })
    .sort({ checkedInAt: 1, _id: 1 })
    .lean();

  const positionByDoctor = new Map();
  const positions = new Map();

  for (const entry of activeEntries) {
    const doctorId = entry.appointmentId?.doctorId?.toString();
    if (!doctorId) continue;
    const next = (positionByDoctor.get(doctorId) || 0) + 1;
    positionByDoctor.set(doctorId, next);
    positions.set(entry._id.toString(), next);
  }

  return positions;
};

const serializeQueueEntry = (entry, position = null) => {
  const appointment = entry.appointmentId;
  const checkedInAt = new Date(entry.checkedInAt);
  const now = new Date();

  return {
    id: entry._id.toString(),
    position,
    status: entry.status,
    checkedInAt: entry.checkedInAt,
    calledAt: entry.calledAt || null,
    completedAt: entry.completedAt || null,
    removedAt: entry.removedAt || null,
    removedReason: entry.removedReason || "",
    waitingMinutes: ACTIVE_QUEUE_STATUSES.includes(entry.status)
      ? Math.max(0, Math.floor((now - checkedInAt) / 60000))
      : null,
    patient: appointment?.patientId
      ? {
          id: (
            appointment.patientId._id || appointment.patientId
          ).toString(),
          name: appointment.patientId.fullName || null,
          phone: appointment.patientId.phone || null,
        }
      : null,
    doctor: appointment?.doctorId
      ? {
          id: (appointment.doctorId._id || appointment.doctorId).toString(),
          name: appointment.doctorId.fullName || null,
          designation: appointment.doctorId.designation || null,
        }
      : null,
    appointment: appointment
      ? {
          id: appointment._id.toString(),
          scheduledAt: appointment.scheduledAt,
          durationMinutes: appointment.durationMinutes,
          type: appointment.type,
          status: appointment.status,
        }
      : null,
  };
};

export const reconcileReceptionistQueue = async () => {
  await reconcileQueueEntries();
};

export const listReceptionistQueue = async ({
  status,
  doctorId,
  q,
  page,
  limit,
}) => {
  await reconcileQueueEntries();

  const filter = {};
  if (status === "active") {
    filter.status = { $in: ACTIVE_QUEUE_STATUSES };
  } else {
    filter.status = status;
  }

  if (doctorId) {
    filter.appointmentId = {
      $in: await findAppointmentIdsByDoctor(doctorId),
    };
  }

  if (q) {
    const appointmentIds = await findAppointmentIdsByPatientSearch(q);
    filter.appointmentId = filter.appointmentId
      ? {
          $in: filter.appointmentId.$in.filter((id) =>
            appointmentIds.some((candidate) => candidate.equals(id))
          ),
        }
      : { $in: appointmentIds };
  }

  const skip = (page - 1) * limit;
  const [entries, total] = await Promise.all([
    QueueEntry.find(filter)
      .populate({
        path: "appointmentId",
        select: appointmentSelect,
        populate: appointmentPopulate,
      })
      .sort(
        filter.status === QUEUE_STATUS.COMPLETED ||
          filter.status === QUEUE_STATUS.REMOVED
          ? { updatedAt: -1, _id: -1 }
          : { checkedInAt: 1, _id: 1 }
      )
      .skip(skip)
      .limit(limit)
      .lean(),
    QueueEntry.countDocuments(filter),
  ]);

  const positions =
    status === "active"
      ? await activePositionsByDoctor(
          entries
            .map((entry) => entry.appointmentId)
            .filter(Boolean)
        )
      : new Map();

  return {
    queue: entries.map((entry) =>
      serializeQueueEntry(
        entry,
        positions.get(entry._id.toString()) || null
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

export const updateReceptionistQueueStatus = async ({
  staffId,
  queueEntryId,
  status,
  removedReason,
}) => {
  if (!mongoose.isValidObjectId(queueEntryId)) {
    throw createServiceError("Invalid queue entry ID.", 400);
  }

  await reconcileQueueEntries();

  const entry = await QueueEntry.findById(queueEntryId)
    .select("_id status appointmentId")
    .lean();

  if (!entry) {
    throw createServiceError("Queue entry not found.", 404);
  }

  if (entry.status === status) {
    const existing = await QueueEntry.findById(entry._id)
      .populate({
        path: "appointmentId",
        select: appointmentSelect,
        populate: appointmentPopulate,
      })
      .lean();
    return { queueEntry: serializeQueueEntry(existing) };
  }

  const allowed = RECEPTIONIST_QUEUE_TRANSITIONS[entry.status] || [];
  if (!allowed.includes(status)) {
    throw createServiceError(
      "This queue status change is not allowed.",
      409
    );
  }

  const appointment = await Appointment.findById(entry.appointmentId)
    .select("_id status")
    .lean();

  if (
    !appointment ||
    [
      APPOINTMENT_STATUS.CANCELLED,
      APPOINTMENT_STATUS.COMPLETED,
      APPOINTMENT_STATUS.NO_SHOW,
    ].includes(appointment.status)
  ) {
    throw createServiceError(
      "This appointment is no longer active in the queue.",
      409
    );
  }

  const now = new Date();
  const setFields = { status, updatedBy: staffId };
  const unsetFields = {};

  if (status === QUEUE_STATUS.CALLED) {
    setFields.calledAt = now;
  }

  if (status === QUEUE_STATUS.WAITING) {
    unsetFields.calledAt = 1;
  }

  if (status === QUEUE_STATUS.REMOVED) {
    setFields.removedAt = now;
    setFields.removedReason = removedReason || "";
  }

  const update = { $set: setFields };
  if (Object.keys(unsetFields).length > 0) {
    update.$unset = unsetFields;
  }

  const updated = await QueueEntry.findOneAndUpdate(
    { _id: entry._id, status: entry.status },
    update,
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw createServiceError(
      "Queue entry changed while updating. Please refresh the queue.",
      409
    );
  }

  await recordStaffActivity({
    actorId: staffId,
    category: STAFF_ACTIVITY_CATEGORY.QUEUE,
    action: "queue_status_updated",
    description: "Updated a patient's waiting queue status.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.QUEUE,
    referenceId: updated._id,
  });

  const populated = await QueueEntry.findById(updated._id)
    .populate({
      path: "appointmentId",
      select: appointmentSelect,
      populate: appointmentPopulate,
    })
    .lean();

  return { queueEntry: serializeQueueEntry(populated) };
};
