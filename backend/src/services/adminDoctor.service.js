import mongoose from "mongoose";

import logger from "../config/logger.js";
import DoctorAvailability from "../models/DoctorAvailability.js";
import User from "../models/User.js";

import {
  ADMIN_ACCOUNT_ACTIONS,
} from "../constants/admin.js";
import {
  CONSULTATION_CURRENCY,
  CONSULTATION_FEE_TYPES,
  DOCTOR_DEPARTMENTS,
  DOCTOR_PROFILE_LIMITS,
  DOCTOR_SPECIALTIES,
} from "../constants/doctorProfile.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../constants/roles.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";

import { isClinicalDepartmentEnabled } from "./clinicRuntime.service.js";
import { createEmailVerification } from "./emailVerification.service.js";
import {
  buildFeeList,
  serializeConsultationFees,
  serializeDoctorProfile,
  updateDoctorProfile,
} from "./doctorProfile.service.js";
import { getCurrentAvailability } from "./doctorAvailability.service.js";
import { scheduleOptions, serializeDoctorAvailability } from "./doctorSchedule.service.js";
import { hashPassword } from "./password.service.js";
import { recordStaffActivity } from "./staff.service.js";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidObjectId = (value) =>
  typeof value === "string" && OBJECT_ID_PATTERN.test(value);

const toObjectId = (value) =>
  value instanceof mongoose.Types.ObjectId
    ? value
    : new mongoose.Types.ObjectId(value);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const DOCTOR_DETAIL_FIELDS = [
  "_id",
  "fullName",
  "email",
  "role",
  "status",
  "isEmailVerified",
  "emailVerifiedAt",
  "lastLoginAt",
  "createdAt",
  "updatedAt",
  "phone",
  "doctorProfile",
].join(" ");

const DOCTOR_LIST_FIELDS = [
  "_id",
  "fullName",
  "email",
  "role",
  "status",
  "isEmailVerified",
  "createdAt",
  "updatedAt",
  "phone",
  "doctorProfile.designation",
  "doctorProfile.department",
  "doctorProfile.specialties",
  "doctorProfile.consultationFees",
].join(" ");

export const adminDoctorOptions = Object.freeze({
  specialties: DOCTOR_SPECIALTIES,
  departments: DOCTOR_DEPARTMENTS,
  consultationFeeTypes: CONSULTATION_FEE_TYPES,
  currency: CONSULTATION_CURRENCY,
  limits: DOCTOR_PROFILE_LIMITS,
  statuses: Object.values(ACCOUNT_STATUS),
});

const doctorSpecialties = (doctorProfile) => {
  const primary = doctorProfile?.specialties?.primary || null;
  const additional = Array.isArray(doctorProfile?.specialties?.additional)
    ? doctorProfile.specialties.additional
    : [];

  return [...new Set([primary, ...additional].filter(Boolean))];
};

const doctorProfileCompletion = (doctorProfile) => {
  const checks = [
    Boolean(doctorProfile?.designation),
    Boolean(doctorProfile?.biography),
    Boolean(doctorProfile?.department),
    Boolean(doctorProfile?.specialties?.primary),
    Array.isArray(doctorProfile?.qualifications) &&
      doctorProfile.qualifications.length > 0,
    Array.isArray(doctorProfile?.experience) &&
      doctorProfile.experience.length > 0,
  ];
  const completedFields = checks.filter(Boolean).length;
  const totalFields = checks.length;

  return {
    isComplete: completedFields === totalFields,
    completedFields,
    totalFields,
    percentage: totalFields
      ? Math.round((completedFields / totalFields) * 100)
      : 0,
  };
};

const feeSnapshot = (fees) => serializeConsultationFees(fees);

const serializeDoctorSummary = (user) => {
  const doctorProfile = user.doctorProfile || {};
  const fees = feeSnapshot(doctorProfile.consultationFees);

  return {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: USER_ROLES.DOCTOR,
    status: user.status,
    isEmailVerified: Boolean(user.isEmailVerified),
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
    phone: user.phone || null,
    professionalTitle: doctorProfile.designation || null,
    department: doctorProfile.department || null,
    primarySpecialty: doctorProfile.specialties?.primary || null,
    additionalSpecialties: Array.isArray(doctorProfile.specialties?.additional)
      ? doctorProfile.specialties.additional
      : [],
    specialties: doctorSpecialties(doctorProfile),
    profileCompletion: doctorProfileCompletion(doctorProfile),
    consultationFees: fees,
    configuredFeeCount: fees.filter((fee) => fee.configured).length,
  };
};

const paginationFor = ({ page, limit, total }) => {
  const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

  return {
    page,
    limit,
    total,
    totalPages,
    hasPreviousPage: page > 1 && totalPages > 0,
    hasNextPage: page < totalPages,
  };
};

