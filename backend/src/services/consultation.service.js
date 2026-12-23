import mongoose from "mongoose";

import Appointment from "../models/Appointment.js";
import Allergy from "../models/Allergy.js";
import ClinicalNote from "../models/ClinicalNote.js";
import Consultation from "../models/Consultation.js";
import DoctorAvailability from "../models/DoctorAvailability.js";
import MedicalCondition from "../models/MedicalCondition.js";
import MedicalHistory from "../models/MedicalHistory.js";
import User from "../models/User.js";
import Vitals from "../models/Vitals.js";
import logger from "../config/logger.js";

import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import { USER_ROLES } from "../constants/roles.js";
import {
  CONSULTATION_INELIGIBLE_MESSAGE,
  CONSULTATION_NOT_STARTED_MESSAGE,
  VITAL_UNITS,
} from "../constants/consultation.js";

const DEFAULT_TIMEZONE = "Asia/Kolkata";
const READABLE_STATUSES = [
  APPOINTMENT_STATUS.PENDING,
  APPOINTMENT_STATUS.CONFIRMED,
  APPOINTMENT_STATUS.COMPLETED,
];
const DOCUMENTABLE_STATUSES = [
  APPOINTMENT_STATUS.PENDING,
  APPOINTMENT_STATUS.CONFIRMED,
  APPOINTMENT_STATUS.COMPLETED,
];

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidId = (value) =>
  typeof value === "string" && mongoose.isValidObjectId(value);

const toObjectId = (value) => new mongoose.Types.ObjectId(value);

const normalizeId = (value) => {
  if (!value) return null;
  const raw = value._id || value;
  return raw ? String(raw) : null;
};

const serializeDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const serializeDateOnly = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
};

const parseDateOnly = (value) => new Date(`${value}T00:00:00.000Z`);

const calculateAge = (dateOfBirth, now = new Date()) => {
  if (!dateOfBirth) return null;
  const birth = dateOfBirth instanceof Date ? dateOfBirth : new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime()) || birth > now) return null;

  let age = now.getUTCFullYear() - birth.getUTCFullYear();
  const monthDifference = now.getUTCMonth() - birth.getUTCMonth();
  if (
    monthDifference < 0 ||
    (monthDifference === 0 && now.getUTCDate() < birth.getUTCDate())
  ) {
    age -= 1;
  }
  return age >= 0 ? age : null;
};

const deriveBmi = (heightCm, weightKg) => {
  if (
    typeof heightCm !== "number" ||
    typeof weightKg !== "number" ||
    heightCm <= 0 ||
    weightKg <= 0
  ) {
    return null;
  }

  const heightMetres = heightCm / 100;
  const bmi = weightKg / (heightMetres * heightMetres);
  return Number.isFinite(bmi) ? Math.round(bmi * 10) / 10 : null;
};

const getDoctorTimezone = async (doctorId) => {
  const availability = await DoctorAvailability.findOne({
    doctorId: toObjectId(doctorId),
  })
    .select("timezone")
    .lean();

  const timezone = availability?.timezone || DEFAULT_TIMEZONE;

  try {
    // Validate the IANA zone before it is returned or used for a business rule.
    new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date());
  } catch {
    throw createServiceError("Doctor timezone configuration is invalid.", 500);
  }

  return timezone;
};

const getLocalDate = (date, timezone) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
};

const serializeMedicalHistory = (record) => ({
  id: String(record._id),
  category: record.category,
  title: record.title,
  description: record.description || "",
  occurredAt: serializeDate(record.occurredAt),
  recordedAt: serializeDate(record.createdAt),
});

const serializeCondition = (record) => ({
  id: String(record._id),
  name: record.name,
  category: record.category || null,
  description: record.description || "",
  diagnosedAt: serializeDate(record.diagnosedAt),
  status: record.status || null,
  severity: record.severity || null,
  notes: record.notes || "",
  recordedAt: serializeDate(record.createdAt),
});

const serializeAllergy = (record) => ({
  id: String(record._id),
  name: record.name,
  category: record.category || null,
  reaction: record.reaction || "",
  severity: record.severity || null,
  identifiedAt: serializeDate(record.identifiedAt),
  notes: record.notes || "",
  status: record.status || null,
  recordedAt: serializeDate(record.createdAt),
});

