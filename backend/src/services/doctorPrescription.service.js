import { randomBytes } from "node:crypto";

import Appointment from "../models/Appointment.js";
import Prescription from "../models/Prescription.js";
import User from "../models/User.js";
import logger from "../config/logger.js";

import { APPOINTMENT_STATUS } from "../constants/appointment.js";
import { USER_ROLES } from "../constants/roles.js";
import { generateDocumentDeliveryUrl } from "./labReportDocument.service.js";
import { buildPrescriptionPdf } from "./prescriptionDocument.service.js";
import { uploadPrescriptionDocument } from "./prescriptionStorage.service.js";
import { notifyPrescriptionFinalized } from "./pharmacy.service.js";

const READABLE_APPOINTMENT_STATUSES = [
  APPOINTMENT_STATUS.PENDING,
  APPOINTMENT_STATUS.CONFIRMED,
  APPOINTMENT_STATUS.COMPLETED,
];
const DOCUMENTABLE_APPOINTMENT_STATUSES = [
  APPOINTMENT_STATUS.PENDING,
  APPOINTMENT_STATUS.CONFIRMED,
  APPOINTMENT_STATUS.COMPLETED,
];

const SUMMARY_SELECT = [
  "prescriptionNumber",
  "issueDate",
  "validUntil",
  "status",
  "medications",
  "instructions",
  "notes",
  "document",
  "documentStatus",
  "finalizedAt",
  "finalizedBy",
  "amendedAt",
  "amendedBy",
  "amendsPrescriptionId",
  "amendmentNumber",
  "amendmentReason",
  "supersededBy",
  "supersededAt",
  "releasedAt",
  "releasedBy",
  "appointmentId",
  "patientId",
  "doctorId",
  "createdAt",
  "updatedAt",
].join(" ");

const appointmentPopulate = {
  path: "appointmentId",
  select: "_id scheduledAt durationMinutes type status reason",
};
const patientPopulate = {
  path: "patientId",
  select: "_id fullName dateOfBirth bloodGroup role",
};
const amendsPopulate = {
  path: "amendsPrescriptionId",
  select: "_id prescriptionNumber",
};

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidId = (value) =>
  typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const toObjectId = (value) => value;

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

const serializePatient = (patient) => patient ? {
  id: normalizeId(patient),
  name: patient.fullName || "Patient",
  dateOfBirth: serializeDateOnly(patient.dateOfBirth),
  bloodGroup: patient.bloodGroup || null,
} : null;

const serializePatientReference = (patient) =>
  patient && patient.fullName ? serializePatient(patient) : null;

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const serializeDoctor = (doctor, fallback = null) => {
  if (!doctor && !fallback) return null;
  const profile = doctor?.doctorProfile || {};
  const qualifications = Array.isArray(profile.qualifications)
    ? profile.qualifications.map((qualification) => ({
        degree: qualification.degree || null,
        institution: qualification.institution || null,
        year: qualification.year ?? null,
      }))
    : [];

  return {
    id: String(doctor?._id || fallback?.id || ""),
    name: doctor?.fullName || fallback?.fullName || "Clinician",
    designation: profile.designation || fallback?.designation || null,
    department: profile.department || null,
    specialties: profile.specialties?.primary || null,
    qualifications,
  };
};

const serializeAppointment = (appointment) => appointment ? {
  id: String(appointment._id),
  scheduledAt: serializeDate(appointment.scheduledAt),
  durationMinutes: appointment.durationMinutes ?? null,
  type: appointment.type || null,
  status: appointment.status || null,
  reason: appointment.reason || "",
} : null;

const serializeMedication = (medication) => ({
  medicationName: medication.medicationName,
  genericName: medication.genericName || null,
  brandName: medication.brandName || null,
  strength: medication.strength || null,
  dosage: medication.dosage || null,
  dosageUnit: medication.dosageUnit || null,
  route: medication.route || null,
  frequency: medication.frequency || null,
  duration: medication.duration || null,
  durationValue: Number.isInteger(medication.durationValue) ? medication.durationValue : null,
  durationUnit: medication.durationUnit || null,
  quantity: medication.quantity || null,
  instructions: medication.instructions || null,
  refills: Number.isInteger(medication.refills) ? medication.refills : null,
});

