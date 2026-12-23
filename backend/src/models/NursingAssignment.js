import mongoose from "mongoose";

import { NURSING_ASSIGNMENT_STATUS } from "../constants/nursing.js";

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: Object.values(NURSING_ASSIGNMENT_STATUS),
      required: true,
    },
    changedAt: { type: Date, required: true },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { _id: false }
);

// One nursing-stage record per appointment. The receptionist appointment and
// queue documents are never mutated by this workflow; this collection is the
// explicit nurse-to-patient assignment boundary.
const nursingAssignmentSchema = new mongoose.Schema(
  {
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      unique: true,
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
    nurseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(NURSING_ASSIGNMENT_STATUS),
      default: NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
      index: true,
    },
    source: {
      type: String,
      enum: ["nurse"],
      default: "nurse",
    },
    checkedInAt: { type: Date, required: true },
    checkedInBy: {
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
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Fast "my assigned patients" and daily nursing-station lookups.
nursingAssignmentSchema.index({ nurseId: 1, status: 1, checkedInAt: -1 });
nursingAssignmentSchema.index({ nurseId: 1, checkedInAt: -1, _id: -1 });
nursingAssignmentSchema.index({ patientId: 1, checkedInAt: -1 });

const NursingAssignment = mongoose.model(
  "NursingAssignment",
  nursingAssignmentSchema
);

export default NursingAssignment;