const serializeVisit = (record) => ({
  id: String(record._id),
  doctorName: record.doctorId?.fullName || null,
  doctorDesignation: record.doctorId?.designation || null,
  scheduledAt: serializeDate(record.scheduledAt),
  durationMinutes: record.durationMinutes,
  type: record.type,
  status: record.status,
});

const serializeVitals = (record, currentConsultationId = null) => ({
  id: String(record._id),
  measuredAt: serializeDate(record.measuredAt),
  systolicPressure: record.systolicPressure ?? null,
  diastolicPressure: record.diastolicPressure ?? null,
  heartRate: record.heartRate ?? null,
  respiratoryRate: record.respiratoryRate ?? null,
  temperatureCelsius: record.temperatureCelsius ?? null,
  oxygenSaturation: record.oxygenSaturation ?? null,
  heightCm: record.heightCm ?? null,
  weightKg: record.weightKg ?? null,
  bmi: record.bmi ?? null,
  notes: record.notes || "",
  recordedAt: serializeDate(record.createdAt),
  recordedBy: normalizeId(record.recordedBy) || normalizeId(record.doctorId),
  recordedByRole: record.recordedByRole || "doctor",
  source: record.source || "consultation",
  nursingAssignmentId: normalizeId(record.nursingAssignmentId),
  isCurrentConsultation: Boolean(
    currentConsultationId &&
      normalizeId(record.consultationId) === String(currentConsultationId)
  ),
  units: { ...VITAL_UNITS, ...(record.units || {}) },
});

const serializeClinicalNote = (note) => ({
  id: String(note._id),
  content: note.content,
  status: note.status || "draft",
  createdAt: serializeDate(note.createdAt),
  updatedAt: serializeDate(note.updatedAt),
  authoredBy: normalizeId(note.doctorId),
  releasedAt: serializeDate(note.releasedAt),
  releasedBy: normalizeId(note.releasedBy),
  isReleased: Boolean(note.releasedAt),
});

const serializeSection = (section = {}) => ({
  chiefComplaint: section.chiefComplaint || "",
  description: section.description || "",
  duration: section.duration || "",
  onset: section.onset || "",
  details: section.details || "",
  status: section.status || "draft",
  recordedBy: normalizeId(section.recordedBy),
  recordedAt: serializeDate(section.recordedAt),
  updatedAt: serializeDate(section.updatedAt),
});

const serializeDiagnosis = (section = {}) => ({
  primaryDiagnosis: section.primaryDiagnosis || "",
  secondaryDiagnosis: section.secondaryDiagnosis || "",
  description: section.description || "",
  status: section.status || "draft",
  recordedBy: normalizeId(section.recordedBy),
  recordedAt: serializeDate(section.recordedAt),
  updatedAt: serializeDate(section.updatedAt),
});

const serializeTreatmentPlan = (section = {}) => ({
  instructions: section.instructions || "",
  notes: section.notes || "",
  status: section.status || "draft",
  recordedBy: normalizeId(section.recordedBy),
  recordedAt: serializeDate(section.recordedAt),
  updatedAt: serializeDate(section.updatedAt),
});

const serializeFollowUp = (section = {}) => ({
  date: serializeDateOnly(section.date),
  note: section.note || "",
  timezone: section.timezone || null,
  recordedBy: normalizeId(section.recordedBy),
  recordedAt: serializeDate(section.recordedAt),
  updatedAt: serializeDate(section.updatedAt),
});

const serializeConsultation = (consultation) => {
  if (!consultation) return null;

  return {
    id: String(consultation._id),
    appointmentId: normalizeId(consultation.appointmentId),
    symptoms: serializeSection(consultation.symptoms),
    diagnosis: serializeDiagnosis(consultation.diagnosis),
    treatmentPlan: serializeTreatmentPlan(consultation.treatmentPlan),
    followUp: serializeFollowUp(consultation.followUp),
    releasedAt: serializeDate(consultation.releasedAt),
    releasedBy: normalizeId(consultation.releasedBy),
    isReleased: Boolean(consultation.releasedAt),
    createdAt: serializeDate(consultation.createdAt),
    updatedAt: serializeDate(consultation.updatedAt),
  };
};

