import mongoose from "mongoose";

import { QUEUE_STATUS } from "../constants/receptionist.js";

const queueEntrySchema = new mongoose.Schema(
  {
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      required: true,
      unique: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(QUEUE_STATUS),
      default: QUEUE_STATUS.WAITING,
      index: true,
    },
    checkedInAt: {
      type: Date,
      required: true,
    },
    calledAt: {
      type: Date,
      default: null,
    },
    startedAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    removedAt: {
      type: Date,
      default: null,
    },
    removedReason: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    updatedBy: {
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

queueEntrySchema.index({ status: 1, checkedInAt: 1 });
queueEntrySchema.index({ updatedAt: -1 });

const QueueEntry = mongoose.model("QueueEntry", queueEntrySchema);

export default QueueEntry;
