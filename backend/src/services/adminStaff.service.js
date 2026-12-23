import mongoose from "mongoose";

import logger from "../config/logger.js";
import Session from "../models/Session.js";
import StaffActivity from "../models/StaffActivity.js";
import StaffTask from "../models/StaffTask.js";
import User from "../models/User.js";
import {
  ADMIN_ACCOUNT_ACTIONS,
  ADMIN_LIMITS,
} from "../constants/admin.js";
import {
  COORDINATOR_DEPARTMENT_DESIGNATIONS,
  COORDINATOR_DEPARTMENT_LABELS,
  COORDINATOR_DEPARTMENTS,
  getDepartmentForDesignation,
} from "../constants/coordinator.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../constants/roles.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_LIMITS,
  STAFF_TASK_PRIORITY,
  STAFF_TASK_REFERENCE_TYPE,
  STAFF_TASK_STATUS,
  getStaffDesignationLabel,
} from "../constants/staff.js";
import {
  STAFF_PERMISSIONS,
  STAFF_PERMISSION_LABELS,
  STAFF_PERMISSION_VALUES,
  STAFF_PRIVILEGED_PERMISSIONS,
  getEffectiveStaffPermissions,
  getStaffBaselinePermissions,
  getStaffPermissionCatalogue,
  getStaffPermissionOverrides,
} from "../constants/permissions.js";
import { isOperationalDepartmentEnabled } from "./clinicRuntime.service.js";
import {
  createCoordinatorTask,
  reassignCoordinatorTask,
  serializeCoordinatorTask,
} from "./coordinator.service.js";
import { createEmailVerification } from "./emailVerification.service.js";
import { hashPassword } from "./password.service.js";
import { recordStaffActivity } from "./staff.service.js";

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

const OPEN_TASK_STATUSES = Object.freeze([
  STAFF_TASK_STATUS.PENDING,
  STAFF_TASK_STATUS.IN_PROGRESS,
]);

// A staff member can only receive work for the department workspace their
// effective permissions actually unlock.
const DEPARTMENT_ACCESS_PERMISSION = Object.freeze({
  [COORDINATOR_DEPARTMENTS.RECEPTION]: STAFF_PERMISSIONS.RECEPTION_ACCESS,
  [COORDINATOR_DEPARTMENTS.NURSING]: STAFF_PERMISSIONS.NURSING_VIEW,
  [COORDINATOR_DEPARTMENTS.LABORATORY]: STAFF_PERMISSIONS.LAB_ORDER_VIEW,
  [COORDINATOR_DEPARTMENTS.BILLING]: STAFF_PERMISSIONS.BILLING_VIEW,
  [COORDINATOR_DEPARTMENTS.PHARMACY]: STAFF_PERMISSIONS.PHARMACY_VIEW,
});

// Access-control configuration that must not silently disappear from the
// clinic. The last active holder cannot lose it through permission management.
const LAST_HOLDER_GUARDED_PERMISSIONS = Object.freeze([
  STAFF_PERMISSIONS.COORDINATOR_ACCESS,
  STAFF_PERMISSIONS.STAFF_MANAGE,
]);

// Staff status is deliberately narrower than the shared status catalogue:
// activation can never bypass email verification, and a verified account can
// only move between the operational states below.
export const STAFF_STATUS_TRANSITIONS = Object.freeze({
  // Verification is the only transition out of this state. This keeps an
  // unverified account from being activated through administration and keeps
  // verification behavior consistent with the shared authentication flow.
  [ACCOUNT_STATUS.PENDING_VERIFICATION]: Object.freeze([]),
  [ACCOUNT_STATUS.ACTIVE]: Object.freeze([
    ACCOUNT_STATUS.INACTIVE,
    ACCOUNT_STATUS.SUSPENDED,
  ]),
  [ACCOUNT_STATUS.INACTIVE]: Object.freeze([
    ACCOUNT_STATUS.ACTIVE,
    ACCOUNT_STATUS.SUSPENDED,
  ]),
  [ACCOUNT_STATUS.SUSPENDED]: Object.freeze([
    ACCOUNT_STATUS.ACTIVE,
    ACCOUNT_STATUS.INACTIVE,
  ]),
});

const STAFF_STATUS_LABELS = Object.freeze({
  [ACCOUNT_STATUS.ACTIVE]: "active",
  [ACCOUNT_STATUS.INACTIVE]: "inactive",
  [ACCOUNT_STATUS.SUSPENDED]: "suspended",
  [ACCOUNT_STATUS.PENDING_VERIFICATION]: "pending verification",
});

