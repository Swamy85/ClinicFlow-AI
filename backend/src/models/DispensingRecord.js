import mongoose from "mongoose";

const allocationSchema = new mongoose.Schema(
  {
    batchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MedicineBatch",
      required: true,
    },
    batchNumber: { type: String, required: true, trim: true, maxlength: 80 },
    quantity: { type: Number, required: true, min: 1, max: 1_000_000 },
    expiryDate: { type: Date, required: true },
  },
  { _id: false },
);

const dispensingItemSchema = new mongoose.Schema(
  {
    medicationIndex: { type: Number, required: true, min: 0, max: 999 },
    medicationName: { type: String, required: true, trim: true, maxlength: 160 },
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Medicine",
      required: true,
    },
    prescribedQuantity: {
      type: Number,
      required: true,
      min: 1,
      max: 1_000_000,
    },
    quantity: { type: Number, required: true, min: 1, max: 1_000_000 },
    batchAllocations: { type: [allocationSchema], default: [] },
  },
  { _id: false },
);

const dispensingRecordSchema = new mongoose.Schema(
  {
    dispensingNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    prescriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Prescription",
      required: true,
      index: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    pharmacistId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    items: { type: [dispensingItemSchema], default: [] },
    dispensedAt: { type: Date, required: true },
    notes: { type: String, trim: true, maxlength: 500, default: "" },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

dispensingRecordSchema.index({ dispensingNumber: 1 }, { unique: true });
dispensingRecordSchema.index({ prescriptionId: 1, dispensedAt: -1, _id: -1 });
dispensingRecordSchema.index({ patientId: 1, dispensedAt: -1, _id: -1 });
dispensingRecordSchema.index({ pharmacistId: 1, dispensedAt: -1, _id: -1 });
dispensingRecordSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } },
);

const DispensingRecord = mongoose.model(
  "DispensingRecord",
  dispensingRecordSchema,
);

export default DispensingRecord;
