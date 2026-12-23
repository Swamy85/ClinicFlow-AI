import mongoose from "mongoose";

import {
  LAB_LIMITS,
  LAB_SAMPLE_STATUS,
  LAB_SAMPLE_STATUSES,
  LAB_SAMPLE_TYPES,
} from "../constants/lab.js";

const sampleStatusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: LAB_SAMPLE_STATUSES,
      required: true,
    },
    changedAt: { type: Date, required: true },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_STATUS_REASON_LENGTH,
      default: "",
    },
  },
  { _id: true }
);

// One collection event for one ordered test. Recollection creates a new sample
// with a new identifier and a link to the previous event; the old event is never
// overwritten or deleted.
const labSampleSchema = new mongoose.Schema(
  {
    sampleIdentifier: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LabOrder",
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
    sampleType: {
      type: String,
      enum: LAB_SAMPLE_TYPES,
      required: true,
    },
    attempt: {
      type: Number,
      min: 1,
      default: 1,
    },
    previousSampleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LabSample",
      default: null,
    },
    isCurrent: {
      type: Boolean,
      default: true,
      index: true,
    },
    collectedAt: { type: Date, required: true },
    collectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    collectionNotes: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_COLLECTION_NOTES_LENGTH,
      default: "",
    },
    receivedAt: { type: Date, default: null },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    status: {
      type: String,
      enum: LAB_SAMPLE_STATUSES,
      default: LAB_SAMPLE_STATUS.COLLECTED,
      index: true,
    },
    statusHistory: {
      type: [sampleStatusHistorySchema],
      default: [],
    },
    rejectedAt: { type: Date, default: null },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_STATUS_REASON_LENGTH,
      default: "",
    },
    recollectionReason: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_STATUS_REASON_LENGTH,
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

labSampleSchema.index(
  { orderId: 1, testId: 1, attempt: 1 },
  { unique: true }
);
labSampleSchema.index(
  { orderId: 1, testId: 1 },
  { unique: true, partialFilterExpression: { isCurrent: true } }
);
labSampleSchema.index({ status: 1, updatedAt: -1 });
labSampleSchema.index({ orderId: 1, createdAt: -1 });

const LabSample = mongoose.model("LabSample", labSampleSchema);

export default LabSample;
