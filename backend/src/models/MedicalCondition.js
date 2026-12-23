import mongoose from "mongoose";

export const CONDITION_CATEGORIES = Object.freeze([
  "chronic",
  "acute",
  "congenital",
  "other",
]);

export const CONDITION_STATUSES = Object.freeze([
  "active",
  "resolved",
  "historical",
]);

export const CONDITION_SEVERITIES = Object.freeze([
  "mild",
  "moderate",
  "severe",
]);

const medicalConditionSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    category: {
      type: String,
      enum: CONDITION_CATEGORIES,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    diagnosedAt: {
      type: Date,
      default: null,
      validate: {
        validator: (value) => !value || value <= new Date(),
        message: "Diagnosis date cannot be in the future.",
      },
    },
    status: {
      type: String,
      enum: CONDITION_STATUSES,
    },
    severity: {
      type: String,
      enum: CONDITION_SEVERITIES,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Patient-scoped reads are ordered by diagnosis date, then record date.
medicalConditionSchema.index({ patientId: 1, diagnosedAt: -1, createdAt: -1 });

const MedicalCondition = mongoose.model("MedicalCondition", medicalConditionSchema);

export default MedicalCondition;
