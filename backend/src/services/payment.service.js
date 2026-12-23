import mongoose from "mongoose";
import Payment, { PAYMENT_STATUSES } from "../models/Payment.js";
import { PATIENT_VISIBLE_INVOICE_STATUSES } from "../models/Invoice.js";

const validId = (value) => typeof value === "string" && /^[a-f\d]{24}$/i.test(value);
const fail = (message, statusCode) => Object.assign(new Error(message), { statusCode });
const patientFilter = (patientId, status) => ({
  patientId,
  status: status === "all" ? { $in: PAYMENT_STATUSES } : status,
});

const invoicePopulate = (patientId) => ({
  path: "invoiceId",
  select: "_id patientId invoiceNumber status issuedAt",
  match: { patientId, status: { $in: PATIENT_VISIBLE_INVOICE_STATUSES }, issuedAt: { $lte: new Date() } },
});

const appointmentPopulate = (patientId) => ({
  path: "appointmentId",
  select: "_id patientId scheduledAt type doctorId",
  match: { patientId },
  populate: { path: "doctorId", select: "_id fullName role", match: { role: "doctor" } },
});

const sanitizePatientMessage = (value) => typeof value === "string"
  ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").replace(/https?:\/\/\S+/gi, "[link removed]").replace(/\bBearer\s+\S+/gi, "[authentication detail removed]").trim().slice(0, 300)
  : null;

const serializeInvoice = (invoice) => invoice ? ({
  id: String(invoice._id),
  invoiceNumber: invoice.invoiceNumber,
  status: invoice.status,
}) : null;

const serializeAppointment = (appointment) => appointment ? ({
  id: String(appointment._id),
  scheduledAt: appointment.scheduledAt ? new Date(appointment.scheduledAt).toISOString() : null,
  type: appointment.type || null,
  providerName: appointment.doctorId?.role === "doctor" ? appointment.doctorId.fullName : null,
}) : null;

const serializeSummary = (payment) => ({
  id: String(payment._id),
  transactionReference: payment.transactionReference,
  transactionDate: new Date(payment.transactionAt).toISOString(),
  amount: payment.amount,
  currency: payment.currency,
  paymentMethod: payment.paymentMethod || null,
  paymentProvider: payment.paymentProvider || null,
  status: payment.status,
  invoice: serializeInvoice(payment.invoiceId),
  appointment: serializeAppointment(payment.appointmentId),
});

const serializeDetails = (payment) => ({
  ...serializeSummary(payment),
  paidAt: payment.paidAt ? new Date(payment.paidAt).toISOString() : null,
  refund: payment.refundAmount !== undefined || payment.refundedAt || payment.originalTransactionReference ? {
    amount: Number.isFinite(payment.refundAmount) ? payment.refundAmount : null,
    refundedAt: payment.refundedAt ? new Date(payment.refundedAt).toISOString() : null,
    originalTransactionReference: payment.originalTransactionReference || null,
    status: ["refunded", "partially_refunded"].includes(payment.status) ? payment.status : null,
  } : null,
  failureMessage: payment.status === "failed" ? sanitizePatientMessage(payment.patientSafeFailureMessage) : null,
});

const validatePatient = (patientId) => {
  if (!validId(patientId)) throw fail("Authenticated patient identity is invalid.", 401);
};

export const getPatientPayments = async ({ patientId, page = 1, limit = 10, status = "all" }) => {
  validatePatient(patientId);
  const filter = patientFilter(patientId, status);
  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .select("transactionReference transactionAt amount currency paymentMethod paymentProvider status invoiceId appointmentId")
      .populate(invoicePopulate(patientId))
      .populate(appointmentPopulate(patientId))
      .sort({ transactionAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
  ]);
  return {
    payments: payments.map(serializeSummary),
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

export const getPatientPaymentStatusSummary = async ({ patientId }) => {
  validatePatient(patientId);
  const statuses = await Payment.aggregate([
    { $match: { patientId: new mongoose.Types.ObjectId(patientId), status: { $in: PAYMENT_STATUSES } } },
    { $group: { _id: "$status", count: { $sum: 1 }, latestTransactionAt: { $max: "$transactionAt" } } },
  ]).exec();
  const counts = Object.fromEntries(PAYMENT_STATUSES.map((status) => [status, 0]));
  for (const entry of statuses) counts[entry._id] = entry.count;
  const latest = statuses.reduce((value, entry) => entry.latestTransactionAt && (!value || entry.latestTransactionAt > value) ? entry.latestTransactionAt : value, null);
  return {
    counts,
    totalTransactions: Object.values(counts).reduce((sum, count) => sum + count, 0),
    latestTransactionAt: latest ? new Date(latest).toISOString() : null,
  };
};

export const getPatientPaymentDetails = async ({ patientId, paymentId }) => {
  validatePatient(patientId);
  if (!validId(paymentId)) throw fail("Invalid payment ID.", 400);
  const payment = await Payment.findOne({ _id: paymentId, patientId })
    .select("transactionReference transactionAt amount currency paymentMethod paymentProvider status paidAt refundAmount refundedAt originalTransactionReference patientSafeFailureMessage invoiceId appointmentId")
    .populate(invoicePopulate(patientId))
    .populate(appointmentPopulate(patientId))
    .lean();
  if (!payment) throw fail("Payment transaction not found.", 404);
  return serializeDetails(payment);
};