const STAFF_DETAIL_FIELDS =
  "_id fullName email role designation status isEmailVerified emailVerifiedAt lastLoginAt createdAt updatedAt phone staffPermissions";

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

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const staffDepartment = (designation) => {
  const department = getDepartmentForDesignation(designation);

  return {
    department,
    departmentLabel: department
      ? COORDINATOR_DEPARTMENT_LABELS[department]
      : "Unassigned",
  };
};

const permissionLabelsFor = (permissions) =>
  permissions.map(
    (permission) => STAFF_PERMISSION_LABELS[permission] || permission
  );

const serializePermissionState = (user) => {
  const baseline = getStaffBaselinePermissions(user.designation);
  const { granted, revoked } = getStaffPermissionOverrides(user);
  const effective = getEffectiveStaffPermissions(user);

  return {
    baseline,
    baselineLabels: permissionLabelsFor(baseline),
    granted,
    grantedLabels: permissionLabelsFor(granted),
    revoked,
    revokedLabels: permissionLabelsFor(revoked),
    effective,
    effectiveLabels: permissionLabelsFor(effective),
    isDefault: granted.length === 0 && revoked.length === 0,
  };
};

const serializeStaffAccount = (user, { detail = false } = {}) => {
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
    designation: user.designation || null,
    designationLabel: user.designation
      ? getStaffDesignationLabel(user.designation)
      : "Unassigned",
    ...staffDepartment(user.designation),
  };

  if (!detail) return base;

  return {
    ...base,
    permissions: serializePermissionState(user),
  };
};

const assertStaffId = (staffId) => {
  if (!isValidObjectId(staffId)) {
    throw createServiceError("Invalid staff identifier.", 400);
  }
};

export const assertDepartmentForDesignation = ({ designation, department }) => {
  const expected = getDepartmentForDesignation(designation);

  if (!expected) {
    if (designation !== STAFF_DESIGNATIONS.CLINIC_COORDINATOR) {
      throw createServiceError(
        "The selected designation is not part of an operational department.",
        400
      );
    }

    if (department) {
      throw createServiceError(
        "Clinic coordinators are not assigned to a single operational department.",
        400
      );
    }

    return null;
  }

  if (department && department !== expected) {
    throw createServiceError(
      "The selected designation does not belong to this department.",
      400
    );
  }

  return expected;
};

const loadStaffOrThrow = async (staffId, { lean = true } = {}) => {
  assertStaffId(staffId);

  const query = User.findOne({
    _id: toObjectId(staffId),
    role: USER_ROLES.STAFF,
  }).select(STAFF_DETAIL_FIELDS);

  const user = lean ? await query.lean() : await query;

  if (!user) throw createServiceError("Staff account not found.", 404);

  return user;
};

