import {
  clearPatientEmergencyContact,
  clearPatientProfilePhoto,
  getPatientProfilePhoto,
  getPatientMedicalHistory,
  getPatientAllergies,
  getPatientConditions,
  getPatientEmergencyContact,
  savePatientProfilePhoto,
  savePatientEmergencyContact,
  updatePatientProfile,
} from "../services/patient.service.js";
import { getPatientVisitHistory } from "../services/appointment.service.js";
import { visitHistoryQuerySchema } from "../validators/appointment.validators.js";
import { getPatientVisibleClinicalNotes } from "../services/clinicalNotes.service.js";
import { clinicalNotesQuerySchema } from "../validators/clinicalNotes.validators.js";
import { serializePatientConsultation } from "../services/consultation.service.js";

export const getMyClinicalNotes = async (req, res) => {
  const parsedQuery = clinicalNotesQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid clinical notes query.",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const result = await getPatientVisibleClinicalNotes({
    patientId: req.user.id,
    ...parsedQuery.data,
  });
  return res.status(200).json({
    success: true,
    message: "Clinical notes retrieved successfully.",
    data: result,
  });
};

export const getMyVisitHistory = async (req, res) => {
  const parsedQuery = visitHistoryQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid visit history query.",
      errors: parsedQuery.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
    });
  }

  const result = await getPatientVisitHistory({
    patientId: req.user.id,
    ...parsedQuery.data,
  });
  return res.status(200).json({
    success: true,
    message: "Visit history retrieved successfully.",
    data: {
      visits: result.visits.map((visit) => ({
        id: visit._id.toString(),
        visitSource: "completed_appointment",
        doctor: visit.doctorId
          ? { name: visit.doctorId.fullName, designation: visit.doctorId.designation }
          : null,
        visitedAt: visit.scheduledAt,
        durationMinutes: visit.durationMinutes,
        type: visit.type,
        status: visit.status,
        consultation: serializePatientConsultation(visit.consultation),
      })),
      pagination: result.pagination,
    },
  });
};

export const getMyConditions = async (req, res) => {
  const conditions = await getPatientConditions(req.user.id);
  return res.status(200).json({
    success: true,
    message: "Existing conditions retrieved successfully.",
    data: { conditions },
  });
};

export const getMyAllergies = async (req, res) => {
  const allergies = await getPatientAllergies(req.user.id);
  return res.status(200).json({
    success: true,
    message: "Allergies retrieved successfully.",
    data: { allergies },
  });
};

export const getMyMedicalHistory = async (req, res) => {
  const medicalHistory = await getPatientMedicalHistory(req.user.id);
  return res.status(200).json({
    success: true,
    message: "Medical history retrieved successfully.",
    data: { medicalHistory },
  });
};

export const updateMyProfile = async (req, res) => {
  const user = await updatePatientProfile(req.user.id, req.body);
  return res.status(200).json({
    success: true,
    message: "Profile updated successfully.",
    data: { user },
  });
};

export const getMyProfilePhoto = async (req, res) => {
  const photo = await getPatientProfilePhoto(req.user.id);
  return res.status(200).json({ success: true, data: { photo } });
};

export const uploadMyProfilePhoto = async (req, res) => {
  const photo = await savePatientProfilePhoto(req.user.id, req.file);
  return res.status(200).json({ success: true, message: "Profile photo saved.", data: { photo } });
};

export const deleteMyProfilePhoto = async (req, res) => {
  await clearPatientProfilePhoto(req.user.id);
  return res.status(200).json({ success: true, message: "Profile photo removed.", data: { photo: null } });
};

export const getMyEmergencyContact = async (req, res) => {
  const emergencyContact = await getPatientEmergencyContact(req.user.id);

  return res.status(200).json({
    success: true,
    message: "Emergency contact retrieved successfully.",
    data: { emergencyContact },
  });
};

export const updateMyEmergencyContact = async (req, res) => {
  const emergencyContact = await savePatientEmergencyContact(
    req.user.id,
    req.body
  );

  return res.status(200).json({
    success: true,
    message: "Emergency contact saved successfully.",
    data: { emergencyContact },
  });
};

export const deleteMyEmergencyContact = async (req, res) => {
  const emergencyContact = await clearPatientEmergencyContact(req.user.id);

  return res.status(200).json({
    success: true,
    message: "Emergency contact removed successfully.",
    data: { emergencyContact },
  });
};
