import mongoose from "mongoose";

import {
  BILLING_REFUND_STATUS,
  BILLING_REFUND_STATUSES,
} from "../constants/billing.js";

const refundHistorySchema = new mongoose.Schema({
  action: { type: String, required: true, trim: true, maxlength: 80 },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  note: { type: String, trim: true, maxlength: 500, default: "" },
  at: { type: Date, required: true, default: Date.now },
}, { _id: false });

const refundSchema = new mongoose.Schema({
  refundNumber: { type: String, required: true, trim: true, maxlength: 80 },
  paymentId: { type: mongoose.Schema.Types.ObjectId, ref: "Payment", required: true, index: true },
  invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", required: true, index: true },
  patientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  amount: { type: Number, required: true, min: 0.01 },
  currency: { type: String, required: true, uppercase: true, trim: true, match: /^[A-Z]{3}$/ },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  status: {
    type: String,
    required: true,
    enum: BILLING_REFUND_STATUSES,
    default: BILLING_REFUND_STATUS.PENDING_APPROVAL,
  },
  requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  requestedAt: { type: Date, required: true, default: Date.now },
  approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  approvedAt: { type: Date, default: null },
  rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  rejectedAt: { type: Date, default: null },
  rejectionReason: { type: String, trim: true, maxlength: 500, default: "" },
  processedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  processedAt: { type: Date, default: null },
  processingReference: { type: String, trim: true, maxlength: 120, default: "" },
  completedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  completedAt: { type: Date, default: null },
  completionReference: { type: String, trim: true, maxlength: 120, default: "" },
  failedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  failedAt: { type: Date, default: null },
  failureReason: { type: String, trim: true, maxlength: 500, default: "" },
  idempotencyKey: { type: String, trim: true, maxlength: 120, select: false },
  history: { type: [refundHistorySchema], default: [] },
}, { timestamps: true, versionKey: false });

refundSchema.index({ paymentId: 1, createdAt: -1 });
refundSchema.index({ invoiceId: 1, createdAt: -1 });
refundSchema.index({ patientId: 1, createdAt: -1 });
refundSchema.index({ status: 1, createdAt: -1 });
refundSchema.index({ refundNumber: 1 }, { unique: true });
refundSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } },
);

export default mongoose.model("Refund", refundSchema);
