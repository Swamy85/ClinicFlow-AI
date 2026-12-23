import {
  bookAppointmentForPatient,
  checkInAppointment,
  getReceptionistAppointmentById,
  getReceptionistDoctorAvailability,
  listReceptionistAppointments,
  listReceptionistDoctors,
  rescheduleAppointmentForReception,
} from "../services/receptionistAppointment.service.js";
import {
  getAdministrativePatientDetails,
  registerPatientByReceptionist,
  searchPatientsForReception,
} from "../services/receptionistPatient.service.js";
import {
  listReceptionistQueue,
  updateReceptionistQueueStatus,
} from "../services/receptionistQueue.service.js";
import {
  getCommunicationOptions,
  getPatientCommunicationHistory,
  sendReceptionistCommunication,
} from "../services/receptionistCommunication.service.js";
import { getReceptionistDashboard } from "../services/receptionistDashboard.service.js";
import {
  receptionistAppointmentListQuerySchema,
  receptionistAvailabilityQuerySchema,
  receptionistCommunicationHistoryQuerySchema,
  receptionistPatientSearchQuerySchema,
  receptionistQueueListQuerySchema,
  receptionistQueueStatusSchema,
  receptionistRescheduleSchema,
  receptionistPatientIdSchema,
  receptionistAppointmentIdSchema,
  receptionistQueueEntryIdSchema,
} from "../validators/receptionist.validators.js";

const validationErrorResponse = (res, error) =>
  res.status(400).json({
    success: false,
    message: "Request validation failed",
    errors: error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });

const parseQuery = (schema, query, res) => {
  const parsed = schema.safeParse(query);
  if (!parsed.success) {
    validationErrorResponse(res, parsed.error);
    return null;
  }
  return parsed.data;
};

const parseParam = (schema, params, res) => {
  const parsed = schema.safeParse(params);
  if (!parsed.success) {
    validationErrorResponse(res, parsed.error);
    return null;
  }
  return parsed.data;
};

export const getReceptionistDashboardController = async (req, res) => {
  const data = await getReceptionistDashboard({ staffId: req.user.id });

  return res.status(200).json({
    success: true,
    message: "Receptionist dashboard retrieved successfully.",
    data,
  });
};

export const registerPatientController = async (req, res) => {
  try {
    const data = await registerPatientByReceptionist({
      staffId: req.user.id,
      ...req.body,
    });

    return res.status(201).json({
      success: true,
      message: data.verificationEmailSent
        ? "Patient registered successfully. A verification email has been sent."
        : "Patient registered successfully, but the verification email could not be sent.",
      data,
    });
  } catch (error) {
    if (error.statusCode === 409 && error.details?.candidates) {
      return res.status(409).json({
        success: false,
        message: error.message,
        code: error.details.code,
        data: { candidates: error.details.candidates },
      });
    }
    throw error;
  }
};

export const searchPatientsController = async (req, res) => {
  const query = parseQuery(
    receptionistPatientSearchQuerySchema,
    req.query,
    res
  );
  if (!query) return undefined;

  const data = await searchPatientsForReception(query);

  return res.status(200).json({
    success: true,
    message: "Patients retrieved successfully.",
    data,
  });
};

export const getPatientDetailsController = async (req, res) => {
  const params = parseParam(receptionistPatientIdSchema, req.params, res);
  if (!params) return undefined;

  const data = await getAdministrativePatientDetails(params.patientId);

  return res.status(200).json({
    success: true,
    message: "Patient administrative details retrieved successfully.",
    data,
  });
};

export const listAppointmentsController = async (req, res) => {
  const query = parseQuery(
    receptionistAppointmentListQuerySchema,
    req.query,
    res
  );
  if (!query) return undefined;

  const data = await listReceptionistAppointments(query);

  return res.status(200).json({
    success: true,
    message: "Appointments retrieved successfully.",
    data,
  });
};

