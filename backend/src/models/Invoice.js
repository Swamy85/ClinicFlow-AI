import mongoose from "mongoose";

const invoiceStatuses = [
  "draft",
  "issued",
  "unpaid",
  "partially_paid",
  "paid",
  "overdue",
  "cancelled",
  "refunded",
];

const lineItemSchema = new mongoose.Schema({
  description: { type: String, required: true, trim: true, maxlength: 300 },
  quantity: { type: Number, required: true, min: 0.001 },
  unitPrice: { type: Number, required: true, min: 0 },
  lineTotal: { type: Number, required: true, min: 0 },
  // Source linkage is optional for legacy/manual invoices. Billing Executive
  // invoices set these fields so consultation and laboratory charges can be
  // traced back to their exact billable event.
  sourceType: {
    type: String,
    enum: ["consultation", "lab_test", "manual", "adjustment"],
    default: "manual",
  },
  sourceId: { type: mongoose.Schema.Types.ObjectId, default: null },
  testId: { type: mongoose.Schema.Types.ObjectId, default: null },
  chargeKey: { type: String, trim: true, maxlength: 200 },
}, { _id: false });

const taxSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  rate: { type: Number, min: 0 },
  amount: { type: Number, required: true, min: 0 },
}, { _id: false });

const invoiceDocumentSchema = new mongoose.Schema({
  provider: { type: String, enum: ["cloudinary"], required: true },
  publicId: { type: String, required: true, trim: true, maxlength: 300 },
  version: { type: Number, required: true, min: 1 },
  format: { type: String, required: true, trim: true, maxlength: 20 },
  uploadedAt: Date,
}, { _id: false });

const historyEntrySchema = new mongoose.Schema({
  action: { type: String, required: true, trim: true, maxlength: 80 },
  actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  note: { type: String, trim: true, maxlength: 500, default: "" },
  at: { type: Date, required: true, default: Date.now },
}, { _id: false });

const invoiceSchema = new mongoose.Schema({
  invoiceNumber: { type: String, required: true, trim: true, maxlength: 80 },
  patientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Appointment", default: null },
  consultationId: { type: mongoose.Schema.Types.ObjectId, ref: "Consultation", default: null },
  labOrderIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: "LabOrder" }], default: [] },
  issuedAt: { type: Date, required: true },
  dueDate: { type: Date, default: null },
  items: { type: [lineItemSchema], required: true, validate: [(items) => items.length > 0, "An invoice must contain at least one line item."] },
  subtotal: { type: Number, required: true, min: 0 },
  discount: { amount: { type: Number, min: 0 }, description: { type: String, trim: true, maxlength: 200 } },
  taxes: { type: [taxSchema], default: undefined },
  total: { type: Number, required: true, min: 0 },
  amountPaid: { type: Number, min: 0, default: 0 },
  refundedAmount: { type: Number, min: 0, default: 0 },
  balance: { type: Number, min: 0, default: 0 },
  currency: { type: String, required: true, uppercase: true, trim: true, match: /^[A-Z]{3}$/ },
  status: { type: String, enum: invoiceStatuses, required: true, default: "draft" },
  notes: { type: String, trim: true, maxlength: 500, default: "" },
  document: { type: invoiceDocumentSchema, default: undefined },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  paidAt: { type: Date, default: null },
  lastPaymentAt: { type: Date, default: null },
  lastRefundAt: { type: Date, default: null },
  cancelledAt: { type: Date, default: null },
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  cancellationReason: { type: String, trim: true, maxlength: 300, default: "" },
  idempotencyKey: { type: String, trim: true, maxlength: 120, select: false },
  history: { type: [historyEntrySchema], default: [] },
}, { timestamps: true, versionKey: false });

invoiceSchema.index({ patientId: 1, issuedAt: -1 });
invoiceSchema.index({ patientId: 1, status: 1, issuedAt: -1 });
invoiceSchema.index({ invoiceNumber: 1 }, { unique: true });
invoiceSchema.index({ status: 1, dueDate: 1 });
invoiceSchema.index({ issuedAt: -1, _id: -1 });
invoiceSchema.index(
  { idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: "string" } } },
);
invoiceSchema.index(
  { "items.chargeKey": 1 },
  { unique: true, partialFilterExpression: { "items.chargeKey": { $type: "string" } } },
);

export const INVOICE_STATUSES = Object.freeze(invoiceStatuses);
export const PATIENT_VISIBLE_INVOICE_STATUSES = Object.freeze(invoiceStatuses.filter((status) => status !== "draft"));

export default mongoose.model("Invoice", invoiceSchema);
