import mongoose from "mongoose";

import Appointment from "../models/Appointment.js";
import QueueEntry from "../models/QueueEntry.js";
import StaffActivity from "../models/StaffActivity.js";
import StaffTask from "../models/StaffTask.js";
import User from "../models/User.js";
import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import {
  COORDINATOR_DEPARTMENTS,
  COORDINATOR_DEPARTMENT_DESIGNATIONS,
  COORDINATOR_DEPARTMENT_LABELS,
  COORDINATOR_LIMITS,
  COORDINATOR_REPORT_TYPES,
  COORDINATOR_TASK_CATEGORY_LABELS,
  COORDINATOR_TASK_CATEGORIES,
  getCoordinatorDepartmentLabel,
  getDepartmentForDesignation,
} from "../constants/coordinator.js";
import { NOTIFICATION_TYPES } from "../constants/notification.js";
import { ACTIVE_QUEUE_STATUSES } from "../constants/receptionist.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../constants/roles.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_PRIORITY,
  STAFF_TASK_REFERENCE_TYPE,
  STAFF_TASK_STATUS,
  STAFF_TASK_STATUS_TRANSITIONS,
  getStaffDesignationLabel,
} from "../constants/staff.js";
import {
  createStaffTaskNotification,
} from "./notification.service.js";
import { recordStaffActivity } from "./staff.service.js";
import {
  DEFAULT_DOCTOR_TIMEZONE,
  addCalendarDays,
  getLocalDayRange,
  localMidnightToUtc,
} from "../utils/scheduleTime.js";

const TIMEZONE = DEFAULT_DOCTOR_TIMEZONE;

const OPEN_TASK_STATUSES = Object.freeze([
  STAFF_TASK_STATUS.PENDING,
  STAFF_TASK_STATUS.IN_PROGRESS,
]);

const TASK_POPULATE = [
  { path: "assigneeId", select: "fullName designation status" },
  { path: "assignedById", select: "fullName designation" },
  { path: "reassignedById", select: "fullName designation" },
];

const APPOINTMENT_SELECT =
  "_id patientId doctorId scheduledAt durationMinutes type status checkedInAt completedAt cancelledAt noShowAt";

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const toObjectId = (value) => new mongoose.Types.ObjectId(value);

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildDateRange = ({ from, to, defaultDays = 1 } = {}) => {
  const today = getLocalDayRange(TIMEZONE);
  const toDate = to || today.date;
  const fromDate = from || addCalendarDays(toDate, -(defaultDays - 1));

  return {
    fromDate,
    toDate,
    from: localMidnightToUtc(fromDate, TIMEZONE),
    to: localMidnightToUtc(addCalendarDays(toDate, 1), TIMEZONE),
  };
};

const staffPerson = (value) => {
  if (!value) return null;
  const id = value._id || value;

  if (!value.fullName && !value.designation) {
    return { id: id.toString() };
  }

  const department = getDepartmentForDesignation(value.designation);

  return {
    id: id.toString(),
    fullName: value.fullName || null,
    designation: value.designation || null,
    designationLabel: value.designation
      ? getStaffDesignationLabel(value.designation)
      : null,
    department,
    departmentLabel: department
      ? getCoordinatorDepartmentLabel(department)
      : null,
  };
};

const patientSummary = (value) =>
  value
    ? {
        id: (value._id || value).toString(),
        name: value.fullName || null,
      }
    : null;

const doctorSummary = (value) =>
  value
    ? {
        id: (value._id || value).toString(),
        name: value.fullName || null,
        designation: value.designation || null,
      }
    : null;

export const serializeCoordinatorTask = (task) => ({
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
  assignee: staffPerson(task.assigneeId),
  assignedBy: staffPerson(task.assignedById),
  reassignment: {
    count: task.reassignmentCount || 0,
    reassignedAt: task.reassignedAt || null,
    reassignedBy: staffPerson(task.reassignedById),
  },
  allowedStatusTransitions:
    STAFF_TASK_STATUS_TRANSITIONS[task.status] || [],
});