const sectionHasContent = (section, fields) =>
  Boolean(section && section.status === "final" && fields.some((field) => String(section[field] || "").trim()));

const consultationHasReleasableContent = (consultation) => {
  if (!consultation) return false;
  if (sectionHasContent(consultation.symptoms, ["chiefComplaint", "description", "duration", "onset", "details"])) return true;
  if (sectionHasContent(consultation.diagnosis, ["primaryDiagnosis", "secondaryDiagnosis", "description"])) return true;
  if (sectionHasContent(consultation.treatmentPlan, ["instructions", "notes"])) return true;
  const followUp = consultation.followUp || {};
  return Boolean(followUp.date || String(followUp.note || "").trim());
};

const serializePatientSection = (section, fields) => {
  if (!sectionHasContent(section, fields)) return null;
  const serialized = {
    status: "final",
    recordedAt: serializeDate(section.recordedAt),
  };
  for (const field of fields) serialized[field] = section[field] || "";
  return serialized;
};

/**
 * Patient-facing projection of a consultation. This is only produced after the
 * clinician release gate, and it omits every section that is still a draft.
 */
export const serializePatientConsultation = (consultation) => {
  if (!consultation || !consultation.releasedAt) return null;

  const symptoms = serializePatientSection(consultation.symptoms, [
    "chiefComplaint",
    "description",
    "duration",
    "onset",
    "details",
  ]);
  const diagnosis = serializePatientSection(consultation.diagnosis, [
    "primaryDiagnosis",
    "secondaryDiagnosis",
    "description",
  ]);
  const treatmentPlan = serializePatientSection(consultation.treatmentPlan, [
    "instructions",
    "notes",
  ]);
  const followUp = consultation.followUp &&
    (consultation.followUp.date || String(consultation.followUp.note || "").trim())
    ? serializeFollowUp(consultation.followUp)
    : null;

  if (!symptoms && !diagnosis && !treatmentPlan && !followUp) return null;

  return {
    id: String(consultation._id),
    appointmentId: normalizeId(consultation.appointmentId),
    releasedAt: serializeDate(consultation.releasedAt),
    symptoms,
    diagnosis,
    treatmentPlan,
    followUp,
  };
};

const validateReadableIds = (doctorId, appointmentId) => {
  if (!isValidId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }
  if (!isValidId(appointmentId)) {
    throw createServiceError("Invalid appointment ID.", 400);
  }
};

const assertConsultationStatus = (appointment) => {
  if (!READABLE_STATUSES.includes(appointment.status)) {
    throw createServiceError(CONSULTATION_INELIGIBLE_MESSAGE, 409);
  }
};

const getReadableAppointment = async ({ doctorId, appointmentId }) => {
  validateReadableIds(doctorId, appointmentId);

  const appointment = await Appointment.findOne({
    _id: toObjectId(appointmentId),
    doctorId: toObjectId(doctorId),
  })
    .select(
      "_id patientId doctorId scheduledAt durationMinutes type status reason createdAt confirmedAt completedAt noShowAt"
    )
    .populate({ path: "patientId", select: "fullName dateOfBirth bloodGroup role" })
    .lean();

  if (!appointment) throw createServiceError("Appointment not found.", 404);
  assertConsultationStatus(appointment);

  const patient = appointment.patientId;
  if (!patient || (patient.role && patient.role !== USER_ROLES.PATIENT)) {
    throw createServiceError("Patient account not found for this appointment.", 404);
  }

  return appointment;
};

const getWritableAppointment = async ({ doctorId, appointmentId, now = new Date() }) => {
  validateReadableIds(doctorId, appointmentId);

  const appointment = await Appointment.findOne({
    _id: toObjectId(appointmentId),
    doctorId: toObjectId(doctorId),
  })
    .select("_id patientId doctorId scheduledAt durationMinutes type status reason")
    .lean();

  if (!appointment) throw createServiceError("Appointment not found.", 404);
  assertConsultationStatus(appointment);

  if (!DOCUMENTABLE_STATUSES.includes(appointment.status)) {
    throw createServiceError(CONSULTATION_INELIGIBLE_MESSAGE, 409);
  }

  if (
    appointment.status !== APPOINTMENT_STATUS.COMPLETED &&
    new Date(appointment.scheduledAt).getTime() > now.getTime()
  ) {
    throw createServiceError(CONSULTATION_NOT_STARTED_MESSAGE, 409);
  }

  return appointment;
};

