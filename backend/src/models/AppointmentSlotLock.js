
import mongoose from "mongoose";

const appointmentSlotLockSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    slotStart: {
      type: Date,
      required: true,
    },

    reservationKey: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },

    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      default: null,
    },

    expiresAt: {
      type: Date,
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// A doctor can have only one reservation per 15-minute slot.
appointmentSlotLockSchema.index(
  { doctorId: 1, slotStart: 1 },
  { unique: true }
);

// Automatically remove expired locks.
appointmentSlotLockSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

const AppointmentSlotLock = mongoose.model(
  "AppointmentSlotLock",
  appointmentSlotLockSchema
);

export default AppointmentSlotLock;
