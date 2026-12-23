import mongoose from "mongoose";

import {
  COMMUNICATION_CATEGORIES,
  COMMUNICATION_CHANNELS,
  COMMUNICATION_DELIVERY_STATUS,
} from "../constants/receptionist.js";

const patientCommunicationSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    sentBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      default: null,
      index: true,
    },
    category: {
      type: String,
      enum: Object.values(COMMUNICATION_CATEGORIES),
      required: true,
    },
    channel: {
      type: String,
      enum: Object.values(COMMUNICATION_CHANNELS),
      required: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    deliveryStatus: {
      type: String,
      enum: Object.values(COMMUNICATION_DELIVERY_STATUS),
      default: COMMUNICATION_DELIVERY_STATUS.QUEUED,
    },
    sentAt: {
      type: Date,
      default: null,
    },
    failureReason: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },
    dedupeKey: {
      type: String,
      required: true,
      select: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

patientCommunicationSchema.index(
  { dedupeKey: 1 },
  { unique: true }
);
patientCommunicationSchema.index({ patientId: 1, createdAt: -1 });
patientCommunicationSchema.index({ sentBy: 1, createdAt: -1 });

const PatientCommunication = mongoose.model(
  "PatientCommunication",
  patientCommunicationSchema
);

export default PatientCommunication;