const serializeSummary = (prescription) => {
  const appointment = prescription.appointmentId;
  const amends = prescription.amendsPrescriptionId;
  const document = prescription.document || {};

  return {
    id: String(prescription._id),
    prescriptionNumber: prescription.prescriptionNumber,
    issueDate: serializeDate(prescription.issueDate),
    validUntil: serializeDate(prescription.validUntil),
    status: prescription.status,
    lifecycle: prescription.finalizedAt ? "finalized" : "draft",
    finalizedAt: serializeDate(prescription.finalizedAt),
    releasedAt: serializeDate(prescription.releasedAt),
    isReleased: Boolean(prescription.releasedAt),
    amendmentNumber: Number.isInteger(prescription.amendmentNumber) ? prescription.amendmentNumber : 0,
    amendsPrescriptionId: normalizeId(prescription.amendsPrescriptionId),
    amendsPrescriptionNumber: amends?.prescriptionNumber || null,
    amendmentReason: prescription.amendmentReason || null,
    supersededBy: normalizeId(prescription.supersededBy),
    supersededAt: serializeDate(prescription.supersededAt),
    medicationCount: Array.isArray(prescription.medications) ? prescription.medications.length : 0,
    medicationSummary: Array.isArray(prescription.medications)
      ? prescription.medications.map((medication) => medication.medicationName).filter(Boolean).join(", ")
      : "",
    hasDocument: Boolean(document.publicId && document.version && document.format),
    documentStatus: prescription.documentStatus || (document.publicId ? "generated" : "none"),
    patient: serializePatientReference(prescription.patientId),
    appointment: appointment?._id
      ? {
          id: String(appointment._id),
          scheduledAt: serializeDate(appointment.scheduledAt),
          type: appointment.type || null,
          status: appointment.status || null,
        }
      : appointment
        ? { id: String(appointment), scheduledAt: null, type: null, status: null }
        : null,
    createdAt: serializeDate(prescription.createdAt),
    updatedAt: serializeDate(prescription.updatedAt),
  };
};

const serializeDetails = (
  prescription,
  { doctor = null, patient = null, appointment = null, fallbackDoctor = null } = {}
) => ({
  ...serializeSummary(prescription),
  doctor: serializeDoctor(doctor, fallbackDoctor),
  patient: serializePatient(patient),
  appointment: serializeAppointment(appointment) || serializeSummary(prescription).appointment,
  medications: Array.isArray(prescription.medications)
    ? prescription.medications.map(serializeMedication)
    : [],
  instructions: prescription.instructions || null,
  notes: prescription.notes || null,
  documentStatus:
    prescription.documentStatus ||
    (prescription.document?.publicId && prescription.document?.format ? "generated" : "none"),
  finalizedBy: normalizeId(prescription.finalizedBy),
  amendedBy: normalizeId(prescription.amendedBy),
  releasedBy: normalizeId(prescription.releasedBy),
});

const loadDoctor = async (doctorId, fallback = null) => {
  try {
    const doctor = await User.findOne({ _id: doctorId, role: USER_ROLES.DOCTOR })
      .select("_id fullName doctorProfile")
      .lean();
    return doctor || fallback || null;
  } catch (error) {
    logger.warn(
      { doctorId, errorName: error.name },
      "Could not load doctor professional details for prescription"
    );
    return fallback || null;
  }
};

const loadPatient = async (patientId) => {
  try {
    return await User.findOne({ _id: patientId, role: USER_ROLES.PATIENT })
      .select("_id fullName dateOfBirth bloodGroup role")
      .lean();
  } catch (error) {
    logger.warn(
      { patientId, errorName: error.name },
      "Could not load patient details for prescription"
    );
    return null;
  }
};

const loadAppointmentForPrescription = async (appointmentId) => {
  if (!appointmentId) return null;
  try {
    return await Appointment.findOne({ _id: appointmentId })
      .select("_id patientId doctorId scheduledAt durationMinutes type status reason")
      .lean();
  } catch (error) {
    logger.warn(
      { appointmentId, errorName: error.name },
      "Could not load appointment details for prescription"
    );
    return null;
  }
};

const getAppointmentContext = async ({
  doctorId,
  appointmentId,
  requireDocumentable = false,
  now = new Date(),
}) => {
  if (!isValidId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }
  if (!isValidId(appointmentId)) {
    throw createServiceError("Invalid appointment ID.", 400);
  }

  const appointment = await Appointment.findOne({
    _id: toObjectId(appointmentId),
    doctorId: toObjectId(doctorId),
  })
    .select("_id patientId doctorId scheduledAt durationMinutes type status reason createdAt")
    .populate({ path: "patientId", select: "fullName dateOfBirth bloodGroup role" })
    .lean();

  if (!appointment) throw createServiceError("Appointment not found.", 404);

  if (!READABLE_APPOINTMENT_STATUSES.includes(appointment.status)) {
    throw createServiceError(
      "Prescription documentation is not available for cancelled or no-show appointments.",
      409
    );
  }

  if (requireDocumentable) {
    if (!DOCUMENTABLE_APPOINTMENT_STATUSES.includes(appointment.status)) {
      throw createServiceError(
        "Prescription documentation is not available for this appointment.",
        409
      );
    }
    if (
      appointment.status !== APPOINTMENT_STATUS.COMPLETED &&
      new Date(appointment.scheduledAt).getTime() > now.getTime()
    ) {
      throw createServiceError(
        "Prescriptions become available when the appointment starts.",
        409
      );
    }
  }

  const patient = appointment.patientId;
  if (!patient || (patient.role && patient.role !== USER_ROLES.PATIENT)) {
    throw createServiceError("Patient account not found for this appointment.", 404);
  }

  return appointment;
};

const generatePrescriptionNumber = () => {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `RX-${date}-${randomBytes(4).toString("hex").toUpperCase()}`;
};

