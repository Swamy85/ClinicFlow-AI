import {
  getStaffContext as getStaffContextService,
  getStaffDashboard as getStaffDashboardService,
  getStaffNotifications as getStaffNotificationsService,
  getStaffProfile as getStaffProfileService,
  getStaffSchedule as getStaffScheduleService,
  listStaffActivity,
  listStaffTasks,
  markAllStaffNotificationsAsRead,
  markStaffNotificationAsRead,
  updateStaffProfile as updateStaffProfileService,
  updateStaffTaskStatus as updateStaffTaskStatusService,
} from "../services/staff.service.js";
import {
  notificationIdSchema,
  notificationListQuerySchema,
} from "../validators/notification.validators.js";
import {
  staffActivityQuerySchema,
  staffDashboardQuerySchema,
  staffScheduleQuerySchema,
  staffTaskIdSchema,
  staffTaskListQuerySchema,
} from "../validators/staff.validators.js";

const validationErrorResponse = (res, error) => {
  return res.status(400).json({
    success: false,
    message: "Request validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });
};

export const getStaffContextController = async (req, res) => {
  const data = await getStaffContextService({
    staffId: req.user.id,
    designation: req.user.designation,
    staffPermissions: req.user.staffPermissions,
  });

  return res.status(200).json({
    success: true,
    message: "Staff context retrieved successfully.",
    data,
  });
};

export const getStaffProfileController = async (req, res) => {
  const profile = await getStaffProfileService(req.user.id);

  return res.status(200).json({
    success: true,
    message: "Staff profile retrieved successfully.",
    data: { profile },
  });
};

export const updateStaffProfileController = async (req, res) => {
  const profile = await updateStaffProfileService(req.user.id, req.body);

  return res.status(200).json({
    success: true,
    message: "Staff profile updated successfully.",
    data: { profile },
  });
};

export const getStaffDashboardController = async (req, res) => {
  const parsedQuery = staffDashboardQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return validationErrorResponse(res, parsedQuery.error);
  }

  const data = await getStaffDashboardService({
    staffId: req.user.id,
    from: parsedQuery.data.from,
    to: parsedQuery.data.to,
  });

  return res.status(200).json({
    success: true,
    message: "Staff dashboard retrieved successfully.",
    data,
  });
};

export const getStaffTasksController = async (req, res) => {
  const parsedQuery = staffTaskListQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return validationErrorResponse(res, parsedQuery.error);
  }

  const data = await listStaffTasks({
    staffId: req.user.id,
    status: parsedQuery.data.status,
    limit: parsedQuery.data.limit,
  });

  return res.status(200).json({
    success: true,
    message: "Staff tasks retrieved successfully.",
    data,
  });
};

export const updateStaffTaskStatusController = async (req, res) => {
  const parsedId = staffTaskIdSchema.safeParse(req.params.taskId);
  if (!parsedId.success) {
    return validationErrorResponse(res, parsedId.error);
  }

  const task = await updateStaffTaskStatusService({
    staffId: req.user.id,
    taskId: parsedId.data,
    status: req.body.status,
  });

  return res.status(200).json({
    success: true,
    message: "Task status updated successfully.",
    data: { task },
  });
};

export const getStaffNotificationsController = async (req, res) => {
  const parsedQuery = notificationListQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return validationErrorResponse(res, parsedQuery.error);
  }

  const data = await getStaffNotificationsService({
    staffId: req.user.id,
    limit: parsedQuery.data.limit,
  });

  return res.status(200).json({
    success: true,
    message: "Staff notifications retrieved successfully.",
    data,
  });
};

export const markStaffNotificationAsReadController = async (req, res) => {
  const parsedId = notificationIdSchema.safeParse(req.params.notificationId);
  if (!parsedId.success) {
    return validationErrorResponse(res, parsedId.error);
  }

  const data = await markStaffNotificationAsRead({
    staffId: req.user.id,
    notificationId: parsedId.data,
  });

  return res.status(200).json({
    success: true,
    message: "Notification marked as read.",
    data,
  });
};

export const markAllStaffNotificationsAsReadController = async (req, res) => {
  const data = await markAllStaffNotificationsAsRead(req.user.id);

  return res.status(200).json({
    success: true,
    message: "Notifications marked as read.",
    data,
  });
};

export const getStaffActivityController = async (req, res) => {
  const parsedQuery = staffActivityQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return validationErrorResponse(res, parsedQuery.error);
  }

  const data = await listStaffActivity({
    staffId: req.user.id,
    limit: parsedQuery.data.limit,
  });

  return res.status(200).json({
    success: true,
    message: "Staff activity history retrieved successfully.",
    data,
  });
};

export const getStaffScheduleController = async (req, res) => {
  const parsedQuery = staffScheduleQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return validationErrorResponse(res, parsedQuery.error);
  }

  const data = await getStaffScheduleService({
    staffId: req.user.id,
    from: parsedQuery.data.from,
    to: parsedQuery.data.to,
  });

  return res.status(200).json({
    success: true,
    message: "Staff schedule retrieved successfully.",
    data,
  });
};
