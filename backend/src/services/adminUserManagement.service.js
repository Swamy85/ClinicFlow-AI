import mongoose from "mongoose";

import logger from "../config/logger.js";
import Session from "../models/Session.js";
import StaffActivity from "../models/StaffActivity.js";
import User from "../models/User.js";
import {
  ADMIN_ACCOUNT_TYPE_VALUES,
  ADMIN_ACCOUNT_ACTIONS,
  ADMIN_DEFAULT_PERMISSIONS,
  ADMIN_LIMITS,
  ADMIN_PERMISSION_LABELS,
  ADMIN_PERMISSIONS,
  getEffectiveAdminPermissions,
} from "../constants/admin.js";
import {
  COORDINATOR_DEPARTMENT_DESIGNATIONS,
  COORDINATOR_DEPARTMENT_LABELS,
  getDepartmentForDesignation,
} from "../constants/coordinator.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../constants/roles.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
  getStaffDesignationLabel,
} from "../constants/staff.js";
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

const ACCOUNT_TYPE_CONFIG = Object.freeze({
  patients: Object.freeze({
    label: "Patient",
    pluralLabel: "Patients",
    role: USER_ROLES.PATIENT,
    permission: ADMIN_PERMISSIONS.PATIENTS_VIEW,
  }),
  doctors: Object.freeze({
    label: "Doctor",
    pluralLabel: "Doctors",
    role: USER_ROLES.DOCTOR,
    permission: ADMIN_PERMISSIONS.DOCTORS_VIEW,
  }),
  staff: Object.freeze({
    label: "Staff member",
    pluralLabel: "Staff",
    role: USER_ROLES.STAFF,
    permission: ADMIN_PERMISSIONS.STAFF_VIEW,
  }),
  admins: Object.freeze({
    label: "Administrator",
    pluralLabel: "Administrators",
    role: USER_ROLES.ADMIN,
    permission: ADMIN_PERMISSIONS.ADMINS_VIEW,
  }),
});

const ACCOUNT_LIST_FIELDS = [
  "_id",
  "fullName",
  "email",
  "role",
  "designation",
  "status",
  "isEmailVerified",
  "emailVerifiedAt",
  "lastLoginAt",
  "createdAt",
  "updatedAt",
  "phone",
  "doctorProfile.designation",
  "doctorProfile.department",
  "doctorProfile.biography",
  "doctorProfile.specialties",
  "doctorProfile.qualifications",
  "doctorProfile.experience",
  "adminPermissions",
].join(" ");

const ACCOUNT_DETAIL_FIELDS = `${ACCOUNT_LIST_FIELDS} dateOfBirth`;

const resolveAccountType = (accountType) => {
  const config = ACCOUNT_TYPE_CONFIG[accountType];

  if (!config) {
    throw createServiceError("Unsupported account directory.", 400);
  }

  return config;
};

const assertAccountId = (userId) => {
  if (!isValidObjectId(userId)) {
    throw createServiceError("Invalid account identifier.", 400);
  }
};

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

const adminPermissionSummary = (storedPermissions) => {
  const permissions = getEffectiveAdminPermissions(storedPermissions);

  return {
    adminPermissions: permissions,
    adminPermissionLabels: permissions.map(
      (permission) => ADMIN_PERMISSION_LABELS[permission] || permission
    ),
  };
};

const staffDepartment = (designation) => {
  const department = getDepartmentForDesignation(designation);

  return {
    department,
    departmentLabel: department
      ? COORDINATOR_DEPARTMENT_LABELS[department]
      : "Unassigned",
  };
};