const ensureConsultation = async (appointment) => {
  const appointmentId = appointment._id;
  const patientId = normalizeId(appointment.patientId);
  const doctorId = normalizeId(appointment.doctorId);

  const existing = await Consultation.findOne({ appointmentId });
  if (existing) {
    if (
      normalizeId(existing.doctorId) !== doctorId ||
      normalizeId(existing.patientId) !== patientId
    ) {
      throw createServiceError(
        "This consultation is not available to the authenticated doctor.",
        403
      );
    }
    return existing;
  }

  try {
    return await Consultation.create({
      appointmentId,
      patientId,
      doctorId,
    });
  } catch (error) {
    if (error.code === 11000) {
      const concurrent = await Consultation.findOne({ appointmentId });
      if (
        concurrent &&
        normalizeId(concurrent.doctorId) === doctorId &&
        normalizeId(concurrent.patientId) === patientId
      ) {
        return concurrent;
      }
    }
    throw error;
  }
};

const assertFinalSectionComplete = (status, value, message) => {
  if (status === "final" && !String(value || "").trim()) {
    throw createServiceError(message, 400);
  }
};

const updateSection = async ({
  consultation,
  appointment,
  section,
  update,
}) => {
  if (consultation.releasedAt) {
    throw createServiceError(
      "Released consultations cannot be edited. Record changes in a new consultation.",
      409
    );
  }

  const doctorId = normalizeId(appointment.doctorId);
  const patientId = normalizeId(appointment.patientId);
  const now = new Date();

  const set = {
    [`${section}.recordedBy`]: toObjectId(doctorId),
    [`${section}.recordedAt`]: now,
    [`${section}.updatedAt`]: now,
    ...update,
  };

  const updated = await Consultation.findOneAndUpdate(
    {
      _id: consultation._id,
      appointmentId: appointment._id,
      patientId: toObjectId(patientId),
      doctorId: toObjectId(doctorId),
    },
    { $set: set },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw createServiceError(
      "The consultation changed and could not be saved. Please try again.",
      409
    );
  }

  return updated;
};

/**
 * Read the connected consultation workspace for one doctor-owned appointment.
 * Patient identity comes only from the appointment record.
 */