const buildDoctorFilter = ({ q, status, specialty, department }) => {
  const filter = { role: USER_ROLES.DOCTOR };

  if (status && status !== "all") {
    filter.status = status;
  }

  const conditions = [];

  if (q) {
    const search = new RegExp(escapeRegex(q), "i");
    conditions.push({ $or: [{ fullName: search }, { email: search }] });
  }

  if (specialty) {
    conditions.push({
      $or: [
        { "doctorProfile.specialties.primary": specialty },
        { "doctorProfile.specialties.additional": specialty },
      ],
    });
  }

  if (department) {
    conditions.push({ "doctorProfile.department": department });
  }

  if (conditions.length === 1) {
    Object.assign(filter, conditions[0]);
  } else if (conditions.length > 1) {
    filter.$and = conditions;
  }

  return filter;
};

const assertDoctorId = (doctorId) => {
  if (!isValidObjectId(doctorId)) {
    throw createServiceError("Invalid doctor identifier.", 400);
  }
};

export const listAdminDoctors = async ({
  q,
  status,
  specialty,
  department,
  page,
  limit,
}) => {
  const filter = buildDoctorFilter({ q, status, specialty, department });
  const skip = (page - 1) * limit;

  const [doctors, total] = await Promise.all([
    User.find(filter)
      .select(DOCTOR_LIST_FIELDS)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    items: doctors.map(serializeDoctorSummary),
    pagination: paginationFor({ page, limit, total }),
    filters: {
      q: q || "",
      status: status || "all",
      specialty: specialty || null,
      department: department || null,
    },
  };
};

export const getAdminDoctorDetails = async (doctorId) => {
  assertDoctorId(doctorId);

  const user = await User.findOne({
    _id: toObjectId(doctorId),
    role: USER_ROLES.DOCTOR,
  })
    .select(DOCTOR_DETAIL_FIELDS)
    .lean();

  if (!user) throw createServiceError("Doctor account not found.", 404);

  const profile = serializeDoctorProfile(user);

  return {
    doctor: {
      ...profile,
      role: USER_ROLES.DOCTOR,
      status: user.status,
      isEmailVerified: Boolean(user.isEmailVerified),
      emailVerifiedAt: user.emailVerifiedAt || null,
      lastLoginAt: user.lastLoginAt || null,
      createdAt: user.createdAt || null,
      updatedAt: user.updatedAt || null,
      phone: user.phone || null,
      configuredFeeCount: profile.consultationFees.filter(
        (fee) => fee.configured
      ).length,
    },
  };
};

export const createDoctorAccount = async ({
  actorId,
  fullName,
  email,
  password,
  designation,
  department,
  specialties,
}) => {
  const normalizedEmail = email.toLowerCase().trim();

  if (!(await isClinicalDepartmentEnabled(department))) {
    throw createServiceError(
      "This clinical department is currently disabled by the clinic configuration.",
      400
    );
  }

  const existing = await User.findOne({ email: normalizedEmail })
    .select("_id")
    .lean();

  if (existing) {
    throw createServiceError(
      "An account with this email address already exists.",
      409
    );
  }

  const passwordHash = await hashPassword(password);

  let user;

  try {
    user = await User.create({
      fullName,
      email: normalizedEmail,
      password: passwordHash,
      role: USER_ROLES.DOCTOR,
      // Mirror the registration flow: administrators never create a verified,
      // active doctor directly. The doctor must verify the email address, which
      // is what activates the account for the Doctor Portal.
      status: ACCOUNT_STATUS.PENDING_VERIFICATION,
      isEmailVerified: false,
      doctorProfile: {
        designation: designation || "",
        department,
        biography: "",
        specialties: {
          primary: specialties.primary,
          additional: [...new Set(specialties.additional || [])],
        },
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "An account with this email address already exists.",
        409
      );
    }
    throw error;
  }

  let verificationEmailSent = true;
  try {
    await createEmailVerification(user);
  } catch (error) {
    verificationEmailSent = false;
    logger.error(
      { errorName: error.name, code: error.code, command: error.command },
      "Doctor account created but verification email delivery failed"
    );
  }

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.DOCTOR_ACCOUNT_CREATED,
    description: `Created doctor account ${normalizedEmail} (${department}).`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: user._id,
  });

  const plain = typeof user.toObject === "function" ? user.toObject() : user;
  const profile = serializeDoctorProfile(plain);

  return {
    doctor: {
      ...profile,
      status: plain.status || ACCOUNT_STATUS.PENDING_VERIFICATION,
      isEmailVerified: Boolean(plain.isEmailVerified),
      createdAt: plain.createdAt || null,
    },
    verificationEmailSent,
  };
};

