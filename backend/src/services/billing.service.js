import { randomBytes } from "node:crypto";

import mongoose from "mongoose";

import Appointment from "../models/Appointment.js";
import Consultation from "../models/Consultation.js";
import Invoice, {
  INVOICE_STATUSES,
  PATIENT_VISIBLE_INVOICE_STATUSES,
} from "../models/Invoice.js";
import LabOrder from "../models/LabOrder.js";
import LabTestPrice from "../models/LabTestPrice.js";
import Notification from "../models/Notification.js";
import Payment, { PAYMENT_STATUSES } from "../models/Payment.js";
import Refund from "../models/Refund.js";
import StaffActivity from "../models/StaffActivity.js";
import User from "../models/User.js";
import logger from "../config/logger.js";

import {
  BILLING_ACTIVITY_ACTIONS,
  BILLING_CURRENCY,
  BILLING_DEFAULT_DUE_DAYS,
  BILLING_LIMITS,
  BILLING_REFUND_RESERVING_STATUSES,
  BILLING_REFUND_STATUS,
  BILLING_REFUND_TRANSITIONS,
} from "../constants/billing.js";
import { APPOINTMENT_STATUS, APPOINTMENT_TYPES } from "../constants/appointment.js";
import { LAB_ORDER_STATUS } from "../constants/lab.js";
import { NOTIFICATION_TYPES } from "../constants/notification.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../constants/roles.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";
import { normalizePhoneDigits } from "../utils/phone.js";
import { moneyAtLeastZero, roundMoney } from "../utils/money.js";
import { generateDocumentDeliveryUrl } from "./labReportDocument.service.js";
import { recordStaffActivity } from "./staff.service.js";
import { isNotificationTypeEnabled } from "./clinicRuntime.service.js";

const createServiceError = (message, statusCode) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const isValidId = (value) =>
  typeof value === "string" && mongoose.isValidObjectId(value);

const toObjectId = (value) => new mongoose.Types.ObjectId(value);

const normalizeId = (value) => {
  if (!value) return null;
  const raw = value._id || value;
  return raw ? String(raw) : null;
};

const serializeDate = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const serializeDateOnly = (value) => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
};

const normalizeName = (value) =>
  typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").toLowerCase()
    : "";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const truncateText = (value, maxlength) =>
  String(value || "").replace(/\s+/g, " ").trim().slice(0, maxlength);

const generateIdentifier = (prefix) => {
  const now = new Date();
  const datePart = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, "0"),
    String(now.getUTCDate()).padStart(2, "0"),
  ].join("");
  const randomPart = randomBytes(4).toString("hex").toUpperCase();
  return `${prefix}-${datePart}-${randomPart}`;
};

const APPOINTMENT_TYPE_LABELS = Object.freeze({
  [APPOINTMENT_TYPES.IN_PERSON]: "In-person consultation",
  [APPOINTMENT_TYPES.VIDEO]: "Video consultation",
});

const PAYABLE_INVOICE_STATUSES = Object.freeze([
  "issued",
  "unpaid",
  "partially_paid",
  "overdue",
  "refunded",
]);

const OUTSTANDING_INVOICE_STATUSES = Object.freeze([
  "unpaid",
  "partially_paid",
  "overdue",
]);

const REFUND_COUNTED_STATUSES = Object.freeze([
  ...BILLING_REFUND_RESERVING_STATUSES,
  BILLING_REFUND_STATUS.COMPLETED,
]);

const TIMESTAMP_POPULATE = [
  { path: "patientId", select: "fullName email phone dateOfBirth role status" },
  {
    path: "appointmentId",
    select: "scheduledAt type status doctorId",
    populate: { path: "doctorId", select: "fullName designation" },
  },
  { path: "consultationId", select: "_id appointmentId patientId doctorId" },
  { path: "labOrderIds", select: "_id orderNumber status" },
  { path: "recordedBy", select: "fullName" },
  { path: "issuedBy", select: "fullName" },
  { path: "cancelledBy", select: "fullName" },
  { path: "history.actorId", select: "fullName" },
];

const PAYMENT_REFUND_POPULATE = [
  { path: "patientId", select: "fullName email phone role" },
  {
    path: "invoiceId",
    select: "invoiceNumber status subtotal total amountPaid refundedAmount balance currency patientId issuedAt dueDate",
  },
  { path: "recordedBy", select: "fullName" },
];

const REFUND_POPULATE = [
  { path: "patientId", select: "fullName email phone role" },
  {
    path: "paymentId",
    select: "receiptNumber transactionReference amount currency status patientId invoiceId transactionAt refundAmount",
  },
  {
    path: "invoiceId",
    select: "invoiceNumber status total amountPaid refundedAmount balance currency patientId issuedAt dueDate",
  },
  { path: "requestedBy", select: "fullName" },
  { path: "approvedBy", select: "fullName" },
  { path: "rejectedBy", select: "fullName" },
  { path: "processedBy", select: "fullName" },
  { path: "completedBy", select: "fullName" },
  { path: "failedBy", select: "fullName" },
  { path: "history.actorId", select: "fullName" },
];

const isPopulated = (value, field) =>
  Boolean(
    value &&
      typeof value === "object" &&
      !(value instanceof mongoose.Types.ObjectId) &&
      value[field] !== undefined,
  );

const serializePatient = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "fullName")) {
    return { id, name: null, phone: null, email: null };
  }
  return {
    id,
    name: value.fullName || null,
    phone: value.phone || null,
    email: value.email || null,
  };
};

const serializeDoctor = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "fullName")) {
    return { id, name: null, designation: null };
  }
  return {
    id,
    name: value.fullName || null,
    designation: value.designation || null,
  };
};

const serializeAppointment = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "scheduledAt")) {
    return { id, scheduledAt: null, type: null, status: null, doctor: null };
  }
  return {
    id,
    scheduledAt: serializeDate(value.scheduledAt),
    type: value.type || null,
    status: value.status || null,
    doctor: serializeDoctor(value.doctorId),
  };
};

const serializeStaffRef = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "fullName")) return { id, name: null };
  return { id, name: value.fullName || null };
};

const serializeInvoiceRef = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "invoiceNumber")) {
    return { id, invoiceNumber: null, status: null, total: null, balance: null };
  }
  return {
    id,
    invoiceNumber: value.invoiceNumber,
    status: value.status,
    total: moneyAtLeastZero(value.total),
    balance: invoiceBalance(value),
    currency: value.currency || null,
  };
};

const serializePaymentRef = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "transactionReference")) {
    return { id, receiptNumber: null, transactionReference: null, amount: null, status: null };
  }
  return {
    id,
    receiptNumber: value.receiptNumber || null,
    transactionReference: value.transactionReference || null,
    amount: moneyAtLeastZero(value.amount),
    currency: value.currency || null,
    status: value.status || null,
  };
};

const moneyNumber = (value) =>
  Number.isFinite(Number(value)) ? roundMoney(Number(value)) : 0;

const invoiceBalance = (invoice) => {
  if (Number.isFinite(Number(invoice.balance))) {
    return moneyAtLeastZero(invoice.balance);
  }
  return moneyAtLeastZero(
    moneyNumber(invoice.total) -
      moneyNumber(invoice.amountPaid) +
      moneyNumber(invoice.refundedAmount),
  );
};

const isInvoiceOverdue = (invoice, now = new Date()) =>
  invoice.status !== "cancelled" &&
  invoice.status !== "draft" &&
  invoiceBalance(invoice) > 0 &&
  Boolean(invoice.dueDate) &&
  new Date(invoice.dueDate).getTime() < now.getTime();

const deriveInvoiceStatus = (invoice, now = new Date()) => {
  if (invoice.status === "cancelled") return "cancelled";
  if (invoice.status === "draft") return "draft";
  const total = moneyNumber(invoice.total);
  const amountPaid = moneyNumber(invoice.amountPaid);
  const refundedAmount = moneyNumber(invoice.refundedAmount);
  const netPaid = moneyAtLeastZero(amountPaid - refundedAmount);
  const balance = invoiceBalance(invoice);
  if (total > 0 && netPaid >= total) return "paid";
  if (balance <= 0) return amountPaid > 0 ? "paid" : "unpaid";
  if (
    amountPaid > 0 &&
    netPaid <= 0 &&
    refundedAmount > 0
  ) {
    return "refunded";
  }
  if (isInvoiceOverdue({ ...invoice, status: "unpaid" }, now)) {
    return "overdue";
  }
  if (netPaid > 0) return "partially_paid";
  return "unpaid";
};

const serializeInvoiceSummary = (invoice) => {
  const amountPaid = moneyNumber(invoice.amountPaid);
  const refundedAmount = moneyNumber(invoice.refundedAmount);
  return {
    id: String(invoice._id),
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    patient: serializePatient(invoice.patientId),
    appointment: serializeAppointment(invoice.appointmentId),
    issuedAt: serializeDate(invoice.issuedAt),
    dueDate: serializeDate(invoice.dueDate),
    currency: invoice.currency,
    subtotal: moneyAtLeastZero(invoice.subtotal),
    total: moneyAtLeastZero(invoice.total),
    amountPaid,
    refundedAmount,
    netPaid: moneyAtLeastZero(amountPaid - refundedAmount),
    balance: invoiceBalance(invoice),
    overdue: isInvoiceOverdue(invoice),
    createdAt: serializeDate(invoice.createdAt),
  };
};

const serializeInvoiceHistory = (history = []) =>
  history.map((entry) => ({
    action: entry.action,
    actor: serializeStaffRef(entry.actorId),
    note: entry.note || "",
    at: serializeDate(entry.at),
  }));

const serializeInvoiceDetails = (invoice) => ({
  ...serializeInvoiceSummary(invoice),
  items: (invoice.items || []).map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitPrice: moneyAtLeastZero(item.unitPrice),
    lineTotal: moneyAtLeastZero(item.lineTotal),
    sourceType: item.sourceType || "manual",
    sourceId: normalizeId(item.sourceId),
    testId: normalizeId(item.testId),
  })),
  discount: invoice.discount?.amount !== undefined
    ? {
        amount: moneyAtLeastZero(invoice.discount.amount),
        description: invoice.discount.description || null,
      }
    : null,
  taxes: (invoice.taxes || []).map((tax) => ({
    name: tax.name,
    rate: tax.rate ?? null,
    amount: moneyAtLeastZero(tax.amount),
  })),
  notes: invoice.notes || "",
  cancellation: invoice.cancelledAt
    ? {
        at: serializeDate(invoice.cancelledAt),
        by: serializeStaffRef(invoice.cancelledBy),
        reason: invoice.cancellationReason || "",
      }
    : null,
  recordedBy: serializeStaffRef(invoice.recordedBy),
  issuedBy: serializeStaffRef(invoice.issuedBy),
  documentAvailable: hasInvoiceDocument(invoice.document),
  history: serializeInvoiceHistory(invoice.history),
});

