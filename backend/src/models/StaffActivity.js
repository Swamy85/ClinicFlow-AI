import mongoose from "mongoose";

import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";

// Read-only audit trail for staff self-service actions. No update or delete
// API is exposed; records are append-only.
const staffActivitySchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    category: {
      type: String,
      enum: Object.values(STAFF_ACTIVITY_CATEGORY),
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    outcome: {
      type: String,
      enum: ["success", "denied", "error"],
      default: null,
    },
    changes: [{
      field: { type: String, trim: true, maxlength: 120 },
      previousValue: { type: String, maxlength: 300 },
      newValue: { type: String, maxlength: 300 },
    }],
    referenceType: {
      type: String,
      enum: [...Object.values(STAFF_TASK_REFERENCE_TYPE), null],
      default: null,
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

staffActivitySchema.index({ actorId: 1, createdAt: -1 });
staffActivitySchema.index({ referenceType: 1, referenceId: 1, createdAt: -1 });

const StaffActivity = mongoose.model("StaffActivity", staffActivitySchema);

export default StaffActivity;
