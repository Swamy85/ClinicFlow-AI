
import mongoose from "mongoose";

import {
  APPOINTMENT_STATUS,
  APPOINTMENT_TYPES,
  APPOINTMENT_DURATION_MINUTES,
} from "../constants/appointment.js";

const appointmentSchema = new mongoose.Schema(
  {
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

    scheduledAt: {
      type: Date,
      required: true,
    },

    durationMinutes: {
      type: Number,
      default: APPOINTMENT_DURATION_MINUTES.DEFAULT,
      min: APPOINTMENT_DURATION_MINUTES.MINIMUM,
      max: APPOINTMENT_DURATION_MINUTES.MAXIMUM,
    },

    type: {
      type: String,
      enum: Object.values(APPOINTMENT_TYPES),
      default: APPOINTMENT_TYPES.IN_PERSON,
    },

    reason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },

    status: {
      type: String,
      enum: Object.values(APPOINTMENT_STATUS),
      default: APPOINTMENT_STATUS.PENDING,
    },

    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },

    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationOperationId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      select: false,
    },

    // Reliable lifecycle timestamps. These are set explicitly by the
    // transition services and are never derived from updatedAt.
    confirmedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    noShowAt: {
      type: Date,
      default: null,
    },

    checkedInAt: {
      type: Date,
      default: null,
    },
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    slotReservationKey: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      select: false,
    },
    rescheduleLockToken: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
      select: false,
    },
    rescheduleLockExpiresAt: {
      type: Date,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Efficient patient appointment history.
appointmentSchema.index({
  patientId: 1,
  scheduledAt: -1,
});

// Efficient doctor schedule lookup.
appointmentSchema.index({
  doctorId: 1,
  scheduledAt: 1,
});

// Efficient newest-first doctor activity feed lookup.
appointmentSchema.index({
  doctorId: 1,
  createdAt: -1,
  _id: -1,
});

// Efficient filtering by appointment status and date.
appointmentSchema.index({
  status: 1,
  scheduledAt: 1,
});

// Efficient same-day check-in and front-desk list lookups.
appointmentSchema.index({
  checkedInAt: 1,
  scheduledAt: 1,
});

// Ensure the appointment is scheduled in the future.
appointmentSchema.pre("validate", function () {
  if (
    this.isNew &&
    this.scheduledAt &&
    this.scheduledAt <= new Date()
  ) {
    this.invalidate(
      "scheduledAt",
      "An appointment must be scheduled in the future."
    );
  }
});

const Appointment = mongoose.model(
  "Appointment",
  appointmentSchema
);

export default Appointment;