const serializePaymentHistory = (payment, refundTotals = null) => {
  const refundedAmount = moneyNumber(payment.refundAmount);
  const reservedAmount = refundTotals
    ? refundTotals.total
    : refundedAmount;
  return {
    id: String(payment._id),
    receiptNumber: payment.receiptNumber || null,
    transactionReference: payment.transactionReference,
    patient: serializePatient(payment.patientId),
    invoice: serializeInvoiceRef(payment.invoiceId),
    amount: moneyAtLeastZero(payment.amount),
    currency: payment.currency,
    paymentMethod: payment.paymentMethod || null,
    paymentProvider: payment.paymentProvider || null,
    status: payment.status,
    transactionAt: serializeDate(payment.transactionAt),
    paidAt: serializeDate(payment.paidAt),
    refundedAmount,
    refundableAmount: moneyAtLeastZero(
      moneyNumber(payment.amount) -
        (refundTotals ? reservedAmount : refundedAmount),
    ),
    notes: payment.notes || "",
    recordedBy: serializeStaffRef(payment.recordedBy),
  };
};

const serializeRefundHistory = (history = []) =>
  history.map((entry) => ({
    action: entry.action,
    actor: serializeStaffRef(entry.actorId),
    note: entry.note || "",
    at: serializeDate(entry.at),
  }));

const serializeRefund = (refund) => ({
  id: String(refund._id),
  refundNumber: refund.refundNumber,
  status: refund.status,
  amount: moneyAtLeastZero(refund.amount),
  currency: refund.currency,
  reason: refund.reason,
  patient: serializePatient(refund.patientId),
  payment: serializePaymentRef(refund.paymentId),
  invoice: serializeInvoiceRef(refund.invoiceId),
  requestedBy: serializeStaffRef(refund.requestedBy),
  requestedAt: serializeDate(refund.requestedAt),
  approvedBy: serializeStaffRef(refund.approvedBy),
  approvedAt: serializeDate(refund.approvedAt),
  rejectedBy: serializeStaffRef(refund.rejectedBy),
  rejectedAt: serializeDate(refund.rejectedAt),
  rejectionReason: refund.rejectionReason || "",
  processedBy: serializeStaffRef(refund.processedBy),
  processedAt: serializeDate(refund.processedAt),
  processingReference: refund.processingReference || "",
  completedBy: serializeStaffRef(refund.completedBy),
  completedAt: serializeDate(refund.completedAt),
  completionReference: refund.completionReference || "",
  failedBy: serializeStaffRef(refund.failedBy),
  failedAt: serializeDate(refund.failedAt),
  failureReason: refund.failureReason || "",
  history: serializeRefundHistory(refund.history),
  createdAt: serializeDate(refund.createdAt),
  updatedAt: serializeDate(refund.updatedAt),
});

const hasInvoiceDocument = (document) =>
  Boolean(
    document?.provider === "cloudinary" &&
      document.publicId &&
      Number.isInteger(Number(document.version)) &&
      Number(document.version) > 0 &&
      document.format,
  );

const recordBillingActivity = (actorId, action, description, referenceType, referenceId) =>
  recordStaffActivity({
    actorId,
    category: STAFF_ACTIVITY_CATEGORY.BILLING,
    action,
    description: truncateText(description, 300),
    referenceType,
    referenceId,
  });

const notifyRecipients = async ({ recipientIds, type, title, message, dedupeKey }) => {
  if (!Array.isArray(recipientIds) || recipientIds.length === 0) return;
  if (!(await isNotificationTypeEnabled(type))) return;
  await Promise.allSettled(
    recipientIds.map((recipientId) =>
      Notification.create({
        recipientId,
        type,
        title: truncateText(title, 120),
        message: truncateText(message, 300),
        dedupeKey: `${dedupeKey}:${normalizeId(recipientId)}`,
      }).catch((error) => {
        if (error.code !== 11000) {
          logger.warn(
            { errorName: error.name, errorCode: error.code },
            "Could not create billing notification",
          );
        }
      }),
    ),
  );
};

const findStaffRecipients = async (designations) => {
  const users = await User.find({
    role: USER_ROLES.STAFF,
    designation: { $in: designations },
    status: ACCOUNT_STATUS.ACTIVE,
  })
    .select("_id")
    .lean();
  return users.map((user) => user._id);
};

const notifyRefundApprovers = async ({ refund, dedupeKey, title, message }) => {
  const recipientIds = await findStaffRecipients([
    STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
  ]);
  await notifyRecipients({
    recipientIds,
    type: NOTIFICATION_TYPES.REFUND_REQUESTED,
    title,
    message,
    dedupeKey: `${dedupeKey}:${refund._id}`,
  });
};

const notifyRefundRequester = async ({ refund, type, title, message, dedupeKey }) => {
  if (!refund.requestedBy) return;
  await notifyRecipients({
    recipientIds: [refund.requestedBy],
    type,
    title,
    message,
    dedupeKey: `${dedupeKey}:${refund._id}`,
  });
};

const findPatientIdsBySearch = async (query) => {
  if (!query) return [];
  const regex = new RegExp(escapeRegex(query), "i");
  const or = [
    { fullName: regex },
    { email: regex },
    { phone: regex },
  ];
  const digits = normalizePhoneDigits(query);
  if (digits.length >= 4) or.push({ phoneNormalized: digits });
  const users = await User.find({
    role: USER_ROLES.PATIENT,
    $or: or,
  })
    .select("_id")
    .limit(50)
    .lean();
  return users.map((user) => user._id);
};

const requireStaff = (staffId) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
};

