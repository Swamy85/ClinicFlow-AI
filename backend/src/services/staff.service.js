import mongoose from "mongoose";

import logger from "../config/logger.js";
import Notification from "../models/Notification.js";
import StaffActivity from "../models/StaffActivity.js";
import StaffTask from "../models/StaffTask.js";
import User from "../models/User.js";
import {
  getEffectiveStaffPermissions,
} from "../constants/permissions.js";
import { USER_ROLES } from "../constants/roles.js";
import {
  COORDINATOR_TASK_CATEGORY_LABELS,
  COORDINATOR_TASK_CATEGORIES,
  getCoordinatorDepartmentLabel,
} from "../constants/coordinator.js";
import {
  STAFF_ACTIVITY_LIMITS,
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_LIMITS,
  STAFF_TASK_PRIORITY,
  STAFF_TASK_REFERENCE_TYPE,
  STAFF_TASK_STATUS,
  STAFF_TASK_STATUS_TRANSITIONS,
  getStaffDesignationLabel,
} from "../constants/staff.js";
import {
  getNotificationsForRecipient,
  markAllNotificationsAsRead,
  markNotificationAsRead,
} from "./notification.service.js";

const STAFF_PROFILE_FIELDS =
  "fullName email designation status createdAt lastLoginAt profilePhoto";

const OPEN_TASK_STATUSES = [
  STAFF_TASK_STATUS.PENDING,
  STAFF_TASK_STATUS.IN_PROGRESS,
];

const createHttpError = (statusCode, message) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const toObjectId = (value) => new mongoose.Types.ObjectId(value);

export const serializeStaffProfile = (user) => ({
  id: user._id.toString(),
  fullName: user.fullName,
  email: user.email,
  designation: user.designation,
  designationLabel: getStaffDesignationLabel(user.designation),
  role: user.role,
  status: user.status,
  department: null,
  profilePhotoUrl: user.profilePhoto?.secureUrl || null,
  memberSince: user.createdAt || null,
  lastLoginAt: user.lastLoginAt || null,
});

export const getStaffPermissions = (userOrDesignation) =>
  getEffectiveStaffPermissions(userOrDesignation);

export const getStaffProfile = async (staffId) => {
  const user = await User.findOne({
    _id: staffId,
    role: USER_ROLES.STAFF,
  })
    .select(STAFF_PROFILE_FIELDS)
    .lean();

  if (!user) {
    throw createHttpError(404, "Staff profile not found.");
  }

  return serializeStaffProfile(user);
};

export const recordStaffActivity = async ({
  actorId,
  category,
  action,
  description,
  referenceType = null,
  referenceId = null,
}) => {
  try {
    await StaffActivity.create({
      actorId,
      category,
      action,
      description,
      referenceType,
      referenceId,
    });
  } catch (error) {
    // Activity history is a secondary record and must not fail the primary
    // self-service action.
    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not save staff activity"
    );
  }
};

export const updateStaffProfile = async (staffId, { fullName }) => {
  const user = await User.findOneAndUpdate(
    { _id: staffId, role: USER_ROLES.STAFF },
    { $set: { fullName } },
    { new: true, runValidators: true }
  )
    .select(STAFF_PROFILE_FIELDS)
    .lean();

  if (!user) {
    throw createHttpError(404, "Staff profile not found.");
  }

  await recordStaffActivity({
    actorId: staffId,
    category: STAFF_ACTIVITY_CATEGORY.PROFILE,
    action: "profile_updated",
    description: "Updated staff profile name.",
  });

  return serializeStaffProfile(user);
};

export const getStaffContext = async ({
  staffId,
  designation,
  staffPermissions,
}) => {
  const [profile, unreadNotificationCount] = await Promise.all([
    getStaffProfile(staffId),
    Notification.countDocuments({
      recipientId: toObjectId(staffId),
      readAt: null,
    }),
  ]);

  return {
    profile,
    permissions: Array.isArray(staffPermissions)
      ? [...staffPermissions]
      : getStaffPermissions(designation),
    unreadNotificationCount,
  };
};

export const serializeStaffTask = (task) => ({
  id: task._id.toString(),
  title: task.title,
  description: task.description || "",
  category: task.category || COORDINATOR_TASK_CATEGORIES.OTHER,
  categoryLabel:
    COORDINATOR_TASK_CATEGORY_LABELS[task.category] || "Other",
  department: task.department || null,
  departmentLabel: task.department
    ? getCoordinatorDepartmentLabel(task.department)
    : "Unassigned",
  priority: task.priority || STAFF_TASK_PRIORITY.NORMAL,
  status: task.status,
  dueAt: task.dueAt || null,
  completedAt: task.completedAt || null,
  createdAt: task.createdAt || null,
  updatedAt: task.updatedAt || null,
  allowedStatusTransitions:
    STAFF_TASK_STATUS_TRANSITIONS[task.status] || [],
});

export const listStaffTasks = async ({ staffId, status, limit }) => {
  const filter = {
    assigneeId: toObjectId(staffId),
    ...(status ? { status } : {}),
  };

  const [tasks, total] = await Promise.all([
    StaffTask.find(filter)
      .sort({ dueAt: 1, createdAt: -1 })
      .limit(limit)
      .lean(),
    StaffTask.countDocuments(filter),
  ]);

  return {
    tasks: tasks.map(serializeStaffTask),
    total,
  };
};

const rangeForDashboard = (from, to) => {
  if (from && to) return { from, to };

  const now = new Date();
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  );
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1_000);

  return { from: start, to: end };
};