const normalizeMedications = (medications = []) => medications.map((medication) => ({
  medicationName: medication.medicationName,
  genericName: medication.genericName || "",
  brandName: medication.brandName || "",
  strength: medication.strength || "",
  dosage: medication.dosage || "",
  dosageUnit: medication.dosageUnit || "",
  route: medication.route || "",
  frequency: medication.frequency || "",
  duration: medication.duration || (
    medication.durationValue && medication.durationUnit
      ? `${medication.durationValue} ${medication.durationUnit}`
      : ""
  ),
  durationValue: medication.durationValue,
  durationUnit: medication.durationUnit,
  quantity: medication.quantity || "",
  instructions: medication.instructions || "",
  refills: medication.refills,
}));

const medicationKey = (medication) => [
  medication.medicationName,
  medication.strength,
  medication.dosage,
  medication.frequency,
  medication.duration,
].map((value) => String(value || "").trim().toLowerCase()).join("|");

const ensureNoDuplicateMedications = (medications = []) => {
  const seen = new Set();
  for (const medication of medications) {
    const key = medicationKey(medication);
    if (seen.has(key)) {
      throw createServiceError(
        "Duplicate medication entries are not allowed. Update the existing entry instead.",
        400
      );
    }
    seen.add(key);
  }
};

const validateForFinalization = (prescription) => {
  const medications = Array.isArray(prescription.medications) ? prescription.medications : [];
  if (medications.length === 0) {
    throw createServiceError("At least one medication is required before finalizing.", 400);
  }

  medications.forEach((medication, index) => {
    const label = `Medication ${index + 1}`;
    if (!String(medication.medicationName || "").trim()) {
      throw createServiceError(`${label} requires a medication name.`, 400);
    }
    if (!String(medication.dosage || "").trim()) {
      throw createServiceError(`${label} requires a dosage before finalizing.`, 400);
    }
    if (!String(medication.frequency || "").trim()) {
      throw createServiceError(`${label} requires a frequency before finalizing.`, 400);
    }
    if (!String(medication.duration || "").trim()) {
      throw createServiceError(`${label} requires a duration before finalizing.`, 400);
    }
  });
};

const mergePrescriptionInput = (prescription, data) => ({
  medications: data.medications !== undefined
    ? normalizeMedications(data.medications)
    : (Array.isArray(prescription.medications)
        ? prescription.medications.map((medication) => ({ ...medication }))
        : []),
  instructions: data.instructions !== undefined ? data.instructions : (prescription.instructions || ""),
  notes: data.notes !== undefined ? data.notes : (prescription.notes || ""),
  validUntil: data.validUntil !== undefined
    ? (data.validUntil ? new Date(data.validUntil) : null)
    : (prescription.validUntil || null),
});

const assertValidUntil = (validUntil, issueDate) => {
  if (!validUntil) return;
  if (new Date(validUntil).getTime() < new Date(issueDate).getTime()) {
    throw createServiceError("Valid-until date cannot be before the prescription issue date.", 400);
  }
};

const serializeContext = async ({ doctorId, appointment, doctorFallback }) => {
  const doctor = await loadDoctor(doctorId, doctorFallback);
  return {
    doctor,
    patient: appointment.patientId,
    appointment,
    fallbackDoctor: doctorFallback,
  };
};

export const getDoctorPrescriptionWorkspace = async ({
  doctorId,
  appointmentId,
  now = new Date(),
  doctorFallback = null,
}) => {
  const appointment = await getAppointmentContext({ doctorId, appointmentId, now });
  const patientId = normalizeId(appointment.patientId);
  const doctor = await loadDoctor(doctorId, doctorFallback);

  const appointmentFilter = { doctorId, appointmentId, patientId };
  const patientFilter = { doctorId, patientId };

  const [appointmentPrescriptions, history, historyTotal] = await Promise.all([
    Prescription.find(appointmentFilter)
      .select(SUMMARY_SELECT)
      .populate(appointmentPopulate)
      .populate(amendsPopulate)
      .sort({ createdAt: -1, _id: -1 })
      .lean(),
    Prescription.find(patientFilter)
      .select(SUMMARY_SELECT)
      .populate(appointmentPopulate)
      .populate(amendsPopulate)
      .sort({ issueDate: -1, createdAt: -1, _id: -1 })
      .limit(50)
      .lean(),
    Prescription.countDocuments(patientFilter),
  ]);

  const started =
    appointment.status === APPOINTMENT_STATUS.COMPLETED ||
    new Date(appointment.scheduledAt).getTime() <= now.getTime();
  const canDocument =
    DOCUMENTABLE_APPOINTMENT_STATUSES.includes(appointment.status) && started;

  return {
    appointment: serializeAppointment(appointment),
    patient: serializePatient(appointment.patientId),
    doctor: serializeDoctor(doctor, doctorFallback),
    permissions: {
      canDocument,
      documentationAvailableAt: serializeDate(appointment.scheduledAt),
    },
    prescriptions: appointmentPrescriptions.map(serializeSummary),
    history: history.map(serializeSummary),
    historyTotal,
  };
};