export const getConsultationWorkspace = async ({
  doctorId,
  appointmentId,
  now = new Date(),
}) => {
  const appointment = await getReadableAppointment({ doctorId, appointmentId });
  const patient = appointment.patientId;
  const patientObjectId = toObjectId(normalizeId(patient));
  const doctorObjectId = toObjectId(doctorId);
  const appointmentObjectId = toObjectId(appointmentId);
  const timezone = await getDoctorTimezone(doctorId);

  const [
    medicalHistory,
    conditions,
    allergies,
    vitals,
    consultation,
    clinicalNotes,
    previousVisits,
  ] = await Promise.all([
    MedicalHistory.find({ patientId: patientObjectId })
      .select("category title description occurredAt createdAt")
      .sort({ occurredAt: -1, createdAt: -1 })
      .lean(),
    MedicalCondition.find({ patientId: patientObjectId })
      .select("name category description diagnosedAt status severity notes createdAt")
      .sort({ diagnosedAt: -1, createdAt: -1 })
      .lean(),
    Allergy.find({ patientId: patientObjectId })
      .select("name category reaction severity identifiedAt notes status createdAt")
      .sort({ identifiedAt: -1, createdAt: -1 })
      .lean(),
    Vitals.find({ patientId: patientObjectId })
      .select(
        "consultationId appointmentId nursingAssignmentId measuredAt systolicPressure diastolicPressure heartRate respiratoryRate temperatureCelsius oxygenSaturation heightCm weightKg bmi notes doctorId recordedBy recordedByRole source units createdAt"
      )
      .sort({ measuredAt: -1, _id: -1 })
      .limit(50)
      .lean(),
    Consultation.findOne({
      appointmentId: appointmentObjectId,
      patientId: patientObjectId,
      doctorId: doctorObjectId,
    }).lean(),
    ClinicalNote.find({
      appointmentId: appointmentObjectId,
      patientId: patientObjectId,
      doctorId: doctorObjectId,
    })
      .select("content status createdAt updatedAt doctorId")
      .sort({ createdAt: -1, _id: -1 })
      .lean(),
    Appointment.find({
      patientId: patientObjectId,
      status: APPOINTMENT_STATUS.COMPLETED,
      scheduledAt: { $lte: now },
      _id: { $ne: appointmentObjectId },
    })
      .select("_id doctorId scheduledAt durationMinutes type status")
      .populate({ path: "doctorId", select: "fullName designation" })
      .sort({ scheduledAt: -1, _id: -1 })
      .limit(10)
      .lean(),
  ]);

  const currentConsultationId = consultation?._id || null;
  const scheduledAt = new Date(appointment.scheduledAt);
  const started =
    appointment.status === APPOINTMENT_STATUS.COMPLETED ||
    (Number.isFinite(scheduledAt.getTime()) && scheduledAt <= now);

  return {
    timezone,
    appointment: {
      id: String(appointment._id),
      scheduledAt: serializeDate(appointment.scheduledAt),
      durationMinutes: appointment.durationMinutes,
      type: appointment.type,
      status: appointment.status,
      reason: appointment.reason || "",
      createdAt: serializeDate(appointment.createdAt),
      confirmedAt: serializeDate(appointment.confirmedAt),
      completedAt: serializeDate(appointment.completedAt),
    },
    patient: {
      id: normalizeId(patient),
      name: patient.fullName,
      dateOfBirth: serializeDateOnly(patient.dateOfBirth),
      age: calculateAge(patient.dateOfBirth, now),
      bloodGroup: patient.bloodGroup || null,
    },
    permissions: {
      canRead: true,
      canDocument: DOCUMENTABLE_STATUSES.includes(appointment.status) && started,
      canRelease: Boolean(
        consultation &&
        !consultation.releasedAt &&
        consultationHasReleasableContent(consultation)
      ),
      documentationAvailableAt: serializeDate(appointment.scheduledAt),
    },
    medicalHistory: medicalHistory.map(serializeMedicalHistory),
    conditions: conditions.map(serializeCondition),
    allergies: allergies.map(serializeAllergy),
    visitHistory: previousVisits.map(serializeVisit),
    vitals: vitals.map((record) => serializeVitals(record, currentConsultationId)),
    consultation: serializeConsultation(consultation),
    clinicalNotes: clinicalNotes.map(serializeClinicalNote),
  };
};

/** Append one vitals reading; earlier readings are never updated. */
export const recordVitals = async ({
  doctorId,
  appointmentId,
  measurement,
  now = new Date(),
}) => {
  const appointment = await getWritableAppointment({
    doctorId,
    appointmentId,
    now,
  });
  const consultation = await ensureConsultation(appointment);

  const measuredAt = measurement.measuredAt
    ? new Date(measurement.measuredAt)
    : now;

  const bmi = deriveBmi(measurement.heightCm, measurement.weightKg);

  const reading = await Vitals.create({
    consultationId: consultation._id,
    appointmentId: appointment._id,
    patientId: normalizeId(appointment.patientId),
    doctorId: normalizeId(appointment.doctorId),
    recordedBy: normalizeId(appointment.doctorId),
    recordedByRole: "doctor",
    source: "consultation",
    measuredAt,
    systolicPressure: measurement.systolicPressure ?? null,
    diastolicPressure: measurement.diastolicPressure ?? null,
    heartRate: measurement.heartRate ?? null,
    respiratoryRate: measurement.respiratoryRate ?? null,
    temperatureCelsius: measurement.temperatureCelsius ?? null,
    oxygenSaturation: measurement.oxygenSaturation ?? null,
    heightCm: measurement.heightCm ?? null,
    weightKg: measurement.weightKg ?? null,
    bmi,
    notes: measurement.notes || "",
    units: { ...VITAL_UNITS },
  });

  logger.info(
    {
      doctorId,
      appointmentId,
      consultationId: String(consultation._id),
      vitalsId: String(reading._id),
    },
    "Consultation vitals recorded"
  );

  return serializeVitals(reading, consultation._id);
};

