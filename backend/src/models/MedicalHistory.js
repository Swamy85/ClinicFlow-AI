import mongoose from "mongoose";

export const MEDICAL_HISTORY_CATEGORIES = Object.freeze([
  "medical_event",
  "diagnosis",
  "surgery",
  "procedure",
  "medical_background",
]);

const medicalHistorySchema = new mongoose.Schema(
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
    category: {
      type: String,
      enum: MEDICAL_HISTORY_CATEGORIES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    occurredAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Patient-scoped chronological reads; ties are stable by record creation time.
medicalHistorySchema.index({ patientId: 1, occurredAt: -1, createdAt: -1 });

const MedicalHistory = mongoose.model("MedicalHistory", medicalHistorySchema);

export default MedicalHistory;
