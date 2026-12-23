import mongoose from "mongoose";

import { CLINICAL_DOCUMENT_STATUSES } from "../constants/consultation.js";

const clinicalNoteSchema = new mongoose.Schema(
  {
    consultationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Consultation",
      required: true,
      index: true,
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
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
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 5_000,
    },
    status: {
      type: String,
      enum: CLINICAL_DOCUMENT_STATUSES,
      default: "draft",
    },
    // A note is patient-visible only after both finalization and this explicit
    // release gate are satisfied.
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

// Notes remain private to the authoring consultation until explicitly released.
clinicalNoteSchema.index({ appointmentId: 1, createdAt: -1, _id: -1 });
clinicalNoteSchema.index({ doctorId: 1, createdAt: -1 });
clinicalNoteSchema.index({ patientId: 1, releasedAt: 1, createdAt: -1 });

const ClinicalNote = mongoose.model("ClinicalNote", clinicalNoteSchema);

export default ClinicalNote;
