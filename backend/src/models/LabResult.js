import mongoose from "mongoose";

import {
  LAB_LIMITS,
  LAB_RESULT_STATUS,
  LAB_RESULT_TYPES,
} from "../constants/lab.js";

const verificationEntrySchema = new mongoose.Schema(
  {
    decision: {
      type: String,
      enum: ["approved", "rejected"],
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_VERIFICATION_REASON_LENGTH,
      default: "",
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    verifiedAt: { type: Date, required: true },
    // The result status that existed before the decision is recorded so the
    // complete verification history survives later corrections.
    resultStatus: {
      type: String,
      enum: Object.values(LAB_RESULT_STATUS),
      required: true,
    },
  },
  { _id: true }
);

// A versioned laboratory result. Drafts can be edited in place, but submitted,
// approved and rejected results are immutable. A correction creates a new
// version linked through amendsResultId and keeps every prior version.
const labResultSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LabOrder",
      required: true,
      index: true,
    },
    sampleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LabSample",
      required: true,
      index: true,
    },
    testId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    version: {
      type: Number,
      min: 1,
      default: 1,
    },
    isCurrent: {
      type: Boolean,
      default: true,
      index: true,
    },
    amendsResultId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LabResult",
      default: null,
    },
    resultType: {
      type: String,
      enum: LAB_RESULT_TYPES,
      required: true,
    },
    value: {
      type: String,
      required: true,
      trim: true,
      maxlength: LAB_LIMITS.MAX_RESULT_VALUE_LENGTH,
    },
    numericValue: {
      type: Number,
      default: null,
    },
    unit: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_UNIT_LENGTH,
      default: "",
    },
    referenceRange: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_REFERENCE_RANGE_LENGTH,
      default: "",
    },
    observations: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_OBSERVATIONS_LENGTH,
      default: "",
    },
    status: {
      type: String,
      enum: Object.values(LAB_RESULT_STATUS),
      default: LAB_RESULT_STATUS.DRAFT,
      index: true,
    },
    enteredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    submittedAt: { type: Date, default: null },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    verifiedAt: { type: Date, default: null },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_VERIFICATION_REASON_LENGTH,
      default: "",
    },
    verificationHistory: {
      type: [verificationEntrySchema],
      default: [],
    },
    supersededAt: { type: Date, default: null },
    supersededBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    releasedAt: { type: Date, default: null },
    releasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

labResultSchema.index(
  { sampleId: 1, testId: 1, version: 1 },
  { unique: true }
);
labResultSchema.index(
  { orderId: 1, testId: 1 },
  { unique: true, partialFilterExpression: { isCurrent: true } }
);
labResultSchema.index({ status: 1, submittedAt: 1 });
labResultSchema.index({ orderId: 1, createdAt: -1 });
labResultSchema.index({ patientId: 1, status: 1, createdAt: -1 });

const LabResult = mongoose.model("LabResult", labResultSchema);

export default LabResult;