export const searchBillingPatients = async ({ q = "", page = 1, limit = BILLING_LIMITS.DEFAULT_LIST_LIMIT }) => {
  const filter = { role: USER_ROLES.PATIENT };
  if (q) {
    const regex = new RegExp(escapeRegex(q), "i");
    const or = [
      { fullName: regex },
      { email: regex },
      { phone: regex },
    ];
    const digits = normalizePhoneDigits(q);
    if (digits.length >= 4) or.push({ phoneNormalized: digits });
    filter.$or = or;
  }
  const skip = (page - 1) * limit;
  const [patients, total] = await Promise.all([
    User.find(filter)
      .select("_id fullName email phone dateOfBirth status")
      .sort({ fullName: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  return {
    patients: patients.map((patient) => ({
      id: String(patient._id),
      name: patient.fullName || null,
      email: patient.email || null,
      phone: patient.phone || null,
      dateOfBirth: serializeDateOnly(patient.dateOfBirth),
      status: patient.status || null,
    })),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

const consultationChargeKey = (appointmentId) => `consultation:${appointmentId}`;
const labChargeKey = (orderId, testId) => `lab:${orderId}:${testId}`;

const findBilledChargeKeys = async (keys) => {
  if (keys.length === 0) return new Set();
  const existing = await Invoice.find({ "items.chargeKey": { $in: keys } })
    .select("invoiceNumber items.chargeKey")
    .lean();
  const billed = new Set();
  existing.forEach((invoice) => {
    (invoice.items || []).forEach((item) => {
      if (item.chargeKey) billed.add(item.chargeKey);
    });
  });
  return billed;
};

export const listConsultationCharges = async ({
  patientId,
  q = "",
  page = 1,
  limit = BILLING_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  const filter = { status: APPOINTMENT_STATUS.COMPLETED };
  if (patientId) filter.patientId = patientId;
  if (q) {
    const patientIds = await findPatientIdsBySearch(q);
    if (patientIds.length === 0) {
      return {
        consultations: [],
        pagination: { page, limit, total: 0, pages: 0 },
      };
    }
    filter.patientId = { $in: patientIds };
  }

  const skip = (page - 1) * limit;
  const [appointments, total] = await Promise.all([
    Appointment.find(filter)
      .select("_id patientId doctorId scheduledAt type status completedAt")
      .populate([
        { path: "patientId", select: "fullName email phone role" },
        { path: "doctorId", select: "fullName designation doctorProfile.consultationFees" },
      ])
      .sort({ scheduledAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Appointment.countDocuments(filter),
  ]);

  const appointmentIds = appointments.map((appointment) => appointment._id);
  const [consultations, billedKeys] = await Promise.all([
    appointmentIds.length
      ? Consultation.find({ appointmentId: { $in: appointmentIds } })
          .select("_id appointmentId patientId doctorId")
          .lean()
      : [],
    findBilledChargeKeys(
      appointmentIds.map((appointmentId) => consultationChargeKey(appointmentId)),
    ),
  ]);
  const consultationByAppointment = new Map(
    consultations.map((consultation) => [
      String(consultation.appointmentId),
      consultation,
    ]),
  );

  return {
    consultations: appointments.map((appointment) => {
      const consultation = consultationByAppointment.get(String(appointment._id));
      const doctor = appointment.doctorId;
      const fees = isPopulated(doctor, "fullName")
        ? doctor.doctorProfile?.consultationFees
        : null;
      const fee = Array.isArray(fees)
        ? fees.find(
            (entry) =>
              entry.type === appointment.type && Number.isFinite(entry.amount),
          )
        : null;
      const chargeKey = consultationChargeKey(appointment._id);
      return {
        appointmentId: String(appointment._id),
        consultationId: consultation ? String(consultation._id) : null,
        patient: serializePatient(appointment.patientId),
        doctor: serializeDoctor(doctor),
        appointmentType: appointment.type || null,
        appointmentTypeLabel:
          APPOINTMENT_TYPE_LABELS[appointment.type] || appointment.type || null,
        scheduledAt: serializeDate(appointment.scheduledAt),
        completedAt: serializeDate(appointment.completedAt),
        pricingConfigured: Boolean(fee),
        fee: fee ? moneyAtLeastZero(fee.amount) : null,
        currency: fee?.currency || BILLING_CURRENCY,
        billed: billedKeys.has(chargeKey),
        chargeKey,
      };
    }),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

const loadLabPriceMap = async (tests) => {
  const codes = [...new Set(tests.map((test) => test.testCode).filter(Boolean))];
  const names = [...new Set(tests.map((test) => normalizeName(test.testName)).filter(Boolean))];
  const or = [];
  if (codes.length) or.push({ testCode: { $in: codes } });
  if (names.length) or.push({ normalizedName: { $in: names } });
  if (or.length === 0) return new Map();
  const prices = await LabTestPrice.find({ active: true, $or: or }).lean();
  const map = new Map();
  prices.forEach((price) => {
    if (price.testCode) map.set(`code:${String(price.testCode).toUpperCase()}`, price);
    if (price.normalizedName) map.set(`name:${price.normalizedName}`, price);
  });
  return map;
};

const resolveLabPrice = (priceMap, test) => {
  if (test.testCode) {
    const byCode = priceMap.get(`code:${String(test.testCode).toUpperCase()}`);
    if (byCode) return byCode;
  }
  return priceMap.get(`name:${normalizeName(test.testName)}`) || null;
};

export const listLabCharges = async ({
  patientId,
  orderId,
  q = "",
  page = 1,
  limit = BILLING_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  const filter = { status: { $ne: LAB_ORDER_STATUS.CANCELLED } };
  if (patientId) filter.patientId = patientId;
  if (orderId) filter._id = orderId;
  if (q) {
    const patientIds = await findPatientIdsBySearch(q);
    const orderRegex = new RegExp(escapeRegex(q), "i");
    filter.$or = [
      { orderNumber: orderRegex },
      ...(patientIds.length ? [{ patientId: { $in: patientIds } }] : []),
    ];
  }

  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    LabOrder.find(filter)
      .select(
        "_id orderNumber patientId doctorId appointmentId consultationId tests priority status createdAt",
      )
      .populate([
        { path: "patientId", select: "fullName email phone role" },
        { path: "doctorId", select: "fullName designation" },
      ])
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabOrder.countDocuments(filter),
  ]);

  const allTests = orders.flatMap((order) =>
    (order.tests || []).map((test) => ({ order, test })),
  );
  const priceMap = await loadLabPriceMap(
    allTests.map(({ test }) => test),
  );
  const allKeys = allTests.map(({ order, test }) =>
    labChargeKey(order._id, test._id),
  );
  const billedKeys = await findBilledChargeKeys(allKeys);

  const results = [];
  orders.forEach((order) => {
    const tests = (order.tests || []).map((test) => {
      const price = resolveLabPrice(priceMap, test);
      const key = labChargeKey(order._id, test._id);
      return {
        testId: String(test._id),
        testName: test.testName,
        testCode: test.testCode || null,
        sampleType: test.sampleType || null,
        pricingConfigured: Boolean(price),
        price: price ? moneyAtLeastZero(price.amount) : null,
        currency: price?.currency || BILLING_CURRENCY,
        billed: billedKeys.has(key),
        chargeKey: key,
      };
    });
    results.push({
      orderId: String(order._id),
      orderNumber: order.orderNumber,
      patient: serializePatient(order.patientId),
      doctor: serializeDoctor(order.doctorId),
      appointmentId: normalizeId(order.appointmentId),
      consultationId: normalizeId(order.consultationId),
      priority: order.priority || null,
      status: order.status || null,
      orderedAt: serializeDate(order.createdAt),
      tests,
      pricingRequired: tests.some((test) => !test.pricingConfigured),
      allTestsBilled: tests.length > 0 && tests.every((test) => test.billed),
    });
  });

  return {
    orders: results,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

const resolveConsultationLine = async ({
  patientId,
  appointmentId,
  consultationId,
}) => {
  let consultation = null;
  let resolvedAppointmentId = appointmentId;

  if (consultationId) {
    consultation = await Consultation.findById(consultationId).lean();
    if (!consultation) {
      throw createServiceError("Consultation not found.", 404);
    }
    if (String(consultation.patientId) !== String(patientId)) {
      throw createServiceError(
        "The consultation does not belong to the selected patient.",
        400,
      );
    }
    if (!resolvedAppointmentId) {
      resolvedAppointmentId = consultation.appointmentId;
    } else if (String(consultation.appointmentId) !== String(resolvedAppointmentId)) {
      throw createServiceError(
        "The consultation does not match the selected appointment.",
        400,
      );
    }
  }

  if (!resolvedAppointmentId) {
    throw createServiceError("An appointment is required for a consultation charge.", 400);
  }

  const appointment = await Appointment.findOne({
    _id: resolvedAppointmentId,
    patientId,
  }).lean();
  if (!appointment) {
    throw createServiceError("Appointment not found for this patient.", 404);
  }
  if (appointment.status !== APPOINTMENT_STATUS.COMPLETED) {
    throw createServiceError(
      "Only completed consultations can be billed.",
      409,
    );
  }

  if (!consultation) {
    consultation = await Consultation.findOne({
      appointmentId: appointment._id,
      patientId,
    }).lean();
  }

  const doctor = await User.findOne({
    _id: appointment.doctorId,
    role: USER_ROLES.DOCTOR,
  })
    .select("fullName doctorProfile.consultationFees")
    .lean();
  if (!doctor) {
    throw createServiceError("Consulting doctor not found.", 404);
  }

  const fee = (doctor.doctorProfile?.consultationFees || []).find(
    (entry) => entry.type === appointment.type && Number.isFinite(entry.amount),
  );
  if (!fee) {
    throw createServiceError(
      "Consultation pricing configuration is required for this appointment type.",
      409,
    );
  }
  const currency = fee.currency || BILLING_CURRENCY;
  if (currency !== BILLING_CURRENCY) {
    throw createServiceError(
      "Consultation pricing uses an unsupported currency.",
      409,
    );
  }
  const amount = moneyAtLeastZero(fee.amount);
  const typeLabel = APPOINTMENT_TYPE_LABELS[appointment.type] || "Consultation";
  return {
    appointmentId: appointment._id,
    consultationId: consultation ? consultation._id : null,
    currency,
    line: {
      description: `${typeLabel} - ${doctor.fullName}`,
      quantity: 1,
      unitPrice: amount,
      lineTotal: amount,
      sourceType: "consultation",
      sourceId: appointment._id,
      testId: null,
      chargeKey: consultationChargeKey(appointment._id),
    },
  };
};

const resolveLabLines = async ({ patientId, labTests }) => {
  if (!Array.isArray(labTests) || labTests.length === 0) {
    return { lines: [], orderIds: [] };
  }

  const orderIds = [...new Set(labTests.map((item) => item.orderId))];
  const orders = await LabOrder.find({
    _id: { $in: orderIds },
    patientId,
    status: { $ne: LAB_ORDER_STATUS.CANCELLED },
  })
    .select("_id orderNumber patientId tests status")
    .lean();

  if (orders.length !== orderIds.length) {
    throw createServiceError(
      "One or more laboratory orders were not found for this patient.",
      404,
    );
  }

  const orderById = new Map(orders.map((order) => [String(order._id), order]));
  const testLookup = new Map();
  labTests.forEach((item) => {
    const order = orderById.get(String(item.orderId));
    const test = (order?.tests || []).find(
      (entry) => String(entry._id) === String(item.testId),
    );
    if (!test) {
      throw createServiceError(
        "One or more laboratory tests were not found on the selected order.",
        404,
      );
    }
    testLookup.set(`${String(item.orderId)}:${String(item.testId)}`, {
      order,
      test,
    });
  });

  const tests = [...testLookup.values()].map(({ test }) => test);
  const priceMap = await loadLabPriceMap(tests);
  const missing = [];
  const lines = [];
  const usedOrderIds = new Set();

  testLookup.forEach(({ order, test }, key) => {
    const price = resolveLabPrice(priceMap, test);
    if (!price) {
      missing.push(`${test.testName} (${order.orderNumber})`);
      return;
    }
    if ((price.currency || BILLING_CURRENCY) !== BILLING_CURRENCY) {
      throw createServiceError(
        "Laboratory pricing uses an unsupported currency.",
        409,
      );
    }
    const amount = moneyAtLeastZero(price.amount);
    usedOrderIds.add(String(order._id));
    lines.push({
      description: `Laboratory test - ${test.testName}`,
      quantity: 1,
      unitPrice: amount,
      lineTotal: amount,
      sourceType: "lab_test",
      sourceId: order._id,
      testId: test._id,
      chargeKey: labChargeKey(order._id, test._id),
    });
  });

  if (missing.length > 0) {
    throw createServiceError(
      `Laboratory pricing configuration is required for: ${missing.join(", ")}.`,
      409,
    );
  }

  return {
    lines,
    orderIds: [...usedOrderIds],
  };
};

export const createBillingInvoice = async ({
  staffId,
  patientId,
  appointmentId,
  consultationId,
  labTests = [],
  items = [],
  dueDate,
  notes,
  issue = false,
  idempotencyKey,
}) => {
  requireStaff(staffId);
  if (!isValidId(patientId)) {
    throw createServiceError("Invalid patient ID.", 400);
  }

  const patient = await User.findOne({
    _id: patientId,
    role: USER_ROLES.PATIENT,
  })
    .select("_id fullName email phone status")
    .lean();
  if (!patient) {
    throw createServiceError("Patient not found.", 404);
  }

  if (idempotencyKey) {
    const existing = await Invoice.findOne({ idempotencyKey })
      .select("_id patientId")
      .lean();
    if (existing) {
      if (String(existing.patientId) !== String(patientId)) {
        throw createServiceError(
          "This idempotency key was already used for another patient.",
          409,
        );
      }
      return getBillingInvoiceDetails({ staffId, invoiceId: String(existing._id) });
    }
  }

  let consultation = null;
  if (appointmentId || consultationId) {
    consultation = await resolveConsultationLine({
      patientId,
      appointmentId,
      consultationId,
    });
  }

  const laboratory = await resolveLabLines({ patientId, labTests });

  const manualLines = items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitPrice: moneyAtLeastZero(item.unitPrice),
    lineTotal: moneyAtLeastZero(
      roundMoney(Number(item.quantity) * Number(item.unitPrice)),
    ),
    sourceType: "manual",
    sourceId: null,
    testId: null,
    chargeKey: null,
  }));

  const lines = [
    ...(consultation ? [consultation.line] : []),
    ...laboratory.lines,
    ...manualLines,
  ].filter((line) => line.chargeKey || line.sourceType === "manual");

  if (lines.length === 0) {
    throw createServiceError(
      "Add at least one consultation, laboratory test or manual charge.",
      400,
    );
  }
  if (lines.length > BILLING_LIMITS.MAX_INVOICE_ITEMS) {
    throw createServiceError(
      `An invoice cannot contain more than ${BILLING_LIMITS.MAX_INVOICE_ITEMS} line items.`,
      400,
    );
  }

  const chargeKeys = lines
    .map((line) => line.chargeKey)
    .filter((key) => typeof key === "string");
  const alreadyBilled = await findBilledChargeKeys(chargeKeys);
  if (alreadyBilled.size > 0) {
    const labels = [...alreadyBilled];
    throw createServiceError(
      `One or more charges are already invoiced: ${labels.join(", ")}.`,
      409,
    );
  }

  const now = new Date();
  const issueDate = now;
  const due = dueDate
    ? new Date(dueDate)
    : new Date(now.getTime() + BILLING_DEFAULT_DUE_DAYS * 24 * 60 * 60 * 1000);
  if (due.getTime() < issueDate.getTime()) {
    throw createServiceError("Due date cannot be before the invoice date.", 400);
  }

  const subtotal = moneyAtLeastZero(
    lines.reduce((sum, line) => roundMoney(sum + line.lineTotal), 0),
  );
  const status = issue ? "unpaid" : "draft";
  const actor = toObjectId(staffId);
  const history = [
    {
      action: issue ? "issued" : "created",
      actorId: actor,
      note: notes || "",
      at: now,
    },
  ];

  let invoice = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      invoice = await Invoice.create({
        invoiceNumber: generateIdentifier("INV"),
        patientId,
        appointmentId: consultation?.appointmentId || appointmentId || null,
        consultationId: consultation?.consultationId || null,
        labOrderIds: laboratory.orderIds,
        issuedAt: issueDate,
        dueDate: due,
        items: lines,
        subtotal,
        total: subtotal,
        amountPaid: 0,
        refundedAmount: 0,
        balance: subtotal,
        currency: BILLING_CURRENCY,
        status,
        notes: notes || "",
        recordedBy: actor,
        issuedBy: issue ? actor : null,
        idempotencyKey: idempotencyKey || undefined,
        history,
      });
      break;
    } catch (error) {
      if (error.code === 11000 && error.keyPattern?.invoiceNumber) {
        continue;
      }
      if (error.code === 11000 && error.keyPattern?.idempotencyKey) {
        const existing = await Invoice.findOne({ idempotencyKey })
          .select("_id patientId")
          .lean();
        if (existing && String(existing.patientId) === String(patientId)) {
          return getBillingInvoiceDetails({ staffId, invoiceId: String(existing._id) });
        }
        throw createServiceError(
          "This idempotency key was already used for another patient.",
          409,
        );
      }
      if (error.code === 11000 && error.keyPattern?.["items.chargeKey"]) {
        throw createServiceError(
          "One or more charges are already invoiced.",
          409,
        );
      }
      throw error;
    }
  }

  if (!invoice) {
    throw createServiceError(
      "Could not generate a unique invoice number. Please try again.",
      500,
    );
  }

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.INVOICE_CREATED,
    `Invoice ${invoice.invoiceNumber} created for ${patient.fullName || "patient"}.`,
    STAFF_TASK_REFERENCE_TYPE.INVOICE,
    invoice._id,
  );
  if (consultation) {
    await recordBillingActivity(
      staffId,
      BILLING_ACTIVITY_ACTIONS.CONSULTATION_CHARGE_ADDED,
      `Consultation charge added to invoice ${invoice.invoiceNumber}.`,
      STAFF_TASK_REFERENCE_TYPE.INVOICE,
      invoice._id,
    );
  }
  if (laboratory.lines.length > 0) {
    await recordBillingActivity(
      staffId,
      BILLING_ACTIVITY_ACTIONS.LAB_CHARGE_ADDED,
      `Laboratory charges added to invoice ${invoice.invoiceNumber}.`,
      STAFF_TASK_REFERENCE_TYPE.INVOICE,
      invoice._id,
    );
  }
  if (issue) {
    await recordBillingActivity(
      staffId,
      BILLING_ACTIVITY_ACTIONS.INVOICE_ISSUED,
      `Invoice ${invoice.invoiceNumber} issued.`,
      STAFF_TASK_REFERENCE_TYPE.INVOICE,
      invoice._id,
    );
    await notifyRecipients({
      recipientIds: [invoice.patientId],
      type: NOTIFICATION_TYPES.INVOICE_ISSUED,
      title: "New invoice issued",
      message: `Invoice ${invoice.invoiceNumber} for ${BILLING_CURRENCY} ${invoice.total.toFixed(2)} is available in your billing history.`,
      dedupeKey: `invoice-issued:${invoice._id}`,
    });
  }

  return getBillingInvoiceDetails({ staffId, invoiceId: String(invoice._id) });
};

const buildInvoiceListFilter = async ({
  status,
  patientId,
  q,
  outstandingOnly,
  from,
  to,
}) => {
  const filter = {};
  if (outstandingOnly) {
    filter.status = status === "all"
      ? { $in: OUTSTANDING_INVOICE_STATUSES }
      : status;
  } else if (status && status !== "all") {
    filter.status = status;
  }
  if (patientId) filter.patientId = patientId;
  if (from || to) {
    filter.issuedAt = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lt: to } : {}),
    };
  }
  if (q) {
    const patientIds = await findPatientIdsBySearch(q);
    filter.$or = [
      { invoiceNumber: new RegExp(escapeRegex(q), "i") },
      ...(patientIds.length ? [{ patientId: { $in: patientIds } }] : []),
    ];
  }
  return filter;
};

const invoicePopulateForList = [
  { path: "patientId", select: "fullName email phone role" },
  {
    path: "appointmentId",
    select: "scheduledAt type status doctorId",
    populate: { path: "doctorId", select: "fullName designation" },
  },
];

export const listBillingInvoices = async ({
  staffId,
  status = "all",
  patientId,
  q = "",
  sort = "issuedAt",
  order = "desc",
  page = 1,
  limit = BILLING_LIMITS.DEFAULT_LIST_LIMIT,
  outstandingOnly = false,
  from,
  to,
}) => {
  requireStaff(staffId);
  const filter = await buildInvoiceListFilter({
    status,
    patientId,
    q,
    outstandingOnly,
    from,
    to,
  });
  const direction = order === "asc" ? 1 : -1;
  const sortSpec = { [sort]: direction, _id: direction };
  const skip = (page - 1) * limit;
  const [invoices, total] = await Promise.all([
    Invoice.find(filter)
      .select(
        "_id invoiceNumber patientId appointmentId issuedAt dueDate currency subtotal total amountPaid refundedAmount balance status createdAt",
      )
      .populate(invoicePopulateForList)
      .sort(sortSpec)
      .skip(skip)
      .limit(limit)
      .lean(),
    Invoice.countDocuments(filter),
  ]);
  return {
    invoices: invoices.map(serializeInvoiceSummary),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const getOutstandingInvoices = async (params) =>
  listBillingInvoices({ ...params, outstandingOnly: true });

const findInvoiceDocument = async (invoiceId) => {
  if (!isValidId(invoiceId)) {
    throw createServiceError("Invalid invoice ID.", 400);
  }
  const invoice = await Invoice.findById(invoiceId)
    .populate(TIMESTAMP_POPULATE)
    .lean();
  if (!invoice) {
    throw createServiceError("Invoice not found.", 404);
  }
  return invoice;
};

export const getBillingInvoiceDetails = async ({ staffId, invoiceId }) => {
  requireStaff(staffId);
  const invoice = await findInvoiceDocument(invoiceId);
  const [payments, refunds] = await Promise.all([
    Payment.find({ invoiceId: invoice._id })
      .select(
        "receiptNumber transactionReference patientId invoiceId amount currency paymentMethod paymentProvider status transactionAt paidAt refundAmount notes recordedBy",
      )
      .populate([
        { path: "patientId", select: "fullName email phone role" },
        {
          path: "invoiceId",
          select: "invoiceNumber status total amountPaid refundedAmount balance currency patientId issuedAt dueDate",
        },
        { path: "recordedBy", select: "fullName" },
      ])
      .sort({ transactionAt: -1, _id: -1 })
      .lean(),
    Refund.find({ invoiceId: invoice._id })
      .select(
        "refundNumber paymentId invoiceId patientId amount currency reason status requestedBy requestedAt approvedBy approvedAt rejectedBy rejectedAt rejectionReason processedBy processedAt processingReference completedBy completedAt completionReference failedBy failedAt failureReason createdAt updatedAt",
      )
      .populate(REFUND_POPULATE)
      .sort({ createdAt: -1, _id: -1 })
      .lean(),
  ]);
  return {
    invoice: {
      ...serializeInvoiceDetails(invoice),
      payments: payments.map((payment) => serializePaymentHistory(payment)),
      refunds: refunds.map(serializeRefund),
    },
  };
};

export const issueBillingInvoice = async ({ staffId, invoiceId }) => {
  requireStaff(staffId);
  if (!isValidId(invoiceId)) {
    throw createServiceError("Invalid invoice ID.", 400);
  }
  const existing = await Invoice.findById(invoiceId).lean();
  if (!existing) {
    throw createServiceError("Invoice not found.", 404);
  }
  if (existing.status !== "draft") {
    throw createServiceError("Only draft invoices can be issued.", 409);
  }

  const now = new Date();
  const defaultDue = new Date(
    now.getTime() + BILLING_DEFAULT_DUE_DAYS * 24 * 60 * 60 * 1000,
  );
  const dueDate =
    existing.dueDate && new Date(existing.dueDate).getTime() > now.getTime()
      ? existing.dueDate
      : defaultDue;
  const nextStatus = deriveInvoiceStatus({
    ...existing,
    status: "unpaid",
    amountPaid: existing.amountPaid || 0,
    refundedAmount: existing.refundedAmount || 0,
    balance: invoiceBalance(existing),
    dueDate,
  });

  const invoice = await Invoice.findOneAndUpdate(
    { _id: invoiceId, status: "draft" },
    {
      $set: {
        status: nextStatus,
        issuedAt: now,
        dueDate,
        issuedBy: toObjectId(staffId),
      },
      $push: {
        history: {
          action: "issued",
          actorId: toObjectId(staffId),
          note: "",
          at: now,
        },
      },
    },
    { new: true },
  )
    .populate(TIMESTAMP_POPULATE)
    .lean();
  if (!invoice) {
    throw createServiceError("This invoice has already been issued.", 409);
  }

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.INVOICE_ISSUED,
    `Invoice ${invoice.invoiceNumber} issued.`,
    STAFF_TASK_REFERENCE_TYPE.INVOICE,
    invoice._id,
  );
  await notifyRecipients({
    recipientIds: [invoice.patientId],
    type: NOTIFICATION_TYPES.INVOICE_ISSUED,
    title: "New invoice issued",
    message: `Invoice ${invoice.invoiceNumber} for ${invoice.currency} ${invoice.total.toFixed(2)} is available in your billing history.`,
    dedupeKey: `invoice-issued:${invoice._id}`,
  });

  return getBillingInvoiceDetails({ staffId, invoiceId: String(invoice._id) });
};

export const cancelBillingInvoice = async ({ staffId, invoiceId, reason }) => {
  requireStaff(staffId);
  if (!isValidId(invoiceId)) {
    throw createServiceError("Invalid invoice ID.", 400);
  }
  const now = new Date();
  const invoice = await Invoice.findOneAndUpdate(
    {
      _id: invoiceId,
      status: { $ne: "cancelled" },
      $expr: {
        $lte: [
          {
            $subtract: [
              { $ifNull: ["$amountPaid", 0] },
              { $ifNull: ["$refundedAmount", 0] },
            ],
          },
          0,
        ],
      },
    },
    {
      $set: {
        status: "cancelled",
        cancelledAt: now,
        cancelledBy: toObjectId(staffId),
        cancellationReason: reason,
        balance: 0,
      },
      $push: {
        history: {
          action: "cancelled",
          actorId: toObjectId(staffId),
          note: reason,
          at: now,
        },
      },
    },
    { new: true },
  )
    .populate(TIMESTAMP_POPULATE)
    .lean();

  if (!invoice) {
    const existing = await Invoice.findById(invoiceId).select("status amountPaid refundedAmount").lean();
    if (!existing) {
      throw createServiceError("Invoice not found.", 404);
    }
    if (existing.status === "cancelled") {
      throw createServiceError("This invoice is already cancelled.", 409);
    }
    throw createServiceError(
      "Recorded payments must be fully refunded before the invoice can be cancelled.",
      409,
    );
  }

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.INVOICE_CANCELLED,
    `Invoice ${invoice.invoiceNumber} cancelled.`,
    STAFF_TASK_REFERENCE_TYPE.INVOICE,
    invoice._id,
  );
  return getBillingInvoiceDetails({ staffId, invoiceId: String(invoice._id) });
};

export const addBillingFollowUp = async ({ staffId, invoiceId, note }) => {
  requireStaff(staffId);
  if (!isValidId(invoiceId)) {
    throw createServiceError("Invalid invoice ID.", 400);
  }
  const now = new Date();
  const invoice = await Invoice.findOneAndUpdate(
    { _id: invoiceId, status: { $ne: "cancelled" } },
    {
      $push: {
        history: {
          action: "follow_up",
          actorId: toObjectId(staffId),
          note,
          at: now,
        },
      },
    },
    { new: true },
  ).lean();
  if (!invoice) {
    const existing = await Invoice.findById(invoiceId).select("status").lean();
    if (!existing) throw createServiceError("Invoice not found.", 404);
    throw createServiceError("Cancelled invoices cannot receive follow-up activity.", 409);
  }
  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.OUTSTANDING_FOLLOW_UP,
    `Outstanding follow-up recorded for invoice ${invoice.invoiceNumber}.`,
    STAFF_TASK_REFERENCE_TYPE.INVOICE,
    invoice._id,
  );
  return getBillingInvoiceDetails({ staffId, invoiceId: String(invoice._id) });
};

export const getBillingInvoiceDocument = async ({
  staffId,
  invoiceId,
  download = false,
  storage = { generateDocumentDeliveryUrl },
}) => {
  requireStaff(staffId);
  if (!isValidId(invoiceId)) {
    throw createServiceError("Invalid invoice ID.", 400);
  }
  const invoice = await Invoice.findById(invoiceId).select("document").lean();
  if (!invoice || !hasInvoiceDocument(invoice.document)) {
    throw createServiceError("Invoice document not found.", 404);
  }
  const { publicId, version, format } = invoice.document;
  return {
    documentUrl: storage.generateDocumentDeliveryUrl({
      publicId,
      version,
      format,
      download: Boolean(download),
    }),
  };
};

const duplicateTransactionReference = async ({
  invoiceId,
  transactionReference,
}) => {
  if (!transactionReference) return false;
  const existing = await Payment.findOne({
    invoiceId,
    transactionReference,
    status: {
      $in: [
        "successful",
        "pending",
        "processing",
        "partially_refunded",
        "refunded",
      ],
    },
  })
    .select("_id")
    .lean();
  return Boolean(existing);
};

const reserveInvoicePayment = async ({ invoiceId, amount, now }) =>
  Invoice.findOneAndUpdate(
    {
      _id: invoiceId,
      status: { $in: PAYABLE_INVOICE_STATUSES },
      $expr: {
        $gte: [
          {
            $ifNull: [
              "$balance",
              { $subtract: ["$total", { $ifNull: ["$amountPaid", 0] }] },
            ],
          },
          amount,
        ],
      },
    },
    [
      {
        $set: {
          amountPaid: {
            $round: [
              { $add: [{ $ifNull: ["$amountPaid", 0] }, amount] },
              2,
            ],
          },
          balance: {
            $round: [
              {
                $subtract: [
                  {
                    $ifNull: [
                      "$balance",
                      { $subtract: ["$total", { $ifNull: ["$amountPaid", 0] }] },
                    ],
                  },
                  amount,
                ],
              },
              2,
            ],
          },
          lastPaymentAt: now,
          updatedAt: now,
        },
      },
    ],
    { new: true, updatePipeline: true },
  ).lean();

const releaseInvoicePayment = async ({ invoiceId, amount, now }) =>
  Invoice.updateOne(
    { _id: invoiceId },
    [
      {
        $set: {
          amountPaid: {
            $round: [
              {
                $max: [
                  0,
                  { $subtract: [{ $ifNull: ["$amountPaid", 0] }, amount] },
                ],
              },
              2,
            ],
          },
          balance: {
            $round: [
              {
                $add: [
                  { $ifNull: ["$balance", 0] },
                  amount,
                ],
              },
              2,
            ],
          },
          updatedAt: now,
        },
      },
    ],
    { updatePipeline: true },
  );

export const recordBillingPayment = async ({
  staffId,
  invoiceId,
  amount,
  paymentMethod,
  transactionReference,
  paidAt,
  notes,
  idempotencyKey,
}) => {
  requireStaff(staffId);
  if (!isValidId(invoiceId)) {
    throw createServiceError("Invalid invoice ID.", 400);
  }
  const paymentAmount = moneyAtLeastZero(amount);
  if (paymentAmount <= 0) {
    throw createServiceError("Payment amount must be greater than zero.", 400);
  }

  if (idempotencyKey) {
    const existing = await Payment.findOne({ idempotencyKey })
      .select("_id invoiceId patientId")
      .lean();
    if (existing) {
      if (String(existing.invoiceId) !== String(invoiceId)) {
        throw createServiceError(
          "This idempotency key was already used for another invoice.",
          409,
        );
      }
      return getBillingPaymentDetails({
        staffId,
        paymentId: String(existing._id),
      });
    }
  }

  const invoice = await Invoice.findById(invoiceId).lean();
  if (!invoice) {
    throw createServiceError("Invoice not found.", 404);
  }
  if (!PAYABLE_INVOICE_STATUSES.includes(invoice.status)) {
    throw createServiceError(
      "This invoice cannot accept payments in its current status.",
      409,
    );
  }
  const currentBalance = invoiceBalance(invoice);
  if (paymentAmount > currentBalance) {
    throw createServiceError(
      `Payment exceeds the outstanding balance of ${invoice.currency} ${currentBalance.toFixed(2)}.`,
      409,
    );
  }
  if (
    transactionReference &&
    (await duplicateTransactionReference({ invoiceId, transactionReference }))
  ) {
    throw createServiceError(
      "A payment with this transaction reference already exists for this invoice.",
      409,
    );
  }

  const now = new Date();
  const transactionAt = paidAt ? new Date(paidAt) : now;
  if (Number.isNaN(transactionAt.getTime()) || transactionAt.getTime() > now.getTime() + 60_000) {
    throw createServiceError("Payment date cannot be in the future.", 400);
  }

  const reserved = await reserveInvoicePayment({
    invoiceId,
    amount: paymentAmount,
    now,
  });
  if (!reserved) {
    const latest = await Invoice.findById(invoiceId).select("status balance total amountPaid refundedAmount").lean();
    if (!latest) throw createServiceError("Invoice not found.", 404);
    throw createServiceError(
      `Payment exceeds the outstanding balance of ${latest.currency || invoice.currency} ${invoiceBalance(latest).toFixed(2)}.`,
      409,
    );
  }

  const receiptNumber = generateIdentifier("RCPT");
  const reference = transactionReference || generateIdentifier("TXN");
  let payment = null;
  try {
    payment = await Payment.create({
      receiptNumber,
      transactionReference: reference,
      patientId: invoice.patientId,
      invoiceId: invoice._id,
      appointmentId: invoice.appointmentId || null,
      amount: paymentAmount,
      currency: invoice.currency || BILLING_CURRENCY,
      paymentMethod,
      paymentProvider: "manual",
      status: "successful",
      transactionAt,
      paidAt: transactionAt,
      refundAmount: 0,
      notes: notes || "",
      idempotencyKey: idempotencyKey || undefined,
      recordedBy: toObjectId(staffId),
    });
  } catch (error) {
    await releaseInvoicePayment({ invoiceId, amount: paymentAmount, now });
    if (error.code === 11000 && error.keyPattern?.idempotencyKey) {
      const existing = await Payment.findOne({ idempotencyKey })
        .select("_id invoiceId")
        .lean();
      if (existing && String(existing.invoiceId) === String(invoiceId)) {
        return getBillingPaymentDetails({
          staffId,
          paymentId: String(existing._id),
        });
      }
      throw createServiceError(
        "This idempotency key was already used for another invoice.",
        409,
      );
    }
    throw error;
  }

  const nextStatus = deriveInvoiceStatus(reserved);
  await Invoice.updateOne(
    { _id: invoiceId },
    {
      $set: {
        status: nextStatus,
        paidAt: nextStatus === "paid" ? now : reserved.paidAt || null,
      },
      $push: {
        history: {
          action: "payment_recorded",
          actorId: toObjectId(staffId),
          note: `Payment ${receiptNumber} recorded.`,
          at: now,
        },
      },
    },
  );

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.PAYMENT_RECORDED,
    `Payment ${receiptNumber} recorded against invoice ${invoice.invoiceNumber}.`,
    STAFF_TASK_REFERENCE_TYPE.PAYMENT,
    payment._id,
  );

  const fullyPaid = nextStatus === "paid";
  await notifyRecipients({
    recipientIds: [invoice.patientId],
    type: fullyPaid
      ? NOTIFICATION_TYPES.INVOICE_PAID
      : NOTIFICATION_TYPES.PAYMENT_RECORDED,
    title: fullyPaid ? "Invoice fully paid" : "Payment recorded",
    message: fullyPaid
      ? `Invoice ${invoice.invoiceNumber} is fully paid. Your receipt ${receiptNumber} is available in your payment history.`
      : `A payment of ${invoice.currency} ${paymentAmount.toFixed(2)} was recorded for invoice ${invoice.invoiceNumber}.`,
    dedupeKey: `payment-recorded:${payment._id}`,
  });

  return getBillingPaymentDetails({
    staffId,
    paymentId: String(payment._id),
  });
};

const getRefundTotals = async (paymentIds) => {
  if (!paymentIds || paymentIds.length === 0) return new Map();
  const rows = await Refund.aggregate([
    {
      $match: {
        paymentId: { $in: paymentIds.map((id) => toObjectId(id)) },
        status: { $in: REFUND_COUNTED_STATUSES },
      },
    },
    { $group: { _id: "$paymentId", total: { $sum: "$amount" } } },
  ]).exec();
  return new Map(rows.map((row) => [String(row._id), moneyAtLeastZero(row.total)]));
};

export const listBillingPayments = async ({
  staffId,
  status = "all",
  invoiceId,
  patientId,
  scope = "all",
  q = "",
  paymentMethod,
  from,
  to,
  page = 1,
  limit = BILLING_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  requireStaff(staffId);
  const filter = {};
  if (status && status !== "all") {
    filter.status = status;
  } else if (scope === "refundable") {
    filter.status = { $in: ["successful", "partially_refunded"] };
  }
  if (invoiceId) filter.invoiceId = invoiceId;
  if (patientId) filter.patientId = patientId;
  if (paymentMethod) filter.paymentMethod = paymentMethod;
  if (from || to) {
    filter.transactionAt = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lt: to } : {}),
    };
  }
  if (q) {
    const patientIds = await findPatientIdsBySearch(q);
    const invoiceMatches = await Invoice.find({
      invoiceNumber: new RegExp(escapeRegex(q), "i"),
    })
      .select("_id")
      .limit(50)
      .lean();
    const or = [
      { transactionReference: new RegExp(escapeRegex(q), "i") },
      { receiptNumber: new RegExp(escapeRegex(q), "i") },
    ];
    if (invoiceMatches.length) {
      or.push({ invoiceId: { $in: invoiceMatches.map((invoice) => invoice._id) } });
    }
    if (patientIds.length) or.push({ patientId: { $in: patientIds } });
    filter.$or = or;
  }

  const skip = (page - 1) * limit;
  const [payments, total] = await Promise.all([
    Payment.find(filter)
      .select(
        "receiptNumber transactionReference patientId invoiceId amount currency paymentMethod paymentProvider status transactionAt paidAt refundAmount notes recordedBy",
      )
      .populate(PAYMENT_REFUND_POPULATE)
      .sort({ transactionAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Payment.countDocuments(filter),
  ]);

  const refundTotals = await getRefundTotals(payments.map((payment) => payment._id));
  let serialized = payments.map((payment) =>
    serializePaymentHistory(payment, {
      total: refundTotals.get(String(payment._id)) || 0,
    }),
  );
  if (scope === "refundable") {
    serialized = serialized.filter((payment) => payment.refundableAmount > 0);
  }

  return {
    payments: serialized,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

const findPaymentDocument = async (paymentId) => {
  if (!isValidId(paymentId)) {
    throw createServiceError("Invalid payment ID.", 400);
  }
  const payment = await Payment.findById(paymentId)
    .populate(PAYMENT_REFUND_POPULATE)
    .lean();
  if (!payment) {
    throw createServiceError("Payment transaction not found.", 404);
  }
  return payment;
};

export const getBillingPaymentDetails = async ({ staffId, paymentId }) => {
  requireStaff(staffId);
  const payment = await findPaymentDocument(paymentId);
  const refundTotals = await getRefundTotals([payment._id]);
  const [refunds] = await Promise.all([
    Refund.find({ paymentId: payment._id })
      .select(
        "refundNumber paymentId invoiceId patientId amount currency reason status requestedBy requestedAt approvedBy approvedAt rejectedBy rejectedAt rejectionReason processedBy processedAt processingReference completedBy completedAt completionReference failedBy failedAt failureReason createdAt updatedAt",
      )
      .populate(REFUND_POPULATE)
      .sort({ createdAt: -1, _id: -1 })
      .lean(),
  ]);
  return {
    payment: {
      ...serializePaymentHistory(payment, {
        total: refundTotals.get(String(payment._id)) || 0,
      }),
      refunds: refunds.map(serializeRefund),
    },
  };
};

export const getBillingPaymentReceipt = async ({ staffId, paymentId }) => {
  requireStaff(staffId);
  const payment = await findPaymentDocument(paymentId);
  const completedRefunds = await Refund.find({
    paymentId: payment._id,
    status: BILLING_REFUND_STATUS.COMPLETED,
  })
    .select(
      "refundNumber amount currency status completionReference completedAt",
    )
    .sort({ completedAt: 1, _id: 1 })
    .lean()
    .then((refunds) => refunds.map((refund) => ({
      id: String(refund._id),
      refundNumber: refund.refundNumber,
      amount: moneyAtLeastZero(refund.amount),
      currency: refund.currency,
      status: refund.status,
      completionReference: refund.completionReference || null,
      completedAt: serializeDate(refund.completedAt),
    })));

  const refundedAmount = moneyNumber(payment.refundAmount);
  const invoice = isPopulated(payment.invoiceId, "invoiceNumber")
    ? payment.invoiceId
    : null;
  return {
    receiptNumber: payment.receiptNumber,
    generatedAt: new Date().toISOString(),
    patient: serializePatient(payment.patientId),
    payment: {
      id: String(payment._id),
      transactionReference: payment.transactionReference,
      amount: moneyAtLeastZero(payment.amount),
      currency: payment.currency,
      paymentMethod: payment.paymentMethod || null,
      paymentProvider: payment.paymentProvider || null,
      status: payment.status,
      paidAt: serializeDate(payment.paidAt),
      transactionAt: serializeDate(payment.transactionAt),
      refundedAmount,
      netAmount: moneyAtLeastZero(moneyNumber(payment.amount) - refundedAmount),
      notes: payment.notes || "",
      recordedBy: serializeStaffRef(payment.recordedBy),
    },
    invoice: invoice
      ? {
          ...serializeInvoiceRef(invoice),
          issuedAt: serializeDate(invoice.issuedAt),
          dueDate: serializeDate(invoice.dueDate),
          subtotal: moneyAtLeastZero(invoice.subtotal),
          amountPaid: moneyNumber(invoice.amountPaid),
          refundedAmount: moneyNumber(invoice.refundedAmount),
        }
      : null,
    refunds: completedRefunds,
  };
};

const findRefundDocument = async (refundId) => {
  if (!isValidId(refundId)) {
    throw createServiceError("Invalid refund ID.", 400);
  }
  const refund = await Refund.findById(refundId)
    .populate(REFUND_POPULATE)
    .lean();
  if (!refund) {
    throw createServiceError("Refund not found.", 404);
  }
  return refund;
};

export const getBillingRefundDetails = async ({ staffId, refundId }) => {
  requireStaff(staffId);
  const refund = await findRefundDocument(refundId);
  return { refund: serializeRefund(refund) };
};

export const listBillingRefunds = async ({
  staffId,
  status = "all",
  paymentId,
  invoiceId,
  patientId,
  q = "",
  from,
  to,
  page = 1,
  limit = BILLING_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  requireStaff(staffId);
  const filter = {};
  if (status && status !== "all") filter.status = status;
  if (paymentId) filter.paymentId = paymentId;
  if (invoiceId) filter.invoiceId = invoiceId;
  if (patientId) filter.patientId = patientId;
  if (from || to) {
    filter.createdAt = {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lt: to } : {}),
    };
  }
  if (q) {
    const patientIds = await findPatientIdsBySearch(q);
    const or = [{ refundNumber: new RegExp(escapeRegex(q), "i") }];
    if (patientIds.length) or.push({ patientId: { $in: patientIds } });
    filter.$or = or;
  }

  const skip = (page - 1) * limit;
  const [refunds, total] = await Promise.all([
    Refund.find(filter)
      .select(
        "refundNumber paymentId invoiceId patientId amount currency reason status requestedBy requestedAt approvedBy approvedAt rejectedBy rejectedAt rejectionReason processedBy processedAt processingReference completedBy completedAt completionReference failedBy failedAt failureReason createdAt updatedAt",
      )
      .populate(REFUND_POPULATE)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Refund.countDocuments(filter),
  ]);
  return {
    refunds: refunds.map(serializeRefund),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const requestBillingRefund = async ({
  staffId,
  paymentId,
  amount,
  reason,
  idempotencyKey,
}) => {
  requireStaff(staffId);
  if (!isValidId(paymentId)) {
    throw createServiceError("Invalid payment ID.", 400);
  }
  const refundAmount = moneyAtLeastZero(amount);
  if (refundAmount <= 0) {
    throw createServiceError("Refund amount must be greater than zero.", 400);
  }

  if (idempotencyKey) {
    const existing = await Refund.findOne({ idempotencyKey })
      .select("_id paymentId")
      .lean();
    if (existing) {
      if (String(existing.paymentId) !== String(paymentId)) {
        throw createServiceError(
          "This idempotency key was already used for another payment.",
          409,
        );
      }
      return getBillingRefundDetails({
        staffId,
        refundId: String(existing._id),
      });
    }
  }

  const payment = await Payment.findById(paymentId)
    .select("_id patientId invoiceId amount currency status refundAmount")
    .lean();
  if (!payment) {
    throw createServiceError("Payment transaction not found.", 404);
  }
  if (!["successful", "partially_refunded", "refunded"].includes(payment.status)) {
    throw createServiceError(
      "Only successful payments can be refunded.",
      409,
    );
  }
  if (!payment.invoiceId) {
    throw createServiceError(
      "Refunds require a payment that is linked to an invoice.",
      409,
    );
  }

  const invoice = await Invoice.findOne({
    _id: payment.invoiceId,
    patientId: payment.patientId,
  })
    .select("_id invoiceNumber status total amountPaid refundedAmount balance")
    .lean();
  if (!invoice) {
    throw createServiceError("The original invoice could not be found.", 404);
  }

  const totals = await getRefundTotals([payment._id]);
  const reserved = totals.get(String(payment._id)) || 0;
  const refundable = moneyAtLeastZero(moneyNumber(payment.amount) - reserved);
  if (refundAmount > refundable) {
    throw createServiceError(
      `Refund amount exceeds the eligible refundable amount of ${payment.currency} ${refundable.toFixed(2)}.`,
      409,
    );
  }

  const now = new Date();
  let refund = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      refund = await Refund.create({
        refundNumber: generateIdentifier("RFD"),
        paymentId: payment._id,
        invoiceId: invoice._id,
        patientId: payment.patientId,
        amount: refundAmount,
        currency: payment.currency,
        reason,
        status: BILLING_REFUND_STATUS.PENDING_APPROVAL,
        requestedBy: toObjectId(staffId),
        requestedAt: now,
        idempotencyKey: idempotencyKey || undefined,
        history: [
          {
            action: "requested",
            actorId: toObjectId(staffId),
            note: reason,
            at: now,
          },
        ],
      });
      break;
    } catch (error) {
      if (error.code === 11000 && error.keyPattern?.refundNumber) {
        continue;
      }
      if (error.code === 11000 && error.keyPattern?.idempotencyKey) {
        const existing = await Refund.findOne({ idempotencyKey })
          .select("_id paymentId")
          .lean();
        if (existing && String(existing.paymentId) === String(paymentId)) {
          return getBillingRefundDetails({
            staffId,
            refundId: String(existing._id),
          });
        }
        throw createServiceError(
          "This idempotency key was already used for another payment.",
          409,
        );
      }
      throw error;
    }
  }
  if (!refund) {
    throw createServiceError(
      "Could not generate a unique refund number. Please try again.",
      500,
    );
  }

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.REFUND_REQUESTED,
    `Refund ${refund.refundNumber} requested for invoice ${invoice.invoiceNumber}.`,
    STAFF_TASK_REFERENCE_TYPE.REFUND,
    refund._id,
  );
  await notifyRefundApprovers({
    refund,
    dedupeKey: "refund-requested",
    title: "Refund approval required",
    message: `Refund ${refund.refundNumber} for ${payment.currency} ${refundAmount.toFixed(2)} is awaiting approval.`,
  });

  return getBillingRefundDetails({
    staffId,
    refundId: String(refund._id),
  });
};

const assertTransition = (refund, nextStatus) => {
  const allowed = BILLING_REFUND_TRANSITIONS[refund.status] || [];
  if (!allowed.includes(nextStatus)) {
    throw createServiceError(
      `A refund cannot change from ${refund.status} to ${nextStatus}.`,
      409,
    );
  }
};

export const approveBillingRefund = async ({ staffId, refundId, note }) => {
  requireStaff(staffId);
  if (!isValidId(refundId)) {
    throw createServiceError("Invalid refund ID.", 400);
  }
  const existing = await Refund.findById(refundId).lean();
  if (!existing) throw createServiceError("Refund not found.", 404);
  if (String(existing.requestedBy) === String(staffId)) {
    throw createServiceError(
      "You cannot approve a refund that you requested.",
      409,
    );
  }
  assertTransition(existing, BILLING_REFUND_STATUS.APPROVED);

  const now = new Date();
  const refund = await Refund.findOneAndUpdate(
    { _id: refundId, status: BILLING_REFUND_STATUS.PENDING_APPROVAL },
    {
      $set: {
        status: BILLING_REFUND_STATUS.APPROVED,
        approvedBy: toObjectId(staffId),
        approvedAt: now,
      },
      $push: {
        history: {
          action: "approved",
          actorId: toObjectId(staffId),
          note: note || "",
          at: now,
        },
      },
    },
    { new: true },
  ).lean();
  if (!refund) {
    throw createServiceError(
      "This refund is not awaiting approval.",
      409,
    );
  }

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.REFUND_APPROVED,
    `Refund ${refund.refundNumber} approved.`,
    STAFF_TASK_REFERENCE_TYPE.REFUND,
    refund._id,
  );
  await notifyRefundRequester({
    refund,
    type: NOTIFICATION_TYPES.REFUND_APPROVED,
    title: "Refund approved",
    message: `Refund ${refund.refundNumber} was approved and is ready for processing.`,
    dedupeKey: "refund-approved",
  });

  return getBillingRefundDetails({ staffId, refundId: String(refund._id) });
};