export const createStaffAccount = async ({
  actorId,
  fullName,
  email,
  password,
  designation,
  department,
}) => {
  const resolvedDepartment = assertDepartmentForDesignation({
    designation,
    department,
  });

  if (!(await isOperationalDepartmentEnabled(resolvedDepartment))) {
    throw createServiceError(
      "This operational department is currently disabled by the clinic configuration.",
      400
    );
  }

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
      role: USER_ROLES.STAFF,
      designation,
      // Mirror the doctor provisioning flow: new staff must verify their email
      // address before the account can be activated for the Staff Portal.
      status: ACCOUNT_STATUS.PENDING_VERIFICATION,
      isEmailVerified: false,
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
      "Staff account created but verification email delivery failed"
    );
  }

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.STAFF_ACCOUNT_CREATED,
    description: `Created ${getStaffDesignationLabel(designation).toLowerCase()} account ${normalizedEmail}${
      resolvedDepartment
        ? ` (${COORDINATOR_DEPARTMENT_LABELS[resolvedDepartment]})`
        : " (clinic coordination)"
    }.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: user._id,
  });

  const plain = typeof user.toObject === "function" ? user.toObject() : user;

  return {
    staff: serializeStaffAccount(plain, { detail: true }),
    verificationEmailSent,
  };
};

export const updateStaffDesignation = async ({
  actorId,
  staffId,
  designation,
  department,
  reason,
}) => {
  const user = await loadStaffOrThrow(staffId, { lean: false });

  const resolvedDepartment = assertDepartmentForDesignation({
    designation,
    department,
  });

  const previousDesignation = user.designation;
  const previousDepartment = getDepartmentForDesignation(previousDesignation);

  if (
    previousDesignation === designation &&
    previousDepartment === resolvedDepartment
  ) {
    return { staff: serializeStaffAccount(user.toObject(), { detail: true }) };
  }

  if (!(await isOperationalDepartmentEnabled(resolvedDepartment))) {
    throw createServiceError(
      "This operational department is currently disabled by the clinic configuration.",
      400
    );
  }

  user.designation = designation;
  await user.save();

  const previousLabel = previousDesignation
    ? getStaffDesignationLabel(previousDesignation)
    : "Unassigned";
  const nextLabel = getStaffDesignationLabel(designation);
  const reasonText = reason ? ` Reason: ${reason}` : "";

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.STAFF_DESIGNATION_UPDATED,
    description: `Changed designation from ${previousLabel} to ${nextLabel} for ${user.email}.${reasonText}`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: user._id,
  });

  return { staff: serializeStaffAccount(user.toObject(), { detail: true }) };
};

export const getStaffPermissionState = async (staffId) => {
  const user = await loadStaffOrThrow(staffId);

  return {
    staff: serializeStaffAccount(user, { detail: true }),
    catalogue: getStaffPermissionCatalogue(),
    criticalPermissions: [...STAFF_PRIVILEGED_PERMISSIONS],
  };
};

const countActiveStaffWithPermission = async (permission, excludeId) => {
  const candidates = await User.find({
    _id: { $ne: toObjectId(excludeId) },
    role: USER_ROLES.STAFF,
    status: ACCOUNT_STATUS.ACTIVE,
  })
    .select("_id designation staffPermissions")
    .lean();

  return candidates.filter((candidate) =>
    getEffectiveStaffPermissions(candidate).includes(permission)
  ).length;
};

const assertNotRemovingLastHolders = async (user, nextEffective) => {
  const currentEffective = getEffectiveStaffPermissions(user);

  for (const permission of LAST_HOLDER_GUARDED_PERMISSIONS) {
    if (
      currentEffective.includes(permission) &&
      !nextEffective.includes(permission)
    ) {
      const remaining = await countActiveStaffWithPermission(
        permission,
        user._id
      );

      if (remaining === 0) {
        throw createServiceError(
          `The last active staff member with ${STAFF_PERMISSION_LABELS[permission] || permission} cannot lose this access.`,
          409
        );
      }
    }
  }
};

export const updateStaffPermissions = async ({
  actorId,
  staffId,
  granted,
  revoked,
  reason,
}) => {
  const user = await loadStaffOrThrow(staffId, { lean: false });

  const nextGranted = [...new Set(granted || [])];
  const nextRevoked = [...new Set(revoked || [])];

  const unknown = [...nextGranted, ...nextRevoked].filter(
    (permission) => !STAFF_PERMISSION_VALUES.includes(permission)
  );

  if (unknown.length > 0) {
    throw createServiceError("Unknown staff permission supplied.", 400);
  }

  if (nextGranted.some((permission) => nextRevoked.includes(permission))) {
    throw createServiceError(
      "A permission cannot be granted and revoked at the same time.",
      400
    );
  }

  const baseline = getStaffBaselinePermissions(user.designation);

  const invalidRevocations = nextRevoked.filter(
    (permission) => !baseline.includes(permission)
  );

  if (invalidRevocations.length > 0) {
    throw createServiceError(
      "Only permissions in the current designation baseline can be revoked.",
      400
    );
  }

  const previousState = serializePermissionState(user);
  const nextState = serializePermissionState({
    designation: user.designation,
    staffPermissions: {
      granted: nextGranted,
      revoked: nextRevoked,
    },
  });

  await assertNotRemovingLastHolders(user, nextState.effective);

  user.staffPermissions =
    nextGranted.length === 0 && nextRevoked.length === 0
      ? undefined
      : { granted: nextGranted, revoked: nextRevoked };

  await user.save();

  const added = nextState.effective.filter(
    (permission) => !previousState.effective.includes(permission)
  );
  const removed = previousState.effective.filter(
    (permission) => !nextState.effective.includes(permission)
  );

  const changes = [
    added.length > 0
      ? `granted ${permissionLabelsFor(added).join(", ")}`
      : null,
    removed.length > 0
      ? `revoked ${permissionLabelsFor(removed).join(", ")}`
      : null,
  ]
    .filter(Boolean)
    .join("; ");

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.STAFF_PERMISSIONS_UPDATED,
    description: changes
      ? `Updated permissions for ${user.email}: ${changes}.${reason ? ` Reason: ${reason}` : ""}`
      : `Reviewed permissions for ${user.email} with no effective change.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: user._id,
  });

  return {
    staff: serializeStaffAccount(user.toObject(), { detail: true }),
    changes: {
      added,
      removed,
      addedLabels: permissionLabelsFor(added),
      removedLabels: permissionLabelsFor(removed),
    },
  };
};

