import mongoose from "mongoose";

import {
  COORDINATOR_DEPARTMENTS,
  COORDINATOR_TASK_CATEGORIES,
} from "../constants/coordinator.js";
import {
  STAFF_TASK_PRIORITY,
  STAFF_TASK_STATUS,
} from "../constants/staff.js";

const staffTaskSchema = new mongoose.Schema(
  {
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    assignedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2_000,
      default: "",
    },
    category: {
      type: String,
      enum: Object.values(COORDINATOR_TASK_CATEGORIES),
      default: COORDINATOR_TASK_CATEGORIES.OTHER,
    },
    department: {
      type: String,
      enum: [...Object.values(COORDINATOR_DEPARTMENTS), null],
      default: null,
    },
    priority: {
      type: String,
      enum: Object.values(STAFF_TASK_PRIORITY),
      default: STAFF_TASK_PRIORITY.NORMAL,
    },
    status: {
      type: String,
      enum: Object.values(STAFF_TASK_STATUS),
      default: STAFF_TASK_STATUS.PENDING,
    },
    dueAt: {
      type: Date,
      default: null,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    reassignedAt: {
      type: Date,
      default: null,
    },
    reassignedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    reassignmentCount: {
      type: Number,
      min: 0,
      default: 0,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

staffTaskSchema.index({ assigneeId: 1, status: 1, dueAt: 1 });
staffTaskSchema.index({ assigneeId: 1, dueAt: 1 });
staffTaskSchema.index({ department: 1, status: 1, dueAt: 1 });
staffTaskSchema.index({ status: 1, dueAt: 1 });
staffTaskSchema.index({ assignedById: 1, createdAt: -1 });

const StaffTask = mongoose.model("StaffTask", staffTaskSchema);

export default StaffTask;
