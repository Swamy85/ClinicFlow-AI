import mongoose from "mongoose";

import { VITAL_RANGES, VITAL_UNITS } from "../constants/consultation.js";

const range = (key) => ({
  type: Number,
  min: VITAL_RANGES[key].min,
  max: VITAL_RANGES[key].max,
  default: null,
});

// A stored unit snapshot keeps historical readings intelligible even if the
// application-wide unit labels are ever changed. It is optional so readings
// created before this field existed still serialize through the shared
// defaults.
const vitalsUnitsSchema = new mongoose.Schema(
  {
    bloodPressure: { type: String, default: VITAL_UNITS.bloodPressure },
    heartRate: { type: String, default: VITAL_UNITS.heartRate },
    respiratoryRate: { type: String, default: VITAL_UNITS.respiratoryRate },
    temperature: { type: String, default: VITAL_UNITS.temperature },
    oxygenSaturation: { type: String, default: VITAL_UNITS.oxygenSaturation },
    height: { type: String, default: VITAL_UNITS.height },
    weight: { type: String, default: VITAL_UNITS.weight },
    bmi: { type: String, default: VITAL_UNITS.bmi },
  },
  { _id: false }
);

const vitalsSchema = new mongoose.Schema(
  {
    // Doctor consultation readings always carry a consultation. Nurse-recorded
    // readings belong to a nursing assignment instead, so this reference is
    // optional for backward compatibility with both workflows.
    consultationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Consultation",
      default: null,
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
    // The staff account that actually captured the reading. Existing doctor
    // records fall back to doctorId when this is null.
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    recordedByRole: {
      type: String,
      enum: ["doctor", "nurse", null],
      default: null,
    },
    nursingAssignmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "NursingAssignment",
      default: null,
      index: true,
    },
    source: {
      type: String,
      enum: ["consultation", "nursing"],
      default: "consultation",
    },
    units: {
      type: vitalsUnitsSchema,
      default: () => ({ ...VITAL_UNITS }),
    },
    measuredAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    systolicPressure: range("systolicPressure"),
    diastolicPressure: range("diastolicPressure"),
    heartRate: range("heartRate"),
    respiratoryRate: range("respiratoryRate"),
    temperatureCelsius: range("temperatureCelsius"),
    oxygenSaturation: range("oxygenSaturation"),
    heightCm: range("heightCm"),
    weightKg: range("weightKg"),
    // Derived by the service only when both height and weight are supplied in
    // the same reading. Clients never submit this value.
    bmi: {
      type: Number,
      min: 5,
      max: 100,
      default: null,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1_000,
      default: "",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

vitalsSchema.pre("validate", function validateMeasurements() {
  const measurementFields = [
    "systolicPressure",
    "diastolicPressure",
    "heartRate",
    "respiratoryRate",
    "temperatureCelsius",
    "oxygenSaturation",
    "heightCm",
    "weightKg",
  ];

  if (!measurementFields.some((field) => this[field] !== null && this[field] !== undefined)) {
    this.invalidate("measuredAt", "At least one vital measurement is required.");
  }

  if (
    this.systolicPressure !== null &&
    this.systolicPressure !== undefined &&
    this.diastolicPressure !== null &&
    this.diastolicPressure !== undefined &&
    this.systolicPressure <= this.diastolicPressure
  ) {
    this.invalidate(
      "diastolicPressure",
      "Systolic pressure must be greater than diastolic pressure."
    );
  }
});

// Newest readings are read first for this patient. Readings are append-only
// through the doctor consultation service.
vitalsSchema.index({ patientId: 1, measuredAt: -1, _id: -1 });
vitalsSchema.index({ consultationId: 1, measuredAt: -1, _id: -1 });
vitalsSchema.index({ nursingAssignmentId: 1, measuredAt: -1, _id: -1 });

const Vitals = mongoose.model("Vitals", vitalsSchema);

export default Vitals;
