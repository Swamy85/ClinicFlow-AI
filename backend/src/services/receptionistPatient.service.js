import { randomBytes } from "node:crypto";

import mongoose from "mongoose";

import logger from "../config/logger.js";
import Appointment from "../models/Appointment.js";
import User from "../models/User.js";
import {
  ACCOUNT_STATUS,
  USER_ROLES,
} from "../constants/roles.js";
import {
  APPOINTMENT_STATUS,
} from "../constants/appointment.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";
import { hashPassword } from "./password.service.js";
import { createEmailVerification } from "./emailVerification.service.js";
import { recordStaffActivity } from "./staff.service.js";
import { normalizePhoneDigits } from "../utils/phone.js";
import {
  DEFAULT_DOCTOR_TIMEZONE,
  getLocalDayRange,
} from "../utils/scheduleTime.js";

const PATIENT_ADMIN_FIELDS = [
  "_id",
  "fullName",
  "email",
  "phone",
  "dateOfBirth",
  "address",
  "emergencyContact",
  "status",
  "isEmailVerified",
  "createdAt",
  "updatedAt",
].join(" ");

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const createServiceError = (message, statusCode, details = null) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (details) error.details = details;
  return error;
};

const serializeEmergencyContact = (contact) =>
  contact
    ? {
        name: contact.name,
        relationship: contact.relationship,
        phone: contact.phone,
      }
    : null;

export const serializeAdministrativePatient = (patient) => ({
  id: patient._id.toString(),
  fullName: patient.fullName,
  email: patient.email,
  phone: patient.phone || null,
  dateOfBirth: patient.dateOfBirth
    ? new Date(patient.dateOfBirth).toISOString().slice(0, 10)
    : null,
  address: patient.address || "",
  emergencyContact: serializeEmergencyContact(patient.emergencyContact),
  status: patient.status,
  isEmailVerified: Boolean(patient.isEmailVerified),
  registeredAt: patient.createdAt || null,
  updatedAt: patient.updatedAt || null,
});

const duplicateCandidate = (patient) => ({
  id: patient._id.toString(),
  fullName: patient.fullName,
  phone: patient.phone || null,
  email: patient.email,
  status: patient.status,
});

export const findPatientDuplicates = async ({ email, phone }) => {
  const filters = [];

  if (email) filters.push({ email: email.toLowerCase().trim() });
  if (phone) {
    const normalized = normalizePhoneDigits(phone);
    if (normalized) filters.push({ phoneNormalized: normalized });
  }

  if (filters.length === 0) return [];

  const candidates = await User.find({
    role: USER_ROLES.PATIENT,
    $or: filters,
  })
    .select("fullName email phone status")
    .limit(5)
    .lean();

  return candidates.map(duplicateCandidate);
};

export const registerPatientByReceptionist = async ({
  staffId,
  fullName,
  email,
  dateOfBirth,
  phone,
  address,
  emergencyContact,
  confirmDuplicate,
}) => {
  const existingEmail = await User.findOne({
    email: email.toLowerCase().trim(),
  })
    .select("_id")
    .lean();

  if (existingEmail) {
    throw createServiceError(
      "A patient account with this email already exists.",
      409
    );
  }

  const duplicates = await findPatientDuplicates({ email, phone });
  const phoneDuplicates = duplicates.filter((candidate) =>
    phone
      ? candidate.phone &&
        normalizePhoneDigits(candidate.phone) === normalizePhoneDigits(phone)
      : false
  );

  if (phoneDuplicates.length > 0 && !confirmDuplicate) {
    throw createServiceError(
      "A patient with this phone number already exists. Review the possible duplicate before continuing.",
      409,
      { code: "POSSIBLE_PATIENT_DUPLICATE", candidates: phoneDuplicates }
    );
  }

  const temporaryPassword = randomBytes(32).toString("base64url");
  const hashedPassword = await hashPassword(temporaryPassword);

  let patient;
  try {
    patient = await User.create({
      fullName,
      email,
      dateOfBirth: dateOfBirth || null,
      phone: phone || null,
      address: address || "",
      emergencyContact: emergencyContact || undefined,
      password: hashedPassword,
      role: USER_ROLES.PATIENT,
      status: ACCOUNT_STATUS.PENDING_VERIFICATION,
      isEmailVerified: false,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "A patient account with this email already exists.",
        409
      );
    }
    throw error;
  }

  let verificationEmailSent = true;
  try {
    await createEmailVerification(patient);
  } catch (error) {
    verificationEmailSent = false;
    logger.error(
      { errorName: error.name, errorCode: error.code },
      "Receptionist-assisted patient created but verification email delivery failed"
    );
  }

  await recordStaffActivity({
    actorId: staffId,
    category: STAFF_ACTIVITY_CATEGORY.PATIENT,
    action: "patient_registered",
    description: "Registered a new patient account.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.PATIENT,
    referenceId: patient._id,
  });

  const [createdPatient] = await User.find({ _id: patient._id })
    .select(PATIENT_ADMIN_FIELDS)
    .lean();

  return {
    patient: serializeAdministrativePatient(createdPatient || patient),
    verificationEmailSent,
    accountSetup: {
      verificationRequired: true,
      passwordSetupUrl: "/forgot-password",
    },
    possibleDuplicates: phoneDuplicates,
  };
};

