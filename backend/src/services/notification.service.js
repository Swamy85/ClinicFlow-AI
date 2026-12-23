import mongoose from "mongoose";

import logger from "../config/logger.js";
import Notification from "../models/Notification.js";
import { NOTIFICATION_TYPES } from "../constants/notification.js";
import { isNotificationTypeEnabled } from "./clinicRuntime.service.js";

const NOTIFICATION_FIELDS = "_id type title message createdAt readAt appointmentId appointmentScheduledAt reminderIntervalMinutes";

const toNotificationDto = (notification, { appointmentHref } = {}) => ({
  id: notification._id.toString(),
  type: notification.type,
  title: notification.title,
  message: notification.message,
  createdAt: notification.createdAt,
  readAt: notification.readAt,
  ...(notification.appointmentId
    ? {
        appointment: {
          id: notification.appointmentId.toString(),
          scheduledAt: notification.appointmentScheduledAt || null,
          ...(typeof appointmentHref === "function"
            ? { href: appointmentHref(notification.appointmentId.toString()) }
            : {}),
          reminderIntervalMinutes: notification.reminderIntervalMinutes,
        },
      }
    : {}),
});

const notFoundError = () => {
  const error = new Error("Notification not found.");
  error.statusCode = 404;
  return error;
};

/** Best-effort notification creation must not fail a successful booking. */
export const createAppointmentBookedNotification = async ({
  patientId,
  appointmentId,
  scheduledAt,
}) => {
  try {
    if (
      !(await isNotificationTypeEnabled(
        NOTIFICATION_TYPES.APPOINTMENT_BOOKED
      ))
    ) {
      return;
    }
    await Notification.create({
      recipientId: patientId,
      type: NOTIFICATION_TYPES.APPOINTMENT_BOOKED,
      title: "Appointment booked",
      message: "Your appointment request has been received.",
      dedupeKey: `appointment-booked:${appointmentId.toString()}`,
      appointmentId,
      appointmentScheduledAt: scheduledAt || null,
    });
  } catch (error) {
    if (error.code === 11000) return;

    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not save appointment notification"
    );
  }
};

/** A confirmation notice is best effort and unique to the appointment. */
export const createAppointmentConfirmedNotification = async ({
  patientId,
  appointmentId,
  scheduledAt,
}) => {
  try {
    if (
      !(await isNotificationTypeEnabled(
        NOTIFICATION_TYPES.APPOINTMENT_CONFIRMED
      ))
    ) {
      return;
    }
    await Notification.create({
      recipientId: patientId,
      type: NOTIFICATION_TYPES.APPOINTMENT_CONFIRMED,
      title: "Appointment confirmed",
      message: "Your appointment has been confirmed. Please review the appointment details before your visit.",
      dedupeKey: `appointment-confirmed:${appointmentId.toString()}`,
      appointmentId,
      appointmentScheduledAt: scheduledAt || null,
    });
  } catch (error) {
    if (error.code === 11000) return;

    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not save appointment confirmation notification"
    );
  }
};

/** A reschedule notice is best effort and unique to this operation. */
export const createAppointmentRescheduledNotification = async ({
  patientId,
  appointmentId,
  operationId,
  scheduledAt,
}) => {
  try {
    if (
      !(await isNotificationTypeEnabled(
        NOTIFICATION_TYPES.APPOINTMENT_RESCHEDULED
      ))
    ) {
      return;
    }
    await Notification.create({
      recipientId: patientId,
      type: NOTIFICATION_TYPES.APPOINTMENT_RESCHEDULED,
      title: "Appointment rescheduled",
      message: "Your appointment time has changed. Check upcoming appointments for the updated details.",
      dedupeKey: `appointment-rescheduled:${appointmentId.toString()}:${operationId.toString()}`,
      appointmentId,
      appointmentScheduledAt: scheduledAt || null,
    });
  } catch (error) {
    if (error.code === 11000) return;

    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not save appointment reschedule notification"
    );
  }
};

/** A cancellation notice is best effort and unique to the appointment. */
export const createAppointmentCancelledNotification = async ({
  patientId,
  appointmentId,
  scheduledAt,
}) => {
  try {
    if (
      !(await isNotificationTypeEnabled(
        NOTIFICATION_TYPES.APPOINTMENT_CANCELLED
      ))
    ) {
      return;
    }
    await Notification.create({
      recipientId: patientId,
      type: NOTIFICATION_TYPES.APPOINTMENT_CANCELLED,
      title: "Appointment cancelled",
      message: "Your appointment was cancelled.",
      dedupeKey: `appointment-cancelled:${appointmentId.toString()}`,
      appointmentId,
      appointmentScheduledAt: scheduledAt || null,
    });
  } catch (error) {
    if (error.code === 11000) return;

    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not save appointment cancellation notification"
    );
  }
};

/** A completion notice is best effort and unique to the appointment. */
export const createAppointmentCompletedNotification = async ({
  patientId,
  appointmentId,
  scheduledAt,
}) => {
  try {
    if (
      !(await isNotificationTypeEnabled(
        NOTIFICATION_TYPES.APPOINTMENT_COMPLETED
      ))
    ) {
      return;
    }
    await Notification.create({
      recipientId: patientId,
      type: NOTIFICATION_TYPES.APPOINTMENT_COMPLETED,
      title: "Appointment completed",
      message: "Your appointment has been recorded as completed.",
      dedupeKey: `appointment-completed:${appointmentId.toString()}`,
      appointmentId,
      appointmentScheduledAt: scheduledAt || null,
    });
  } catch (error) {
    if (error.code === 11000) return;

    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not save appointment completion notification"
    );
  }
};

