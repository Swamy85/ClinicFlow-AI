import {
  createClinicalNote,
  getConsultationWorkspace,
  getVitalsHistory,
  recordVitals,
  releaseClinicalNote,
  releaseConsultation,
  saveDiagnosis,
  saveFollowUp,
  saveSymptoms,
  saveTreatmentPlan,
  updateClinicalNote,
} from "../services/consultation.service.js";
import {
  appointmentIdSchema,
} from "../validators/appointment.validators.js";
import {
  consultationNoteParamsSchema,
} from "../validators/consultation.validators.js";

const parseAppointmentId = (req, res) => {
  const parsed = appointmentIdSchema.safeParse({
    appointmentId: req.params.appointmentId,
  });

  if (!parsed.success) {
    res.status(400).json({ success: false, message: "Invalid appointment ID." });
    return null;
  }

  return parsed.data.appointmentId;
};

export const getConsultationWorkspaceController = async (req, res) => {
  const appointmentId = parseAppointmentId(req, res);
  if (!appointmentId) return undefined;

  const data = await getConsultationWorkspace({
    doctorId: req.user.id,
    appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: "Consultation workspace retrieved successfully.",
    data,
  });
};

export const getConsultationVitalsController = async (req, res) => {
  const appointmentId = parseAppointmentId(req, res);
  if (!appointmentId) return undefined;

  const data = await getVitalsHistory({
    doctorId: req.user.id,
    appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: "Vitals history retrieved successfully.",
    data,
  });
};

export const recordVitalsController = async (req, res) => {
  const appointmentId = parseAppointmentId(req, res);
  if (!appointmentId) return undefined;

  const vitals = await recordVitals({
    doctorId: req.user.id,
    appointmentId,
    measurement: req.body,
  });

  return res.status(201).json({
    success: true,
    message: "Vital measurements recorded successfully.",
    data: { vitals },
  });
};

export const saveSymptomsController = async (req, res) => {
  const appointmentId = parseAppointmentId(req, res);
  if (!appointmentId) return undefined;

  const consultation = await saveSymptoms({
    doctorId: req.user.id,
    appointmentId,
    data: req.body,
  });

  return res.status(200).json({
    success: true,
    message: "Symptoms saved successfully.",
    data: { consultation },
  });
};

export const saveDiagnosisController = async (req, res) => {
  const appointmentId = parseAppointmentId(req, res);
  if (!appointmentId) return undefined;

  const consultation = await saveDiagnosis({
    doctorId: req.user.id,
    appointmentId,
    data: req.body,
  });

  return res.status(200).json({
    success: true,
    message: "Diagnosis saved successfully.",
    data: { consultation },
  });
};

export const saveTreatmentPlanController = async (req, res) => {
  const appointmentId = parseAppointmentId(req, res);
  if (!appointmentId) return undefined;

  const consultation = await saveTreatmentPlan({
    doctorId: req.user.id,
    appointmentId,
    data: req.body,
  });

  return res.status(200).json({
    success: true,
    message: "Treatment plan saved successfully.",
    data: { consultation },
  });
};

export const saveFollowUpController = async (req, res) => {
  const appointmentId = parseAppointmentId(req, res);
  if (!appointmentId) return undefined;

  const consultation = await saveFollowUp({
    doctorId: req.user.id,
    appointmentId,
    data: req.body,
  });

  return res.status(200).json({
    success: true,
    message: "Follow-up recommendation saved successfully.",
    data: { consultation },
  });
};

export const createClinicalNoteController = async (req, res) => {
  const appointmentId = parseAppointmentId(req, res);
  if (!appointmentId) return undefined;

  const note = await createClinicalNote({
    doctorId: req.user.id,
    appointmentId,
    data: req.body,
  });

  return res.status(201).json({
    success: true,
    message: "Clinical note saved successfully.",
    data: { note },
  });
};

export const updateClinicalNoteController = async (req, res) => {
  const parsed = consultationNoteParamsSchema.safeParse({
    appointmentId: req.params.appointmentId,
    noteId: req.params.noteId,
  });

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment or clinical note ID.",
    });
  }

  const note = await updateClinicalNote({
    doctorId: req.user.id,
    appointmentId: parsed.data.appointmentId,
    noteId: parsed.data.noteId,
    data: req.body,
  });

  return res.status(200).json({
    success: true,
    message: "Clinical note updated successfully.",
    data: { note },
  });
};

export const releaseConsultationController = async (req, res) => {
  const appointmentId = parseAppointmentId(req, res);
  if (!appointmentId) return undefined;

  const consultation = await releaseConsultation({
    doctorId: req.user.id,
    appointmentId,
  });

  return res.status(200).json({
    success: true,
    message: "Consultation released to the patient portal.",
    data: { consultation },
  });
};

export const releaseClinicalNoteController = async (req, res) => {
  const parsed = consultationNoteParamsSchema.safeParse({
    appointmentId: req.params.appointmentId,
    noteId: req.params.noteId,
  });

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid appointment or clinical note ID.",
    });
  }

  const note = await releaseClinicalNote({
    doctorId: req.user.id,
    appointmentId: parsed.data.appointmentId,
    noteId: parsed.data.noteId,
  });

  return res.status(200).json({
    success: true,
    message: "Clinical note released to the patient portal.",
    data: { note },
  });
};