const buildPatientSearchFilter = (query) => {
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
    filters.push({
      fullName: new RegExp(escapeRegex(trimmed), "i"),
    });
  }

  const digits = normalizePhoneDigits(trimmed);
  if (digits.length >= 3) {
    filters.push({
      phoneNormalized: new RegExp(`^${escapeRegex(digits)}`),
    });
  }

  return {
    role: USER_ROLES.PATIENT,
    $or: filters,
  };
};

export const searchPatientsForReception = async ({
  q,
  page,
  limit,
}) => {
  const filter = buildPatientSearchFilter(q);
  const skip = (page - 1) * limit;

  const [patients, total] = await Promise.all([
    User.find(filter)
      .select(PATIENT_ADMIN_FIELDS)
      .sort({ fullName: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    patients: patients.map(serializeAdministrativePatient),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const getAdministrativePatientDetails = async (patientId) => {
  if (!mongoose.isValidObjectId(patientId)) {
    throw createServiceError("Invalid patient ID.", 400);
  }

  const patient = await User.findOne({
    _id: patientId,
    role: USER_ROLES.PATIENT,
  })
    .select(PATIENT_ADMIN_FIELDS)
    .lean();

  if (!patient) {
    throw createServiceError("Patient not found.", 404);
  }

  const today = getLocalDayRange(DEFAULT_DOCTOR_TIMEZONE);
  const [appointments, upcomingCount, todayCount] = await Promise.all([
    Appointment.find({ patientId: patient._id })
      .select("_id doctorId scheduledAt durationMinutes type status checkedInAt")
      .populate({ path: "doctorId", select: "fullName designation" })
      .sort({ scheduledAt: -1, _id: -1 })
      .limit(10)
      .lean(),
    Appointment.countDocuments({
      patientId: patient._id,
      scheduledAt: { $gte: new Date() },
      status: {
        $in: [
          APPOINTMENT_STATUS.PENDING,
          APPOINTMENT_STATUS.CONFIRMED,
        ],
      },
    }),
    Appointment.countDocuments({
      patientId: patient._id,
      scheduledAt: { $gte: today.start, $lt: today.end },
      status: { $ne: APPOINTMENT_STATUS.CANCELLED },
    }),
  ]);

  return {
    patient: serializeAdministrativePatient(patient),
    appointmentSummary: {
      upcoming: upcomingCount,
      today: todayCount,
    },
    appointments: appointments.map((appointment) => ({
      id: appointment._id.toString(),
      doctor: appointment.doctorId
        ? {
            id: appointment.doctorId._id.toString(),
            name: appointment.doctorId.fullName,
            designation: appointment.doctorId.designation || null,
          }
        : null,
      scheduledAt: appointment.scheduledAt,
      durationMinutes: appointment.durationMinutes,
      type: appointment.type,
      status: appointment.status,
      checkedInAt: appointment.checkedInAt || null,
    })),
  };
};
