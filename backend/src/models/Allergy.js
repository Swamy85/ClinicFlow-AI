import mongoose from "mongoose";

export const ALLERGY_CATEGORIES = Object.freeze([
  "medication",
  "food",
  "environmental",
  "insect",
  "latex",
  "other",
]);

export const ALLERGY_SEVERITIES = Object.freeze([
  "mild",
  "moderate",
  "severe",
]);

export const ALLERGY_STATUSES = Object.freeze([
  "active",
  "inactive",
]);

const allergySchema = new mongoose.Schema(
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
      enum: ALLERGY_CATEGORIES,
    },
    reaction: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    severity: {
      type: String,
      enum: ALLERGY_SEVERITIES,
    },
    identifiedAt: {
      type: Date,
      default: null,
      validate: {
        validator: (value) => !value || value <= new Date(),
        message: "Identification date cannot be in the future.",
      },
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    status: {
      type: String,
      enum: ALLERGY_STATUSES,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Patient-scoped reads are ordered by identification date, then record date.
allergySchema.index({ patientId: 1, identifiedAt: -1, createdAt: -1 });

const Allergy = mongoose.model("Allergy", allergySchema);

export default Allergy;