/** Read chronological vitals for the authorized appointment's patient. */
export const getVitalsHistory = async ({ doctorId, appointmentId }) => {
  const appointment = await getReadableAppointment({ doctorId, appointmentId });
  const patientId = normalizeId(appointment.patientId);
  const doctorObjectId = toObjectId(doctorId);
  const appointmentObjectId = toObjectId(appointmentId);
  const timezone = await getDoctorTimezone(doctorId);

  const [vitals, consultation] = await Promise.all([
    Vitals.find({ patientId: toObjectId(patientId) })
      .select(
        "consultationId appointmentId nursingAssignmentId measuredAt systolicPressure diastolicPressure heartRate respiratoryRate temperatureCelsius oxygenSaturation heightCm weightKg bmi notes doctorId recordedBy recordedByRole source units createdAt"
      )
      .sort({ measuredAt: -1, _id: -1 })
      .limit(100)
      .lean(),
    Consultation.findOne({
      appointmentId: appointmentObjectId,
      patientId: toObjectId(patientId),
      doctorId: doctorObjectId,
    })
      .select("_id")
      .lean(),
  ]);

  return {
    timezone,
    vitals: vitals.map((record) =>
      serializeVitals(record, consultation?._id || null)
    ),
  };
};

/** Save the doctor-authored symptom section while preserving appointment reason. */
export const saveSymptoms = async ({
  doctorId,
  appointmentId,
  data,
  now = new Date(),
}) => {
  const appointment = await getWritableAppointment({
    doctorId,
    appointmentId,
    now,
  });
  const consultation = await ensureConsultation(appointment);
  const effectiveComplaint =
    data.chiefComplaint ?? consultation.symptoms?.chiefComplaint ?? "";
  const effectiveStatus = data.status ?? consultation.symptoms?.status ?? "draft";
  assertFinalSectionComplete(
    effectiveStatus,
    effectiveComplaint,
    "A chief complaint is required before symptoms can be finalized."
  );

  const update = {};
  for (const field of [
    "chiefComplaint",
    "description",
    "duration",
    "onset",
    "details",
  ]) {
    if (data[field] !== undefined) update[`symptoms.${field}`] = data[field];
  }
  if (data.status !== undefined) update["symptoms.status"] = data.status;

  const updated = await updateSection({
    consultation,
    appointment,
    section: "symptoms",
    update,
  });

  logger.info(
    { doctorId, appointmentId, consultationId: String(updated._id), section: "symptoms" },
    "Consultation section saved"
  );

  return serializeConsultation(updated);
};

/** Save the doctor-authored diagnosis section. */
export const saveDiagnosis = async ({
  doctorId,
  appointmentId,
  data,
  now = new Date(),
}) => {
  const appointment = await getWritableAppointment({
    doctorId,
    appointmentId,
    now,
  });
  const consultation = await ensureConsultation(appointment);
  const effectivePrimary =
    data.primaryDiagnosis ?? consultation.diagnosis?.primaryDiagnosis ?? "";
  const effectiveStatus = data.status ?? consultation.diagnosis?.status ?? "draft";
  assertFinalSectionComplete(
    effectiveStatus,
    effectivePrimary,
    "A primary diagnosis is required before the diagnosis can be finalized."
  );

  const update = {};
  for (const field of ["primaryDiagnosis", "secondaryDiagnosis", "description"]) {
    if (data[field] !== undefined) update[`diagnosis.${field}`] = data[field];
  }
  if (data.status !== undefined) update["diagnosis.status"] = data.status;

  const updated = await updateSection({
    consultation,
    appointment,
    section: "diagnosis",
    update,
  });

  logger.info(
    { doctorId, appointmentId, consultationId: String(updated._id), section: "diagnosis" },
    "Consultation section saved"
  );

  return serializeConsultation(updated);
};