export const rejectBillingRefund = async ({ staffId, refundId, reason }) => {
  requireStaff(staffId);
  if (!isValidId(refundId)) {
    throw createServiceError("Invalid refund ID.", 400);
  }
  const existing = await Refund.findById(refundId).lean();
  if (!existing) throw createServiceError("Refund not found.", 404);
  assertTransition(existing, BILLING_REFUND_STATUS.REJECTED);

  const now = new Date();
  const refund = await Refund.findOneAndUpdate(
    { _id: refundId, status: BILLING_REFUND_STATUS.PENDING_APPROVAL },
    {
      $set: {
        status: BILLING_REFUND_STATUS.REJECTED,
        rejectedBy: toObjectId(staffId),
        rejectedAt: now,
        rejectionReason: reason,
      },
      $push: {
        history: {
          action: "rejected",
          actorId: toObjectId(staffId),
          note: reason,
          at: now,
        },
      },
    },
    { new: true },
  ).lean();
  if (!refund) {
    throw createServiceError("This refund is not awaiting approval.", 409);
  }

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.REFUND_REJECTED,
    `Refund ${refund.refundNumber} rejected.`,
    STAFF_TASK_REFERENCE_TYPE.REFUND,
    refund._id,
  );
  await notifyRefundRequester({
    refund,
    type: NOTIFICATION_TYPES.REFUND_REJECTED,
    title: "Refund rejected",
    message: `Refund ${refund.refundNumber} was rejected.`,
    dedupeKey: "refund-rejected",
  });

  return getBillingRefundDetails({ staffId, refundId: String(refund._id) });
};

