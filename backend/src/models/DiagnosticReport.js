import mongoose from "mongoose";
import { ALLOWED_DOCUMENT_MIME_TYPES_FROZEN, MAX_DOCUMENT_SIZE } from "./LabReport.js";

const diagnosticReportDocumentSchema = new mongoose.Schema({
  provider: { type: String, enum: ["cloudinary"], required: true },
  publicId: { type: String, trim: true, max: 300 },
  version: { type: Number, min: 0 },
  format: { type: String, trim: true, max: 20 },
  mimeType: { type: String, trim: true, lowercase: true, enum: ALLOWED_DOCUMENT_MIME_TYPES_FROZEN },
  size: { type: Number, min: 1, max: MAX_DOCUMENT_SIZE },
  originalFilename: { type: String, trim: true, max: 200 },
  uploadedAt: Date,
}, { _id: false });

const diagnosticReportSchema = new mongoose.Schema({
  patientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Appointment" },
  reportTitle: { type: String, required: true, trim: true, maxlength: 200 },
  diagnosticType: { type: String, required: true, enum: ["x_ray", "mri", "ct_scan", "ultrasound", "ecg", "other"] },
  procedureName: { type: String, required: true, trim: true, maxlength: 200 },
  facilityName: { type: String, trim: true, maxlength: 200 },
  reportDate: { type: Date, required: true },
  // New records stay hidden unless an authorized workflow explicitly releases them.
  status: { type: String, enum: ["available", "pending", "withheld"], default: "pending" },
  uploadedAt: { type: Date, default: Date.now },
  document: diagnosticReportDocumentSchema,
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
}, { timestamps: true });

diagnosticReportSchema.index({ patientId: 1, reportDate: -1 });
diagnosticReportSchema.index({ patientId: 1, status: 1 });

export const DIAGNOSTIC_TYPES = Object.freeze(["x_ray", "mri", "ct_scan", "ultrasound", "ecg", "other"]);
export const DIAGNOSTIC_REPORT_STATUSES = Object.freeze(["available", "pending", "withheld"]);

export default mongoose.model("DiagnosticReport", diagnosticReportSchema);