export const createPrescriptionDraft = async ({
  doctorId,
  appointmentId,
  data,
  now = new Date(),
  doctorFallback = null,
}) => {
  const appointment = await getAppointmentContext({
    doctorId,
    appointmentId,
    requireDocumentable: true,
    now,
  });
  const patientId = normalizeId(appointment.patientId);
  const medications = normalizeMedications(data.medications);
  ensureNoDuplicateMedications(medications);
  const context = await serializeContext({ doctorId, appointment, doctorFallback });

  if (data.submissionId) {
    const existing = await Prescription.findOne({
      doctorId,
      appointmentId,
      creationKey: data.submissionId,
    }).lean();
    if (existing) return serializeDetails(existing, context);
  }

  const base = {
    patientId,
    doctorId,
    appointmentId,
    prescriptionNumber: generatePrescriptionNumber(),
    issueDate: now,
    validUntil: data.validUntil ? new Date(data.validUntil) : null,
    status: "draft",
    medications,
    instructions: data.instructions || "",
    notes: data.notes || "",
    recordedBy: doctorId,
    creationKey: data.submissionId,
    documentStatus: "none",
  };

  let created;
  try {
    created = await Prescription.create(base);
  } catch (error) {
    if (error.code === 11000 && data.submissionId) {
      const existing = await Prescription.findOne({
        doctorId,
        appointmentId,
        creationKey: data.submissionId,
      }).lean();
      if (existing) return serializeDetails(existing, context);
    }
    if (error.code === 11000) {
      created = await Prescription.create({
        ...base,
        prescriptionNumber: generatePrescriptionNumber(),
      });
    } else {
      throw error;
    }
  }

  logger.info(
    { doctorId, appointmentId, prescriptionId: String(created._id) },
    "Prescription draft created"
  );

  return serializeDetails(created, context);
};

export const getDoctorPrescriptionDetails = async ({
  doctorId,
  appointmentId,
  prescriptionId,
  doctorFallback = null,
}) => {
  const appointment = await getAppointmentContext({ doctorId, appointmentId });
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const prescription = await Prescription.findOne({
    _id: toObjectId(prescriptionId),
    doctorId,
    appointmentId,
    patientId: normalizeId(appointment.patientId),
  })
    .select(SUMMARY_SELECT)
    .populate(appointmentPopulate)
    .populate(amendsPopulate)
    .lean();

  if (!prescription) throw createServiceError("Prescription not found.", 404);

  return serializeDetails(prescription, await serializeContext({ doctorId, appointment, doctorFallback }));
};

export const updateDraftPrescription = async ({
  doctorId,
  appointmentId,
  prescriptionId,
  data,
  now = new Date(),
  doctorFallback = null,
}) => {
  const appointment = await getAppointmentContext({
    doctorId,
    appointmentId,
    requireDocumentable: true,
    now,
  });
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const patientId = normalizeId(appointment.patientId);
  const filter = {
    _id: toObjectId(prescriptionId),
    doctorId,
    appointmentId,
    patientId,
  };

  const existing = await Prescription.findOne(filter).select(SUMMARY_SELECT).lean();
  if (!existing) throw createServiceError("Prescription not found.", 404);
  if (existing.finalizedAt || existing.status !== "draft") {
    throw createServiceError(
      "Finalized prescriptions cannot be edited. Create an amendment instead.",
      409
    );
  }

  const merged = mergePrescriptionInput(existing, data);
  ensureNoDuplicateMedications(merged.medications);
  assertValidUntil(merged.validUntil, existing.issueDate);

  const updateFilter = { ...filter, status: "draft", finalizedAt: null };
  if (data.expectedUpdatedAt) {
    updateFilter.updatedAt = new Date(data.expectedUpdatedAt);
  }

  const update = {
    medications: merged.medications,
    instructions: merged.instructions,
    notes: merged.notes,
    validUntil: merged.validUntil,
    recordedBy: doctorId,
  };

  const updated = await Prescription.findOneAndUpdate(
    updateFilter,
    { $set: update },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw createServiceError(
      "The prescription changed and could not be saved. Please try again.",
      409
    );
  }

  logger.info(
    { doctorId, appointmentId, prescriptionId: String(updated._id) },
    "Prescription draft updated"
  );

  return serializeDetails(updated, await serializeContext({ doctorId, appointment, doctorFallback }));
};

