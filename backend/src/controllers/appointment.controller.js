
import {
  createAppointment,
  getPatientAppointmentStatistics,
  getPatientRecentActivity,
  getUpcomingPatientAppointments,
  reschedulePatientAppointment,
  cancelPatientAppointment,
  getPatientAppointmentHistory,
  getPatientAppointmentById,
  getDoctorDailyAppointments,
  getDoctorUpcomingAppointments,
  getDoctorPatientStatistics,
  getDoctorRecentActivity,
  getDoctorAppointments,
  getDoctorAppointmentById,
  confirmDoctorAppointment,
  cancelDoctorAppointment,
  completeDoctorAppointment,
  markDoctorAppointmentNoShow,
} from "../services/appointment.service.js";
import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import {
  appointmentHistoryQuerySchema,
  appointmentIdSchema,
  doctorAppointmentsQuerySchema,
  doctorRecentActivityQuerySchema,
  doctorUpcomingAppointmentsQuerySchema,
} from "../validators/appointment.validators.js";

const serializeDoctorAppointment = (appointment) => ({
  id: appointment._id.toString(),
  patientName:
    appointment.patientId?.fullName || "Patient information unavailable",
  scheduledAt: appointment.scheduledAt,
  durationMinutes: appointment.durationMinutes,
  type: appointment.type,
  status: appointment.status,
  reason: appointment.reason || "",
  createdAt: appointment.createdAt || null,
  confirmedAt: appointment.confirmedAt || null,
  cancelledAt:
    appointment.status === APPOINTMENT_STATUS.CANCELLED
      ? appointment.cancelledAt || null
      : null,
  cancellationReason:
    appointment.status === APPOINTMENT_STATUS.CANCELLED
      ? appointment.cancellationReason || ""
      : "",
  completedAt:
    appointment.status === APPOINTMENT_STATUS.COMPLETED
      ? appointment.completedAt || null
      : null,
  noShowAt:
    appointment.status === APPOINTMENT_STATUS.NO_SHOW
      ? appointment.noShowAt || null
      : null,
});

export const getDoctorDailyAppointmentsController = async (req, res) => {
  const { appointments, localDate, timezone } = await getDoctorDailyAppointments(req.user.id);

  return res.status(200).json({
    success: true,
    message: "Daily appointments retrieved successfully.",
    data: {
      date: localDate,
      timezone,
      total: appointments.length,
      appointments: appointments.map((appointment) => ({
        id: appointment._id.toString(),
        patientName: appointment.patientId?.fullName || "Patient information unavailable",
        scheduledAt: appointment.scheduledAt,
        durationMinutes: appointment.durationMinutes,
        type: appointment.type,
        status: appointment.status,
        ...(appointment.reason ? { reason: appointment.reason } : {}),
      })),
    },
  });
};

export const getDoctorUpcomingAppointmentsController = async (req, res) => {
  const parsedQuery = doctorUpcomingAppointmentsQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid upcoming appointments query.",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const result = await getDoctorUpcomingAppointments({
    doctorId: req.user.id,
    ...parsedQuery.data,
  });
  return res.status(200).json({
    success: true,
    message: "Upcoming consultations retrieved successfully.",
    data: {
      fromDate: result.fromDate,
      timezone: result.timezone,
      appointments: result.appointments.map((appointment) => ({
        id: appointment._id.toString(),
        patientName: appointment.patientId?.fullName || "Patient information unavailable",
        scheduledAt: appointment.scheduledAt,
        durationMinutes: appointment.durationMinutes,
        type: appointment.type,
        status: appointment.status,
      })),
      pagination: result.pagination,
    },
  });
};

export const getDoctorPatientStatisticsController = async (req, res) => {
  const result = await getDoctorPatientStatistics(req.user.id);
  return res.status(200).json({
    success: true,
    message: "Doctor patient statistics retrieved successfully.",
    data: {
      statistics: result.statistics,
      dateRanges: {
        totalAppointments: "all_time_all_statuses",
        completedAppointments: "all_time_completed_status",
        cancelledAppointments: "all_time_cancelled_status",
        upcomingAppointments: "after_today_local_pending_or_confirmed",
        upcomingFromDate: result.upcomingFromDate,
        timezone: result.timezone,
      },
    },
  });
};

export const getDoctorRecentActivityController = async (req, res) => {
  const parsedQuery = doctorRecentActivityQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid recent activity query.",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const result = await getDoctorRecentActivity({
    doctorId: req.user.id,
    limit: parsedQuery.data.limit,
  });
  return res.status(200).json({
    success: true,
    message: "Recent activity retrieved successfully.",
    data: {
      timezone: result.timezone,
      limit: parsedQuery.data.limit,
      activities: result.activities,
    },
  });
};