export const processBillingRefund = async ({
  staffId,
  refundId,
  reference,
  note,
}) => {
  requireStaff(staffId);
  if (!isValidId(refundId)) {
    throw createServiceError("Invalid refund ID.", 400);
  }
  const existing = await Refund.findById(refundId).lean();
  if (!existing) throw createServiceError("Refund not found.", 404);
  assertTransition(existing, BILLING_REFUND_STATUS.PROCESSING);

  const now = new Date();
  const refund = await Refund.findOneAndUpdate(
    { _id: refundId, status: BILLING_REFUND_STATUS.APPROVED },
    {
      $set: {
        status: BILLING_REFUND_STATUS.PROCESSING,
        processedBy: toObjectId(staffId),
        processedAt: now,
        processingReference: reference || "",
      },
      $push: {
        history: {
          action: "processing",
          actorId: toObjectId(staffId),
          note: note || "",
          at: now,
        },
      },
    },
    { new: true },
  ).lean();
  if (!refund) {
    throw createServiceError(
      "Only approved refunds can move to processing.",
      409,
    );
  }

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.REFUND_PROCESSING,
    `Refund ${refund.refundNumber} is being processed manually.`,
    STAFF_TASK_REFERENCE_TYPE.REFUND,
    refund._id,
  );

  return getBillingRefundDetails({ staffId, refundId: String(refund._id) });
};