/** A no-show notice is best effort and unique to the appointment. */
export const createAppointmentNoShowNotification = async ({
  patientId,
  appointmentId,
  scheduledAt,
}) => {
  try {
    if (
      !(await isNotificationTypeEnabled(
        NOTIFICATION_TYPES.APPOINTMENT_NO_SHOW
      ))
    ) {
      return;
    }
    await Notification.create({
      recipientId: patientId,
      type: NOTIFICATION_TYPES.APPOINTMENT_NO_SHOW,
      title: "Appointment marked as no-show",
      message: "Your appointment was recorded as a no-show because it was not attended.",
      dedupeKey: `appointment-no-show:${appointmentId.toString()}`,
      appointmentId,
      appointmentScheduledAt: scheduledAt || null,
    });
  } catch (error) {
    if (error.code === 11000) return;

    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not save appointment no-show notification"
    );
  }
};

/** Best-effort administrative message from an authenticated staff member. */
export const createAdministrativeMessageNotification = async ({
  patientId,
  title,
  message,
  dedupeKey,
  appointmentId = null,
  appointmentScheduledAt = null,
}) => {
  try {
    if (
      !(await isNotificationTypeEnabled(
        NOTIFICATION_TYPES.ADMINISTRATIVE_MESSAGE
      ))
    ) {
      return { created: false, suppressed: true };
    }
    await Notification.create({
      recipientId: patientId,
      type: NOTIFICATION_TYPES.ADMINISTRATIVE_MESSAGE,
      title,
      message,
      dedupeKey,
      appointmentId,
      appointmentScheduledAt,
    });
    return { created: true };
  } catch (error) {
    if (error.code === 11000) return { created: false };
    throw error;
  }
};

/** Best-effort staff task assignment/reassignment notice. */
export const createStaffTaskNotification = async ({
  recipientId,
  taskId,
  taskTitle,
  type,
  dedupeKey,
}) => {
  const title =
    type === NOTIFICATION_TYPES.STAFF_TASK_REASSIGNED
      ? "Task reassigned"
      : "New task assigned";
  const message =
    type === NOTIFICATION_TYPES.STAFF_TASK_REASSIGNED
      ? `Your task "${taskTitle}" was reassigned.`
      : `You have been assigned "${taskTitle}".`;

  try {
    if (!(await isNotificationTypeEnabled(type))) return;
    await Notification.create({
      recipientId,
      type,
      title,
      message: message.slice(0, 300),
      dedupeKey,
    });
  } catch (error) {
    if (error.code === 11000) return;

    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not save staff task notification"
    );
  }
};

export const getNotificationsForRecipient = async ({
  recipientId: recipient,
  limit,
  appointmentHref,
}) => {
  const recipientId = new mongoose.Types.ObjectId(recipient);
  const [notifications, unreadCount] = await Promise.all([
    Notification.find({ recipientId })
      .select(NOTIFICATION_FIELDS)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean(),
    Notification.countDocuments({ recipientId, readAt: null }),
  ]);

  return {
    notifications: notifications.map((notification) =>
      toNotificationDto(notification, { appointmentHref })
    ),
    unreadCount,
  };
};

export const markNotificationAsRead = async ({
  recipientId: recipient,
  notificationId,
  appointmentHref,
}) => {
  const recipientId = new mongoose.Types.ObjectId(recipient);
  const _id = new mongoose.Types.ObjectId(notificationId);

  await Notification.updateOne(
    { _id, recipientId, readAt: null },
    { $set: { readAt: new Date() } }
  );

  const notification = await Notification.findOne({ _id, recipientId })
    .select(NOTIFICATION_FIELDS)
    .lean();

  if (!notification) throw notFoundError();

  const unreadCount = await Notification.countDocuments({
    recipientId,
    readAt: null,
  });

  return {
    notification: toNotificationDto(notification, { appointmentHref }),
    unreadCount,
  };
};

export const markAllNotificationsAsRead = async (recipient) => {
  const recipientId = new mongoose.Types.ObjectId(recipient);
  const readAt = new Date();
  const result = await Notification.updateMany(
    { recipientId, readAt: null },
    { $set: { readAt } }
  );
  const unreadCount = await Notification.countDocuments({
    recipientId,
    readAt: null,
  });

  return { updatedCount: result.modifiedCount, unreadCount, readAt };
};

export const getPatientNotifications = async ({ patientId, limit }) =>
  getNotificationsForRecipient({
    recipientId: patientId,
    limit,
    appointmentHref: (appointmentId) => `/patient/appointments/${appointmentId}`,
  });

export const markPatientNotificationAsRead = async ({
  patientId,
  notificationId,
}) =>
  markNotificationAsRead({
    recipientId: patientId,
    notificationId,
    appointmentHref: (appointmentId) => `/patient/appointments/${appointmentId}`,
  });

export const markAllPatientNotificationsAsRead = async (patientId) =>
  markAllNotificationsAsRead(patientId);