const revokeStaffSessionsFor = async (staffId) => {
  try {
    await Session.updateMany(
      { userId: toObjectId(staffId), revokedAt: null },
      { $set: { revokedAt: new Date() } }
    );
    return true;
  } catch (error) {
    // The authentication middleware already rejects non-active accounts, so a
    // revocation failure must not roll back a safe status transition.
    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not revoke sessions for an unavailable staff account"
    );
    return false;
  }
};

export const updateStaffStatus = async ({
  actorId,
  staffId,
  status,
  reason,
}) => {
  const allowedTargets = new Set([
    ACCOUNT_STATUS.ACTIVE,
    ACCOUNT_STATUS.INACTIVE,
    ACCOUNT_STATUS.SUSPENDED,
  ]);

  if (!allowedTargets.has(status)) {
    throw createServiceError("Unsupported staff account status.", 400);
  }

  // An administrator must not be able to change their own staff identity
  // through this management endpoint even if the account model changes later.
  if (String(actorId) === String(staffId)) {
    throw createServiceError(
      "You cannot change your own account status here.",
      409
    );
  }

  const user = await loadStaffOrThrow(staffId);

  if (user.status === status) {
    throw createServiceError(
      `This staff account is already ${STAFF_STATUS_LABELS[status] || status}.`,
      409
    );
  }

  const allowed = STAFF_STATUS_TRANSITIONS[user.status] || [];

  if (!allowed.includes(status)) {
    throw createServiceError(
      "This staff account status change is not allowed.",
      409
    );
  }

  if (status === ACCOUNT_STATUS.ACTIVE && !user.isEmailVerified) {
    throw createServiceError(
      "The staff email must be verified before the account can be activated.",
      409
    );
  }

  // Conditional update prevents two administrators from racing the same
  // transition and silently overwriting a newer status.
  const updated = await User.findOneAndUpdate(
    {
      _id: toObjectId(staffId),
      role: USER_ROLES.STAFF,
      status: user.status,
    },
    { $set: { status } },
    { new: true, runValidators: true }
  )
    .select(STAFF_DETAIL_FIELDS)
    .lean();

  if (!updated) {
    throw createServiceError(
      "The staff account status changed. Reload the account and try again.",
      409
    );
  }

  const sessionsRevoked =
    status === ACCOUNT_STATUS.ACTIVE
      ? false
      : await revokeStaffSessionsFor(updated._id);

  const reasonText = reason ? ` Reason: ${reason}` : "";

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    action: ADMIN_ACCOUNT_ACTIONS.STAFF_STATUS_UPDATED,
    description: `Changed staff account status from ${
      STAFF_STATUS_LABELS[user.status] || user.status
    } to ${STAFF_STATUS_LABELS[status] || status} for ${
      updated.email
    }.${reasonText}`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: updated._id,
  });

  return {
    staff: serializeStaffAccount(updated, { detail: true }),
    sessionsRevoked,
  };
};