const applyCompletedRefundToPayment = async ({ paymentId, amount, now }) => {
  const payment = await Payment.findOneAndUpdate(
    {
      _id: paymentId,
      // Refuse to apply a completion that would refund more than the payment
      // collected. This is the final atomic over-refund guard even if two
      // refund requests were created against the same payment.
      $expr: {
        $lte: [
          { $add: [{ $ifNull: ["$refundAmount", 0] }, amount] },
          "$amount",
        ],
      },
    },
    [
      {
        $set: {
          refundAmount: {
            $round: [
              { $add: [{ $ifNull: ["$refundAmount", 0] }, amount] },
              2,
            ],
          },
          refundedAt: now,
          updatedAt: now,
        },
      },
      {
        $set: {
          status: {
            $cond: [
              { $gte: ["$refundAmount", "$amount"] },
              "refunded",
              {
                $cond: [
                  { $gt: ["$refundAmount", 0] },
                  "partially_refunded",
                  "$status",
                ],
              },
            ],
          },
        },
      },
    ],
    { new: true, updatePipeline: true },
  ).lean();
  if (!payment) {
    throw createServiceError(
      "The completed refund would exceed the original payment amount.",
      409,
    );
  }
  return payment;
};

const revertCompletedRefundOnPayment = async ({ paymentId, amount, now }) =>
  Payment.findOneAndUpdate(
    { _id: paymentId },
    [
      {
        $set: {
          refundAmount: {
            $round: [
              {
                $max: [
                  0,
                  { $subtract: [{ $ifNull: ["$refundAmount", 0] }, amount] },
                ],
              },
              2,
            ],
          },
          updatedAt: now,
        },
      },
      {
        $set: {
          status: {
            $cond: [
              { $lte: ["$refundAmount", 0] },
              "successful",
              {
                $cond: [
                  { $gte: ["$refundAmount", "$amount"] },
                  "refunded",
                  "partially_refunded",
                ],
              },
            ],
          },
        },
      },
    ],
    { new: true, updatePipeline: true },
  ).lean();

