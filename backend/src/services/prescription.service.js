import Prescription, { RELEASED_PRESCRIPTION_STATUSES } from "../models/Prescription.js";
import { generateDocumentDeliveryUrl } from "./labReportDocument.service.js";

const RELEASED_FILTER = { releasedAt: { $ne: null }, status: { $in: RELEASED_PRESCRIPTION_STATUSES } };
const isValidObjectId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);

const serializeDoctor = (doctor) => doctor ? {
  id: String(doctor._id),
  name: doctor.fullName || "Clinician",
  designation: doctor.designation || null,
} : null;

const serializePrescriptionSummary = (prescription) => {
  const document = prescription.document || {};
  return {
    id: String(prescription._id),
    prescriptionNumber: prescription.prescriptionNumber,
    issueDate: prescription.issueDate ? new Date(prescription.issueDate).toISOString() : null,
    validUntil: prescription.validUntil ? new Date(prescription.validUntil).toISOString() : null,
    doctor: serializeDoctor(prescription.doctorId),
    status: prescription.status,
    finalizedAt: prescription.finalizedAt ? new Date(prescription.finalizedAt).toISOString() : null,
    releasedAt: prescription.releasedAt ? new Date(prescription.releasedAt).toISOString() : null,
    amendmentNumber: Number.isInteger(prescription.amendmentNumber) ? prescription.amendmentNumber : 0,
    supersededBy: prescription.supersededBy ? String(prescription.supersededBy) : null,
    isSuperseded: Boolean(prescription.supersededBy),
    medicationCount: Array.isArray(prescription.medications) ? prescription.medications.length : 0,
    hasDocument: Boolean(document.publicId && document.version && document.format),
    documentFileType: document.format || null,
    documentSize: Number.isFinite(document.size) ? document.size : null,
  };
};

const serializeMedication = (medication) => ({
  medicationName: medication.medicationName,
  strength: medication.strength || null,
  dosage: medication.dosage || null,
  route: medication.route || null,
  frequency: medication.frequency || null,
  duration: medication.duration || null,
  quantity: medication.quantity || null,
  instructions: medication.instructions || null,
  refills: Number.isInteger(medication.refills) ? medication.refills : null,
});

const serializePrescriptionDetails = (prescription) => ({
  ...serializePrescriptionSummary(prescription),
  amendmentReason: prescription.amendmentReason || null,
  amendsPrescriptionId: prescription.amendsPrescriptionId
    ? String(prescription.amendsPrescriptionId._id || prescription.amendsPrescriptionId)
    : null,
  amendsPrescriptionNumber: prescription.amendsPrescriptionId?.prescriptionNumber || null,
  supersededAt: prescription.supersededAt ? new Date(prescription.supersededAt).toISOString() : null,
  documentMimeType: prescription.document?.mimeType || null,
  documentFilename: prescription.document?.originalFilename || null,
  instructions: prescription.instructions || null,
  notes: prescription.notes || null,
  appointment: prescription.appointmentId ? {
    id: String(prescription.appointmentId._id),
    scheduledAt: prescription.appointmentId.scheduledAt ? new Date(prescription.appointmentId.scheduledAt).toISOString() : null,
    type: prescription.appointmentId.type || null,
    status: prescription.appointmentId.status || null,
  } : null,
  medications: Array.isArray(prescription.medications) ? prescription.medications.map(serializeMedication) : [],
});

const validatePatientId = (patientId) => {
  if (isValidObjectId(patientId)) return;
  const error = new Error("Authenticated patient identity is invalid.");
  error.statusCode = 401;
  throw error;
};

export const getPatientPrescriptions = async ({ patientId, page = 1, limit = 10, status }) => {
  validatePatientId(patientId);
  const pageValue = Number(page);
  const limitValue = Number(limit);
  const filter = { patientId, ...RELEASED_FILTER, ...(status ? { status } : {}) };
  const [prescriptions, total] = await Promise.all([
    Prescription.find(filter)
      .select("prescriptionNumber issueDate validUntil status medications doctorId document finalizedAt releasedAt amendmentNumber supersededBy")
      .populate({ path: "doctorId", select: "_id fullName designation", match: { role: "doctor" } })
      .sort({ issueDate: -1, createdAt: -1 })
      .skip((pageValue - 1) * limitValue)
      .limit(limitValue)
      .lean(),
    Prescription.countDocuments(filter),
  ]);
  return {
    prescriptions: prescriptions.map(serializePrescriptionSummary),
    pagination: { page: pageValue, limit: limitValue, total, totalPages: Math.ceil(total / limitValue) },
  };
};

export const getPatientPrescriptionDetails = async ({ patientId, prescriptionId }) => {
  validatePatientId(patientId);
  if (!isValidObjectId(prescriptionId)) {
    const error = new Error("Invalid prescription identifier.");
    error.statusCode = 400;
    throw error;
  }
  const prescription = await Prescription.findOne({ _id: prescriptionId, patientId, ...RELEASED_FILTER })
    .select("prescriptionNumber issueDate validUntil status instructions notes medications doctorId appointmentId document finalizedAt releasedAt amendmentNumber amendmentReason amendsPrescriptionId supersededBy supersededAt")
    .populate({ path: "doctorId", select: "_id fullName designation", match: { role: "doctor" } })
    .populate({ path: "appointmentId", select: "_id patientId scheduledAt type status", match: { patientId } })
    .populate({ path: "amendsPrescriptionId", select: "_id prescriptionNumber" })
    .lean();
  if (!prescription) {
    const error = new Error("Prescription not found.");
    error.statusCode = 404;
    throw error;
  }
  return serializePrescriptionDetails(prescription);
};

export const getPatientPrescriptionDocument = async ({ patientId, prescriptionId, download = false, storage = { generateDocumentDeliveryUrl } }) => {
  validatePatientId(patientId);
  if (!isValidObjectId(prescriptionId)) {
    const error = new Error("Invalid prescription identifier.");
    error.statusCode = 400;
    throw error;
  }
  const prescription = await Prescription.findOne({ _id: prescriptionId, patientId, ...RELEASED_FILTER }).select("document").lean();
  if (!prescription) {
    const error = new Error("Prescription not found.");
    error.statusCode = 404;
    throw error;
  }
  const document = prescription.document || {};
  if (!document.publicId || !Number.isInteger(Number(document.version)) || !document.format) {
    const error = new Error("No document is available for this prescription.");
    error.statusCode = 404;
    throw error;
  }
  return {
    documentUrl: storage.generateDocumentDeliveryUrl({
      publicId: document.publicId,
      version: document.version,
      format: document.format,
      download,
    }),
    mimeType: document.mimeType || null,
    filename: document.originalFilename || null,
    format: document.format,
  };
};