const serializeTaskHistory = (activity) => ({
  id: activity._id.toString(),
  action: activity.action,
  description: activity.description,
  createdAt: activity.createdAt,
  actor: staffPerson(activity.actorId),
});

const serializeAppointmentFlowRow = (appointment, queueEntry = null) => ({
  id: appointment._id.toString(),
  scheduledAt: appointment.scheduledAt,
  durationMinutes: appointment.durationMinutes,
  type: appointment.type,
  status: appointment.status,
  checkedInAt: appointment.checkedInAt || null,
  completedAt: appointment.completedAt || null,
  cancelledAt: appointment.cancelledAt || null,
  noShowAt: appointment.noShowAt || null,
  patient: patientSummary(appointment.patientId),
  doctor: doctorSummary(appointment.doctorId),
  queue: queueEntry
    ? {
        id: queueEntry._id.toString(),
        status: queueEntry.status,
        checkedInAt: queueEntry.checkedInAt || null,
        calledAt: queueEntry.calledAt || null,
        startedAt: queueEntry.startedAt || null,
        completedAt: queueEntry.completedAt || null,
        removedAt: queueEntry.removedAt || null,
      }
    : null,
});

const loadTask = async (taskId) =>
  StaffTask.findOne({ _id: toObjectId(taskId) })
    .populate(TASK_POPULATE)
    .lean();

const loadTaskOrThrow = async (taskId) => {
  const task = await loadTask(taskId);
  if (!task) throw createServiceError("Task not found.", 404);
  return task;
};

const assertTaskTransition = (currentStatus, nextStatus) => {
  if (currentStatus === nextStatus) return;

  const allowed = STAFF_TASK_STATUS_TRANSITIONS[currentStatus] || [];
  if (!allowed.includes(nextStatus)) {
    throw createServiceError("This task status change is not allowed.", 409);
  }
};

const assertAssignableStaff = async ({ assigneeId, department }) => {
  const user = await User.findOne({
    _id: toObjectId(assigneeId),
    role: USER_ROLES.STAFF,
  })
    .select("_id fullName designation status")
    .lean();

  if (!user) {
    throw createServiceError("Assignee not found.", 404);
  }

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    throw createServiceError(
      "Only active staff can receive coordinator tasks.",
      400
    );
  }

  const resolvedDepartment = getDepartmentForDesignation(user.designation);

  if (!resolvedDepartment) {
    throw createServiceError(
      "Tasks can only be assigned to staff in an operational department.",
      400
    );
  }

  if (department && department !== resolvedDepartment) {
    throw createServiceError(
      "The selected staff member belongs to a different department.",
      400
    );
  }

  return { assignee: user, department: resolvedDepartment };
};

const taskDepartmentAggregates = async ({ from, to, department } = {}) => {
  const match = department ? { department } : {};
  const now = new Date();

  const rows = await StaffTask.aggregate([
    ...(Object.keys(match).length > 0 ? [{ $match: match }] : []),
    {
      $group: {
        _id: "$department",
        total: { $sum: 1 },
        open: {
          $sum: {
            $cond: [{ $in: ["$status", OPEN_TASK_STATUSES] }, 1, 0],
          },
        },
        overdue: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $in: ["$status", OPEN_TASK_STATUSES] },
                  { $lt: ["$dueAt", now] },
                ],
              },
              1,
              0,
            ],
          },
        },
        completedInRange: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$status", STAFF_TASK_STATUS.COMPLETED] },
                  ...(from ? [{ $gte: ["$completedAt", from] }] : []),
                  ...(to ? [{ $lt: ["$completedAt", to] }] : []),
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
  ]).exec();

  return new Map(rows.map((row) => [row._id || null, row]));
};

const staffCountsByDesignation = async () => {
  const rows = await User.aggregate([
    { $match: { role: USER_ROLES.STAFF, status: ACCOUNT_STATUS.ACTIVE } },
    { $group: { _id: "$designation", count: { $sum: 1 } } },
  ]).exec();

  return new Map(rows.map((row) => [row._id, row.count]));
};