const applyCompletedRefundToInvoice = async ({ invoiceId, amount, now }) => {
  const invoice = await Invoice.findOneAndUpdate(
    { _id: invoiceId },
    [
      {
        $set: {
          refundedAmount: {
            $round: [
              { $add: [{ $ifNull: ["$refundedAmount", 0] }, amount] },
              2,
            ],
          },
          balance: {
            $round: [
              {
                $add: [
                  {
                    $ifNull: [
                      "$balance",
                      { $subtract: ["$total", { $ifNull: ["$amountPaid", 0] }] },
                    ],
                  },
                  amount,
                ],
              },
              2,
            ],
          },
          lastRefundAt: now,
          updatedAt: now,
        },
      },
    ],
    { new: true, updatePipeline: true },
  ).lean();
  if (!invoice) {
    throw createServiceError(
      "The original invoice could not be updated for the completed refund.",
      500,
    );
  }
  const nextStatus = deriveInvoiceStatus(invoice);
  if (nextStatus !== invoice.status) {
    await Invoice.updateOne(
      { _id: invoiceId },
      { $set: { status: nextStatus } },
    );
  }
  return { ...invoice, status: nextStatus };
};

const revertCompletedRefundOnInvoice = async ({ invoiceId, amount, now }) => {
  const invoice = await Invoice.findOneAndUpdate(
    { _id: invoiceId },
    [
      {
        $set: {
          refundedAmount: {
            $round: [
              {
                $max: [
                  0,
                  { $subtract: [{ $ifNull: ["$refundedAmount", 0] }, amount] },
                ],
              },
              2,
            ],
          },
          balance: {
            $round: [
              {
                $max: [
                  0,
                  { $subtract: [{ $ifNull: ["$balance", 0] }, amount] },
                ],
              },
              2,
            ],
          },
          updatedAt: now,
        },
      },
    ],
    { new: true, updatePipeline: true },
  ).lean();
  if (invoice) {
    const nextStatus = deriveInvoiceStatus(invoice);
    if (nextStatus !== invoice.status) {
      await Invoice.updateOne(
        { _id: invoiceId },
        { $set: { status: nextStatus } },
      );
    }
  }
  return invoice;
};