export const finalizePrescription = async ({
  doctorId,
  appointmentId,
  prescriptionId,
  data = {},
  now = new Date(),
  doctorFallback = null,
  documentBuilder = buildPrescriptionPdf,
  storage = { uploadPrescriptionDocument },
}) => {
  const appointment = await getAppointmentContext({
    doctorId,
    appointmentId,
    requireDocumentable: true,
    now,
  });
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const patientId = normalizeId(appointment.patientId);
  const filter = {
    _id: toObjectId(prescriptionId),
    doctorId,
    appointmentId,
    patientId,
  };

  const existing = await Prescription.findOne(filter).select(SUMMARY_SELECT).lean();
  if (!existing) throw createServiceError("Prescription not found.", 404);
  if (existing.finalizedAt || existing.status !== "draft") {
    throw createServiceError("This prescription is already finalized.", 409);
  }

  const merged = mergePrescriptionInput(existing, data);
  validateForFinalization(merged);
  ensureNoDuplicateMedications(merged.medications);
  assertValidUntil(merged.validUntil, existing.issueDate);

  const updateFilter = { ...filter, status: "draft", finalizedAt: null };
  if (data.expectedUpdatedAt) {
    updateFilter.updatedAt = new Date(data.expectedUpdatedAt);
  }

  const updated = await Prescription.findOneAndUpdate(
    updateFilter,
    {
      $set: {
        medications: merged.medications,
        instructions: merged.instructions,
        notes: merged.notes,
        validUntil: merged.validUntil,
        status: "active",
        finalizedAt: now,
        finalizedBy: doctorId,
        recordedBy: doctorId,
      },
    },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw createServiceError(
      "The prescription changed and could not be finalized. Please try again.",
      409
    );
  }

  if (updated.amendsPrescriptionId) {
    await Prescription.updateOne(
      {
        _id: updated.amendsPrescriptionId,
        doctorId,
        finalizedAt: { $ne: null },
        supersededBy: null,
      },
      { $set: { supersededBy: updated._id, supersededAt: now } }
    );
  }

  const context = await serializeContext({ doctorId, appointment, doctorFallback });
  let documentResult;

  try {
    const buffer = await documentBuilder({
      prescription: updated,
      doctor: serializeDoctor(context.doctor, doctorFallback),
      patient: serializePatient(appointment.patientId),
      appointment: serializeAppointment(appointment),
    });
    const document = await storage.uploadPrescriptionDocument({
      buffer,
      mimeType: "application/pdf",
      doctorId,
      patientId,
      prescriptionId: String(updated._id),
      prescriptionNumber: updated.prescriptionNumber,
    });
    await Prescription.updateOne(
      { _id: updated._id },
      { $set: { document, documentStatus: "generated", documentError: null } }
    );
    updated.document = document;
    updated.documentStatus = "generated";
    documentResult = { status: "generated" };
  } catch (error) {
    logger.warn(
      {
        doctorId,
        appointmentId,
        prescriptionId: String(updated._id),
        errorName: error.name,
        statusCode: error.statusCode,
      },
      "Prescription document generation failed"
    );
    await Prescription.updateOne(
      { _id: updated._id },
      {
        $set: {
          documentStatus: "failed",
          documentError: "Document generation is temporarily unavailable.",
        },
      }
    );
    updated.documentStatus = "failed";
    documentResult = {
      status: "failed",
      message:
        "The prescription was finalized, but its document could not be generated. You can retry document generation from the prescription details.",
    };
  }

  logger.info(
    { doctorId, appointmentId, prescriptionId: String(updated._id) },
    "Prescription finalized"
  );

  await notifyPrescriptionFinalized({
    prescriptionId: String(updated._id),
    prescriptionNumber: updated.prescriptionNumber,
    patientId,
    doctorId: String(doctorId),
  });

  return {
    prescription: serializeDetails(updated, context),
    document: documentResult,
  };
};

const ensureReleaseEligibility = (prescription) => {
  if (!prescription) throw createServiceError("Prescription not found.", 404);
  if (!prescription.finalizedAt) {
    throw createServiceError(
      "Finalize the prescription before releasing it to the patient.",
      409
    );
  }
  if (prescription.releasedAt) {
    throw createServiceError("This prescription has already been released.", 409);
  }
  if (prescription.supersededBy) {
    throw createServiceError(
      "Superseded prescriptions cannot be released. Release the latest amendment instead.",
      409
    );
  }
};

/**
 * Shared release routine. Runs after ownership/eligibility checks and performs
 * the atomic releasedAt write so a concurrent duplicate request cannot release
 * the same prescription twice. A missing generated document is created from the
 * saved prescription content; document generation failure never blocks release.
 */