export const listStaffAccountActivity = async ({ staffId, limit }) => {
  assertStaffId(staffId);

  const activities = await StaffActivity.find({
    category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
    referenceType: STAFF_TASK_REFERENCE_TYPE.USER,
    referenceId: toObjectId(staffId),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(limit ?? ADMIN_LIMITS.MAX_STATUS_HISTORY)
    .populate("actorId", "fullName email role")
    .lean();

  return {
    activities: activities.map((activity) => ({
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
    })),
  };
};

const assertAssignableStaff = async (assigneeId) => {
  if (!isValidObjectId(assigneeId)) {
    throw createServiceError("Invalid assignee identifier.", 400);
  }

  const user = await User.findOne({
    _id: toObjectId(assigneeId),
    role: USER_ROLES.STAFF,
  })
    .select(STAFF_DETAIL_FIELDS)
    .lean();

  if (!user) throw createServiceError("Assignee not found.", 404);

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw createServiceError(
      "Only active staff can receive tasks.",
      400
    );
  }

  const department = getDepartmentForDesignation(user.designation);

  if (!department) {
    throw createServiceError(
      "Tasks can only be assigned to staff in an operational department.",
      400
    );
  }

  const effective = getEffectiveStaffPermissions(user);
  const required = DEPARTMENT_ACCESS_PERMISSION[department];

  if (required && !effective.includes(required)) {
    throw createServiceError(
      "The selected staff member does not have the workspace permission required for this department.",
      400
    );
  }

  return { user, department, effective };
};

const workloadByAssignee = async (assigneeIds) => {
  if (assigneeIds.length === 0) return new Map();

  const now = new Date();

  const rows = await StaffTask.aggregate([
    {
      $match: {
        assigneeId: { $in: assigneeIds },
        status: { $in: OPEN_TASK_STATUSES },
      },
    },
    {
      $group: {
        _id: "$assigneeId",
        openTasks: { $sum: 1 },
        overdueTasks: {
          $sum: {
            $cond: [{ $lt: ["$dueAt", now] }, 1, 0],
          },
        },
      },
    },
  ]).exec();

  return new Map(rows.map((row) => [row._id.toString(), row]));
};

export const listAssignableStaff = async ({ department, q, limit }) => {
  const designations = department
    ? COORDINATOR_DEPARTMENT_DESIGNATIONS[department] || []
    : Object.values(COORDINATOR_DEPARTMENT_DESIGNATIONS).flat();

  const filter = {
    role: USER_ROLES.STAFF,
    status: ACCOUNT_STATUS.ACTIVE,
    designation: { $in: designations },
  };

  if (q) {
    const search = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ fullName: search }, { email: search }];
  }

  const users = await User.find(filter)
    .select(STAFF_DETAIL_FIELDS)
    .sort({ fullName: 1, _id: 1 })
    .limit(limit)
    .lean();

  const eligible = users.filter((user) => {
    const resolved = getDepartmentForDesignation(user.designation);
    const required = DEPARTMENT_ACCESS_PERMISSION[resolved];
    return (
      resolved && (!required || getEffectiveStaffPermissions(user).includes(required))
    );
  });

  const workload = await workloadByAssignee(eligible.map((user) => user._id));

  return {
    staff: eligible.map((user) => {
      const counts = workload.get(user._id.toString()) || {};

      return {
        ...serializeStaffAccount(user),
        openTasks: counts.openTasks || 0,
        overdueTasks: counts.overdueTasks || 0,
      };
    }),
  };
};

export const getStaffTaskOverview = async () => {
  const [taskRows, staffRows] = await Promise.all([
    StaffTask.aggregate([
      {
        $group: {
          _id: { department: "$department", status: "$status" },
          count: { $sum: 1 },
        },
      },
    ]).exec(),
    User.aggregate([
      {
        $match: {
          role: USER_ROLES.STAFF,
          status: ACCOUNT_STATUS.ACTIVE,
        },
      },
      { $group: { _id: "$designation", count: { $sum: 1 } } },
    ]).exec(),
  ]);

  const staffCounts = new Map(staffRows.map((row) => [row._id, row.count]));
  const byDepartment = new Map();

  for (const row of taskRows) {
    const department = row._id?.department || null;
    const status = row._id?.status;
    const count = Number(row.count) || 0;
    const current = byDepartment.get(department) || {
      total: 0,
      pending: 0,
      inProgress: 0,
      completed: 0,
      cancelled: 0,
    };

    current.total += count;
    if (status === STAFF_TASK_STATUS.PENDING) current.pending += count;
    if (status === STAFF_TASK_STATUS.IN_PROGRESS) current.inProgress += count;
    if (status === STAFF_TASK_STATUS.COMPLETED) current.completed += count;
    if (status === STAFF_TASK_STATUS.CANCELLED) current.cancelled += count;
    byDepartment.set(department, current);
  }

  const departments = Object.values(COORDINATOR_DEPARTMENTS).map(
    (department) => {
      const stats = byDepartment.get(department) || {
        total: 0,
        pending: 0,
        inProgress: 0,
        completed: 0,
        cancelled: 0,
      };
      const designations = COORDINATOR_DEPARTMENT_DESIGNATIONS[department];

      return {
        department,
        departmentLabel: COORDINATOR_DEPARTMENT_LABELS[department],
        staffCount: designations.reduce(
          (sum, designation) => sum + (staffCounts.get(designation) || 0),
          0
        ),
        ...stats,
        openTasks: stats.pending + stats.inProgress,
      };
    }
  );

  return {
    generatedAt: new Date().toISOString(),
    departments,
    totals: departments.reduce(
      (totals, department) => ({
        staffCount: totals.staffCount + department.staffCount,
        openTasks: totals.openTasks + department.openTasks,
        totalTasks: totals.totalTasks + department.total,
        completed: totals.completed + department.completed,
      }),
      { staffCount: 0, openTasks: 0, totalTasks: 0, completed: 0 }
    ),
  };
};