export const completeBillingRefund = async ({
  staffId,
  refundId,
  reference,
  note,
}) => {
  requireStaff(staffId);
  if (!isValidId(refundId)) {
    throw createServiceError("Invalid refund ID.", 400);
  }
  const existing = await Refund.findById(refundId).lean();
  if (!existing) throw createServiceError("Refund not found.", 404);
  assertTransition(existing, BILLING_REFUND_STATUS.COMPLETED);
  if (!reference || !reference.trim()) {
    throw createServiceError(
      "A refund transaction reference is required to complete a manual refund.",
      400,
    );
  }

  const now = new Date();
  let payment = null;
  let invoice = null;
  try {
    payment = await applyCompletedRefundToPayment({
      paymentId: existing.paymentId,
      amount: existing.amount,
      now,
    });
    invoice = await applyCompletedRefundToInvoice({
      invoiceId: existing.invoiceId,
      amount: existing.amount,
      now,
    });
  } catch (error) {
    if (payment) {
      await revertCompletedRefundOnPayment({
        paymentId: existing.paymentId,
        amount: existing.amount,
        now,
      });
    }
    if (invoice) {
      await revertCompletedRefundOnInvoice({
        invoiceId: existing.invoiceId,
        amount: existing.amount,
        now,
      });
    }
    throw error;
  }

  const refund = await Refund.findOneAndUpdate(
    { _id: refundId, status: BILLING_REFUND_STATUS.PROCESSING },
    {
      $set: {
        status: BILLING_REFUND_STATUS.COMPLETED,
        completedBy: toObjectId(staffId),
        completedAt: now,
        completionReference: reference,
      },
      $push: {
        history: {
          action: "completed",
          actorId: toObjectId(staffId),
          note: note || reference,
          at: now,
        },
      },
    },
    { new: true },
  ).lean();
  if (!refund) {
    await revertCompletedRefundOnPayment({
      paymentId: existing.paymentId,
      amount: existing.amount,
      now,
    });
    await revertCompletedRefundOnInvoice({
      invoiceId: existing.invoiceId,
      amount: existing.amount,
      now,
    });
    throw createServiceError(
      "This refund is no longer in processing and could not be completed.",
      409,
    );
  }

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.REFUND_COMPLETED,
    `Refund ${refund.refundNumber} completed.`,
    STAFF_TASK_REFERENCE_TYPE.REFUND,
    refund._id,
  );
  await notifyRecipients({
    recipientIds: [refund.patientId],
    type: NOTIFICATION_TYPES.REFUND_COMPLETED,
    title: "Refund completed",
    message: `Refund ${refund.refundNumber} for ${refund.currency} ${moneyNumber(refund.amount).toFixed(2)} has been completed.`,
    dedupeKey: `refund-completed:${refund._id}`,
  });
  if (refund.requestedBy) {
    await notifyRecipients({
      recipientIds: [refund.requestedBy],
      type: NOTIFICATION_TYPES.REFUND_COMPLETED,
      title: "Refund completed",
      message: `Refund ${refund.refundNumber} was completed.`,
      dedupeKey: `refund-completed-staff:${refund._id}`,
    });
  }

  return getBillingRefundDetails({ staffId, refundId: String(refund._id) });
};

export const failBillingRefund = async ({ staffId, refundId, reason }) => {
  requireStaff(staffId);
  if (!isValidId(refundId)) {
    throw createServiceError("Invalid refund ID.", 400);
  }
  const existing = await Refund.findById(refundId).lean();
  if (!existing) throw createServiceError("Refund not found.", 404);
  assertTransition(existing, BILLING_REFUND_STATUS.FAILED);

  const now = new Date();
  const refund = await Refund.findOneAndUpdate(
    { _id: refundId, status: BILLING_REFUND_STATUS.PROCESSING },
    {
      $set: {
        status: BILLING_REFUND_STATUS.FAILED,
        failedBy: toObjectId(staffId),
        failedAt: now,
        failureReason: reason,
      },
      $push: {
        history: {
          action: "failed",
          actorId: toObjectId(staffId),
          note: reason,
          at: now,
        },
      },
    },
    { new: true },
  ).lean();
  if (!refund) {
    throw createServiceError(
      "Only refunds in processing can be marked as failed.",
      409,
    );
  }

  await recordBillingActivity(
    staffId,
    BILLING_ACTIVITY_ACTIONS.REFUND_FAILED,
    `Refund ${refund.refundNumber} failed during manual processing.`,
    STAFF_TASK_REFERENCE_TYPE.REFUND,
    refund._id,
  );
  if (refund.requestedBy) {
    await notifyRecipients({
      recipientIds: [refund.requestedBy],
      type: NOTIFICATION_TYPES.REFUND_FAILED,
      title: "Refund processing failed",
      message: `Refund ${refund.refundNumber} could not be completed.`,
      dedupeKey: `refund-failed:${refund._id}`,
    });
  }

  return getBillingRefundDetails({ staffId, refundId: String(refund._id) });
};

export const cancelBillingRefund = async ({ staffId, refundId, reason }) => {
  requireStaff(staffId);
  if (!isValidId(refundId)) {
    throw createServiceError("Invalid refund ID.", 400);
  }
  const existing = await Refund.findById(refundId).lean();
  if (!existing) throw createServiceError("Refund not found.", 404);
  if (String(existing.requestedBy) !== String(staffId)) {
    throw createServiceError(
      "Only the staff member who requested the refund can cancel it.",
      403,
    );
  }
  assertTransition(existing, BILLING_REFUND_STATUS.CANCELLED);

  const now = new Date();
  const refund = await Refund.findOneAndUpdate(
    {
      _id: refundId,
      requestedBy: toObjectId(staffId),
      status: {
        $in: [
          BILLING_REFUND_STATUS.REQUESTED,
          BILLING_REFUND_STATUS.PENDING_APPROVAL,
          BILLING_REFUND_STATUS.APPROVED,
        ],
      },
    },
    {
      $set: {
        status: BILLING_REFUND_STATUS.CANCELLED,
      },
      $push: {
        history: {
          action: "cancelled",
          actorId: toObjectId(staffId),
          note: reason || "",
          at: now,
        },
      },
    },
    { new: true },
  ).lean();
  if (!refund) {
    throw createServiceError("This refund can no longer be cancelled.", 409);
  }

  return getBillingRefundDetails({ staffId, refundId: String(refund._id) });
};

export const getBillingDashboard = async ({ staffId, canApproveRefunds = false }) => {
  requireStaff(staffId);
  const actorId = toObjectId(staffId);
  const [invoiceSummary, recentPayments, recentRefunds, pendingRefundRequests, recentActivity] =
    await Promise.all([
      Invoice.aggregate([
        { $match: { status: { $nin: ["draft", "cancelled"] } } },
        {
          $group: {
            _id: null,
            totalInvoiced: { $sum: { $ifNull: ["$total", 0] } },
            totalCollected: {
              $sum: {
                $subtract: [
                  { $ifNull: ["$amountPaid", 0] },
                  { $ifNull: ["$refundedAmount", 0] },
                ],
              },
            },
            totalOutstanding: {
              $sum: {
                $cond: [
                  { $in: ["$status", OUTSTANDING_INVOICE_STATUSES] },
                  { $ifNull: ["$balance", 0] },
                  0,
                ],
              },
            },
            totalInvoices: { $sum: 1 },
            partiallyPaidInvoices: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $gt: [{ $ifNull: ["$amountPaid", 0] }, 0] },
                      { $gt: [{ $ifNull: ["$balance", 0] }, 0] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            overdueInvoices: {
              $sum: {
                $cond: [{ $eq: ["$status", "overdue"] }, 1, 0],
              },
            },
            paidInvoices: {
              $sum: {
                $cond: [{ $eq: ["$status", "paid"] }, 1, 0],
              },
            },
            refundedInvoices: {
              $sum: {
                $cond: [{ $eq: ["$status", "refunded"] }, 1, 0],
              },
            },
          },
        },
      ]).exec(),
      Payment.find({ status: { $in: ["successful", "partially_refunded", "refunded"] } })
        .select(
          "receiptNumber transactionReference patientId invoiceId amount currency paymentMethod paymentProvider status transactionAt paidAt refundAmount recordedBy",
        )
        .populate(PAYMENT_REFUND_POPULATE)
        .sort({ transactionAt: -1, _id: -1 })
        .limit(6)
        .lean(),
      Refund.find({})
        .select(
          "refundNumber paymentId invoiceId patientId amount currency reason status requestedBy requestedAt approvedBy approvedAt rejectedBy rejectedAt rejectionReason processedBy processedAt processingReference completedBy completedAt completionReference failedBy failedAt failureReason createdAt updatedAt",
        )
        .populate(REFUND_POPULATE)
        .sort({ updatedAt: -1, _id: -1 })
        .limit(6)
        .lean(),
      canApproveRefunds
        ? Refund.find({ status: BILLING_REFUND_STATUS.PENDING_APPROVAL })
            .select(
              "refundNumber paymentId invoiceId patientId amount currency reason status requestedBy requestedAt createdAt updatedAt",
            )
            .populate(REFUND_POPULATE)
            .sort({ requestedAt: 1, _id: 1 })
            .limit(10)
            .lean()
        : [],
      StaffActivity.find({ actorId })
        .sort({ createdAt: -1, _id: -1 })
        .limit(6)
        .lean(),
    ]);

  const summary = invoiceSummary[0] || {};
  return {
    generatedAt: new Date().toISOString(),
    metrics: {
      totalInvoices: summary.totalInvoices || 0,
      totalInvoiced: moneyAtLeastZero(summary.totalInvoiced || 0),
      totalCollected: moneyAtLeastZero(summary.totalCollected || 0),
      totalOutstanding: moneyAtLeastZero(summary.totalOutstanding || 0),
      partiallyPaidInvoices: summary.partiallyPaidInvoices || 0,
      overdueInvoices: summary.overdueInvoices || 0,
      paidInvoices: summary.paidInvoices || 0,
      refundedInvoices: summary.refundedInvoices || 0,
      pendingRefundRequests: canApproveRefunds ? pendingRefundRequests.length : null,
    },
    recentPayments: recentPayments.map((payment) => serializePaymentHistory(payment)),
    recentRefunds: recentRefunds.map(serializeRefund),
    pendingRefundRequests: pendingRefundRequests.map(serializeRefund),
    recentActivity: recentActivity.map((activity) => ({
      id: String(activity._id),
      action: activity.action,
      description: activity.description,
      createdAt: serializeDate(activity.createdAt),
    })),
  };
};

// Exported for targeted regression tests without changing the public API.
export const billingServiceInternal = {
  deriveInvoiceStatus,
  invoiceBalance,
  isInvoiceOverdue,
  consultationChargeKey,
  labChargeKey,
  INVOICE_STATUSES,
  PATIENT_VISIBLE_INVOICE_STATUSES,
  PAYMENT_STATUSES,
};
