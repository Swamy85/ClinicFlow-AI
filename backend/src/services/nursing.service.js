import mongoose from "mongoose";

import Appointment from "../models/Appointment.js";
import NursingAssignment from "../models/NursingAssignment.js";
import NursingNote from "../models/NursingNote.js";
import StaffActivity from "../models/StaffActivity.js";
import User from "../models/User.js";
import Vitals from "../models/Vitals.js";

import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import { VITAL_UNITS } from "../constants/consultation.js";
import {
  ACTIVE_NURSING_ASSIGNMENT_STATUSES,
  NURSING_ASSIGNMENT_NOT_FOUND_MESSAGE,
  NURSING_ASSIGNMENT_STATUS,
  NURSING_CHECK_IN_REQUIRES_RECEPTION_MESSAGE,
  NURSING_LIMITS,
} from "../constants/nursing.js";
import { USER_ROLES } from "../constants/roles.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";
import {
  DEFAULT_DOCTOR_TIMEZONE,
  getDatePartsInTimeZone,
  getLocalDayRange,
} from "../utils/scheduleTime.js";
import { normalizePhoneDigits } from "../utils/phone.js";
import { recordStaffActivity, serializeStaffActivity } from "./staff.service.js";

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidId = (value) =>
  typeof value === "string" && mongoose.isValidObjectId(value);

const toObjectId = (value) => new mongoose.Types.ObjectId(value);

const normalizeId = (value) => {
  if (!value) return null;
  const raw = value._id || value;
  return raw ? String(raw) : null;
};

const serializeDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const serializeDateOnly = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const deriveBmi = (heightCm, weightKg) => {
  if (
    typeof heightCm !== "number" ||
    typeof weightKg !== "number" ||
    heightCm <= 0 ||
    weightKg <= 0
  ) {
    return null;
  }

  const heightMetres = heightCm / 100;
  const bmi = weightKg / (heightMetres * heightMetres);
  return Number.isFinite(bmi) ? Math.round(bmi * 10) / 10 : null;
};

const unitsFor = (record) => ({
  ...VITAL_UNITS,
  ...(record?.units || {}),
});

const isPopulated = (value, field) =>
  Boolean(
    value &&
      typeof value === "object" &&
      !(value instanceof mongoose.Types.ObjectId) &&
      value[field] !== undefined
  );

export const serializeNursingPatient = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "fullName")) {
    return {
      id,
      name: null,
      phone: null,
      dateOfBirth: null,
      bloodGroup: null,
    };
  }
  return {
    id,
    name: value.fullName || null,
    phone: value.phone || null,
    dateOfBirth: serializeDateOnly(value.dateOfBirth),
    bloodGroup: value.bloodGroup || null,
  };
};

export const serializeNursingDoctor = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "fullName")) {
    return { id, name: null, designation: null };
  }
  return {
    id,
    name: value.fullName || null,
    designation: value.designation || null,
  };
};

const serializeAssignmentAppointment = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "scheduledAt")) {
    return {
      id,
      scheduledAt: null,
      status: null,
      type: null,
      reason: "",
      receptionCheckedInAt: null,
    };
  }
  return {
    id,
    scheduledAt: serializeDate(value.scheduledAt),
    status: value.status || null,
    type: value.type || null,
    reason: value.reason || "",
    receptionCheckedInAt: serializeDate(value.checkedInAt),
  };
};

export const serializeNursingAssignment = (assignment) => {
  const status = assignment.status;
  return {
    id: String(assignment._id),
    status,
    source: assignment.source || "nurse",
    checkedInAt: serializeDate(assignment.checkedInAt),
    completedAt: serializeDate(assignment.completedAt),
    createdAt: serializeDate(assignment.createdAt),
    updatedAt: serializeDate(assignment.updatedAt),
    patient: serializeNursingPatient(assignment.patientId),
    doctor: serializeNursingDoctor(assignment.doctorId),
    appointment: serializeAssignmentAppointment(assignment.appointmentId),
    nurseId: normalizeId(assignment.nurseId),
    permissions: {
      canRecordVitals: status === NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
      canAddNotes: status === NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
    },
  };
};