const serializeAccount = (user, { detail = false } = {}) => {
  const base = {
    id: user._id.toString(),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    status: user.status,
    isEmailVerified: Boolean(user.isEmailVerified),
    emailVerifiedAt: user.emailVerifiedAt || null,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
    phone: user.phone || null,
  };

  if (user.role === USER_ROLES.PATIENT) {
    return {
      ...base,
      ...(detail ? { dateOfBirth: user.dateOfBirth || null } : {}),
    };
  }

  if (user.role === USER_ROLES.DOCTOR) {
    const doctorProfile = user.doctorProfile || {};

    return {
      ...base,
      professionalTitle: doctorProfile.designation || null,
      department: doctorProfile.department || null,
      primarySpecialty: doctorProfile.specialties?.primary || null,
      additionalSpecialties: Array.isArray(doctorProfile?.specialties?.additional)
        ? doctorProfile.specialties.additional
        : [],
      specialties: doctorSpecialties(doctorProfile),
      profileCompletion: doctorProfileCompletion(doctorProfile),
      ...(detail
        ? {
            biography: doctorProfile.biography || "",
            qualifications: Array.isArray(doctorProfile.qualifications)
              ? doctorProfile.qualifications
              : [],
            experience: Array.isArray(doctorProfile.experience)
              ? doctorProfile.experience
              : [],
          }
        : {}),
    };
  }

  if (user.role === USER_ROLES.STAFF) {
    return {
      ...base,
      designation: user.designation || null,
      designationLabel: user.designation
        ? getStaffDesignationLabel(user.designation)
        : "Unassigned",
      ...staffDepartment(user.designation),
    };
  }

  if (user.role === USER_ROLES.ADMIN) {
    return {
      ...base,
      ...adminPermissionSummary(user.adminPermissions),
    };
  }

  return base;
};