export const getDoctorAppointmentsController = async (req, res) => {
  const parsedQuery = doctorAppointmentsQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointments query.",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const result = await getDoctorAppointments({
    doctorId: req.user.id,
    ...parsedQuery.data,
  });

  return res.status(200).json({
    success: true,
    message: "Appointments retrieved successfully.",
    data: {
      timezone: result.timezone,
      appointments: result.appointments.map(serializeDoctorAppointment),
      pagination: result.pagination,
    },
  });
};

export const getDoctorAppointmentByIdController = async (req, res) => {
  const parsedParams = appointmentIdSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });
  if (!parsedParams.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment ID.",
    });
  }

  const result = await getDoctorAppointmentById({
    doctorId: req.user.id,
    appointmentId: parsedParams.data.appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: "Appointment retrieved successfully.",
    data: {
      timezone: result.timezone,
      appointment: serializeDoctorAppointment(result.appointment),
    },
  });
};

export const confirmDoctorAppointmentController = async (req, res) => {
  const parsedParams = appointmentIdSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });
  if (!parsedParams.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment ID.",
    });
  }

  const result = await confirmDoctorAppointment({
    doctorId: req.user.id,
    appointmentId: parsedParams.data.appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: result.alreadyProcessed
      ? "Appointment is already confirmed."
      : "Appointment confirmed successfully.",
    data: {
      timezone: result.timezone,
      appointment: serializeDoctorAppointment(result.appointment),
    },
  });
};

export const cancelDoctorAppointmentController = async (req, res) => {
  const parsedParams = appointmentIdSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });
  if (!parsedParams.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment ID.",
    });
  }

  const result = await cancelDoctorAppointment({
    doctorId: req.user.id,
    appointmentId: parsedParams.data.appointmentId,
    cancellationReason: req.body.cancellationReason,
  });

  return res.status(200).json({
    success: true,
    message: "Appointment cancelled successfully.",
    data: {
      timezone: result.timezone,
      appointment: serializeDoctorAppointment(result.appointment),
    },
  });
};

export const completeDoctorAppointmentController = async (req, res) => {
  const parsedParams = appointmentIdSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });
  if (!parsedParams.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment ID.",
    });
  }

  const result = await completeDoctorAppointment({
    doctorId: req.user.id,
    appointmentId: parsedParams.data.appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: result.alreadyProcessed
      ? "Appointment is already completed."
      : "Appointment completed successfully.",
    data: {
      timezone: result.timezone,
      appointment: serializeDoctorAppointment(result.appointment),
    },
  });
};

export const markDoctorAppointmentNoShowController = async (req, res) => {
  const parsedParams = appointmentIdSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });
  if (!parsedParams.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment ID.",
    });
  }

  const result = await markDoctorAppointmentNoShow({
    doctorId: req.user.id,
    appointmentId: parsedParams.data.appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: result.alreadyProcessed
      ? "Appointment is already marked as a no-show."
      : "Appointment marked as a no-show.",
    data: {
      timezone: result.timezone,
      appointment: serializeDoctorAppointment(result.appointment),
    },
  });
};

export const createAppointmentController = async (req, res) => {
  // The authenticated session determines the patient.
  const appointment = await createAppointment({
    patientId: req.user.id,
    doctorId: req.body.doctorId,
    scheduledAt: req.body.scheduledAt,
    type: req.body.type,
    reason: req.body.reason,
  });

  res.status(201).json({
    success: true,
    message: "Appointment booked successfully.",
    data: {
      appointment: {
        id: appointment._id.toString(),
        doctorId: appointment.doctorId.toString(),
        scheduledAt: appointment.scheduledAt,
        durationMinutes: appointment.durationMinutes,
        type: appointment.type,
        status: appointment.status,
        createdAt: appointment.createdAt,
      },
    },
  });
};

export const getUpcomingPatientAppointmentsController = async (
  req,
  res
) => {
  const appointments = await getUpcomingPatientAppointments(req.user.id);

  res.status(200).json({
    success: true,
    message: "Upcoming appointments retrieved successfully.",
    data: {
      appointments: appointments.map((appointment) => ({
        id: appointment._id.toString(),
        doctor: appointment.doctorId
          ? {
              id: appointment.doctorId._id.toString(),
              name: appointment.doctorId.fullName,
              designation: appointment.doctorId.designation,
            }
          : null,
        scheduledAt: appointment.scheduledAt,
        durationMinutes: appointment.durationMinutes,
        type: appointment.type,
        status: appointment.status,
      })),
    },
  });
};