export const serializeNursingVitals = (record) => ({
  id: String(record._id),
  appointmentId: normalizeId(record.appointmentId),
  consultationId: normalizeId(record.consultationId),
  nursingAssignmentId: normalizeId(record.nursingAssignmentId),
  measuredAt: serializeDate(record.measuredAt),
  recordedAt: serializeDate(record.createdAt),
  systolicPressure: record.systolicPressure ?? null,
  diastolicPressure: record.diastolicPressure ?? null,
  heartRate: record.heartRate ?? null,
  respiratoryRate: record.respiratoryRate ?? null,
  temperatureCelsius: record.temperatureCelsius ?? null,
  oxygenSaturation: record.oxygenSaturation ?? null,
  heightCm: record.heightCm ?? null,
  weightKg: record.weightKg ?? null,
  bmi: record.bmi ?? null,
  notes: record.notes || "",
  recordedBy: normalizeId(record.recordedBy) || normalizeId(record.doctorId),
  recordedByRole: record.recordedByRole || "doctor",
  source: record.source || "consultation",
  units: unitsFor(record),
});

export const serializeNursingNote = (note) => {
  const amendments = Array.isArray(note.amendments)
    ? note.amendments
    : [];
  const latest = amendments.length
    ? amendments[amendments.length - 1]
    : null;

  return {
    id: String(note._id),
    appointmentId: normalizeId(note.appointmentId),
    nursingAssignmentId: normalizeId(note.nursingAssignmentId),
    patientId: normalizeId(note.patientId),
    author: {
      id: normalizeId(note.nurseId),
      name: isPopulated(note.nurseId, "fullName")
        ? note.nurseId.fullName
        : null,
    },
    content: note.content,
    currentContent: latest?.content || note.content,
    amendments: amendments.map((amendment) => ({
      id: amendment._id ? String(amendment._id) : null,
      content: amendment.content,
      reason: amendment.reason || "",
      amendedBy: normalizeId(amendment.amendedBy),
      amendedAt: serializeDate(amendment.amendedAt),
    })),
    createdAt: serializeDate(note.createdAt),
    updatedAt: serializeDate(note.updatedAt),
  };
};

const assignmentSelect =
  "_id appointmentId patientId doctorId nurseId status source checkedInAt checkedInBy completedAt completedBy createdAt updatedAt";

const assignmentPopulate = [
  {
    path: "patientId",
    select: "fullName phone dateOfBirth bloodGroup role",
  },
  { path: "doctorId", select: "fullName designation" },
  {
    path: "appointmentId",
    select: "scheduledAt durationMinutes type status reason checkedInAt",
  },
];

const candidateSelect =
  "_id patientId doctorId scheduledAt durationMinutes type status reason checkedInAt createdAt";