const buildCreatedAtFilter = ({ from, to }) => {
  if (!from && !to) return null;

  const filter = {};

  if (from) {
    filter.$gte = new Date(`${from}T00:00:00.000Z`);
  }

  if (to) {
    const end = new Date(`${to}T00:00:00.000Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    filter.$lt = end;
  }

  return filter;
};

const buildDirectoryFilter = ({
  accountType,
  role,
  q,
  status,
  designation,
  department,
  from,
  to,
}) => {
  const filter = { role };

  if (status && status !== "all") {
    filter.status = status;
  }

  if (q) {
    const search = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ fullName: search }, { email: search }];
  }

  if (accountType === "staff") {
    if (
      department &&
      designation &&
      !COORDINATOR_DEPARTMENT_DESIGNATIONS[department].includes(designation)
    ) {
      throw createServiceError(
        "The selected designation does not belong to this department.",
        400
      );
    }

    if (department) {
      filter.designation = {
        $in: COORDINATOR_DEPARTMENT_DESIGNATIONS[department],
      };
    } else if (designation) {
      filter.designation = designation;
    }
  }

  const createdAt = buildCreatedAtFilter({ from, to });
  if (createdAt) filter.createdAt = createdAt;

  return filter;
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

const serializeStatusHistoryEntry = (activity) => ({
  id: activity._id.toString(),
  action: activity.action,
  description: activity.description,
  createdAt: activity.createdAt || null,
  performedBy: activity.actorId?._id
    ? {
        id: activity.actorId._id.toString(),
        fullName: activity.actorId.fullName || "Administrator",
        email: activity.actorId.email || null,
        role: activity.actorId.role || USER_ROLES.ADMIN,
      }
    : null,
});

const loadStatusHistory = async (userId) => {
  const activities = await StaffActivity.find({
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: toObjectId(userId),
    action: {
      $in: [
        ADMIN_ACCOUNT_ACTIONS.ACCOUNT_ACTIVATED,
        ADMIN_ACCOUNT_ACTIONS.ACCOUNT_DEACTIVATED,
        ADMIN_ACCOUNT_ACTIONS.ADMIN_ACCOUNT_CREATED,
        ADMIN_ACCOUNT_ACTIONS.DOCTOR_ACCOUNT_CREATED,
        ADMIN_ACCOUNT_ACTIONS.STAFF_ACCOUNT_CREATED,
        ADMIN_ACCOUNT_ACTIONS.STAFF_STATUS_UPDATED,
      ],
    },
  })
    .sort({ createdAt: -1 })
    .limit(ADMIN_LIMITS.MAX_STATUS_HISTORY)
    .populate("actorId", "fullName email role")
    .lean();

  return activities.map(serializeStatusHistoryEntry);
};

const loadAccountOrThrow = async ({ accountType, userId, fields, lean = true }) => {
  const config = resolveAccountType(accountType);
  assertAccountId(userId);

  const query = User.findOne({
    _id: toObjectId(userId),
    role: config.role,
  }).select(fields);

  const user = lean ? await query.lean() : await query;

  if (!user) {
    throw createServiceError("Account not found.", 404);
  }

  return { config, user };
};

export const listAdminAccounts = async ({
  accountType,
  q,
  status,
  designation,
  department,
  from,
  to,
  page,
  limit,
}) => {
  const config = resolveAccountType(accountType);
  const filter = buildDirectoryFilter({
    accountType,
    role: config.role,
    q,
    status,
    designation,
    department,
    from,
    to,
  });

  const skip = (page - 1) * limit;

  const [users, total] = await Promise.all([
    User.find(filter)
      .select(ACCOUNT_LIST_FIELDS)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  return {
    accountType,
    accountLabel: config.pluralLabel,
    items: users.map((user) => serializeAccount(user)),
    pagination: paginationFor({ page, limit, total }),
    filters: {
      status: status || "all",
      designation: designation || null,
      department: department || null,
      from: from || null,
      to: to || null,
      q: q || "",
    },
  };
};

export const getAdminAccountDetails = async ({ accountType, userId }) => {
  const { config, user } = await loadAccountOrThrow({
    accountType,
    userId,
    fields: ACCOUNT_DETAIL_FIELDS,
  });

  const statusHistory = await loadStatusHistory(userId);

  return {
    accountType,
    accountLabel: config.label,
    account: serializeAccount(user, { detail: true }),
    statusHistory,
  };
};

export const getAdminUserSummary = async () => {
  const rows = await User.aggregate([
    {
      $match: {
        role: {
          $in: Object.values(ACCOUNT_TYPE_CONFIG).map((config) => config.role),
        },
      },
    },
    {
      $group: {
        _id: { role: "$role", status: "$status" },
        count: { $sum: 1 },
      },
    },
  ]).exec();

  const byRole = new Map();

  for (const row of rows) {
    const role = row._id?.role;
    const status = row._id?.status;
    if (!role || !status) continue;

    const current = byRole.get(role) || {
      total: 0,
      byStatus: {
        [ACCOUNT_STATUS.ACTIVE]: 0,
        [ACCOUNT_STATUS.INACTIVE]: 0,
        [ACCOUNT_STATUS.SUSPENDED]: 0,
        [ACCOUNT_STATUS.PENDING_VERIFICATION]: 0,
      },
    };

    const count = Number(row.count) || 0;
    current.total += count;
    current.byStatus[status] = (current.byStatus[status] || 0) + count;
    byRole.set(role, current);
  }

  const accounts = ADMIN_ACCOUNT_TYPE_VALUES.map((accountType) => {
    const config = ACCOUNT_TYPE_CONFIG[accountType];
    const counts = byRole.get(config.role) || {
      total: 0,
      byStatus: {
        [ACCOUNT_STATUS.ACTIVE]: 0,
        [ACCOUNT_STATUS.INACTIVE]: 0,
        [ACCOUNT_STATUS.SUSPENDED]: 0,
        [ACCOUNT_STATUS.PENDING_VERIFICATION]: 0,
      },
    };

    return {
      accountType,
      role: config.role,
      label: config.pluralLabel,
      total: counts.total,
      active: counts.byStatus[ACCOUNT_STATUS.ACTIVE] || 0,
      inactive: counts.byStatus[ACCOUNT_STATUS.INACTIVE] || 0,
      suspended: counts.byStatus[ACCOUNT_STATUS.SUSPENDED] || 0,
      pendingVerification:
        counts.byStatus[ACCOUNT_STATUS.PENDING_VERIFICATION] || 0,
      byStatus: counts.byStatus,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    totalAccounts: accounts.reduce((sum, account) => sum + account.total, 0),
    accounts,
  };
};

const revokeSessionsFor = async (userId) => {
  try {
    await Session.updateMany(
      { userId: toObjectId(userId), revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    return true;
  } catch (error) {
    // The authentication middleware rejects non-active accounts regardless of
    // session state, so a revocation failure must not reverse a safe status
    // transition. It is logged for operational follow-up.
    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not revoke sessions for a deactivated account"
    );
    return false;
  }
};

export const activateAdminAccount = async ({ actorId, accountType, userId }) => {
  const { config, user } = await loadAccountOrThrow({
    accountType,
    userId,
    fields: "_id fullName email role status isEmailVerified",
  });

  if (user.status === ACCOUNT_STATUS.ACTIVE) {
    throw createServiceError("This account is already active.", 409);
  }

  if (!user.isEmailVerified) {
    throw createServiceError(
      "The account email must be verified before it can be activated.",
      409
    );
  }

  if (
    user.status !== ACCOUNT_STATUS.INACTIVE &&
    user.status !== ACCOUNT_STATUS.SUSPENDED
  ) {
    throw createServiceError(
      "This account cannot be activated from its current status.",
      409
    );
  }

  const updated = await User.findOneAndUpdate(
    {
      _id: user._id,
      role: config.role,
      status: user.status,
      isEmailVerified: true,
    },
    { $set: { status: ACCOUNT_STATUS.ACTIVE } },
    { new: true, runValidators: true }
  )
    .select(ACCOUNT_DETAIL_FIELDS)
    .lean();

  if (!updated) {
    throw createServiceError(
      "The account status changed. Reload the account and try again.",
      409
    );
  }

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.ACCOUNT_ACTIVATED,
    description: `Activated ${config.label.toLowerCase()} account ${updated.email}.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: updated._id,
  });

  return { account: serializeAccount(updated, { detail: true }) };
};