const releaseLoadedPrescription = async ({
  prescription,
  appointment,
  doctorId,
  now,
  doctorFallback,
  documentBuilder,
  storage,
}) => {
  const context = await serializeContext({ doctorId, appointment, doctorFallback });
  let document = prescription.document || {};
  let documentStatus =
    prescription.documentStatus ||
    (document.publicId && document.format ? "generated" : "none");
  let documentError = null;
  let documentResult = {
    status: document.publicId && document.format ? "existing" : "none",
  };

  if (!document.publicId || !document.version || !document.format) {
    try {
      const buffer = await documentBuilder({
        prescription,
        doctor: serializeDoctor(context.doctor, doctorFallback),
        patient: serializePatient(appointment.patientId),
        appointment: serializeAppointment(appointment),
      });
      document = await storage.uploadPrescriptionDocument({
        buffer,
        mimeType: "application/pdf",
        doctorId,
        patientId: normalizeId(appointment.patientId),
        prescriptionId: String(prescription._id),
        prescriptionNumber: prescription.prescriptionNumber,
      });
      documentStatus = "generated";
      documentResult = { status: "generated" };
    } catch (error) {
      logger.warn(
        {
          doctorId,
          prescriptionId: String(prescription._id),
          errorName: error.name,
          statusCode: error.statusCode,
        },
        "Prescription document generation failed during release"
      );
      document = {};
      documentStatus = "failed";
      documentError = "Document generation is temporarily unavailable.";
      documentResult = {
        status: "failed",
        message:
          "The prescription was released, but its document could not be generated. You can retry document generation from the prescription details.",
      };
    }
  }

  const update = { releasedAt: now, releasedBy: doctorId };
  if (document.publicId) {
    update.document = document;
    update.documentStatus = documentStatus;
    update.documentError = documentError;
  } else if (documentResult.status === "failed") {
    update.documentStatus = "failed";
    update.documentError = documentError;
  }

  const released = await Prescription.findOneAndUpdate(
    {
      _id: prescription._id,
      doctorId,
      finalizedAt: { $ne: null },
      releasedAt: null,
      supersededBy: null,
    },
    { $set: update },
    { new: true, runValidators: true }
  ).lean();

  if (!released) {
    throw createServiceError(
      "This prescription has already been released or is no longer eligible.",
      409
    );
  }

  logger.info(
    {
      doctorId,
      prescriptionId: String(released._id),
      documentStatus,
    },
    "Prescription released to patient portal"
  );

  return {
    prescription: serializeDetails(released, context),
    document: documentResult,
  };
};

export const releasePrescription = async ({
  doctorId,
  appointmentId,
  prescriptionId,
  now = new Date(),
  doctorFallback = null,
  documentBuilder = buildPrescriptionPdf,
  storage = { uploadPrescriptionDocument },
}) => {
  const appointment = await getAppointmentContext({
    doctorId,
    appointmentId,
    requireDocumentable: true,
    now,
  });
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const patientId = normalizeId(appointment.patientId);
  const prescription = await Prescription.findOne({
    _id: toObjectId(prescriptionId),
    doctorId,
    appointmentId,
    patientId,
  }).select(SUMMARY_SELECT).lean();

  ensureReleaseEligibility(prescription);

  return releaseLoadedPrescription({
    prescription,
    appointment,
    doctorId,
    now,
    doctorFallback,
    documentBuilder,
    storage,
  });
};

/**
 * Release by prescription ID alone. Resolves the owning appointment and patient
 * from the stored prescription; nothing is accepted from the client beyond the
 * authenticated doctor identity and prescription ID.
 */