const candidatePopulate = [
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

const serializeCheckInCandidate = (appointment) => ({
  id: String(appointment._id),
  scheduledAt: serializeDate(appointment.scheduledAt),
  durationMinutes: appointment.durationMinutes,
  type: appointment.type,
  status: appointment.status,
  reason: appointment.reason || "",
  receptionCheckedInAt: serializeDate(appointment.checkedInAt),
  createdAt: serializeDate(appointment.createdAt),
  patient: serializeNursingPatient(appointment.patientId),
  doctor: serializeNursingDoctor(appointment.doctorId),
});

export const listNursingCheckInCandidates = async ({ q, page, limit }) => {
  const today = getLocalDayRange(DEFAULT_DOCTOR_TIMEZONE);
  const filter = {
    checkedInAt: { $gte: today.start, $lt: today.end },
    status: {
      $in: [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED],
    },
  };

  const assignedToday = await NursingAssignment.find({
    checkedInAt: { $gte: today.start, $lt: today.end },
  })
    .select("appointmentId")
    .lean();

  if (assignedToday.length) {
    filter._id = {
      $nin: assignedToday.map((item) => item.appointmentId),
    };
  }

  if (q) {
    const patientIds = await findPatientIdsBySearch(q);
    if (mongoose.isValidObjectId(q.trim())) {
      filter._id = {
        ...(filter._id || {}),
        $in: [new mongoose.Types.ObjectId(q.trim())],
      };
    }
    filter.patientId = { $in: patientIds };
  }

  const skip = (page - 1) * limit;
  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .select(candidateSelect)
      .populate(candidatePopulate)
      .sort({ checkedInAt: 1, scheduledAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  return {
    date: today.date,
    timezone: DEFAULT_DOCTOR_TIMEZONE,
    appointments: appointments.map(serializeCheckInCandidate),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const listNurseAssignments = async ({
  nurseId,
  status,
  q,
  page,
  limit,
}) => {
  if (!isValidId(nurseId)) {
    throw createServiceError("Authenticated nurse identity is invalid.", 401);
  }

  const filter = { nurseId: toObjectId(nurseId) };

  if (status === "active") {
    filter.status = { $in: ACTIVE_NURSING_ASSIGNMENT_STATUSES };
  } else if (status) {
    filter.status = status;
  }

  if (q) {
    const patientIds = await findPatientIdsBySearch(q);
    filter.$or = [{ patientId: { $in: patientIds } }];
    if (mongoose.isValidObjectId(q.trim())) {
      filter.$or.push({
        appointmentId: new mongoose.Types.ObjectId(q.trim()),
      });
    }
  }

  const skip = (page - 1) * limit;
  const [assignments, total] = await Promise.all([
    NursingAssignment.find(filter)
      .select(assignmentSelect)
      .populate(assignmentPopulate)
      .sort({ checkedInAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    NursingAssignment.countDocuments(filter),
  ]);

  return {
    timezone: DEFAULT_DOCTOR_TIMEZONE,
    assignments: assignments.map(serializeNursingAssignment),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

const findAssignmentForNurse = async ({ nurseId, appointmentId }) => {
  if (!isValidId(nurseId)) {
    throw createServiceError("Authenticated nurse identity is invalid.", 401);
  }
  if (!isValidId(appointmentId)) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  return NursingAssignment.findOne({
    appointmentId: toObjectId(appointmentId),
    nurseId: toObjectId(nurseId),
  })
    .select(assignmentSelect)
    .populate(assignmentPopulate)
    .lean();
};

export const requireNursingAssignment = async ({
  nurseId,
  appointmentId,
  allowInactive = false,
}) => {
  const assignment = await findAssignmentForNurse({ nurseId, appointmentId });

  if (!assignment) {
    throw createServiceError(NURSING_ASSIGNMENT_NOT_FOUND_MESSAGE, 404);
  }

  if (
    !allowInactive &&
    !ACTIVE_NURSING_ASSIGNMENT_STATUSES.includes(assignment.status)
  ) {
    throw createServiceError(
      "This nursing assignment is no longer active.",
      409
    );
  }

  return assignment;
};

const reloadAssignment = async (assignmentId) =>
  NursingAssignment.findById(assignmentId)
    .select(assignmentSelect)
    .populate(assignmentPopulate)
    .lean();

const validateCheckInAppointment = (appointment) => {
  if (!appointment) {
    throw createServiceError("Appointment not found.", 404);
  }

  if (appointment.status === APPOINTMENT_STATUS.CANCELLED) {
    throw createServiceError(
      "A cancelled appointment cannot receive a nursing check-in.",
      409
    );
  }

  if (appointment.status === APPOINTMENT_STATUS.COMPLETED) {
    throw createServiceError(
      "A completed appointment cannot receive a nursing check-in.",
      409
    );
  }

  if (appointment.status === APPOINTMENT_STATUS.NO_SHOW) {
    throw createServiceError(
      "A no-show appointment cannot receive a nursing check-in.",
      409
    );
  }

  if (
    ![APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED].includes(
      appointment.status
    )
  ) {
    throw createServiceError(
      "This appointment is not eligible for nursing check-in.",
      409
    );
  }

  if (!appointment.checkedInAt) {
    throw createServiceError(
      NURSING_CHECK_IN_REQUIRES_RECEPTION_MESSAGE,
      409
    );
  }
};

export const checkInForNursing = async ({ nurseId, appointmentId }) => {
  if (!isValidId(nurseId)) {
    throw createServiceError("Authenticated nurse identity is invalid.", 401);
  }
  if (!isValidId(appointmentId)) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const appointment = await Appointment.findById(appointmentId)
    .select(candidateSelect)
    .lean();

  validateCheckInAppointment(appointment);

  const today = getLocalDayRange(DEFAULT_DOCTOR_TIMEZONE);
  const appointmentDate = getDatePartsInTimeZone(
    appointment.scheduledAt,
    DEFAULT_DOCTOR_TIMEZONE
  ).localDate;

  if (appointmentDate !== today.date) {
    throw createServiceError(
      "Nursing check-in is available only on the appointment day.",
      409
    );
  }

  const existing = await NursingAssignment.findOne({
    appointmentId: appointment._id,
  })
    .select(assignmentSelect)
    .populate(assignmentPopulate)
    .lean();

  if (existing) {
    if (normalizeId(existing.nurseId) !== String(nurseId)) {
      throw createServiceError(
        "This patient has already been claimed by another nurse.",
        409
      );
    }

    if (
      !ACTIVE_NURSING_ASSIGNMENT_STATUSES.includes(existing.status)
    ) {
      throw createServiceError(
        "This patient's nursing check-in is already complete.",
        409
      );
    }

    return {
      assignment: serializeNursingAssignment(existing),
      alreadyCheckedIn: true,
    };
  }

  const checkedInAt = new Date();
  let assignment;
  try {
    assignment = await NursingAssignment.create({
      appointmentId: appointment._id,
      patientId: appointment.patientId,
      doctorId: appointment.doctorId,
      nurseId,
      status: NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
      source: "nurse",
      checkedInAt,
      checkedInBy: nurseId,
      statusHistory: [
        {
          status: NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
          changedAt: checkedInAt,
          changedBy: nurseId,
        },
      ],
    });
  } catch (error) {
    if (error.code === 11000) {
      const concurrent = await NursingAssignment.findOne({
        appointmentId: appointment._id,
      })
        .select(assignmentSelect)
        .populate(assignmentPopulate)
        .lean();

      if (
        concurrent &&
        normalizeId(concurrent.nurseId) === String(nurseId) &&
        ACTIVE_NURSING_ASSIGNMENT_STATUSES.includes(concurrent.status)
      ) {
        return {
          assignment: serializeNursingAssignment(concurrent),
          alreadyCheckedIn: true,
        };
      }

      throw createServiceError(
        "This patient has already been claimed by another nurse.",
        409
      );
    }
    throw error;
  }

  await recordStaffActivity({
    actorId: nurseId,
    category: STAFF_ACTIVITY_CATEGORY.NURSING,
    action: "nursing_checked_in",
    description:
      "Checked a reception-checked-in patient into the nursing workflow.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.NURSING_ASSIGNMENT,
    referenceId: assignment._id,
  });

  const populated = await reloadAssignment(assignment._id);

  return {
    assignment: serializeNursingAssignment(populated || assignment),
    alreadyCheckedIn: false,
  };
};

export const getNurseDashboard = async ({ nurseId }) => {
  if (!isValidId(nurseId)) {
    throw createServiceError("Authenticated nurse identity is invalid.", 401);
  }

  const today = getLocalDayRange(DEFAULT_DOCTOR_TIMEZONE);
  const actorId = toObjectId(nurseId);

  const [
    activeAssignments,
    checkedInToday,
    vitalsToday,
    notesToday,
    recentAssignments,
    recentActivity,
  ] = await Promise.all([
    NursingAssignment.countDocuments({
      nurseId: actorId,
      status: { $in: ACTIVE_NURSING_ASSIGNMENT_STATUSES },
    }),
    NursingAssignment.countDocuments({
      nurseId: actorId,
      checkedInAt: { $gte: today.start, $lt: today.end },
    }),
    Vitals.countDocuments({
      recordedBy: actorId,
      createdAt: { $gte: today.start, $lt: today.end },
    }),
    NursingNote.countDocuments({
      nurseId: actorId,
      createdAt: { $gte: today.start, $lt: today.end },
    }),
    NursingAssignment.find({ nurseId: actorId })
      .select(assignmentSelect)
      .populate(assignmentPopulate)
      .sort({ checkedInAt: -1, _id: -1 })
      .limit(6)
      .lean(),
    StaffActivity.find({ actorId })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  return {
    date: today.date,
    timezone: DEFAULT_DOCTOR_TIMEZONE,
    generatedAt: new Date(),
    stats: {
      activeAssignments,
      checkedInToday,
      vitalsToday,
      notesToday,
    },
    recentAssignments: recentAssignments.map(serializeNursingAssignment),
    recentActivity: recentActivity.map(serializeStaffActivity),
  };
};

export const getNursingWorkspace = async ({ nurseId, appointmentId }) => {
  const assignment = await requireNursingAssignment({
    nurseId,
    appointmentId,
    allowInactive: true,
  });

  const patientId = toObjectId(normalizeId(assignment.patientId));
  const assignmentId = assignment._id;

  const [vitals, notes] = await Promise.all([
    Vitals.find({ patientId })
      .select(
        "consultationId appointmentId nursingAssignmentId measuredAt systolicPressure diastolicPressure heartRate respiratoryRate temperatureCelsius oxygenSaturation heightCm weightKg bmi notes doctorId recordedBy recordedByRole source units createdAt"
      )
      .sort({ measuredAt: -1, _id: -1 })
      .limit(NURSING_LIMITS.MAX_VITALS_HISTORY)
      .lean(),
    NursingNote.find({
      nursingAssignmentId: assignmentId,
      nurseId: toObjectId(nurseId),
    })
      .select(
        "appointmentId nursingAssignmentId patientId nurseId content amendments createdAt updatedAt"
      )
      .populate({ path: "nurseId", select: "fullName" })
      .sort({ createdAt: -1, _id: -1 })
      .limit(NURSING_LIMITS.MAX_NOTES_HISTORY)
      .lean(),
  ]);

  return {
    timezone: DEFAULT_DOCTOR_TIMEZONE,
    assignment: serializeNursingAssignment(assignment),
    vitals: vitals.map(serializeNursingVitals),
    notes: notes.map(serializeNursingNote),
    units: VITAL_UNITS,
    permissions: {
      canRecordVitals:
        assignment.status === NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
      canAddNotes:
        assignment.status === NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
      canAmendNotes:
        assignment.status === NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
    },
  };
};

const measurementPayload = (measurement) => ({
  systolicPressure: measurement.systolicPressure ?? null,
  diastolicPressure: measurement.diastolicPressure ?? null,
  heartRate: measurement.heartRate ?? null,
  respiratoryRate: measurement.respiratoryRate ?? null,
  temperatureCelsius: measurement.temperatureCelsius ?? null,
  oxygenSaturation: measurement.oxygenSaturation ?? null,
  heightCm: measurement.heightCm ?? null,
  weightKg: measurement.weightKg ?? null,
});

export const recordNursingVitals = async ({
  nurseId,
  appointmentId,
  measurement,
  now = new Date(),
}) => {
  const assignment = await requireNursingAssignment({
    nurseId,
    appointmentId,
  });

  const measuredAt = measurement.measuredAt
    ? new Date(measurement.measuredAt)
    : now;

  const reading = await Vitals.create({
    consultationId: null,
    appointmentId: toObjectId(normalizeId(assignment.appointmentId)),
    patientId: toObjectId(normalizeId(assignment.patientId)),
    doctorId: toObjectId(normalizeId(assignment.doctorId)),
    nursingAssignmentId: assignment._id,
    recordedBy: toObjectId(nurseId),
    recordedByRole: "nurse",
    source: "nursing",
    measuredAt,
    ...measurementPayload(measurement),
    bmi: deriveBmi(measurement.heightCm, measurement.weightKg),
    notes: measurement.notes || "",
    units: { ...VITAL_UNITS },
  });

  await recordStaffActivity({
    actorId: nurseId,
    category: STAFF_ACTIVITY_CATEGORY.NURSING,
    action: "vitals_recorded",
    description: "Recorded a new set of patient vitals.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.VITALS,
    referenceId: reading._id,
  });

  return {
    vitals: serializeNursingVitals(reading),
    units: VITAL_UNITS,
  };
};

export const listNursingVitals = async ({ nurseId, appointmentId }) => {
  const assignment = await requireNursingAssignment({
    nurseId,
    appointmentId,
    allowInactive: true,
  });

  const vitals = await Vitals.find({
    patientId: toObjectId(normalizeId(assignment.patientId)),
  })
    .select(
      "consultationId appointmentId nursingAssignmentId measuredAt systolicPressure diastolicPressure heartRate respiratoryRate temperatureCelsius oxygenSaturation heightCm weightKg bmi notes doctorId recordedBy recordedByRole source units createdAt"
    )
    .sort({ measuredAt: -1, _id: -1 })
    .limit(NURSING_LIMITS.MAX_VITALS_HISTORY)
    .lean();

  return {
    timezone: DEFAULT_DOCTOR_TIMEZONE,
    units: VITAL_UNITS,
    vitals: vitals.map(serializeNursingVitals),
  };
};

export const createNursingNote = async ({
  nurseId,
  appointmentId,
  content,
}) => {
  const assignment = await requireNursingAssignment({
    nurseId,
    appointmentId,
  });

  const note = await NursingNote.create({
    nursingAssignmentId: assignment._id,
    appointmentId: toObjectId(normalizeId(assignment.appointmentId)),
    patientId: toObjectId(normalizeId(assignment.patientId)),
    nurseId: toObjectId(nurseId),
    content,
    amendments: [],
  });

  await recordStaffActivity({
    actorId: nurseId,
    category: STAFF_ACTIVITY_CATEGORY.NURSING,
    action: "nursing_note_created",
    description: "Added an internal nursing note.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.NURSING_NOTE,
    referenceId: note._id,
  });

  return { note: serializeNursingNote(note) };
};

export const listNursingNotes = async ({ nurseId, appointmentId }) => {
  const assignment = await requireNursingAssignment({
    nurseId,
    appointmentId,
    allowInactive: true,
  });

  const notes = await NursingNote.find({
    nursingAssignmentId: assignment._id,
    nurseId: toObjectId(nurseId),
  })
    .select(
      "appointmentId nursingAssignmentId patientId nurseId content amendments createdAt updatedAt"
    )
    .populate({ path: "nurseId", select: "fullName" })
    .sort({ createdAt: -1, _id: -1 })
    .limit(NURSING_LIMITS.MAX_NOTES_HISTORY)
    .lean();

  return { notes: notes.map(serializeNursingNote) };
};

export const amendNursingNote = async ({
  nurseId,
  appointmentId,
  noteId,
  content,
  reason = "",
}) => {
  if (!isValidId(noteId)) {
    throw createServiceError("Invalid nursing note ID.", 400);
  }

  const assignment = await requireNursingAssignment({
    nurseId,
    appointmentId,
  });

  const amendedAt = new Date();
  const note = await NursingNote.findOneAndUpdate(
    {
      _id: toObjectId(noteId),
      nursingAssignmentId: assignment._id,
      appointmentId: toObjectId(normalizeId(assignment.appointmentId)),
      nurseId: toObjectId(nurseId),
    },
    {
      $push: {
        amendments: {
          content,
          reason,
          amendedBy: toObjectId(nurseId),
          amendedAt,
        },
      },
    },
    { new: true, runValidators: true }
  )
    .populate({ path: "nurseId", select: "fullName" })
    .lean();

  if (!note) {
    throw createServiceError("Nursing note not found.", 404);
  }

  await recordStaffActivity({
    actorId: nurseId,
    category: STAFF_ACTIVITY_CATEGORY.NURSING,
    action: "nursing_note_amended",
    description: "Amended an internal nursing note.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.NURSING_NOTE,
    referenceId: note._id,
  });

  return { note: serializeNursingNote(note) };
};

export const nursingInternal = {
  deriveBmi,
  serializeNursingAssignment,
  serializeNursingNote,
  serializeNursingVitals,
};
