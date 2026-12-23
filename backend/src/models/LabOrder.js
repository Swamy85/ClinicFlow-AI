import mongoose from "mongoose";

import {
  LAB_LIMITS,
  LAB_ORDER_PRIORITY,
  LAB_ORDER_STATUS,
  LAB_SAMPLE_TYPES,
} from "../constants/lab.js";

const orderedTestSchema = new mongoose.Schema(
  {
    testName: {
      type: String,
      required: [true, "Ordered test name is required."],
      trim: true,
      maxlength: LAB_LIMITS.MAX_TEST_NAME_LENGTH,
    },
    testCode: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_TEST_CODE_LENGTH,
      default: "",
    },
    sampleType: {
      type: String,
      enum: [...LAB_SAMPLE_TYPES, null],
      default: null,
    },
    instructions: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_INSTRUCTIONS_LENGTH,
      default: "",
    },
  },
  { _id: true }
);

// A doctor-authorized laboratory order. Ordered tests keep their own subdocument
// identifiers so a sample, processing record and result can all point at the
// exact ordered test instead of relying on a mutable test name.
const labOrderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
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
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Appointment",
      default: null,
      index: true,
    },
    consultationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Consultation",
      default: null,
      index: true,
    },
    tests: {
      type: [orderedTestSchema],
      validate: {
        validator: (tests) =>
          Array.isArray(tests) &&
          tests.length > 0 &&
          tests.length <= LAB_LIMITS.MAX_ORDER_TESTS,
        message: "A laboratory order must contain between 1 and 30 tests.",
      },
    },
    priority: {
      type: String,
      enum: Object.values(LAB_ORDER_PRIORITY),
      default: LAB_ORDER_PRIORITY.ROUTINE,
      index: true,
    },
    clinicalInstructions: {
      type: String,
      trim: true,
      maxlength: LAB_LIMITS.MAX_CLINICAL_INSTRUCTIONS_LENGTH,
      default: "",
    },
    status: {
      type: String,
      enum: Object.values(LAB_ORDER_STATUS),
      default: LAB_ORDER_STATUS.PENDING,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    cancelledAt: { type: Date, default: null },
    cancelledBy: {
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

labOrderSchema.index({ patientId: 1, createdAt: -1 });
labOrderSchema.index({ doctorId: 1, createdAt: -1 });
labOrderSchema.index({ status: 1, priority: 1, createdAt: -1 });
labOrderSchema.index({ appointmentId: 1, createdAt: -1 });

const LabOrder = mongoose.model("LabOrder", labOrderSchema);

export default LabOrder;
