import mongoose from "mongoose";
import { ALLOWED_DOCUMENT_MIME_TYPES_FROZEN, MAX_DOCUMENT_SIZE } from "./LabReport.js";

const optionalText = (maxlength) => ({ type: String, trim: true, maxlength });

const medicationSchema = new mongoose.Schema({
  medicationName: { type: String, required: true, trim: true, maxlength: 160 },
  // Brand and generic names are stored independently so clinician wording is
  // never collapsed into a single derived label.
  genericName: optionalText(160),
  brandName: optionalText(160),
  strength: optionalText(80),
  dosage: optionalText(120),
  dosageUnit: optionalText(40),
  route: optionalText(80),
  frequency: optionalText(120),
  duration: optionalText(120),
  // Optional structured duration. The free-text `duration` value remains the
  // canonical display value and is never rewritten from these fields.
  durationValue: { type: Number, min: 1, max: 3_650 },
  durationUnit: { type: String, enum: ["days", "weeks", "months"] },
  quantity: optionalText(80),
  instructions: optionalText(500),
  refills: { type: Number, min: 0, max: 99 },
}, { _id: false });

const prescriptionDocumentSchema = new mongoose.Schema({
  provider: { type: String, enum: ["cloudinary"], required: true },
  publicId: { type: String, trim: true, maxlength: 300 },
  version: { type: Number, min: 0 },
  format: { type: String, trim: true, maxlength: 20 },
  mimeType: { type: String, trim: true, lowercase: true, enum: ALLOWED_DOCUMENT_MIME_TYPES_FROZEN },
  size: { type: Number, min: 1, max: MAX_DOCUMENT_SIZE },
  originalFilename: { type: String, trim: true, maxlength: 200 },
  uploadedAt: Date,
}, { _id: false });

const prescriptionSchema = new mongoose.Schema({
  patientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  doctorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Appointment" },
  prescriptionNumber: { type: String, required: true, trim: true, maxlength: 80 },
  issueDate: { type: Date, required: true },
  validUntil: { type: Date, default: null },
  status: { type: String, enum: ["draft", "pending", "active", "completed", "cancelled", "expired", "withheld"], default: "draft" },
  medications: { type: [medicationSchema], default: [] },
  // Prescription-level, patient-facing content. These are part of the
  // prescription itself, never copied from private clinical notes.
  instructions: optionalText(2_000),
  notes: optionalText(1_000),
  document: prescriptionDocumentSchema,
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  // Finalization and amendment trail. Finalized prescriptions are immutable;
  // corrections are recorded as linked amendment records.
  finalizedAt: { type: Date, default: null },
  finalizedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  amendedAt: { type: Date, default: null },
  amendedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  amendsPrescriptionId: { type: mongoose.Schema.Types.ObjectId, ref: "Prescription", default: null },
  amendmentNumber: { type: Number, min: 0, default: 0 },
  amendmentReason: optionalText(500),
  supersededBy: { type: mongoose.Schema.Types.ObjectId, ref: "Prescription", default: null },
  supersededAt: { type: Date, default: null },
  // Optional client-generated idempotency key. It prevents a repeated create
  // submission from producing a duplicate draft.
  creationKey: { type: String, trim: true, maxlength: 100 },
  documentStatus: { type: String, enum: ["none", "generated", "failed"], default: "none" },
  documentError: { type: String, trim: true, maxlength: 300 },
  // Visibility requires both an explicitly released lifecycle status and release timestamp.
  releasedAt: { type: Date, default: null },
  releasedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { timestamps: true, versionKey: false });

prescriptionSchema.index({ patientId: 1, issueDate: -1 });
prescriptionSchema.index({ patientId: 1, status: 1 });
prescriptionSchema.index({ patientId: 1, releasedAt: 1, issueDate: -1 });
prescriptionSchema.index({ doctorId: 1, issueDate: -1 });
prescriptionSchema.index({ patientId: 1, prescriptionNumber: 1 }, { unique: true });
prescriptionSchema.index({ doctorId: 1, patientId: 1, createdAt: -1, _id: -1 });
prescriptionSchema.index({ appointmentId: 1, createdAt: -1, _id: -1 });
prescriptionSchema.index({ amendsPrescriptionId: 1 });
prescriptionSchema.index(
  { doctorId: 1, appointmentId: 1, creationKey: 1 },
  { unique: true, partialFilterExpression: { creationKey: { $type: "string" } } }
);

export const PRESCRIPTION_STATUSES = Object.freeze(["draft", "pending", "active", "completed", "cancelled", "expired", "withheld"]);
export const RELEASED_PRESCRIPTION_STATUSES = Object.freeze(["active", "completed", "cancelled", "expired"]);

export default mongoose.model("Prescription", prescriptionSchema);