export const deactivateAdminAccount = async ({
  actorId,
  accountType,
  userId,
}) => {
  if (String(actorId) === String(userId)) {
    throw createServiceError(
      "You cannot deactivate your own administrator account.",
      409
    );
  }

  const { config, user } = await loadAccountOrThrow({
    accountType,
    userId,
    fields: "_id fullName email role status isEmailVerified",
  });

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw createServiceError("Only active accounts can be deactivated.", 409);
  }

  if (config.role === USER_ROLES.ADMIN) {
    const otherActiveAdmin = await User.exists({
      _id: { $ne: user._id },
      role: USER_ROLES.ADMIN,
      status: ACCOUNT_STATUS.ACTIVE,
    });

    if (!otherActiveAdmin) {
      throw createServiceError(
        "The last active administrator cannot be deactivated.",
        409
      );
    }
  }

  const updated = await User.findOneAndUpdate(
    { _id: user._id, role: config.role, status: ACCOUNT_STATUS.ACTIVE },
    { $set: { status: ACCOUNT_STATUS.INACTIVE } },
    { new: true, runValidators: true }
  )
    .select(ACCOUNT_DETAIL_FIELDS)
    .lean();

  if (!updated) {
    throw createServiceError(
      "The account status changed. Reload the account and try again.",
      409
    );
  }

  // Concurrent deactivations can both observe another active administrator and
  // then both commit. Re-check after the conditional update and compensate if
  // the clinic would otherwise be left without an active administrator.
  if (config.role === USER_ROLES.ADMIN) {
    const remainingActiveAdmins = await User.countDocuments({
      role: USER_ROLES.ADMIN,
      status: ACCOUNT_STATUS.ACTIVE,
    });

    if (remainingActiveAdmins === 0) {
      await User.updateOne(
        { _id: user._id, status: ACCOUNT_STATUS.INACTIVE },
        { $set: { status: ACCOUNT_STATUS.ACTIVE } }
      );

      throw createServiceError(
        "The last active administrator cannot be deactivated.",
        409
      );
    }
  }

  const sessionsRevoked = await revokeSessionsFor(user._id);

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.ACCOUNT_DEACTIVATED,
    description: `Deactivated ${config.label.toLowerCase()} account ${updated.email}.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: updated._id,
  });

  return {
    account: serializeAccount(updated, { detail: true }),
    sessionsRevoked,
  };
};

export const createAdministratorAccount = async ({
  actorId,
  fullName,
  email,
  password,
}) => {
  const normalizedEmail = email.toLowerCase().trim();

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
      role: USER_ROLES.ADMIN,
      status: ACCOUNT_STATUS.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      // New administrators receive only the safe dashboard baseline. Elevated
      // reporting, finance and user-management permissions must be granted
      // deliberately outside this minimum creation workflow.
      adminPermissions: [...ADMIN_DEFAULT_PERMISSIONS],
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

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.ADMIN_ACCOUNT_CREATED,
    description: `Created administrator account ${normalizedEmail}.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: user._id,
  });

  return {
    account: serializeAccount(
      typeof user.toObject === "function" ? user.toObject() : user,
      { detail: true }
    ),
  };
};
