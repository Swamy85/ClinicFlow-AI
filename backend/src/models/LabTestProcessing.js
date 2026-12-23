import mongoose from "mongoose";

import {
  LAB_LIMITS,
  LAB_PROCESSING_STATUS,
} from "../constants/lab.js";

const processingHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: Object.values(LAB_PROCESSING_STATUS),
      required: true,
    },
    changedAt: { type: Date, required: true },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_COLLECTION_NOTES_LENGTH,
      default: "",
    },
  },
  { _id: true }
);

// Processing is linked to exactly one sample event. A recollection therefore
// receives its own processing record instead of reusing a rejected sample's
// history.
const labTestProcessingSchema = new mongoose.Schema(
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
      unique: true,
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
    status: {
      type: String,
      enum: Object.values(LAB_PROCESSING_STATUS),
      default: LAB_PROCESSING_STATUS.IN_PROGRESS,
      index: true,
    },
    startedAt: { type: Date, required: true },
    startedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    completedAt: { type: Date, default: null },
    completedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_COLLECTION_NOTES_LENGTH,
      default: "",
    },
    history: {
      type: [processingHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

labTestProcessingSchema.index({ orderId: 1, testId: 1 });
labTestProcessingSchema.index({ status: 1, updatedAt: -1 });

const LabTestProcessing = mongoose.model(
  "LabTestProcessing",
  labTestProcessingSchema
);

export default LabTestProcessing;
