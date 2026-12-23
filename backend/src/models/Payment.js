import mongoose from "mongoose";

const paymentStatuses = ["pending", "processing", "successful", "failed", "cancelled", "refunded", "partially_refunded"];
const paymentSchema = new mongoose.Schema({
  transactionReference: { type: String, required: true, trim: true, maxlength: 120 },
  receiptNumber: { type: String, trim: true, maxlength: 80 },
  patientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: "Invoice", default: null },
  appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Appointment", default: null },
  // Kept for authorized reconciliation; never selected for patient responses.
  paymentGatewayReference: { type: String, trim: true, maxlength: 200, select: false },
  amount: { type: Number, required: true, min: 0.01 },
  currency: { type: String, required: true, uppercase: true, trim: true, match: /^[A-Z]{3}$/ },
  paymentMethod: { type: String, trim: true, maxlength: 80 },
  paymentProvider: { type: String, trim: true, maxlength: 80 },
  status: { type: String, required: true, enum: paymentStatuses },
  transactionAt: { type: Date, required: true },
  paidAt: { type: Date, default: null },
  // A verified server process may record cumulative refund data here.
  refundAmount: { type: Number, min: 0, default: 0 },
  refundedAt: { type: Date, default: null },
  originalTransactionReference: { type: String, trim: true, maxlength: 120 },
  // Only a pre-sanitized, patient-facing explanation belongs in this field.
  patientSafeFailureMessage: { type: String, trim: true, maxlength: 300, select: false },
  notes: { type: String, trim: true, maxlength: 500, default: "" },
  idempotencyKey: { type: String, trim: true, maxlength: 120, select: false },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
}, { timestamps: true, versionKey: false });

paymentSchema.index({ patientId: 1, transactionAt: -1 });
paymentSchema.index({ patientId: 1, status: 1, transactionAt: -1 });
paymentSchema.index({ invoiceId: 1 });
paymentSchema.index({ transactionAt: -1, _id: -1 });
paymentSchema.index(
  { receiptNumber: 1 },
  { unique: true, partialFilterExpression: { receiptNumber: { $type: "string" } } },
);
paymentSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } },
);

export const PAYMENT_STATUSES = Object.freeze(paymentStatuses);
export default mongoose.model("Payment", paymentSchema);