const buildDepartmentSummaries = (staffCounts, taskStats) =>
  Object.entries(COORDINATOR_DEPARTMENTS).map(([, department]) => {
    const designations = COORDINATOR_DEPARTMENT_DESIGNATIONS[department];
    const stats = taskStats.get(department) || {};

    return {
      key: department,
      label: COORDINATOR_DEPARTMENT_LABELS[department],
      designations,
      staffCount: designations.reduce(
        (sum, designation) => sum + (staffCounts.get(designation) || 0),
        0
      ),
      openTasks: stats.open || 0,
      overdueTasks: stats.overdue || 0,
      completedInRange: stats.completedInRange || 0,
      totalTasks: stats.total || 0,
    };
  });

const taskStatusCounts = async (filter = {}) => {
  const rows = await StaffTask.aggregate([
    ...(Object.keys(filter).length > 0 ? [{ $match: filter }] : []),
    { $group: { _id: "$status", count: { $sum: 1 } } },
  ]).exec();

  return new Map(rows.map((row) => [row._id, row.count]));
};

const taskDepartmentCounts = async (filter = {}) => {
  const rows = await StaffTask.aggregate([
    ...(Object.keys(filter).length > 0 ? [{ $match: filter }] : []),
    { $group: { _id: "$department", count: { $sum: 1 } } },
  ]).exec();

  return new Map(rows.map((row) => [row._id, row.count]));
};

export const getCoordinatorDashboard = async () => {
  const range = getLocalDayRange(TIMEZONE);
  const now = new Date();

  const [
    todayAppointments,
    checkedInToday,
    activeQueue,
    pendingTasks,
    inProgressTasks,
    completedToday,
    overdueTasks,
    taskStats,
    staffCounts,
    todayAppointmentList,
    recentActivity,
  ] = await Promise.all([
    Appointment.countDocuments({
      scheduledAt: { $gte: range.start, $lt: range.end },
      status: { $ne: APPOINTMENT_STATUS.CANCELLED },
    }),
    Appointment.countDocuments({
      checkedInAt: { $gte: range.start, $lt: range.end },
    }),
    QueueEntry.countDocuments({
      status: { $in: ACTIVE_QUEUE_STATUSES },
    }),
    StaffTask.countDocuments({
      status: STAFF_TASK_STATUS.PENDING,
    }),
    StaffTask.countDocuments({
      status: STAFF_TASK_STATUS.IN_PROGRESS,
    }),
    StaffTask.countDocuments({
      status: STAFF_TASK_STATUS.COMPLETED,
      completedAt: { $gte: range.start, $lt: range.end },
    }),
    StaffTask.countDocuments({
      status: { $in: OPEN_TASK_STATUSES },
      dueAt: { $lt: now },
    }),
    taskDepartmentAggregates({ from: range.start, to: range.end }),
    staffCountsByDesignation(),
    Appointment.find({
      scheduledAt: { $gte: range.start, $lt: range.end },
      status: { $ne: APPOINTMENT_STATUS.CANCELLED },
    })
      .select(APPOINTMENT_SELECT)
      .populate({ path: "patientId", select: "fullName" })
      .populate({ path: "doctorId", select: "fullName designation" })
      .sort({ scheduledAt: 1, _id: 1 })
      .limit(COORDINATOR_LIMITS.MAX_DASHBOARD_APPOINTMENTS)
      .lean(),
    StaffActivity.find({ category: STAFF_ACTIVITY_CATEGORY.TASK })
      .sort({ createdAt: -1, _id: -1 })
      .limit(COORDINATOR_LIMITS.MAX_DASHBOARD_ACTIVITY)
      .populate({ path: "actorId", select: "fullName designation" })
      .lean(),
  ]);

  const departments = buildDepartmentSummaries(staffCounts, taskStats);

  return {
    date: range.date,
    timezone: TIMEZONE,
    generatedAt: now,
    stats: {
      todayAppointments,
      checkedInToday,
      activeQueue,
      openTasks: pendingTasks + inProgressTasks,
      pendingTasks,
      inProgressTasks,
      overdueTasks,
      completedTasksToday: completedToday,
      activeStaff: departments.reduce(
        (sum, department) => sum + department.staffCount,
        0
      ),
      departments: departments.length,
    },
    departments,
    todayAppointments: todayAppointmentList.map((appointment) =>
      serializeAppointmentFlowRow(appointment)
    ),
    recentTaskActivity: recentActivity.map(serializeTaskHistory),
  };
};

