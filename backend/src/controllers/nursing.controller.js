import {
  amendNursingNote,
  checkInForNursing,
  createNursingNote,
  getNurseDashboard,
  getNursingWorkspace,
  listNurseAssignments,
  listNursingCheckInCandidates,
  listNursingNotes,
  listNursingVitals,
  recordNursingVitals,
} from "../services/nursing.service.js";
import {
  nursingAppointmentIdSchema,
  nursingCandidateQuerySchema,
  nursingListQuerySchema,
  nursingNoteParamsSchema,
} from "../validators/nursing.validators.js";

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

const parseParams = (schema, params, res) => {
  const parsed = schema.safeParse(params);
  if (!parsed.success) {
    validationErrorResponse(res, parsed.error);
    return null;
  }
  return parsed.data;
};

export const getNurseDashboardController = async (req, res) => {
  const data = await getNurseDashboard({ nurseId: req.user.id });

  return res.status(200).json({
    success: true,
    message: "Nursing dashboard retrieved successfully.",
    data,
  });
};

export const listNurseAssignmentsController = async (req, res) => {
  const query = parseQuery(nursingListQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listNurseAssignments({
    nurseId: req.user.id,
    ...query,
  });

  return res.status(200).json({
    success: true,
    message: "Assigned patients retrieved successfully.",
    data,
  });
};

export const listNursingCheckInCandidatesController = async (req, res) => {
  const query = parseQuery(nursingCandidateQuerySchema, req.query, res);
  if (!query) return undefined;

  const data = await listNursingCheckInCandidates(query);

  return res.status(200).json({
    success: true,
    message: "Eligible patients retrieved successfully.",
    data,
  });
};

export const nursingCheckInController = async (req, res) => {
  const params = parseParams(
    nursingAppointmentIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const data = await checkInForNursing({
    nurseId: req.user.id,
    appointmentId: params.appointmentId,
  });

  return res.status(data.alreadyCheckedIn ? 200 : 201).json({
    success: true,
    message: data.alreadyCheckedIn
      ? "This patient is already assigned to you."
      : "Patient checked in to the nursing workflow successfully.",
    data,
  });
};

export const getNursingWorkspaceController = async (req, res) => {
  const params = parseParams(
    nursingAppointmentIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const data = await getNursingWorkspace({
    nurseId: req.user.id,
    appointmentId: params.appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: "Nursing patient workspace retrieved successfully.",
    data,
  });
};

export const listNursingVitalsController = async (req, res) => {
  const params = parseParams(
    nursingAppointmentIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const data = await listNursingVitals({
    nurseId: req.user.id,
    appointmentId: params.appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: "Vitals history retrieved successfully.",
    data,
  });
};

export const recordNursingVitalsController = async (req, res) => {
  const params = parseParams(
    nursingAppointmentIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const data = await recordNursingVitals({
    nurseId: req.user.id,
    appointmentId: params.appointmentId,
    measurement: req.body,
  });

  return res.status(201).json({
    success: true,
    message: "Vitals recorded successfully.",
    data,
  });
};

export const listNursingNotesController = async (req, res) => {
  const params = parseParams(
    nursingAppointmentIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const data = await listNursingNotes({
    nurseId: req.user.id,
    appointmentId: params.appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: "Nursing notes retrieved successfully.",
    data,
  });
};

export const createNursingNoteController = async (req, res) => {
  const params = parseParams(
    nursingAppointmentIdSchema,
    req.params,
    res
  );
  if (!params) return undefined;

  const data = await createNursingNote({
    nurseId: req.user.id,
    appointmentId: params.appointmentId,
    content: req.body.content,
  });

  return res.status(201).json({
    success: true,
    message: "Nursing note added successfully.",
    data,
  });
};

export const amendNursingNoteController = async (req, res) => {
  const params = parseParams(nursingNoteParamsSchema, req.params, res);
  if (!params) return undefined;

  const data = await amendNursingNote({
    nurseId: req.user.id,
    appointmentId: params.appointmentId,
    noteId: params.noteId,
    content: req.body.content,
    reason: req.body.reason,
  });

  return res.status(200).json({
    success: true,
    message: "Nursing note amendment added successfully.",
    data,
  });
};
