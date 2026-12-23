import Appointment from "../models/Appointment.js";
import QueueEntry from "../models/QueueEntry.js";
import StaffActivity from "../models/StaffActivity.js";
import User from "../models/User.js";
import { USER_ROLES } from "../constants/roles.js";
import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import {
  ACTIVE_QUEUE_STATUSES,
} from "../constants/receptionist.js";
import { serializeStaffActivity } from "./staff.service.js";
import {
  serializeReceptionistAppointment,
} from "./receptionistAppointment.service.js";
import { reconcileReceptionistQueue } from "./receptionistQueue.service.js";
import {
  DEFAULT_DOCTOR_TIMEZONE,
  getLocalDayRange,
} from "../utils/scheduleTime.js";

export const getReceptionistDashboard = async ({ staffId }) => {
  await reconcileReceptionistQueue();

  const today = getLocalDayRange(DEFAULT_DOCTOR_TIMEZONE);
  const now = new Date();

  const [
    todayAppointments,
    registeredToday,
    checkedInToday,
    waiting,
    upcoming,
    todayAppointmentList,
    recentActivity,
  ] = await Promise.all([
    Appointment.countDocuments({
      scheduledAt: { $gte: today.start, $lt: today.end },
      status: { $ne: APPOINTMENT_STATUS.CANCELLED },
    }),
    User.countDocuments({
      role: USER_ROLES.PATIENT,
      createdAt: { $gte: today.start, $lt: today.end },
    }),
    Appointment.countDocuments({
      checkedInAt: { $gte: today.start, $lt: today.end },
    }),
    QueueEntry.countDocuments({
      status: { $in: ACTIVE_QUEUE_STATUSES },
    }),
    Appointment.countDocuments({
      scheduledAt: { $gt: now },
      status: {
        $in: [
          APPOINTMENT_STATUS.PENDING,
          APPOINTMENT_STATUS.CONFIRMED,
        ],
      },
    }),
    Appointment.find({
      scheduledAt: { $gte: today.start, $lt: today.end },
      status: { $ne: APPOINTMENT_STATUS.CANCELLED },
    })
      .select(
        "_id patientId doctorId scheduledAt durationMinutes type status checkedInAt createdAt"
      )
      .populate({ path: "patientId", select: "fullName phone" })
      .populate({ path: "doctorId", select: "fullName designation" })
      .sort({ scheduledAt: 1, _id: 1 })
      .limit(6)
      .lean(),
    StaffActivity.find({ actorId: staffId })
      .sort({ createdAt: -1 })
      .limit(5)
      .lean(),
  ]);

  return {
    date: today.date,
    timezone: DEFAULT_DOCTOR_TIMEZONE,
    generatedAt: now,
    stats: {
      todayAppointments,
      registeredToday,
      checkedInToday,
      waiting,
      upcoming,
    },
    todayAppointments: todayAppointmentList.map((appointment) =>
      serializeReceptionistAppointment(appointment)
    ),
    recentActivity: recentActivity.map(serializeStaffActivity),
  };
};