export const getStaffDashboard = async ({ staffId, from, to }) => {
  const range = rangeForDashboard(from, to);
  const assigneeId = toObjectId(staffId);
  const now = new Date();

  const [
    pending,
    inProgress,
    completed,
    completedToday,
    cancelled,
    dueToday,
    upcoming,
    todayTasks,
    upcomingTasks,
    notificationSummary,
    recentActivity,
  ] = await Promise.all([
    StaffTask.countDocuments({
      assigneeId,
      status: STAFF_TASK_STATUS.PENDING,
    }),
    StaffTask.countDocuments({
      assigneeId,
      status: STAFF_TASK_STATUS.IN_PROGRESS,
    }),
    StaffTask.countDocuments({
      assigneeId,
      status: STAFF_TASK_STATUS.COMPLETED,
    }),
    StaffTask.countDocuments({
      assigneeId,
      status: STAFF_TASK_STATUS.COMPLETED,
      completedAt: { $gte: range.from, $lt: range.to },
    }),
    StaffTask.countDocuments({
      assigneeId,
      status: STAFF_TASK_STATUS.CANCELLED,
    }),
    StaffTask.countDocuments({
      assigneeId,
      status: { $in: OPEN_TASK_STATUSES },
      dueAt: { $gte: range.from, $lt: range.to },
    }),
    StaffTask.countDocuments({
      assigneeId,
      status: { $in: OPEN_TASK_STATUSES },
      dueAt: { $gte: range.to },
    }),
    StaffTask.find({
      assigneeId,
      dueAt: { $gte: range.from, $lt: range.to },
    })
      .sort({ dueAt: 1, createdAt: -1 })
      .limit(STAFF_TASK_LIMITS.MAX_DASHBOARD_ITEMS)
      .lean(),
    StaffTask.find({
      assigneeId,
      status: { $in: OPEN_TASK_STATUSES },
      dueAt: { $gte: range.to },
    })
      .sort({ dueAt: 1, createdAt: -1 })
      .limit(STAFF_TASK_LIMITS.MAX_DASHBOARD_ITEMS)
      .lean(),
    getNotificationsForRecipient({
      recipientId: staffId,
      limit: STAFF_TASK_LIMITS.MAX_DASHBOARD_ITEMS,
    }),
    StaffActivity.find({ actorId: assigneeId })
      .sort({ createdAt: -1 })
      .limit(STAFF_TASK_LIMITS.MAX_DASHBOARD_ITEMS)
      .lean(),
  ]);

  return {
    range,
    generatedAt: now,
    stats: {
      pending,
      inProgress,
      completed,
      completedToday,
      cancelled,
      dueToday,
      upcoming,
    },
    todayTasks: todayTasks.map(serializeStaffTask),
    upcomingTasks: upcomingTasks.map(serializeStaffTask),
    unreadNotificationCount: notificationSummary.unreadCount,
    recentNotifications: notificationSummary.notifications,
    recentActivity: recentActivity.map(serializeStaffActivity),
  };
};

const assertTaskTransition = (currentStatus, nextStatus) => {
  if (currentStatus === nextStatus) return;
  const allowed = STAFF_TASK_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw createHttpError(
      409,
      "This task status change is not allowed."
    );
  }
};

export const updateStaffTaskStatus = async ({
  staffId,
  taskId,
  status,
}) => {
  const assigneeId = toObjectId(staffId);
  const task = await StaffTask.findOne({
    _id: toObjectId(taskId),
    assigneeId,
  });

  if (!task) {
    throw createHttpError(404, "Task not found.");
  }

  assertTaskTransition(task.status, status);

  if (task.status !== status) {
    const previousStatus = task.status;
    task.status = status;
    task.completedAt =
      status === STAFF_TASK_STATUS.COMPLETED ? new Date() : null;
    await task.save();

    await recordStaffActivity({
      actorId: staffId,
      category: STAFF_ACTIVITY_CATEGORY.TASK,
      action: "task_status_updated",
      description: `Updated task status from ${previousStatus.replaceAll("_", " ")} to ${status.replaceAll("_", " ")}.`,
      referenceType: STAFF_TASK_REFERENCE_TYPE.TASK,
      referenceId: task._id,
    });
  }

  return serializeStaffTask(task);
};

export const serializeStaffActivity = (activity) => ({
  id: activity._id.toString(),
  category: activity.category,
  action: activity.action,
  description: activity.description,
  createdAt: activity.createdAt,
  reference:
    activity.referenceType && activity.referenceId
      ? {
          type: activity.referenceType,
          id: activity.referenceId.toString(),
        }
      : null,
});

export const listStaffActivity = async ({ staffId, limit }) => {
  const activities = await StaffActivity.find({
    actorId: toObjectId(staffId),
  })
    .sort({ createdAt: -1 })
    .limit(limit ?? STAFF_ACTIVITY_LIMITS.DEFAULT_LIST_LIMIT)
    .lean();

  return {
    activities: activities.map(serializeStaffActivity),
  };
};

export const getStaffNotifications = async ({ staffId, limit }) =>
  getNotificationsForRecipient({ recipientId: staffId, limit });

export const markStaffNotificationAsRead = async ({
  staffId,
  notificationId,
}) =>
  markNotificationAsRead({
    recipientId: staffId,
    notificationId,
  });

export const markAllStaffNotificationsAsRead = async (staffId) =>
  markAllNotificationsAsRead(staffId);

export const getStaffSchedule = async ({ staffId, from, to }) => {
  const tasks = await StaffTask.find({
    assigneeId: toObjectId(staffId),
    status: { $ne: STAFF_TASK_STATUS.CANCELLED },
    dueAt: { $gte: from, $lt: to },
  })
    .sort({ dueAt: 1, createdAt: -1 })
    .lean();

  return {
    range: { from, to },
    tasks: tasks.map(serializeStaffTask),
    workingHours: null,
    shifts: [],
    leave: [],
    capabilities: {
      workingHours: false,
      shifts: false,
      leave: false,
    },
  };
};