export const updateAdminDoctorDetails = async ({
  actorId,
  doctorId,
  updates,
}) => {
  assertDoctorId(doctorId);

  const existing = await User.findOne({
    _id: toObjectId(doctorId),
    role: USER_ROLES.DOCTOR,
  })
    .select("_id email status isEmailVerified emailVerifiedAt lastLoginAt createdAt updatedAt phone doctorProfile.department")
    .lean();

  if (!existing) throw createServiceError("Doctor account not found.", 404);

  // A disabled department only blocks a new or changed assignment. Existing
  // doctors keep their department, and editing other profile sections (which
  // re-submits the current department) is still allowed.
  const requestedDepartment = updates?.professional?.department;
  if (
    requestedDepartment &&
    requestedDepartment !== existing.doctorProfile?.department &&
    !(await isClinicalDepartmentEnabled(requestedDepartment))
  ) {
    throw createServiceError(
      "This clinical department is currently disabled by the clinic configuration.",
      400
    );
  }

  const profile = await updateDoctorProfile(doctorId, updates);

  const changedSections = Object.keys(updates).join(", ");
  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.DOCTOR_PROFILE_UPDATED,
    description: `Updated doctor profile for ${existing.email} (${changedSections}).`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: toObjectId(doctorId),
  });

  return {
    doctor: {
      ...profile,
      role: USER_ROLES.DOCTOR,
      status: existing.status,
      isEmailVerified: Boolean(existing.isEmailVerified),
      emailVerifiedAt: existing.emailVerifiedAt || null,
      lastLoginAt: existing.lastLoginAt || null,
      createdAt: existing.createdAt || null,
      updatedAt: existing.updatedAt || null,
      phone: existing.phone || null,
      configuredFeeCount: profile.consultationFees.filter(
        (fee) => fee.configured
      ).length,
    },
  };
};

export const updateAdminDoctorFees = async ({
  actorId,
  doctorId,
  consultationFees,
}) => {
  assertDoctorId(doctorId);

  const existing = await User.findOne({
    _id: toObjectId(doctorId),
    role: USER_ROLES.DOCTOR,
  })
    .select("_id email doctorProfile.consultationFees")
    .lean();

  if (!existing) throw createServiceError("Doctor account not found.", 404);

  // Merge with the existing fee list so an update to one appointment type never
  // silently removes the others. Currency is fixed to the existing INR value.
  const fees = buildFeeList(
    existing.doctorProfile?.consultationFees || [],
    consultationFees
  );

  // Only the doctor's current profile is written. Historical invoices, payments
  // and refunds snapshot their own amounts and are never touched here.
  const updated = await User.findOneAndUpdate(
    { _id: toObjectId(doctorId), role: USER_ROLES.DOCTOR },
    { $set: { "doctorProfile.consultationFees": fees } },
    { new: true, runValidators: true }
  )
    .select("_id fullName email doctorProfile.consultationFees")
    .lean();

  if (!updated) throw createServiceError("Doctor account not found.", 404);

  const serializedFees = serializeConsultationFees(
    updated.doctorProfile?.consultationFees
  );
  const configuredCount = serializedFees.filter(
    (fee) => fee.configured
  ).length;

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.DOCTOR_FEES_UPDATED,
    description: `Updated consultation fees for ${updated.email} (${configuredCount} configured).`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: toObjectId(doctorId),
  });

  return {
    consultationFees: serializedFees,
    currency: CONSULTATION_CURRENCY,
    configuredFeeCount: configuredCount,
  };
};

export const getAdminDoctorAvailability = async (doctorId) => {
  assertDoctorId(doctorId);

  const doctor = await User.findOne({
    _id: toObjectId(doctorId),
    role: USER_ROLES.DOCTOR,
  })
    .select("_id fullName email status doctorProfile.specialties doctorProfile.department")
    .lean();

  if (!doctor) throw createServiceError("Doctor account not found.", 404);

  const availability = await DoctorAvailability.findOne({
    doctorId: toObjectId(doctorId),
  }).lean();

  return {
    doctor: {
      id: doctor._id.toString(),
      fullName: doctor.fullName,
      email: doctor.email,
      status: doctor.status,
      primarySpecialty: doctor.doctorProfile?.specialties?.primary || null,
      additionalSpecialties: Array.isArray(
        doctor.doctorProfile?.specialties?.additional
      )
        ? doctor.doctorProfile.specialties.additional
        : [],
      department: doctor.doctorProfile?.department || null,
    },
    // Read-only oversight: availability remains owned by the Doctor Portal.
    availability: serializeDoctorAvailability(availability),
    current: getCurrentAvailability(availability),
    options: {
      weekdays: scheduleOptions.weekdays,
      timezones: scheduleOptions.timezones,
      defaultTimezone: scheduleOptions.defaultTimezone,
      slotDuration: scheduleOptions.slotDuration,
      leaveStatuses: scheduleOptions.leaveStatuses,
      leavePolicy: scheduleOptions.leavePolicy,
    },
  };
};