export const releasePrescriptionById = async ({
  doctorId,
  prescriptionId,
  now = new Date(),
  doctorFallback = null,
  documentBuilder = buildPrescriptionPdf,
  storage = { uploadPrescriptionDocument },
}) => {
  if (!isValidId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const prescription = await Prescription.findOne({
    _id: toObjectId(prescriptionId),
    doctorId,
  }).select(SUMMARY_SELECT).lean();

  ensureReleaseEligibility(prescription);

  const appointment = await loadAppointmentForPrescription(prescription.appointmentId);
  if (
    !appointment ||
    normalizeId(appointment.doctorId) !== String(doctorId) ||
    normalizeId(appointment.patientId) !== normalizeId(prescription.patientId)
  ) {
    throw createServiceError("Prescription not found.", 404);
  }

  const patient = await loadPatient(normalizeId(prescription.patientId));
  if (patient) appointment.patientId = patient;

  return releaseLoadedPrescription({
    prescription,
    appointment,
    doctorId,
    now,
    doctorFallback,
    documentBuilder,
    storage,
  });
};

export const amendPrescription = async ({
  doctorId,
  appointmentId,
  prescriptionId,
  data = {},
  now = new Date(),
  doctorFallback = null,
}) => {
  const appointment = await getAppointmentContext({
    doctorId,
    appointmentId,
    requireDocumentable: true,
    now,
  });
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const patientId = normalizeId(appointment.patientId);
  const original = await Prescription.findOne({
    _id: toObjectId(prescriptionId),
    doctorId,
    appointmentId,
    patientId,
  }).select(SUMMARY_SELECT).lean();

  if (!original) throw createServiceError("Prescription not found.", 404);
  if (!original.finalizedAt) {
    throw createServiceError("Only finalized prescriptions can be amended.", 409);
  }
  if (original.supersededBy) {
    throw createServiceError(
      "This prescription has already been amended. Amend the latest version instead.",
      409
    );
  }

  const context = await serializeContext({ doctorId, appointment, doctorFallback });

  const existingDraft = await Prescription.findOne({
    amendsPrescriptionId: original._id,
    doctorId,
    patientId,
    status: "draft",
    finalizedAt: null,
  }).lean();
  if (existingDraft) return serializeDetails(existingDraft, context);

  if (data.submissionId) {
    const existing = await Prescription.findOne({
      doctorId,
      appointmentId,
      creationKey: data.submissionId,
    }).lean();
    if (existing) return serializeDetails(existing, context);
  }

  // An amendment is a new prescription record dated now. An expiry that has
  // already passed relative to the amendment date is not carried forward as an
  // immediately invalid validity window; the clinician can set a new one.
  const carriedValidUntil =
    original.validUntil && new Date(original.validUntil).getTime() >= now.getTime()
      ? original.validUntil
      : null;

  const created = await Prescription.create({
    patientId,
    doctorId,
    appointmentId,
    prescriptionNumber: generatePrescriptionNumber(),
    issueDate: now,
    validUntil: carriedValidUntil,
    status: "draft",
    medications: original.medications,
    instructions: original.instructions || "",
    notes: original.notes || "",
    recordedBy: doctorId,
    amendsPrescriptionId: original._id,
    amendmentNumber: (Number.isInteger(original.amendmentNumber) ? original.amendmentNumber : 0) + 1,
    amendmentReason: data.reason || "",
    creationKey: data.submissionId,
    documentStatus: "none",
  });

  await Prescription.updateOne(
    { _id: original._id },
    { $set: { amendedAt: now, amendedBy: doctorId } }
  );

  logger.info(
    {
      doctorId,
      appointmentId,
      prescriptionId: String(created._id),
      amendsPrescriptionId: String(original._id),
    },
    "Prescription amendment draft created"
  );

  return serializeDetails(created, context);
};

export const regeneratePrescriptionDocument = async ({
  doctorId,
  appointmentId,
  prescriptionId,
  now = new Date(),
  doctorFallback = null,
  documentBuilder = buildPrescriptionPdf,
  storage = { uploadPrescriptionDocument },
}) => {
  const appointment = await getAppointmentContext({
    doctorId,
    appointmentId,
    requireDocumentable: true,
    now,
  });
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const patientId = normalizeId(appointment.patientId);
  const prescription = await Prescription.findOne({
    _id: toObjectId(prescriptionId),
    doctorId,
    appointmentId,
    patientId,
  }).select(SUMMARY_SELECT).lean();

  if (!prescription) throw createServiceError("Prescription not found.", 404);
  if (!prescription.finalizedAt) {
    throw createServiceError("Only finalized prescriptions can have a document generated.", 409);
  }

  const context = await serializeContext({ doctorId, appointment, doctorFallback });
  const buffer = await documentBuilder({
    prescription,
    doctor: serializeDoctor(context.doctor, doctorFallback),
    patient: serializePatient(appointment.patientId),
    appointment: serializeAppointment(appointment),
  });
  const document = await storage.uploadPrescriptionDocument({
    buffer,
    mimeType: "application/pdf",
    doctorId,
    patientId,
    prescriptionId: String(prescription._id),
    prescriptionNumber: prescription.prescriptionNumber,
  });

  const updated = await Prescription.findOneAndUpdate(
    { _id: prescription._id, doctorId },
    { $set: { document, documentStatus: "generated", documentError: null } },
    { new: true, runValidators: true }
  ).lean();

  return {
    prescription: serializeDetails(updated, context),
    document: { status: "generated" },
  };
};

export const getDoctorPrescriptionDocument = async ({
  doctorId,
  appointmentId,
  prescriptionId,
  download = false,
  storage = { generateDocumentDeliveryUrl },
}) => {
  const appointment = await getAppointmentContext({ doctorId, appointmentId });
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const prescription = await Prescription.findOne({
    _id: toObjectId(prescriptionId),
    doctorId,
    appointmentId,
    patientId: normalizeId(appointment.patientId),
  }).select("document").lean();

  if (!prescription) throw createServiceError("Prescription not found.", 404);

  const document = prescription.document || {};
  if (!document.publicId || !Number.isInteger(Number(document.version)) || !document.format) {
    throw createServiceError("No document is available for this prescription.", 404);
  }

  return {
    documentUrl: storage.generateDocumentDeliveryUrl({
      publicId: document.publicId,
      version: document.version,
      format: document.format,
      download,
    }),
  };
};

const summarizePrescriptionCollection = async (doctorId) => {
  const baseFilter = { doctorId };
  const [total, draft, finalized, released, awaitingRelease, recent] = await Promise.all([
    Prescription.countDocuments(baseFilter),
    Prescription.countDocuments({ ...baseFilter, status: "draft" }),
    Prescription.countDocuments({ ...baseFilter, finalizedAt: { $ne: null } }),
    Prescription.countDocuments({ ...baseFilter, releasedAt: { $ne: null } }),
    Prescription.countDocuments({
      ...baseFilter,
      finalizedAt: { $ne: null },
      releasedAt: null,
    }),
    Prescription.find(baseFilter)
      .select(SUMMARY_SELECT)
      .populate(appointmentPopulate)
      .populate(patientPopulate)
      .populate(amendsPopulate)
      .sort({ issueDate: -1, createdAt: -1, _id: -1 })
      .limit(5)
      .lean(),
  ]);

  return {
    total,
    draft,
    finalized,
    released,
    awaitingRelease,
    recent: recent.map(serializeSummary),
  };
};

export const getDoctorPrescriptionHistory = async ({
  doctorId,
  page = 1,
  limit = 10,
  status,
  lifecycle,
  search,
  from,
  to,
  sort,
}) => {
  if (!isValidId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }

  const pageValue = Number(page);
  const limitValue = Number(limit);
  const filter = { doctorId };

  if (status) filter.status = status;
  if (lifecycle === "draft") filter.finalizedAt = null;
  if (lifecycle === "finalized") filter.finalizedAt = { $ne: null };

  if (from || to) {
    filter.issueDate = {};
    if (from) filter.issueDate.$gte = new Date(`${from}T00:00:00.000Z`);
    if (to) filter.issueDate.$lte = new Date(`${to}T23:59:59.999Z`);
  }

  const normalizedSearch = typeof search === "string" ? search.trim() : "";
  if (normalizedSearch) {
    const regex = new RegExp(escapeRegex(normalizedSearch), "i");
    const matchingPatients = await User.find({
      role: USER_ROLES.PATIENT,
      fullName: regex,
    })
      .select("_id")
      .lean();

    filter.$or = [
      { prescriptionNumber: regex },
      { patientId: { $in: matchingPatients.map((patient) => patient._id) } },
    ];
  }

  const sortSpec = sort === "oldest"
    ? { issueDate: 1, createdAt: 1, _id: 1 }
    : { issueDate: -1, createdAt: -1, _id: -1 };

  const [prescriptions, total, summary] = await Promise.all([
    Prescription.find(filter)
      .select(SUMMARY_SELECT)
      .populate(appointmentPopulate)
      .populate(patientPopulate)
      .populate(amendsPopulate)
      .sort(sortSpec)
      .skip((pageValue - 1) * limitValue)
      .limit(limitValue)
      .lean(),
    Prescription.countDocuments(filter),
    summarizePrescriptionCollection(doctorId),
  ]);

  return {
    prescriptions: prescriptions.map(serializeSummary),
    pagination: {
      page: pageValue,
      limit: limitValue,
      total,
      totalPages: Math.ceil(total / limitValue),
    },
    summary,
    filters: {
      status: status || null,
      lifecycle: lifecycle || null,
      search: normalizedSearch,
      from: from || null,
      to: to || null,
      sort: sort || "newest",
    },
  };
};

/**
 * Read one prescription created by the authenticated doctor. The doctor
 * relationship on the stored record is the authorization boundary; the
 * caller never supplies a patient or another doctor identifier.
 */
export const getDoctorPrescriptionById = async ({
  doctorId,
  prescriptionId,
  doctorFallback = null,
}) => {
  if (!isValidId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const prescription = await Prescription.findOne({
    _id: toObjectId(prescriptionId),
    doctorId,
  })
    .select(SUMMARY_SELECT)
    .populate(appointmentPopulate)
    .populate(patientPopulate)
    .populate(amendsPopulate)
    .lean();

  if (!prescription) throw createServiceError("Prescription not found.", 404);

  const patient = prescription.patientId;
  if (patient && patient.role && patient.role !== USER_ROLES.PATIENT) {
    throw createServiceError("Prescription not found.", 404);
  }

  const doctor = await loadDoctor(doctorId, doctorFallback);

  const amendments = await Prescription.find({
    doctorId,
    amendsPrescriptionId: prescription._id,
  })
    .select(SUMMARY_SELECT)
    .populate(appointmentPopulate)
    .populate(patientPopulate)
    .populate(amendsPopulate)
    .sort({ createdAt: -1, _id: -1 })
    .lean();

  const appointment = prescription.appointmentId?._id
    ? prescription.appointmentId
    : null;

  const details = serializeDetails(prescription, {
    doctor,
    patient: patient?._id ? patient : null,
    appointment,
    fallbackDoctor: doctorFallback,
  });

  return {
    ...details,
    amendments: amendments.map(serializeSummary),
    permissions: {
      canEdit: !prescription.finalizedAt && prescription.status === "draft",
      canAmend: Boolean(prescription.finalizedAt && !prescription.supersededBy),
      canRelease: Boolean(
        prescription.finalizedAt &&
        !prescription.releasedAt &&
        !prescription.supersededBy
      ),
      canViewDocument: Boolean(
        prescription.document?.publicId &&
        prescription.document?.version &&
        prescription.document?.format
      ),
    },
  };
};

/**
 * Resolve a signed document URL for a doctor-owned prescription without
 * requiring the appointment identifier in the URL.
 */
export const getDoctorPrescriptionDocumentById = async ({
  doctorId,
  prescriptionId,
  download = false,
  storage = { generateDocumentDeliveryUrl },
}) => {
  if (!isValidId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }

  const prescription = await Prescription.findOne({
    _id: toObjectId(prescriptionId),
    doctorId,
  })
    .select("document")
    .lean();

  if (!prescription) throw createServiceError("Prescription not found.", 404);

  const document = prescription.document || {};
  if (!document.publicId || !Number.isInteger(Number(document.version)) || !document.format) {
    throw createServiceError("No document is available for this prescription.", 404);
  }

  return {
    documentUrl: storage.generateDocumentDeliveryUrl({
      publicId: document.publicId,
      version: document.version,
      format: document.format,
      download,
    }),
  };
};

export const doctorPrescriptionInternal = {
  ensureNoDuplicateMedications,
  medicationKey,
  normalizeMedications,
  serializeMedication,
  serializeSummary,
  validateForFinalization,
};