export const getPatientAppointmentHistoryController = async (req, res) => {
  const parsedQuery = appointmentHistoryQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment history query.",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const result = await getPatientAppointmentHistory({
    patientId: req.user.id,
    ...parsedQuery.data,
  });
  return res.status(200).json({
    success: true,
    message: "Appointment history retrieved successfully.",
    data: {
      appointments: result.appointments.map((appointment) => ({
        id: appointment._id.toString(),
        doctor: appointment.doctorId
          ? {
              id: appointment.doctorId._id.toString(),
              name: appointment.doctorId.fullName,
              designation: appointment.doctorId.designation,
            }
          : null,
        scheduledAt: appointment.scheduledAt,
        durationMinutes: appointment.durationMinutes,
        type: appointment.type,
        status: appointment.status,
        cancellationReason: appointment.status === APPOINTMENT_STATUS.CANCELLED ? appointment.cancellationReason || "" : "",
        cancelledAt: appointment.status === APPOINTMENT_STATUS.CANCELLED ? appointment.cancelledAt : null,
      })),
      pagination: result.pagination,
    },
  });
};

export const getPatientAppointmentByIdController = async (req, res) => {
  const parsedParams = appointmentIdSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });
  if (!parsedParams.success) {
    return res.status(400).json({ success: false, message: "Invalid appointment ID." });
  }

  const appointment = await getPatientAppointmentById({
    patientId: req.user.id,
    appointmentId: parsedParams.data.appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: "Appointment retrieved successfully.",
    data: {
      appointment: {
        id: appointment._id.toString(),
        doctor: appointment.doctorId
          ? {
              id: appointment.doctorId._id.toString(),
              name: appointment.doctorId.fullName,
              designation: appointment.doctorId.designation,
            }
          : null,
        scheduledAt: appointment.scheduledAt,
        durationMinutes: appointment.durationMinutes,
        type: appointment.type,
        status: appointment.status,
        reason: appointment.reason || "",
        cancellationReason: appointment.status === APPOINTMENT_STATUS.CANCELLED ? appointment.cancellationReason || "" : "",
        cancelledAt: appointment.status === APPOINTMENT_STATUS.CANCELLED ? appointment.cancelledAt : null,
        createdAt: appointment.createdAt,
      },
    },
  });
};

export const reschedulePatientAppointmentController = async (req, res) => {
  const parsedParams = appointmentIdSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });
  if (!parsedParams.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment ID.",
    });
  }

  const result = await reschedulePatientAppointment({
    patientId: req.user.id,
    appointmentId: parsedParams.data.appointmentId,
    scheduledAt: req.body.scheduledAt,
  });
  const { appointment, timezone } = result;

  return res.status(200).json({
    success: true,
    message: "Appointment rescheduled successfully.",
    data: {
      appointment: {
        id: appointment._id.toString(),
        doctorId: appointment.doctorId.toString(),
        scheduledAt: appointment.scheduledAt,
        durationMinutes: appointment.durationMinutes,
        type: appointment.type,
        status: appointment.status,
        updatedAt: appointment.updatedAt,
      },
      timezone,
    },
  });
};

export const cancelPatientAppointmentController = async (req, res) => {
  const parsedParams = appointmentIdSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });
  if (!parsedParams.success) {
    return res.status(400).json({ success: false, message: "Invalid appointment ID." });
  }

  const appointment = await cancelPatientAppointment({
    patientId: req.user.id,
    appointmentId: parsedParams.data.appointmentId,
    cancellationReason: req.body.cancellationReason,
  });

  return res.status(200).json({
    success: true,
    message: "Appointment cancelled successfully.",
    data: {
      appointment: {
        id: appointment._id.toString(),
        scheduledAt: appointment.scheduledAt,
        status: appointment.status,
        cancelledAt: appointment.cancelledAt,
      },
    },
  });
};

export const getPatientAppointmentStatisticsController = async (
  req,
  res
) => {
  const statistics = await getPatientAppointmentStatistics(req.user.id);

  res.status(200).json({
    success: true,
    message: "Appointment statistics retrieved successfully.",
    data: { statistics },
  });
};

export const getPatientRecentActivityController = async (req, res) => {
  const activities = await getPatientRecentActivity(req.user.id);

  res.status(200).json({
    success: true,
    message: "Recent activity retrieved successfully.",
    data: { activities },
  });
};