export const listCoordinatorStaff = async ({
  q,
  department,
  designation,
  status,
  page,
  limit,
}) => {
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

  const filter = { role: USER_ROLES.STAFF };

  if (status && status !== "all") {
    filter.status = status;
  }

  if (department) {
    filter.designation = {
      $in: COORDINATOR_DEPARTMENT_DESIGNATIONS[department],
    };
  } else if (designation) {
    filter.designation = designation;
  }

  if (q) {
    filter.fullName = new RegExp(escapeRegex(q), "i");
  }

  const skip = (page - 1) * limit;

  const [staff, total] = await Promise.all([
    User.find(filter)
      .select("_id fullName designation status createdAt")
      .sort({ fullName: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const ids = staff.map((member) => member._id);
  let workload = new Map();

  if (ids.length > 0) {
    const now = new Date();
    const rows = await StaffTask.aggregate([
      {
        $match: {
          assigneeId: { $in: ids },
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

    workload = new Map(rows.map((row) => [row._id.toString(), row]));
  }

  return {
    staff: staff.map((member) => {
      const memberDepartment = getDepartmentForDesignation(
        member.designation
      );
      const counts = workload.get(member._id.toString()) || {};

      return {
        id: member._id.toString(),
        fullName: member.fullName,
        designation: member.designation,
        designationLabel: getStaffDesignationLabel(member.designation),
        department: memberDepartment,
        departmentLabel: memberDepartment
          ? getCoordinatorDepartmentLabel(memberDepartment)
          : null,
        status: member.status,
        joinedAt: member.createdAt || null,
        assignable: Boolean(memberDepartment),
        openTasks: counts.openTasks || 0,
        overdueTasks: counts.overdueTasks || 0,
      };
    }),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const listCoordinatorTasks = async ({
  status,
  department,
  assigneeId,
  q,
  overdue,
  page,
  limit,
}) => {
  const filter = {};

  if (status) filter.status = status;
  if (department) filter.department = department;
  if (assigneeId) filter.assigneeId = toObjectId(assigneeId);
  if (q) filter.title = new RegExp(escapeRegex(q), "i");

  if (overdue === true) {
    filter.status = { $in: OPEN_TASK_STATUSES };
    filter.dueAt = { $lt: new Date() };
  }

  const skip = (page - 1) * limit;

  const [tasks, total] = await Promise.all([
    StaffTask.find(filter)
      .populate(TASK_POPULATE)
      .sort({ dueAt: 1, createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    StaffTask.countDocuments(filter),
  ]);

  return {
    tasks: tasks.map(serializeCoordinatorTask),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const getCoordinatorTask = async ({ taskId }) => {
  const task = await loadTaskOrThrow(taskId);

  const history = await StaffActivity.find({
    referenceType: STAFF_TASK_REFERENCE_TYPE.TASK,
    referenceId: toObjectId(taskId),
  })
    .sort({ createdAt: -1, _id: -1 })
    .limit(COORDINATOR_LIMITS.MAX_TASK_HISTORY)
    .populate({ path: "actorId", select: "fullName designation" })
    .lean();

  return {
    task: serializeCoordinatorTask(task),
    history: history.map(serializeTaskHistory),
  };
};

export const createCoordinatorTask = async ({
  coordinatorId,
  assigneeId,
  title,
  description,
  category,
  department,
  priority,
  dueAt,
}) => {
  const { assignee, department: resolvedDepartment } =
    await assertAssignableStaff({ assigneeId, department });

  const task = await StaffTask.create({
    assigneeId: assignee._id,
    assignedById: toObjectId(coordinatorId),
    title,
    description,
    category,
    department: resolvedDepartment,
    priority,
    status: STAFF_TASK_STATUS.PENDING,
    dueAt: dueAt || null,
  });

  await recordStaffActivity({
    actorId: coordinatorId,
    category: STAFF_ACTIVITY_CATEGORY.TASK,
    action: "coordinator_task_assigned",
    description: `Assigned task "${title}" to ${assignee.fullName}.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.TASK,
    referenceId: task._id,
  });

  await createStaffTaskNotification({
    recipientId: assignee._id,
    taskId: task._id,
    taskTitle: title,
    type: NOTIFICATION_TYPES.STAFF_TASK_ASSIGNED,
    dedupeKey: `staff-task-assigned:${task._id.toString()}:${assignee._id.toString()}`,
  });

  const loaded = await loadTaskOrThrow(task._id);
  return { task: serializeCoordinatorTask(loaded) };
};

export const reassignCoordinatorTask = async ({
  coordinatorId,
  taskId,
  assigneeId,
  department,
  reason,
}) => {
  const task = await StaffTask.findById(toObjectId(taskId));

  if (!task) {
    throw createServiceError("Task not found.", 404);
  }

  if (!OPEN_TASK_STATUSES.includes(task.status)) {
    throw createServiceError(
      "Completed or cancelled tasks cannot be reassigned.",
      409
    );
  }

  const previousAssigneeId = task.assigneeId;
  const { assignee, department: resolvedDepartment } =
    await assertAssignableStaff({ assigneeId, department });

  if (previousAssigneeId.equals(assignee._id)) {
    throw createServiceError(
      "The task is already assigned to this staff member.",
      409
    );
  }

  const now = new Date();
  task.assigneeId = assignee._id;
  task.department = resolvedDepartment;
  task.assignedById = toObjectId(coordinatorId);
  task.reassignedAt = now;
  task.reassignedById = toObjectId(coordinatorId);
  task.reassignmentCount = (task.reassignmentCount || 0) + 1;
  await task.save();

  const reasonText = reason ? ` Reason: ${reason}` : "";

  await recordStaffActivity({
    actorId: coordinatorId,
    category: STAFF_ACTIVITY_CATEGORY.TASK,
    action: "coordinator_task_reassigned",
    description: `Reassigned task "${task.title}" to ${assignee.fullName}.${reasonText}`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.TASK,
    referenceId: task._id,
  });

  await createStaffTaskNotification({
    recipientId: assignee._id,
    taskId: task._id,
    taskTitle: task.title,
    type: NOTIFICATION_TYPES.STAFF_TASK_REASSIGNED,
    dedupeKey: `staff-task-reassigned:${task._id.toString()}:${assignee._id.toString()}:${task.reassignmentCount}`,
  });

  if (!previousAssigneeId.equals(assignee._id)) {
    await createStaffTaskNotification({
      recipientId: previousAssigneeId,
      taskId: task._id,
      taskTitle: task.title,
      type: NOTIFICATION_TYPES.STAFF_TASK_REASSIGNED,
      dedupeKey: `staff-task-moved:${task._id.toString()}:${previousAssigneeId.toString()}:${task.reassignmentCount}`,
    });
  }

  const loaded = await loadTaskOrThrow(task._id);
  return { task: serializeCoordinatorTask(loaded) };
};

export const updateCoordinatorTaskStatus = async ({
  coordinatorId,
  taskId,
  status,
}) => {
  const task = await StaffTask.findById(toObjectId(taskId));

  if (!task) {
    throw createServiceError("Task not found.", 404);
  }

  assertTaskTransition(task.status, status);

  if (task.status !== status) {
    const previousStatus = task.status;
    task.status = status;
    task.completedAt =
      status === STAFF_TASK_STATUS.COMPLETED ? new Date() : null;
    await task.save();

    await recordStaffActivity({
      actorId: coordinatorId,
      category: STAFF_ACTIVITY_CATEGORY.TASK,
      action: "coordinator_task_status_updated",
      description: `Updated task status from ${previousStatus.replaceAll("_", " ")} to ${status.replaceAll("_", " ")}.`,
      referenceType: STAFF_TASK_REFERENCE_TYPE.TASK,
      referenceId: task._id,
    });
  }

  const loaded = await loadTaskOrThrow(task._id);
  return { task: serializeCoordinatorTask(loaded) };
};

export const getCoordinatorDepartments = async ({ from, to } = {}) => {
  const range = buildDateRange({ from, to, defaultDays: 1 });

  const [staffCounts, taskStats] = await Promise.all([
    staffCountsByDesignation(),
    taskDepartmentAggregates({
      from: range.from,
      to: range.to,
    }),
  ]);

  return {
    range: {
      from: range.fromDate,
      to: range.toDate,
      timezone: TIMEZONE,
    },
    departments: buildDepartmentSummaries(staffCounts, taskStats),
  };
};

export const getCoordinatorAppointmentFlow = async ({
  date,
  status,
  page,
  limit,
}) => {
  const range = buildDateRange({ from: date, to: date, defaultDays: 1 });
  const filter = {
    scheduledAt: { $gte: range.from, $lt: range.to },
    ...(status ? { status } : {}),
  };

  const statusCountsPromise = Promise.all(
    Object.values(APPOINTMENT_STATUS).map(async (appointmentStatus) => [
      appointmentStatus,
      await Appointment.countDocuments({
        scheduledAt: { $gte: range.from, $lt: range.to },
        status: appointmentStatus,
      }),
    ])
  );

  const skip = (page - 1) * limit;

  const [
    statusEntries,
    checkedInToday,
    activeQueue,
    appointments,
    total,
  ] = await Promise.all([
    statusCountsPromise,
    Appointment.countDocuments({
      checkedInAt: { $gte: range.from, $lt: range.to },
    }),
    QueueEntry.countDocuments({
      status: { $in: ACTIVE_QUEUE_STATUSES },
      checkedInAt: { $gte: range.from, $lt: range.to },
    }),
    Appointment.find(filter)
      .select(APPOINTMENT_SELECT)
      .populate({ path: "patientId", select: "fullName" })
      .populate({ path: "doctorId", select: "fullName designation" })
      .sort({ scheduledAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  const statusMap = new Map(statusEntries);
  const appointmentIds = appointments.map((appointment) => appointment._id);

  const queueEntries =
    appointmentIds.length > 0
      ? await QueueEntry.find({ appointmentId: { $in: appointmentIds } })
          .select(
            "_id appointmentId status checkedInAt calledAt startedAt completedAt removedAt"
          )
          .lean()
      : [];

  const queueByAppointment = new Map(
    queueEntries.map((entry) => [entry.appointmentId.toString(), entry])
  );

  return {
    date: range.fromDate,
    timezone: TIMEZONE,
    generatedAt: new Date(),
    stats: {
      scheduled: [...statusMap.values()].reduce(
        (sum, count) => sum + count,
        0
      ),
      pending: statusMap.get(APPOINTMENT_STATUS.PENDING) || 0,
      confirmed: statusMap.get(APPOINTMENT_STATUS.CONFIRMED) || 0,
      checkedIn: checkedInToday,
      completed: statusMap.get(APPOINTMENT_STATUS.COMPLETED) || 0,
      cancelled: statusMap.get(APPOINTMENT_STATUS.CANCELLED) || 0,
      noShow: statusMap.get(APPOINTMENT_STATUS.NO_SHOW) || 0,
      activeQueue,
    },
    appointments: appointments.map((appointment) =>
      serializeAppointmentFlowRow(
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

const appointmentFlowReport = async (range) => {
  const [statusRows, typeRows, checkedIn] = await Promise.all([
    Appointment.aggregate([
      {
        $match: {
          scheduledAt: { $gte: range.from, $lt: range.to },
        },
      },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]).exec(),
    Appointment.aggregate([
      {
        $match: {
          scheduledAt: { $gte: range.from, $lt: range.to },
        },
      },
      { $group: { _id: "$type", count: { $sum: 1 } } },
    ]).exec(),
    Appointment.countDocuments({
      checkedInAt: { $gte: range.from, $lt: range.to },
    }),
  ]);

  const statusMap = new Map(statusRows.map((row) => [row._id, row.count]));
  const byStatus = Object.values(APPOINTMENT_STATUS).map((status) => ({
    status,
    count: statusMap.get(status) || 0,
  }));

  return {
    summary: {
      total: byStatus.reduce((sum, item) => sum + item.count, 0),
      pending: statusMap.get(APPOINTMENT_STATUS.PENDING) || 0,
      confirmed: statusMap.get(APPOINTMENT_STATUS.CONFIRMED) || 0,
      checkedIn,
      completed: statusMap.get(APPOINTMENT_STATUS.COMPLETED) || 0,
      cancelled: statusMap.get(APPOINTMENT_STATUS.CANCELLED) || 0,
      noShow: statusMap.get(APPOINTMENT_STATUS.NO_SHOW) || 0,
    },
    breakdown: {
      byStatus,
      byType: typeRows.map((row) => ({
        type: row._id,
        count: row.count,
      })),
    },
  };
};

const taskCompletionReport = async ({ range, department }) => {
  const departmentFilter = department ? { department } : {};
  const createdFilter = {
    createdAt: { $gte: range.from, $lt: range.to },
    ...departmentFilter,
  };

  const [statusMap, departmentCounts, completedInRange, overdueNow] =
    await Promise.all([
      taskStatusCounts(createdFilter),
      taskDepartmentCounts(createdFilter),
      StaffTask.countDocuments({
        status: STAFF_TASK_STATUS.COMPLETED,
        completedAt: { $gte: range.from, $lt: range.to },
        ...departmentFilter,
      }),
      StaffTask.countDocuments({
        status: { $in: OPEN_TASK_STATUSES },
        dueAt: { $lt: new Date() },
        ...departmentFilter,
      }),
    ]);

  const byStatus = Object.values(STAFF_TASK_STATUS).map((status) => ({
    status,
    count: statusMap.get(status) || 0,
  }));
  const byDepartment = Object.values(COORDINATOR_DEPARTMENTS)
    .filter((departmentKey) => !department || departmentKey === department)
    .map((departmentKey) => ({
      department: departmentKey,
      label: COORDINATOR_DEPARTMENT_LABELS[departmentKey],
      count: departmentCounts.get(departmentKey) || 0,
    }));

  return {
    summary: {
      tasksCreated: byStatus.reduce((sum, item) => sum + item.count, 0),
      completedInRange,
      overdueNow,
      openCreatedTasks:
        (statusMap.get(STAFF_TASK_STATUS.PENDING) || 0) +
        (statusMap.get(STAFF_TASK_STATUS.IN_PROGRESS) || 0),
    },
    breakdown: { byStatus, byDepartment },
  };
};

const departmentWorkloadReport = async ({ range, department }) => {
  const [staffCounts, taskStats] = await Promise.all([
    staffCountsByDesignation(),
    taskDepartmentAggregates({
      from: range.from,
      to: range.to,
      department,
    }),
  ]);

  const departments = buildDepartmentSummaries(staffCounts, taskStats).filter(
    (entry) => !department || entry.key === department
  );

  return {
    summary: {
      departments: departments.length,
      activeStaff: departments.reduce(
        (sum, entry) => sum + entry.staffCount,
        0
      ),
      openTasks: departments.reduce(
        (sum, entry) => sum + entry.openTasks,
        0
      ),
      overdueTasks: departments.reduce(
        (sum, entry) => sum + entry.overdueTasks,
        0
      ),
      completedInRange: departments.reduce(
        (sum, entry) => sum + entry.completedInRange,
        0
      ),
    },
    breakdown: { departments },
  };
};

export const getCoordinatorReport = async ({
  type,
  from,
  to,
  department,
}) => {
  const range = buildDateRange({
    from,
    to,
    defaultDays: COORDINATOR_LIMITS.DEFAULT_REPORT_DAYS,
  });

  let report;

  if (type === COORDINATOR_REPORT_TYPES.APPOINTMENT_FLOW) {
    report = await appointmentFlowReport(range);
  } else if (type === COORDINATOR_REPORT_TYPES.TASK_COMPLETION) {
    report = await taskCompletionReport({ range, department });
  } else {
    report = await departmentWorkloadReport({ range, department });
  }

  return {
    type,
    range: {
      from: range.fromDate,
      to: range.toDate,
      timezone: TIMEZONE,
    },
    generatedAt: new Date(),
    summary: report.summary,
    breakdown: report.breakdown,
  };
};