/** Save the doctor-authored treatment plan. No prescription is generated. */
export const saveTreatmentPlan = async ({
  doctorId,
  appointmentId,
  data,
  now = new Date(),
}) => {
  const appointment = await getWritableAppointment({
    doctorId,
    appointmentId,
    now,
  });
  const consultation = await ensureConsultation(appointment);
  const effectiveInstructions =
    data.instructions ?? consultation.treatmentPlan?.instructions ?? "";
  const effectiveStatus = data.status ?? consultation.treatmentPlan?.status ?? "draft";
  assertFinalSectionComplete(
    effectiveStatus,
    effectiveInstructions,
    "Treatment instructions are required before the plan can be finalized."
  );

  const update = {};
  for (const field of ["instructions", "notes"]) {
    if (data[field] !== undefined) update[`treatmentPlan.${field}`] = data[field];
  }
  if (data.status !== undefined) update["treatmentPlan.status"] = data.status;

  const updated = await updateSection({
    consultation,
    appointment,
    section: "treatmentPlan",
    update,
  });

  logger.info(
    {
      doctorId,
      appointmentId,
      consultationId: String(updated._id),
      section: "treatmentPlan",
    },
    "Consultation section saved"
  );

  return serializeConsultation(updated);
};

/**
 * Save a date-only follow-up recommendation. This intentionally never creates,
 * reserves, or changes an appointment.
 */
export const saveFollowUp = async ({
  doctorId,
  appointmentId,
  data,
  now = new Date(),
}) => {
  const appointment = await getWritableAppointment({
    doctorId,
    appointmentId,
    now,
  });
  const consultation = await ensureConsultation(appointment);
  const timezone = await getDoctorTimezone(doctorId);

  let followUpDate;
  if (data.followUpDate !== undefined) {
    if (data.followUpDate === null) {
      followUpDate = null;
    } else {
      const localToday = getLocalDate(now, timezone);
      if (data.followUpDate < localToday) {
        throw createServiceError(
          "Follow-up date cannot be before today in the doctor's timezone.",
          400
        );
      }
      followUpDate = parseDateOnly(data.followUpDate);
    }
  }

  const update = {
    "followUp.timezone": timezone,
  };
  if (followUpDate !== undefined) update["followUp.date"] = followUpDate;
  if (data.note !== undefined) update["followUp.note"] = data.note;

  const updated = await updateSection({
    consultation,
    appointment,
    section: "followUp",
    update,
  });

  logger.info(
    { doctorId, appointmentId, consultationId: String(updated._id), section: "followUp" },
    "Consultation section saved"
  );

  return serializeConsultation(updated);
};

/** Create one doctor-authored clinical note for this consultation. */
export const createClinicalNote = async ({
  doctorId,
  appointmentId,
  data,
  now = new Date(),
}) => {
  const appointment = await getWritableAppointment({
    doctorId,
    appointmentId,
    now,
  });
  const consultation = await ensureConsultation(appointment);

  const note = await ClinicalNote.create({
    consultationId: consultation._id,
    appointmentId: appointment._id,
    patientId: normalizeId(appointment.patientId),
    doctorId: normalizeId(appointment.doctorId),
    content: data.content,
    status: data.status || "draft",
  });

  logger.info(
    {
      doctorId,
      appointmentId,
      consultationId: String(consultation._id),
      noteId: String(note._id),
    },
    "Clinical note created"
  );

  return serializeClinicalNote(note);
};