export const getAppointmentController = async (req, res) => {
  const params = parseParam(
    receptionistAppointmentIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const data = await getReceptionistAppointmentById(params.appointmentId);

  return res.status(200).json({
    success: true,
    message: "Appointment retrieved successfully.",
    data,
  });
};

export const listDoctorsController = async (req, res) => {
  const parsed = receptionistPatientSearchQuerySchema
    .pick({ page: true, limit: true })
    .safeParse({
      page: req.query.page,
      limit: req.query.limit,
    });
  if (!parsed.success) {
    return validationErrorResponse(res, parsed.error);
  }

  const search =
    typeof req.query.search === "string" ? req.query.search.trim() : "";
  if (search.length > 80) {
    return res.status(400).json({
      success: false,
      message: "Request validation failed",
      errors: [{ field: "search", message: "Search cannot exceed 80 characters." }],
    });
  }

  const data = await listReceptionistDoctors({
    search,
    page: parsed.data.page,
    limit: Math.min(parsed.data.limit, 24),
  });

  return res.status(200).json({
    success: true,
    message: "Doctors retrieved successfully.",
    data,
  });
};

export const getDoctorAvailabilityController = async (req, res) => {
  const params = parseParam(
    receptionistPatientIdSchema,
    { patientId: req.params.doctorId },
    res
  );
  if (!params) return undefined;

  const query = parseQuery(
    receptionistAvailabilityQuerySchema,
    req.query,
    res
  );
  if (!query) return undefined;

  const availability = await getReceptionistDoctorAvailability({
    doctorId: req.params.doctorId,
    date: query.date,
  });

  return res.status(200).json({
    success: true,
    message: "Doctor availability retrieved successfully.",
    data: { availability },
  });
};

export const bookAppointmentController = async (req, res) => {
  const data = await bookAppointmentForPatient({
    staffId: req.user.id,
    ...req.body,
  });

  return res.status(201).json({
    success: true,
    message: "Appointment booked successfully.",
    data,
  });
};

export const checkInAppointmentController = async (req, res) => {
  const params = parseParam(
    receptionistAppointmentIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const data = await checkInAppointment({
    staffId: req.user.id,
    appointmentId: params.appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: "Patient checked in successfully.",
    data,
  });
};

export const rescheduleAppointmentController = async (req, res) => {
  const params = parseParam(
    receptionistAppointmentIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const data = await rescheduleAppointmentForReception({
    staffId: req.user.id,
    appointmentId: params.appointmentId,
    scheduledAt: req.body.scheduledAt,
  });

  return res.status(200).json({
    success: true,
    message: "Appointment rescheduled successfully.",
    data,
  });
};

export const listQueueController = async (req, res) => {
  const query = parseQuery(
    receptionistQueueListQuerySchema,
    req.query,
    res
  );
  if (!query) return undefined;

  const data = await listReceptionistQueue(query);

  return res.status(200).json({
    success: true,
    message: "Waiting queue retrieved successfully.",
    data,
  });
};

export const updateQueueStatusController = async (req, res) => {
  const params = parseParam(
    receptionistQueueEntryIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const body = receptionistQueueStatusSchema.safeParse(req.body);
  if (!body.success) {
    return validationErrorResponse(res, body.error);
  }

  const data = await updateReceptionistQueueStatus({
    staffId: req.user.id,
    queueEntryId: params.queueEntryId,
    status: body.data.status,
    removedReason: body.data.removedReason,
  });

  return res.status(200).json({
    success: true,
    message: "Queue status updated successfully.",
    data,
  });
};

export const getCommunicationOptionsController = async (req, res) => {
  const data = getCommunicationOptions();

  return res.status(200).json({
    success: true,
    message: "Communication options retrieved successfully.",
    data,
  });
};

export const sendCommunicationController = async (req, res) => {
  const data = await sendReceptionistCommunication({
    staffId: req.user.id,
    ...req.body,
  });

  return res.status(data.duplicate ? 200 : 201).json({
    success: true,
    message: data.duplicate
      ? "An existing delivery attempt is recorded; its current status is shown."
      : "Message sent successfully.",
    data,
  });
};

export const getCommunicationHistoryController = async (req, res) => {
  const query = parseQuery(
    receptionistCommunicationHistoryQuerySchema,
    req.query,
    res
  );
  if (!query) return undefined;

  const data = await getPatientCommunicationHistory(query);

  return res.status(200).json({
    success: true,
    message: "Communication history retrieved successfully.",
    data,
  });
};
