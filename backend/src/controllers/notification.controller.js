import {
  getPatientNotifications,
  markAllPatientNotificationsAsRead,
  markPatientNotificationAsRead,
} from "../services/notification.service.js";
import {
  notificationIdSchema,
  notificationListQuerySchema,
} from "../validators/notification.validators.js";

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

export const getPatientNotificationsController = async (req, res) => {
  const parsedQuery = notificationListQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return validationErrorResponse(res, parsedQuery.error);
  }

  const result = await getPatientNotifications({
    patientId: req.user.id,
    limit: parsedQuery.data.limit,
  });

  return res.status(200).json({
    success: true,
    message: "Notifications retrieved successfully.",
    data: result,
  });
};

export const markPatientNotificationAsReadController = async (req, res) => {
  const parsedId = notificationIdSchema.safeParse(req.params.notificationId);
  if (!parsedId.success) {
    return validationErrorResponse(res, parsedId.error);
  }

  const result = await markPatientNotificationAsRead({
    patientId: req.user.id,
    notificationId: parsedId.data,
  });

  return res.status(200).json({
    success: true,
    message: "Notification marked as read.",
    data: result,
  });
};

export const markAllPatientNotificationsAsReadController = async (
  req,
  res
) => {
  const result = await markAllPatientNotificationsAsRead(req.user.id);

  return res.status(200).json({
    success: true,
    message: "Notifications marked as read.",
    data: result,
  });
};