export const listStaffTasksForAdmin = async ({ staffId, status, limit }) => {
  const user = await loadStaffOrThrow(staffId);

  const filter = {
    assigneeId: toObjectId(staffId),
    ...(status ? { status } : {}),
  };

  const [tasks, total, statusRows] = await Promise.all([
    StaffTask.find(filter)
      .populate([
        { path: "assigneeId", select: "fullName designation status" },
        { path: "assignedById", select: "fullName designation" },
      ])
      .sort({ dueAt: 1, createdAt: -1, _id: -1 })
      .limit(limit ?? STAFF_TASK_LIMITS.MAX_LIST_LIMIT)
      .lean(),
    StaffTask.countDocuments(filter),
    StaffTask.aggregate([
      { $match: { assigneeId: toObjectId(staffId) } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]).exec(),
  ]);

  const summary = {
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    cancelled: 0,
  };

  for (const row of statusRows) {
    const count = Number(row.count) || 0;
    summary.total += count;
    if (row._id === STAFF_TASK_STATUS.PENDING) summary.pending = count;
    if (row._id === STAFF_TASK_STATUS.IN_PROGRESS) summary.inProgress = count;
    if (row._id === STAFF_TASK_STATUS.COMPLETED) summary.completed = count;
    if (row._id === STAFF_TASK_STATUS.CANCELLED) summary.cancelled = count;
  }

  return {
    staff: serializeStaffAccount(user),
    tasks: tasks.map(serializeCoordinatorTask),
    summary,
    total,
  };
};

export const assignStaffTask = async ({
  actorId,
  staffId,
  title,
  description,
  category,
  priority,
  dueAt,
}) => {
  const { user, department } = await assertAssignableStaff(staffId);

  const result = await createCoordinatorTask({
    coordinatorId: actorId,
    assigneeId: staffId,
    title,
    description,
    category,
    // Always derive the task department from the assignee; never trust a
    // client-supplied department or ownership value.
    department,
    priority: priority || STAFF_TASK_PRIORITY.NORMAL,
    dueAt,
  });

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.TASK,
    action: ADMIN_ACCOUNT_ACTIONS.STAFF_TASK_ASSIGNED,
    description: `Administrator assigned task "${title}" to ${user.fullName}.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.TASK,
    referenceId: result.task.id,
  });

  return result;
};

export const reassignStaffTask = async ({
  actorId,
  taskId,
  assigneeId,
  reason,
}) => {
  if (!isValidObjectId(taskId)) {
    throw createServiceError("Invalid task identifier.", 400);
  }

  const existing = await StaffTask.findById(toObjectId(taskId))
    .select("_id department")
    .lean();

  if (!existing) {
    throw createServiceError("Task not found.", 404);
  }

  const { user, department } = await assertAssignableStaff(assigneeId);

  // Operational tasks stay within the department that owns them. Reassigning
  // across departments would silently move work ownership, so it is rejected.
  if (existing.department && existing.department !== department) {
    throw createServiceError(
      "Tasks can only be reassigned within the same operational department.",
      400
    );
  }

  const result = await reassignCoordinatorTask({
    coordinatorId: actorId,
    taskId,
    assigneeId,
    department,
    reason,
  });

  await recordStaffActivity({
    actorId: toObjectId(actorId),
    category: STAFF_ACTIVITY_CATEGORY.TASK,
    action: ADMIN_ACCOUNT_ACTIONS.STAFF_TASK_REASSIGNED,
    description: `Administrator reassigned task "${result.task.title}" to ${user.fullName}.${reason ? ` Reason: ${reason}` : ""}`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.TASK,
    referenceId: result.task.id,
  });

  return result;
};
