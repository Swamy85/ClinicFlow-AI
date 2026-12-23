import mongoose from "mongoose";

import { CLINICAL_DOCUMENT_STATUSES } from "../constants/consultation.js";

const sectionAuthorship = {
  status: {
    type: String,
    enum: CLINICAL_DOCUMENT_STATUSES,
    default: "draft",
  },
  recordedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  recordedAt: {
    type: Date,
    default: null,
  },
  updatedAt: {
    type: Date,
    default: null,
  },
};

const symptomsSchema = new mongoose.Schema(
  {
    chiefComplaint: { type: String, trim: true, maxlength: 200, default: "" },
    description: { type: String, trim: true, maxlength: 2_000, default: "" },
    duration: { type: String, trim: true, maxlength: 100, default: "" },
    onset: { type: String, trim: true, maxlength: 100, default: "" },
    details: { type: String, trim: true, maxlength: 1_000, default: "" },
    ...sectionAuthorship,
  },
  { _id: false }
);

const diagnosisSchema = new mongoose.Schema(
  {
    primaryDiagnosis: { type: String, trim: true, maxlength: 300, default: "" },
    secondaryDiagnosis: { type: String, trim: true, maxlength: 300, default: "" },
    description: { type: String, trim: true, maxlength: 2_000, default: "" },
    ...sectionAuthorship,
  },
  { _id: false }
);

const treatmentPlanSchema = new mongoose.Schema(
  {
    instructions: { type: String, trim: true, maxlength: 5_000, default: "" },
    notes: { type: String, trim: true, maxlength: 2_000, default: "" },
    ...sectionAuthorship,
  },
  { _id: false }
);

const followUpSchema = new mongoose.Schema(
  {
    // Stored as UTC midnight for a date-only recommendation. The doctor's
    // timezone at the time of recording is stored alongside it so the date is
    // never interpreted as a booked appointment instant.
    date: { type: Date, default: null },
    note: { type: String, trim: true, maxlength: 500, default: "" },
    timezone: { type: String, trim: true, maxlength: 100, default: null },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    recordedAt: { type: Date, default: null },
    updatedAt: { type: Date, default: null },
  },
  { _id: false }
);

const consultationSchema = new mongoose.Schema(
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
    symptoms: { type: symptomsSchema, default: () => ({}) },
    diagnosis: { type: diagnosisSchema, default: () => ({}) },
    treatmentPlan: { type: treatmentPlanSchema, default: () => ({}) },
    followUp: { type: followUpSchema, default: () => ({}) },
    // Explicit clinician-controlled publication gate. Until this is set the
    // entire consultation is private, regardless of individual section status.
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

// Patient history across consultations remains chronological and separable.
consultationSchema.index({ patientId: 1, createdAt: -1 });
consultationSchema.index({ patientId: 1, releasedAt: 1, createdAt: -1 });

const Consultation = mongoose.model("Consultation", consultationSchema);

export default Consultation;
