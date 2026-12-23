import Appointment from "../models/Appointment.js";
import Notification from "../models/Notification.js";
import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import { NOTIFICATION_TYPES } from "../constants/notification.js";
import logger from "../config/logger.js";
import { isNotificationTypeEnabled } from "./clinicRuntime.service.js";

const MINUTE_MS = 60_000;
const DEFAULT_INTERVALS_MINUTES = [1440, 60];
const DEFAULT_POLL_INTERVAL_MS = 60_000;
const MAX_INTERVAL_MINUTES = 7 * 24 * 60;

const readPositiveInteger = (value, fallback, maximum) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= maximum
    ? parsed
    : fallback;
};

export const getAppointmentReminderConfig = (env = process.env) => {
  const requested = (env.APPOINTMENT_REMINDER_INTERVALS_MINUTES || "1440,60")
    .split(",")
    .map((value) => Number(value.trim()))
    .filter((value) => Number.isInteger(value) && value > 0 && value <= MAX_INTERVAL_MINUTES);
  const intervals = [...new Set(requested.length ? requested : DEFAULT_INTERVALS_MINUTES)]
    .sort((left, right) => right - left);

  return {
    intervalsMinutes: intervals,
    pollIntervalMs: readPositiveInteger(
      env.APPOINTMENT_REMINDER_POLL_INTERVAL_MS,
      DEFAULT_POLL_INTERVAL_MS,
      60 * MINUTE_MS
    ),
  };
};

const formatReminder = ({ intervalMinutes, doctorName }) => {
  const doctor = doctorName ? ` with Dr. ${doctorName}` : "";
  if (intervalMinutes >= 1440) {
    return {
      title: "Upcoming appointment reminder",
      message: `You have an upcoming appointment${doctor}. Please review your appointment details before your visit.`,
    };
  }
  const leadTime = intervalMinutes === 60
    ? "about one hour"
    : intervalMinutes % 60 === 0
      ? `about ${intervalMinutes / 60} hours`
      : `about ${intervalMinutes} minutes`;
  return {
    title: "Appointment reminder",
    message: `Your appointment${doctor} is coming up in ${leadTime}. Please check your appointment details.`,
  };
};

/**
 * Create due reminders for confirmed future appointments. The database unique
 * key makes this safe across restarts and concurrent backend instances.
 */
export const runAppointmentReminderCycle = async ({ now, intervalsMinutes } = {}) => {
  const getNow = now ? () => now : () => new Date();
  const cycleStartedAt = getNow();
  const intervals = intervalsMinutes || getAppointmentReminderConfig().intervalsMinutes;
  const validIntervals = [...new Set(intervals)]
    .filter((value) => Number.isInteger(value) && value > 0 && value <= MAX_INTERVAL_MINUTES)
    .sort((left, right) => right - left);
  if (!validIntervals.length) return { scanned: 0, created: 0 };

  // Reminder delivery is controlled by the clinic notification settings. When
  // the category is disabled the scheduler does no work, but existing
  // notifications and their read/unread state are left untouched.
  if (
    !(await isNotificationTypeEnabled(
      NOTIFICATION_TYPES.APPOINTMENT_REMINDER
    ))
  ) {
    return { scanned: 0, created: 0 };
  }

  const furthestWindowMs = Math.max(...validIntervals) * MINUTE_MS;
  const appointments = await Appointment.find({
    status: APPOINTMENT_STATUS.CONFIRMED,
    scheduledAt: { $gt: cycleStartedAt, $lte: new Date(cycleStartedAt.getTime() + furthestWindowMs) },
  })
    .select("_id patientId doctorId scheduledAt")
    .populate({ path: "doctorId", select: "fullName" })
    .lean();

  let created = 0;
  for (const appointment of appointments) {
    const scheduledTime = new Date(appointment.scheduledAt).getTime();
    const checkedAt = getNow();
    const remainingMs = scheduledTime - checkedAt.getTime();
    if (!Number.isFinite(scheduledTime) || remainingMs <= 0) continue;

    for (const intervalMinutes of validIntervals) {
      const intervalMs = intervalMinutes * MINUTE_MS;
      if (remainingMs > intervalMs) continue;
      // When a long reminder was missed during downtime, avoid sending it
      // alongside the next, shorter reminder window.
      const nextShorterInterval = validIntervals.find((value) => value < intervalMinutes);
      if (nextShorterInterval && remainingMs <= nextShorterInterval * MINUTE_MS) continue;

      const current = await Appointment.findOne({
        _id: appointment._id,
        patientId: appointment.patientId,
        status: APPOINTMENT_STATUS.CONFIRMED,
        scheduledAt: { $eq: appointment.scheduledAt, $gt: checkedAt },
      }).select("_id");
      if (!current) continue;

      const content = formatReminder({
        intervalMinutes,
        doctorName: appointment.doctorId?.fullName,
      });
      const scheduleIdentity = new Date(appointment.scheduledAt).toISOString();
      try {
        await Notification.create({
          recipientId: appointment.patientId,
          type: NOTIFICATION_TYPES.APPOINTMENT_REMINDER,
          title: content.title,
          message: content.message,
          appointmentId: appointment._id,
          appointmentScheduledAt: appointment.scheduledAt,
          reminderIntervalMinutes: intervalMinutes,
          dedupeKey: `appointment-reminder:${appointment._id}:${intervalMinutes}:${scheduleIdentity}`,
        });
        created += 1;
      } catch (error) {
        if (error.code === 11000) continue;
        logger.warn(
          { errorName: error.name, errorCode: error.code },
          "Could not create an appointment reminder; it will be retried on a later scheduler pass"
        );
      }
    }
  }

  return { scanned: appointments.length, created };
};

/** Start the backend poller after database connection and index initialization. */
export const startAppointmentReminderScheduler = () => {
  const { intervalsMinutes, pollIntervalMs } = getAppointmentReminderConfig();
  let cycleRunning = false;

  const run = async () => {
    if (cycleRunning) return;
    cycleRunning = true;
    try {
      const result = await runAppointmentReminderCycle({ intervalsMinutes });
      if (result.created > 0) {
        logger.info({ created: result.created }, "Appointment reminders created");
      }
    } catch (error) {
      logger.error(
        { errorName: error.name, errorCode: error.code },
        "Appointment reminder scheduler pass failed"
      );
    } finally {
      cycleRunning = false;
    }
  };

  void run();
  const timer = setInterval(run, pollIntervalMs);
  timer.unref?.();
  logger.info(
    { intervalsMinutes, pollIntervalMs },
    "Appointment reminder scheduler started"
  );
  return () => clearInterval(timer);
};
