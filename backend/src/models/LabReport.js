import mongoose from "mongoose";

const ALLOWED_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
];

const MAX_DOCUMENT_SIZE_BYTES = 25 * 1024 * 1024;

const objectIdSchema = {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",
};

const reportStatusSchema = {
  type: String,
  enum: ["available", "pending", "withheld"],
  default: "available",
};

const labReportDocumentSchema = new mongoose.Schema(
  {
    provider: {
      type: String,
      enum: ["cloudinary"],
      required: true,
    },
    publicId: {
      type: String,
      trim: true,
      max: 300,
    },
    version: {
      type: Number,
      min: 0,
    },
    format: {
      type: String,
      trim: true,
      max: 20,
    },
    mimeType: {
      type: String,
      trim: true,
      lowercase: true,
      enum: ALLOWED_DOCUMENT_MIME_TYPES,
    },
    size: {
      type: Number,
      min: 0,
      max: MAX_DOCUMENT_SIZE_BYTES,
    },
    originalFilename: {
      type: String,
      trim: true,
      max: 200,
    },
    uploadedAt: {
      type: Date,
    },
  },
  { _id: false },
);

labReportDocumentSchema.path("mimeType").validate(function (value) {
  if (!value) return true;
  return ALLOWED_DOCUMENT_MIME_TYPES.includes(value);
}, "Unsupported document MIME type.");

labReportDocumentSchema.path("size").validate(function (value) {
  if (!value) return true;
  return value > 0 && value <= MAX_DOCUMENT_SIZE_BYTES;
}, "Document size must be within the allowed limit.");

const reportVerificationEntrySchema = new mongoose.Schema(
  {
    decision: {
      type: String,
      enum: ["approved", "rejected"],
      required: true,
    },
    reason: { type: String, trim: true, maxlength: 500, default: "" },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    verifiedAt: { type: Date, required: true },
  },
  { _id: true },
);

const labReportSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Patient reference is required."],
      index: true,
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      index: true,
    },
    reportTitle: {
      type: String,
      required: [true, "Report title is required."],
      trim: true,
      max: [200, "Report title cannot exceed 200 characters."],
    },
    testName: {
      type: String,
      required: [true, "Test name is required."],
      trim: true,
      max: [200, "Test name cannot exceed 200 characters."],
    },
    testCategory: {
      type: String,
      trim: true,
      max: [100, "Test category cannot exceed 100 characters."],
    },
    labName: {
      type: String,
      trim: true,
      max: [200, "Laboratory name cannot exceed 200 characters."],
    },
    reportDate: {
      type: Date,
      required: [true, "Report date is required."],
    },
    status: {
      ...reportStatusSchema,
      index: true,
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    document: labReportDocumentSchema,
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    // Optional laboratory workflow relationships. Existing patient-facing
    // reports created before this module remain valid because every field is
    // optional.
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LabOrder",
      default: null,
      index: true,
    },
    sampleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LabSample",
      default: null,
      index: true,
    },
    testId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      index: true,
    },
    resultId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LabResult",
      default: null,
      index: true,
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    verificationStatus: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
      index: true,
    },
    verifiedAt: { type: Date, default: null },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    rejectionReason: { type: String, trim: true, maxlength: 500, default: "" },
    verificationHistory: {
      type: [reportVerificationEntrySchema],
      default: [],
    },
    releasedAt: { type: Date, default: null },
    releasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  { timestamps: true },
);

labReportSchema.index({ patientId: 1, reportDate: -1 });
labReportSchema.index({ patientId: 1, status: 1 });
labReportSchema.index({ orderId: 1, createdAt: -1 });
labReportSchema.index({ verificationStatus: 1, createdAt: -1 });

export const LAB_REPORT_STATUSES = Object.freeze([
  "available",
  "pending",
  "withheld",
]);

export const MAX_DOCUMENT_SIZE = MAX_DOCUMENT_SIZE_BYTES;
export const ALLOWED_DOCUMENT_MIME_TYPES_FROZEN = Object.freeze(
  ALLOWED_DOCUMENT_MIME_TYPES,
);

export default mongoose.model("LabReport", labReportSchema);