/** Update only a note owned by the authenticated doctor and appointment. */
export const updateClinicalNote = async ({
  doctorId,
  appointmentId,
  noteId,
  data,
  now = new Date(),
}) => {
  if (!isValidId(noteId)) {
    throw createServiceError("Invalid clinical note ID.", 400);
  }

  const appointment = await getWritableAppointment({
    doctorId,
    appointmentId,
    now,
  });
  const consultation = await ensureConsultation(appointment);

  const update = {};
  if (data.content !== undefined) update.content = data.content;
  if (data.status !== undefined) update.status = data.status;

  const note = await ClinicalNote.findOneAndUpdate(
    {
      _id: toObjectId(noteId),
      consultationId: consultation._id,
      appointmentId: appointment._id,
      patientId: toObjectId(normalizeId(appointment.patientId)),
      doctorId: toObjectId(doctorId),
      releasedAt: null,
    },
    { $set: update },
    { new: true, runValidators: true }
  ).lean();

  if (!note) {
    throw createServiceError(
      "Clinical note not found or has already been released to the patient.",
      404
    );
  }

  logger.info(
    {
      doctorId,
      appointmentId,
      consultationId: String(consultation._id),
      noteId: String(note._id),
    },
    "Clinical note updated"
  );

  return serializeClinicalNote(note);
};

/**
 * Explicitly publish a doctor-authored consultation to the patient portal.
 * Only finalized sections are ever projected to the patient.
 */
export const releaseConsultation = async ({
  doctorId,
  appointmentId,
  now = new Date(),
}) => {
  const appointment = await getWritableAppointment({
    doctorId,
    appointmentId,
    now,
  });
  const consultation = await ensureConsultation(appointment);

  if (consultation.releasedAt) {
    throw createServiceError("This consultation has already been released.", 409);
  }
  if (!consultationHasReleasableContent(consultation)) {
    throw createServiceError(
      "Finalize at least one consultation section before releasing it to the patient.",
      400
    );
  }

  const updated = await Consultation.findOneAndUpdate(
    {
      _id: consultation._id,
      appointmentId: appointment._id,
      patientId: toObjectId(normalizeId(appointment.patientId)),
      doctorId: toObjectId(doctorId),
      releasedAt: null,
    },
    { $set: { releasedAt: now, releasedBy: toObjectId(doctorId) } },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw createServiceError("This consultation has already been released.", 409);
  }

  logger.info(
    {
      doctorId,
      appointmentId,
      consultationId: String(updated._id),
    },
    "Consultation released to patient portal"
  );

  return serializeConsultation(updated);
};

/** Explicitly release one finalized clinical note to the patient portal. */
export const releaseClinicalNote = async ({
  doctorId,
  appointmentId,
  noteId,
  now = new Date(),
}) => {
  if (!isValidId(noteId)) {
    throw createServiceError("Invalid clinical note ID.", 400);
  }

  const appointment = await getWritableAppointment({
    doctorId,
    appointmentId,
    now,
  });
  const consultation = await ensureConsultation(appointment);
  const patientId = toObjectId(normalizeId(appointment.patientId));

  const existing = await ClinicalNote.findOne({
    _id: toObjectId(noteId),
    consultationId: consultation._id,
    appointmentId: appointment._id,
    patientId,
    doctorId: toObjectId(doctorId),
  })
    .select("status releasedAt")
    .lean();

  if (!existing) throw createServiceError("Clinical note not found.", 404);
  if (existing.releasedAt) {
    throw createServiceError("This clinical note has already been released.", 409);
  }
  if (existing.status !== "final") {
    throw createServiceError(
      "Finalize the clinical note before releasing it to the patient.",
      400
    );
  }

  const note = await ClinicalNote.findOneAndUpdate(
    {
      _id: existing._id,
      consultationId: consultation._id,
      appointmentId: appointment._id,
      patientId,
      doctorId: toObjectId(doctorId),
      status: "final",
      releasedAt: null,
    },
    { $set: { releasedAt: now, releasedBy: toObjectId(doctorId) } },
    { new: true, runValidators: true }
  ).lean();

  if (!note) {
    throw createServiceError("This clinical note has already been released.", 409);
  }

  logger.info(
    {
      doctorId,
      appointmentId,
      consultationId: String(consultation._id),
      noteId: String(note._id),
    },
    "Clinical note released to patient portal"
  );

  return serializeClinicalNote(note);
};

/** Exposed for focused model/security tests. */
export const consultationInternal = {
  calculateAge,
  consultationHasReleasableContent,
  deriveBmi,
  getLocalDate,
  serializeConsultation,
  serializePatientConsultation,
  serializeVitals,
};

// User is imported so appointment patient population remains explicit and the
// model is registered for the select above in isolated test processes.
void User;
