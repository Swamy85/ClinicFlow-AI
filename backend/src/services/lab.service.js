import { randomBytes } from "node:crypto";

import mongoose from "mongoose";

import Appointment from "../models/Appointment.js";
import Consultation from "../models/Consultation.js";
import LabOrder from "../models/LabOrder.js";
import LabReport from "../models/LabReport.js";
import LabResult from "../models/LabResult.js";
import LabSample from "../models/LabSample.js";
import LabTestProcessing from "../models/LabTestProcessing.js";
import Notification from "../models/Notification.js";
import StaffActivity from "../models/StaffActivity.js";
import User from "../models/User.js";

import {
  LAB_ACTIVITY_ACTIONS,
  LAB_LIMITS,
  LAB_ORDER_PRIORITY,
  LAB_ORDER_STATUS,
  LAB_PROCESSING_STATUS,
  LAB_REFERENCE_TYPES,
  LAB_REPORT_VERIFICATION_STATUS,
  LAB_RESULT_STATUS,
  LAB_SAMPLE_STATUS,
  LAB_SAMPLE_STATUS_TRANSITIONS,
} from "../constants/lab.js";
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
import { DEFAULT_DOCTOR_TIMEZONE, getLocalDayRange } from "../utils/scheduleTime.js";
import { normalizePhoneDigits } from "../utils/phone.js";
import { recordStaffActivity } from "./staff.service.js";
import { createAdministrativeMessageNotification } from "./notification.service.js";
import { isNotificationTypeEnabled } from "./clinicRuntime.service.js";
import {
  serializeDocumentMetadata,
  streamDocumentContent,
} from "./documentContent.service.js";
import { uploadLabReportDocument } from "./labReportStorage.service.js";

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

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isPopulated = (value, field) =>
  Boolean(
    value &&
      typeof value === "object" &&
      !(value instanceof mongoose.Types.ObjectId) &&
      value[field] !== undefined,
  );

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

export const serializeLabPatient = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "fullName")) {
    return {
      id,
      name: null,
      phone: null,
      dateOfBirth: null,
      bloodGroup: null,
    };
  }
  return {
    id,
    name: value.fullName || null,
    phone: value.phone || null,
    dateOfBirth: serializeDateOnly(value.dateOfBirth),
    bloodGroup: value.bloodGroup || null,
  };
};

export const serializeLabDoctor = (value) => {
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

const serializeLabAppointment = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "scheduledAt")) {
    return { id, scheduledAt: null, type: null, status: null, reason: "" };
  }
  return {
    id,
    scheduledAt: serializeDate(value.scheduledAt),
    type: value.type || null,
    status: value.status || null,
    reason: value.reason || "",
  };
};

const serializeStaffRef = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "fullName")) {
    return { id, name: null };
  }
  return { id, name: value.fullName || null };
};

export const serializeLabSample = (sample, { includeHistory = true } = {}) => ({
  id: String(sample._id),
  sampleIdentifier: sample.sampleIdentifier,
  orderId: normalizeId(sample.orderId),
  testId: normalizeId(sample.testId),
  patientId: normalizeId(sample.patientId),
  doctorId: normalizeId(sample.doctorId),
  sampleType: sample.sampleType,
  attempt: sample.attempt,
  previousSampleId: normalizeId(sample.previousSampleId),
  isCurrent: Boolean(sample.isCurrent),
  collectedAt: serializeDate(sample.collectedAt),
  collectedBy: serializeStaffRef(sample.collectedBy),
  collectionNotes: sample.collectionNotes || "",
  receivedAt: serializeDate(sample.receivedAt),
  receivedBy: serializeStaffRef(sample.receivedBy),
  status: sample.status,
  rejectedAt: serializeDate(sample.rejectedAt),
  rejectedBy: serializeStaffRef(sample.rejectedBy),
  rejectionReason: sample.rejectionReason || "",
  recollectionReason: sample.recollectionReason || "",
  statusHistory: includeHistory
    ? (sample.statusHistory || []).map((entry) => ({
        id: entry._id ? String(entry._id) : null,
        status: entry.status,
        changedAt: serializeDate(entry.changedAt),
        changedBy: serializeStaffRef(entry.changedBy),
        reason: entry.reason || "",
      }))
    : undefined,
  createdAt: serializeDate(sample.createdAt),
  updatedAt: serializeDate(sample.updatedAt),
});

export const serializeLabProcessing = (processing) => ({
  id: String(processing._id),
  orderId: normalizeId(processing.orderId),
  sampleId: normalizeId(processing.sampleId),
  testId: normalizeId(processing.testId),
  patientId: normalizeId(processing.patientId),
  status: processing.status,
  startedAt: serializeDate(processing.startedAt),
  startedBy: serializeStaffRef(processing.startedBy),
  completedAt: serializeDate(processing.completedAt),
  completedBy: serializeStaffRef(processing.completedBy),
  notes: processing.notes || "",
  history: (processing.history || []).map((entry) => ({
    id: entry._id ? String(entry._id) : null,
    status: entry.status,
    changedAt: serializeDate(entry.changedAt),
    changedBy: serializeStaffRef(entry.changedBy),
    notes: entry.notes || "",
  })),
  createdAt: serializeDate(processing.createdAt),
  updatedAt: serializeDate(processing.updatedAt),
});

export const serializeLabResult = (result) => ({
  id: String(result._id),
  orderId: normalizeId(result.orderId),
  sampleId: normalizeId(result.sampleId),
  testId: normalizeId(result.testId),
  patientId: normalizeId(result.patientId),
  doctorId: normalizeId(result.doctorId),
  version: result.version,
  isCurrent: Boolean(result.isCurrent),
  amendsResultId: normalizeId(result.amendsResultId),
  resultType: result.resultType,
  value: result.value,
  numericValue: result.numericValue ?? null,
  unit: result.unit || "",
  referenceRange: result.referenceRange || "",
  observations: result.observations || "",
  status: result.status,
  enteredBy: serializeStaffRef(result.enteredBy),
  submittedAt: serializeDate(result.submittedAt),
  submittedBy: serializeStaffRef(result.submittedBy),
  verifiedAt: serializeDate(result.verifiedAt),
  verifiedBy: serializeStaffRef(result.verifiedBy),
  rejectionReason: result.rejectionReason || "",
  verificationHistory: (result.verificationHistory || []).map((entry) => ({
    id: entry._id ? String(entry._id) : null,
    decision: entry.decision,
    reason: entry.reason || "",
    verifiedBy: serializeStaffRef(entry.verifiedBy),
    verifiedAt: serializeDate(entry.verifiedAt),
    resultStatus: entry.resultStatus,
  })),
  supersededAt: serializeDate(result.supersededAt),
  supersededBy: serializeStaffRef(result.supersededBy),
  releasedAt: serializeDate(result.releasedAt),
  releasedBy: serializeStaffRef(result.releasedBy),
  createdAt: serializeDate(result.createdAt),
  updatedAt: serializeDate(result.updatedAt),
});

export const serializeLabReport = (report) => {
  const document = report.document || {};
  return {
    id: String(report._id),
    orderId: normalizeId(report.orderId),
    sampleId: normalizeId(report.sampleId),
    testId: normalizeId(report.testId),
    resultId: normalizeId(report.resultId),
    patientId: normalizeId(report.patientId),
    reportTitle: report.reportTitle,
    testName: report.testName,
    testCategory: report.testCategory || null,
    labName: report.labName || null,
    reportDate: serializeDate(report.reportDate),
    status: report.status,
    verificationStatus:
      report.verificationStatus || LAB_REPORT_VERIFICATION_STATUS.PENDING,
    uploadedAt: serializeDate(report.uploadedAt),
    uploadedBy: serializeStaffRef(report.uploadedBy || report.recordedBy),
    verifiedAt: serializeDate(report.verifiedAt),
    verifiedBy: serializeStaffRef(report.verifiedBy),
    rejectionReason: report.rejectionReason || "",
    releasedAt: serializeDate(report.releasedAt),
    releasedBy: serializeStaffRef(report.releasedBy),
    verificationHistory: (report.verificationHistory || []).map((entry) => ({
      id: entry._id ? String(entry._id) : null,
      decision: entry.decision,
      reason: entry.reason || "",
      verifiedBy: serializeStaffRef(entry.verifiedBy),
      verifiedAt: serializeDate(entry.verifiedAt),
    })),
    hasDocument: Boolean(
      document.publicId && document.version && document.format,
    ),
  };
};

const workflowStatusFor = ({ sample, processing, result }) => {
  if (result) {
    if (result.status === LAB_RESULT_STATUS.APPROVED) return "approved";
    if (result.status === LAB_RESULT_STATUS.REJECTED) return "result_rejected";
    if (result.status === LAB_RESULT_STATUS.SUBMITTED) return "submitted";
    if (result.status === LAB_RESULT_STATUS.DRAFT) return "draft";
  }
  if (sample) {
    if (sample.status === LAB_SAMPLE_STATUS.REJECTED) return "rejected";
    if (sample.status === LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED) {
      return "recollection_required";
    }
    if (sample.status === LAB_SAMPLE_STATUS.PROCESSED) return "processed";
    if (sample.status === LAB_SAMPLE_STATUS.PROCESSING) return "processing";
    if (sample.status === LAB_SAMPLE_STATUS.RECEIVED) return "received";
    if (sample.status === LAB_SAMPLE_STATUS.COLLECTED) return "collected";
  }
  if (processing?.status === LAB_PROCESSING_STATUS.COMPLETED) {
    return "processed";
  }
  return "awaiting_collection";
};

const canCollectSample = (sample) =>
  !sample ||
  [LAB_SAMPLE_STATUS.REJECTED, LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED].includes(
    sample.status,
  );

const canProcessSample = (sample) =>
  sample &&
  [LAB_SAMPLE_STATUS.COLLECTED, LAB_SAMPLE_STATUS.RECEIVED].includes(
    sample.status,
  );

const canEnterResult = (sample, result) => {
  if (!sample || sample.status !== LAB_SAMPLE_STATUS.PROCESSED) return false;
  if (!result) return true;
  if (result.status === LAB_RESULT_STATUS.DRAFT) return true;
  if (result.status === LAB_RESULT_STATUS.REJECTED) return true;
  return false;
};

const isOrderComplete = (order, resultsByTest) =>
  order.tests.every(
    (test) =>
      resultsByTest.get(String(test._id))?.status === LAB_RESULT_STATUS.APPROVED,
  );

const refreshOrderStatus = async (orderId) => {
  const order = await LabOrder.findById(orderId)
    .select("_id tests status")
    .lean();
  if (!order || order.status === LAB_ORDER_STATUS.CANCELLED) return;

  const [samples, results] = await Promise.all([
    LabSample.find({ orderId: order._id, isCurrent: true })
      .select("_id")
      .lean(),
    LabResult.find({ orderId: order._id, isCurrent: true })
      .select("testId status")
      .lean(),
  ]);

  const resultsByTest = new Map(
    results.map((result) => [String(result.testId), result]),
  );

  let nextStatus = LAB_ORDER_STATUS.PENDING;
  if (isOrderComplete(order, resultsByTest)) {
    nextStatus = LAB_ORDER_STATUS.COMPLETED;
  } else if (samples.length > 0 || results.length > 0) {
    nextStatus = LAB_ORDER_STATUS.PROCESSING;
  }

  if (nextStatus !== order.status) {
    await LabOrder.updateOne(
      { _id: order._id, status: { $ne: LAB_ORDER_STATUS.CANCELLED } },
      { $set: { status: nextStatus } },
    );
  }
};

const notifyUsers = async ({ recipientIds, type, title, message, dedupeKey }) => {
  if (!Array.isArray(recipientIds) || recipientIds.length === 0) return;
  if (!(await isNotificationTypeEnabled(type))) return;
  await Promise.allSettled(
    recipientIds.map((recipientId) =>
      Notification.create({
        recipientId,
        type,
        title,
        message,
        dedupeKey: `${dedupeKey}:${normalizeId(recipientId)}`,
      }).catch((error) => {
        if (error.code !== 11000) {
          // Notifications are secondary to the laboratory workflow.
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

const notifyLaboratoryStaff = async ({
  type,
  title,
  message,
  dedupeKey,
  includeSupervisors = true,
}) => {
  try {
    const designations = [STAFF_DESIGNATIONS.LAB_TECHNICIAN];
    if (includeSupervisors) {
      designations.push(STAFF_DESIGNATIONS.LAB_SUPERVISOR);
    }
    const recipientIds = await findStaffRecipients(designations);
    await notifyUsers({
      recipientIds,
      type,
      title,
      message,
      dedupeKey,
    });
  } catch {
    // Notification failure must not roll back a clinical workflow action.
  }
};

const notifyDoctor = async ({
  doctorId,
  type,
  title,
  message,
  dedupeKey,
}) => {
  if (!doctorId) return;
  try {
    await notifyUsers({
      recipientIds: [doctorId],
      type,
      title,
      message,
      dedupeKey,
    });
  } catch {
    // Best effort only.
  }
};

const recordLabActivity = async ({
  staffId,
  action,
  description,
  referenceType,
  referenceId,
}) => {
  await recordStaffActivity({
    actorId: staffId,
    category: STAFF_ACTIVITY_CATEGORY.LAB,
    action,
    description,
    referenceType,
    referenceId,
  });
};

const findPatientIdsBySearch = async (query) => {
  const trimmed = query.trim();
  const filters = [];

  if (mongoose.isValidObjectId(trimmed)) {
    filters.push({ _id: new mongoose.Types.ObjectId(trimmed) });
  }

  if (trimmed.includes("@")) {
    filters.push({
      email: new RegExp(`^${escapeRegex(trimmed)}$`, "i"),
    });
  } else {
    filters.push({ fullName: new RegExp(escapeRegex(trimmed), "i") });
  }

  const digits = normalizePhoneDigits(trimmed);
  if (digits.length >= 3) {
    filters.push({
      phoneNormalized: new RegExp(`^${escapeRegex(digits)}`),
    });
  }

  const patients = await User.find({
    role: USER_ROLES.PATIENT,
    $or: filters,
  })
    .select("_id")
    .limit(100)
    .lean();

  return patients.map((patient) => patient._id);
};

const findDoctorIdsBySearch = async (query) => {
  const doctors = await User.find({
    role: USER_ROLES.DOCTOR,
    fullName: new RegExp(escapeRegex(query.trim()), "i"),
  })
    .select("_id")
    .limit(50)
    .lean();
  return doctors.map((doctor) => doctor._id);
};

const validOrderTest = (order, testId) => {
  const test = (order.tests || []).find(
    (candidate) => String(candidate._id) === String(testId),
  );
  if (!test) {
    throw createServiceError("Ordered test not found on this order.", 404);
  }
  return test;
};

const requireOrder = async (orderId) => {
  if (!isValidId(orderId)) {
    throw createServiceError("Invalid laboratory order ID.", 400);
  }
  const order = await LabOrder.findById(orderId)
    .populate([
      { path: "patientId", select: "fullName phone dateOfBirth bloodGroup role" },
      { path: "doctorId", select: "fullName designation" },
      { path: "appointmentId", select: "scheduledAt type status reason" },
    ])
    .lean();
  if (!order) {
    throw createServiceError("Laboratory order not found.", 404);
  }
  return order;
};

const requireOrderForDoctor = async ({ orderId, doctorId }) => {
  if (!isValidId(orderId)) {
    throw createServiceError("Invalid laboratory order ID.", 400);
  }
  const order = await LabOrder.findOne({ _id: orderId, doctorId })
    .populate([
      { path: "patientId", select: "fullName phone dateOfBirth bloodGroup role" },
      { path: "doctorId", select: "fullName designation" },
      { path: "appointmentId", select: "scheduledAt type status reason" },
    ])
    .lean();
  if (!order) {
    throw createServiceError("Laboratory order not found.", 404);
  }
  return order;
};

const getOrderSnapshotData = async (orders) => {
  const orderIds = orders.map((order) => order._id);
  if (orderIds.length === 0) {
    return {
      samples: [],
      processing: [],
      results: [],
      reports: [],
    };
  }

  const [samples, results, reports] = await Promise.all([
    LabSample.find({ orderId: { $in: orderIds }, isCurrent: true })
      .select(
        "_id sampleIdentifier orderId testId patientId doctorId sampleType attempt previousSampleId isCurrent collectedAt collectedBy collectionNotes receivedAt receivedBy status rejectedAt rejectedBy rejectionReason recollectionReason statusHistory createdAt updatedAt",
      )
      .populate([
        { path: "collectedBy", select: "fullName" },
        { path: "receivedBy", select: "fullName" },
        { path: "rejectedBy", select: "fullName" },
        { path: "statusHistory.changedBy", select: "fullName" },
      ])
      .sort({ attempt: 1, createdAt: 1 })
      .lean(),
    LabResult.find({ orderId: { $in: orderIds }, isCurrent: true })
      .select(
        "_id orderId sampleId testId patientId doctorId version isCurrent amendsResultId resultType value numericValue unit referenceRange observations status enteredBy submittedAt submittedBy verifiedAt verifiedBy rejectionReason verificationHistory supersededAt supersededBy releasedAt releasedBy createdAt updatedAt",
      )
      .populate([
        { path: "enteredBy", select: "fullName" },
        { path: "submittedBy", select: "fullName" },
        { path: "verifiedBy", select: "fullName" },
        { path: "verificationHistory.verifiedBy", select: "fullName" },
      ])
      .lean(),
    LabReport.find({ orderId: { $in: orderIds } })
      .select(
        "_id orderId sampleId testId resultId patientId reportTitle testName testCategory labName reportDate status verificationStatus uploadedAt uploadedBy recordedBy verifiedAt verifiedBy rejectionReason verificationHistory releasedAt releasedBy document createdAt",
      )
      .populate([
        { path: "uploadedBy", select: "fullName" },
        { path: "recordedBy", select: "fullName" },
        { path: "verifiedBy", select: "fullName" },
        { path: "verificationHistory.verifiedBy", select: "fullName" },
      ])
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const sampleIds = samples.map((sample) => sample._id);
  const processing = sampleIds.length
    ? await LabTestProcessing.find({ sampleId: { $in: sampleIds } })
        .select(
          "_id orderId sampleId testId patientId status startedAt startedBy completedAt completedBy notes history createdAt updatedAt",
        )
        .populate([
          { path: "startedBy", select: "fullName" },
          { path: "completedBy", select: "fullName" },
          { path: "history.changedBy", select: "fullName" },
        ])
        .lean()
    : [];

  return { samples, processing, results, reports };
};

const buildOrderDto = (order, { samples, processing, results, reports }, { canVerify }) => {
  const samplesByTest = new Map();
  samples
    .filter((sample) => String(sample.orderId) === String(order._id))
    .forEach((sample) => {
      samplesByTest.set(String(sample.testId), sample);
    });

  const processingBySample = new Map(
    processing.map((record) => [String(record.sampleId), record]),
  );

  const resultsByTest = new Map();
  results
    .filter((result) => String(result.orderId) === String(order._id))
    .forEach((result) => {
      resultsByTest.set(String(result.testId), result);
    });

  const reportsByTest = new Map();
  reports
    .filter((report) => String(report.orderId) === String(order._id))
    .forEach((report) => {
      const key = String(report.testId || "");
      if (!reportsByTest.has(key)) reportsByTest.set(key, []);
      reportsByTest.get(key).push(report);
    });

  const tests = (order.tests || []).map((test) => {
    const key = String(test._id);
    const sample = samplesByTest.get(key) || null;
    const processingRecord = sample
      ? processingBySample.get(String(sample._id)) || null
      : null;
    const result = resultsByTest.get(key) || null;
    const testReports = reportsByTest.get(key) || [];

    return {
      id: key,
      testName: test.testName,
      testCode: test.testCode || "",
      requestedSampleType: test.sampleType || null,
      instructions: test.instructions || "",
      sample: sample ? serializeLabSample(sample, { includeHistory: false }) : null,
      processing: processingRecord
        ? serializeLabProcessing(processingRecord)
        : null,
      result: result ? serializeLabResult(result) : null,
      reports: testReports.map(serializeLabReport),
      workflowStatus: workflowStatusFor({ sample, processing: processingRecord, result }),
      resultStatus: result?.status || null,
    };
  });

  const submittedCount = tests.filter(
    (test) => test.result?.status === LAB_RESULT_STATUS.SUBMITTED,
  ).length;
  const approvedCount = tests.filter(
    (test) => test.result?.status === LAB_RESULT_STATUS.APPROVED,
  ).length;
  const rejectedCount = tests.filter(
    (test) => test.result?.status === LAB_RESULT_STATUS.REJECTED,
  ).length;

  return {
    id: String(order._id),
    orderNumber: order.orderNumber,
    status: order.status,
    priority: order.priority,
    clinicalInstructions: order.clinicalInstructions || "",
    orderedAt: serializeDate(order.createdAt),
    createdAt: serializeDate(order.createdAt),
    updatedAt: serializeDate(order.updatedAt),
    patient: serializeLabPatient(order.patientId),
    doctor: serializeLabDoctor(order.doctorId),
    appointment: serializeLabAppointment(order.appointmentId),
    tests,
    verification: {
      submittedCount,
      approvedCount,
      rejectedCount,
    },
    permissions: {
      canCollectSample: order.status !== LAB_ORDER_STATUS.CANCELLED,
      canProcess: order.status !== LAB_ORDER_STATUS.CANCELLED,
      canEnterResult: order.status !== LAB_ORDER_STATUS.CANCELLED,
      canUploadReport: order.status !== LAB_ORDER_STATUS.CANCELLED,
      canVerify: Boolean(canVerify && submittedCount > 0),
    },
  };
};

const buildOrderDtos = async (orders, options = {}) => {
  const snapshot = await getOrderSnapshotData(orders);
  return orders.map((order) => buildOrderDto(order, snapshot, options));
};

export const listLabOrders = async ({
  status = "all",
  priority,
  q = "",
  page = 1,
  limit = LAB_LIMITS.DEFAULT_LIST_LIMIT,
  canVerify = false,
}) => {
  const filter = {};

  if (status === "verification") {
    const orderIds = await LabResult.distinct("orderId", {
      status: LAB_RESULT_STATUS.SUBMITTED,
    });
    if (orderIds.length === 0) {
      return {
        orders: [],
        pagination: { page, limit, total: 0, pages: 0 },
      };
    }
    filter._id = { $in: orderIds };
  } else if (status && status !== "all") {
    filter.status = status;
  }

  if (priority) filter.priority = priority;

  if (q) {
    const [patientIds, doctorIds] = await Promise.all([
      findPatientIdsBySearch(q),
      findDoctorIdsBySearch(q),
    ]);
    filter.$or = [
      { orderNumber: new RegExp(escapeRegex(q.trim()), "i") },
      { patientId: { $in: patientIds } },
      { doctorId: { $in: doctorIds } },
    ];
  }

  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    LabOrder.find(filter)
      .select(
        "_id orderNumber patientId doctorId appointmentId tests priority clinicalInstructions status createdBy createdAt updatedAt",
      )
      .populate([
        { path: "patientId", select: "fullName phone dateOfBirth bloodGroup role" },
        { path: "doctorId", select: "fullName designation" },
        { path: "appointmentId", select: "scheduledAt type status reason" },
      ])
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabOrder.countDocuments(filter),
  ]);

  return {
    orders: await buildOrderDtos(orders, { canVerify }),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const getLabOrderDetails = async ({ orderId, canVerify = false }) => {
  const order = await requireOrder(orderId);
  const [dto] = await buildOrderDtos([order], { canVerify });
  const [allSamples, allResults, allReports] = await Promise.all([
    LabSample.find({ orderId: order._id })
      .select(
        "_id sampleIdentifier orderId testId patientId doctorId sampleType attempt previousSampleId isCurrent collectedAt collectedBy collectionNotes receivedAt receivedBy status rejectedAt rejectedBy rejectionReason recollectionReason statusHistory createdAt updatedAt",
      )
      .populate([
        { path: "collectedBy", select: "fullName" },
        { path: "receivedBy", select: "fullName" },
        { path: "rejectedBy", select: "fullName" },
        { path: "statusHistory.changedBy", select: "fullName" },
      ])
      .sort({ attempt: 1, createdAt: 1 })
      .lean(),
    LabResult.find({ orderId: order._id })
      .select(
        "_id orderId sampleId testId patientId doctorId version isCurrent amendsResultId resultType value numericValue unit referenceRange observations status enteredBy submittedAt submittedBy verifiedAt verifiedBy rejectionReason verificationHistory supersededAt supersededBy releasedAt releasedBy createdAt updatedAt",
      )
      .populate([
        { path: "enteredBy", select: "fullName" },
        { path: "submittedBy", select: "fullName" },
        { path: "verifiedBy", select: "fullName" },
        { path: "verificationHistory.verifiedBy", select: "fullName" },
      ])
      .sort({ version: 1, createdAt: 1 })
      .lean(),
    LabReport.find({ orderId: order._id })
      .select(
        "_id orderId sampleId testId resultId patientId reportTitle testName testCategory labName reportDate status verificationStatus uploadedAt uploadedBy recordedBy verifiedAt verifiedBy rejectionReason verificationHistory releasedAt releasedBy document createdAt",
      )
      .populate([
        { path: "uploadedBy", select: "fullName" },
        { path: "recordedBy", select: "fullName" },
        { path: "verifiedBy", select: "fullName" },
        { path: "verificationHistory.verifiedBy", select: "fullName" },
      ])
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const processing = allSamples.length
    ? await LabTestProcessing.find({
        sampleId: { $in: allSamples.map((sample) => sample._id) },
      })
        .select(
          "_id orderId sampleId testId patientId status startedAt startedBy completedAt completedBy notes history createdAt updatedAt",
        )
        .populate([
          { path: "startedBy", select: "fullName" },
          { path: "completedBy", select: "fullName" },
          { path: "history.changedBy", select: "fullName" },
        ])
        .lean()
    : [];

  const processingBySample = new Map(
    processing.map((record) => [String(record.sampleId), record]),
  );
  const samplesByTest = new Map();
  allSamples.forEach((sample) => {
    const key = String(sample.testId);
    if (!samplesByTest.has(key)) samplesByTest.set(key, []);
    samplesByTest.get(key).push(sample);
  });
  const resultsByTest = new Map();
  allResults.forEach((result) => {
    const key = String(result.testId);
    if (!resultsByTest.has(key)) resultsByTest.set(key, []);
    resultsByTest.get(key).push(result);
  });
  const reportsByTest = new Map();
  allReports.forEach((report) => {
    const key = String(report.testId || "");
    if (!reportsByTest.has(key)) reportsByTest.set(key, []);
    reportsByTest.get(key).push(report);
  });

  return {
    ...dto,
    tests: dto.tests.map((test) => ({
      ...test,
      sampleHistory: (samplesByTest.get(test.id) || []).map((sample) => ({
        ...serializeLabSample(sample, { includeHistory: true }),
        processing: processingBySample.get(String(sample._id))
          ? serializeLabProcessing(processingBySample.get(String(sample._id)))
          : null,
      })),
      resultHistory: (resultsByTest.get(test.id) || []).map(serializeLabResult),
      reports: (reportsByTest.get(test.id) || []).map(serializeLabReport),
    })),
  };
};

export const getLabDashboard = async ({ staffId, canVerify = false }) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }

  const today = getLocalDayRange(DEFAULT_DOCTOR_TIMEZONE);
  const actorId = toObjectId(staffId);

  const [
    pendingOrders,
    awaitingCollection,
    receivedSamples,
    processingSamples,
    awaitingVerification,
    rejectedSamples,
    completedToday,
    recentOrders,
    recentActivity,
  ] = await Promise.all([
    LabOrder.countDocuments({ status: LAB_ORDER_STATUS.PENDING }),
    (async () => {
      const result = await LabOrder.aggregate([
        {
          $match: {
            status: { $in: [LAB_ORDER_STATUS.PENDING, LAB_ORDER_STATUS.PROCESSING] },
          },
        },
        { $unwind: "$tests" },
        {
          $lookup: {
            from: "labsamples",
            let: { orderId: "$_id", testId: "$tests._id" },
            pipeline: [
              {
                $match: {
                  $expr: {
                    $and: [
                      { $eq: ["$orderId", "$$orderId"] },
                      { $eq: ["$testId", "$$testId"] },
                      { $eq: ["$isCurrent", true] },
                    ],
                  },
                },
              },
            ],
            as: "sample",
          },
        },
        { $match: { "sample.0": { $exists: false } } },
        { $count: "count" },
      ]);
      return result[0]?.count || 0;
    })(),
    LabSample.countDocuments({ status: LAB_SAMPLE_STATUS.RECEIVED }),
    LabSample.countDocuments({ status: LAB_SAMPLE_STATUS.PROCESSING }),
    LabResult.countDocuments({ status: LAB_RESULT_STATUS.SUBMITTED }),
    LabSample.countDocuments({
      status: {
        $in: [LAB_SAMPLE_STATUS.REJECTED, LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED],
      },
    }),
    LabResult.countDocuments({
      status: LAB_RESULT_STATUS.APPROVED,
      verifiedAt: { $gte: today.start, $lt: today.end },
    }),
    LabOrder.find({
      status: { $in: [LAB_ORDER_STATUS.PROCESSING, LAB_ORDER_STATUS.COMPLETED] },
    })
      .select(
        "_id orderNumber patientId doctorId appointmentId tests priority clinicalInstructions status createdBy createdAt updatedAt",
      )
      .populate([
        { path: "patientId", select: "fullName phone dateOfBirth bloodGroup role" },
        { path: "doctorId", select: "fullName designation" },
        { path: "appointmentId", select: "scheduledAt type status reason" },
      ])
      .sort({ updatedAt: -1, _id: -1 })
      .limit(6)
      .lean(),
    StaffActivity.find({ actorId })
      .sort({ createdAt: -1 })
      .limit(6)
      .lean(),
  ]);

  return {
    date: today.date,
    timezone: DEFAULT_DOCTOR_TIMEZONE,
    generatedAt: new Date(),
    stats: {
      pendingOrders,
      awaitingCollection,
      receivedSamples,
      processingSamples,
      awaitingVerification,
      rejectedSamples,
      completedToday,
    },
    recentOrders: await buildOrderDtos(recentOrders, { canVerify }),
    recentActivity: recentActivity.map((activity) => ({
      id: String(activity._id),
      category: activity.category,
      action: activity.action,
      description: activity.description,
      createdAt: serializeDate(activity.createdAt),
      reference:
        activity.referenceType && activity.referenceId
          ? {
              type: activity.referenceType,
              id: String(activity.referenceId),
            }
          : null,
    })),
    canVerify,
  };
};

export const collectLabSample = async ({
  staffId,
  orderId,
  testId,
  sampleType,
  collectedAt,
  notes = "",
  now = new Date(),
}) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  const order = await requireOrder(orderId);
  if (order.status === LAB_ORDER_STATUS.CANCELLED) {
    throw createServiceError("A cancelled order cannot receive a sample.", 409);
  }
  const test = validOrderTest(order, testId);

  const latest = await LabSample.findOne({
    orderId: order._id,
    testId: test._id,
    isCurrent: true,
  })
    .sort({ attempt: -1 })
    .lean();

  if (latest && !canCollectSample(latest)) {
    throw createServiceError(
      "A sample has already been collected for this test. Use the recollection workflow if a new sample is required.",
      409,
    );
  }

  const attempt = latest ? latest.attempt + 1 : 1;
  if (latest) {
    await LabSample.updateOne(
      { _id: latest._id, isCurrent: true },
      { $set: { isCurrent: false } },
    );
  }

  const collectionTime = collectedAt ? new Date(collectedAt) : now;
  const statusHistory = [
    {
      status: LAB_SAMPLE_STATUS.COLLECTED,
      changedAt: collectionTime,
      changedBy: staffId,
      reason: latest ? "Recollection sample collected." : "",
    },
  ];

  let sample;
  try {
    sample = await LabSample.create({
      sampleIdentifier: generateIdentifier("SMP"),
      orderId: order._id,
      testId: test._id,
      patientId: order.patientId?._id || order.patientId,
      doctorId: order.doctorId?._id || order.doctorId,
      sampleType,
      attempt,
      previousSampleId: latest?._id || null,
      isCurrent: true,
      collectedAt: collectionTime,
      collectedBy: staffId,
      collectionNotes: notes || "",
      status: LAB_SAMPLE_STATUS.COLLECTED,
      statusHistory,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "A sample has already been collected for this test.",
        409,
      );
    }
    throw error;
  }

  await refreshOrderStatus(order._id);
  await recordLabActivity({
    staffId,
    action: LAB_ACTIVITY_ACTIONS.SAMPLE_COLLECTED,
    description: `Collected a ${sampleType} sample for ${test.testName}.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_SAMPLE,
    referenceId: sample._id,
  });
  await notifyDoctor({
    doctorId: order.doctorId?._id || order.doctorId,
    type: NOTIFICATION_TYPES.LAB_SAMPLE_COLLECTED,
    title: "Laboratory sample collected",
    message: `A sample for ${test.testName} has been collected for your patient.`,
    dedupeKey: `lab-sample-collected:${sample._id}`,
  });

  const populated = await LabSample.findById(sample._id)
    .select(
      "_id sampleIdentifier orderId testId patientId doctorId sampleType attempt previousSampleId isCurrent collectedAt collectedBy collectionNotes receivedAt receivedBy status rejectedAt rejectedBy rejectionReason recollectionReason statusHistory createdAt updatedAt",
    )
    .populate([
      { path: "collectedBy", select: "fullName" },
      { path: "receivedBy", select: "fullName" },
      { path: "rejectedBy", select: "fullName" },
      { path: "statusHistory.changedBy", select: "fullName" },
    ])
    .lean();

  return {
    sample: serializeLabSample(populated || sample),
    test: {
      id: String(test._id),
      testName: test.testName,
    },
    recollection: attempt > 1,
  };
};

export const updateLabSampleStatus = async ({
  staffId,
  sampleId,
  status,
  reason = "",
}) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  if (!isValidId(sampleId)) {
    throw createServiceError("Invalid sample ID.", 400);
  }

  const sample = await LabSample.findById(sampleId).lean();
  if (!sample) {
    throw createServiceError("Laboratory sample not found.", 404);
  }

  if (status === LAB_SAMPLE_STATUS.PROCESSING) {
    return startLabProcessing({ staffId, sampleId });
  }

  if (sample.status === status) {
    return { sample: serializeLabSample(sample) };
  }

  const allowed = LAB_SAMPLE_STATUS_TRANSITIONS[sample.status] || [];
  if (!allowed.includes(status)) {
    throw createServiceError(
      `A sample cannot move from ${sample.status.replaceAll("_", " ")} to ${status.replaceAll("_", " ")}.`,
      409,
    );
  }

  if (
    [LAB_SAMPLE_STATUS.REJECTED, LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED].includes(
      status,
    ) &&
    (!reason || !reason.trim())
  ) {
    throw createServiceError("A reason is required for this sample status.", 400);
  }

  const changedAt = new Date();
  const setFields = {
    status,
  };
  if (status === LAB_SAMPLE_STATUS.RECEIVED) {
    setFields.receivedAt = changedAt;
    setFields.receivedBy = staffId;
  }
  if (status === LAB_SAMPLE_STATUS.REJECTED) {
    setFields.rejectedAt = changedAt;
    setFields.rejectedBy = staffId;
    setFields.rejectionReason = reason.trim();
  }
  if (status === LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED) {
    setFields.recollectionReason = reason.trim();
  }

  const updated = await LabSample.findOneAndUpdate(
    { _id: sample._id, status: sample.status },
    {
      $set: setFields,
      $push: {
        statusHistory: {
          status,
          changedAt,
          changedBy: staffId,
          reason: reason || "",
        },
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    throw createServiceError(
      "The sample status changed while this request was being processed. Refresh and try again.",
      409,
    );
  }

  const order = await LabOrder.findById(sample.orderId)
    .select("_id doctorId tests")
    .lean();
  const test = order?.tests?.find((item) => String(item._id) === String(sample.testId));

  if ([LAB_SAMPLE_STATUS.REJECTED, LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED].includes(status)) {
    await recordLabActivity({
      staffId,
      action:
        status === LAB_SAMPLE_STATUS.REJECTED
          ? LAB_ACTIVITY_ACTIONS.SAMPLE_REJECTED
          : LAB_ACTIVITY_ACTIONS.RECOLLECTION_REQUESTED,
      description:
        status === LAB_SAMPLE_STATUS.REJECTED
          ? `Rejected the sample for ${test?.testName || "an ordered test"}.`
          : `Requested recollection for ${test?.testName || "an ordered test"}.`,
      referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_SAMPLE,
      referenceId: sample._id,
    });
    await notifyDoctor({
      doctorId: order?.doctorId,
      type: NOTIFICATION_TYPES.LAB_SAMPLE_REJECTED,
      title:
        status === LAB_SAMPLE_STATUS.REJECTED
          ? "Laboratory sample rejected"
          : "Laboratory recollection required",
      message: `${test?.testName || "A laboratory test"} requires a new sample. Reason: ${reason.trim()}`,
      dedupeKey: `lab-sample-status:${sample._id}:${status}`,
    });
  } else if (status === LAB_SAMPLE_STATUS.RECEIVED) {
    await recordLabActivity({
      staffId,
      action: LAB_ACTIVITY_ACTIONS.SAMPLE_RECEIVED,
      description: `Received the sample for ${test?.testName || "an ordered test"}.`,
      referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_SAMPLE,
      referenceId: sample._id,
    });
  }

  await refreshOrderStatus(sample.orderId);

  const populated = await LabSample.findById(updated._id)
    .select(
      "_id sampleIdentifier orderId testId patientId doctorId sampleType attempt previousSampleId isCurrent collectedAt collectedBy collectionNotes receivedAt receivedBy status rejectedAt rejectedBy rejectionReason recollectionReason statusHistory createdAt updatedAt",
    )
    .populate([
      { path: "collectedBy", select: "fullName" },
      { path: "receivedBy", select: "fullName" },
      { path: "rejectedBy", select: "fullName" },
      { path: "statusHistory.changedBy", select: "fullName" },
    ])
    .lean();

  return { sample: serializeLabSample(populated || updated) };
};

export const startLabProcessing = async ({
  staffId,
  sampleId,
  now = new Date(),
}) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  if (!isValidId(sampleId)) {
    throw createServiceError("Invalid sample ID.", 400);
  }

  const sample = await LabSample.findById(sampleId).lean();
  if (!sample) {
    throw createServiceError("Laboratory sample not found.", 404);
  }

  if (
    [LAB_SAMPLE_STATUS.REJECTED, LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED].includes(
      sample.status,
    )
  ) {
    throw createServiceError(
      "A rejected sample cannot proceed through processing.",
      409,
    );
  }

  if (sample.status === LAB_SAMPLE_STATUS.PROCESSED) {
    throw createServiceError("This sample has already been processed.", 409);
  }

  const existing = await LabTestProcessing.findOne({ sampleId: sample._id }).lean();
  if (existing) {
    if (existing.status === LAB_PROCESSING_STATUS.COMPLETED) {
      throw createServiceError("This sample has already been processed.", 409);
    }
    return {
      processing: serializeLabProcessing(existing),
      sample: serializeLabSample(sample),
      alreadyStarted: true,
    };
  }

  if (!canProcessSample(sample)) {
    throw createServiceError(
      "The sample must be collected or received before processing can start.",
      409,
    );
  }

  const startedAt = now;
  const updatedSample = await LabSample.findOneAndUpdate(
    { _id: sample._id, status: sample.status },
    {
      $set: { status: LAB_SAMPLE_STATUS.PROCESSING },
      $push: {
        statusHistory: {
          status: LAB_SAMPLE_STATUS.PROCESSING,
          changedAt: startedAt,
          changedBy: staffId,
          reason: "Processing started.",
        },
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updatedSample) {
    throw createServiceError(
      "The sample status changed while processing was starting. Refresh and try again.",
      409,
    );
  }

  let processing;
  try {
    processing = await LabTestProcessing.create({
      orderId: sample.orderId,
      sampleId: sample._id,
      testId: sample.testId,
      patientId: sample.patientId,
      status: LAB_PROCESSING_STATUS.IN_PROGRESS,
      startedAt,
      startedBy: staffId,
      history: [
        {
          status: LAB_PROCESSING_STATUS.IN_PROGRESS,
          changedAt: startedAt,
          changedBy: staffId,
          notes: "",
        },
      ],
    });
  } catch (error) {
    if (error.code === 11000) {
      const concurrent = await LabTestProcessing.findOne({
        sampleId: sample._id,
      }).lean();
      if (concurrent) {
        return {
          processing: serializeLabProcessing(concurrent),
          sample: serializeLabSample(updatedSample),
          alreadyStarted: true,
        };
      }
      throw createServiceError("This sample is already being processed.", 409);
    }
    throw error;
  }

  await recordLabActivity({
    staffId,
    action: LAB_ACTIVITY_ACTIONS.PROCESSING_STARTED,
    description: "Started laboratory test processing.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_PROCESSING,
    referenceId: processing._id,
  });
  await refreshOrderStatus(sample.orderId);

  return {
    processing: serializeLabProcessing(processing),
    sample: serializeLabSample(updatedSample),
    alreadyStarted: false,
  };
};

export const completeLabProcessing = async ({
  staffId,
  sampleId,
  notes = "",
  now = new Date(),
}) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  if (!isValidId(sampleId)) {
    throw createServiceError("Invalid sample ID.", 400);
  }

  const processing = await LabTestProcessing.findOne({
    sampleId,
    status: LAB_PROCESSING_STATUS.IN_PROGRESS,
  }).lean();

  if (!processing) {
    const existing = await LabTestProcessing.findOne({ sampleId }).lean();
    if (existing?.status === LAB_PROCESSING_STATUS.COMPLETED) {
      throw createServiceError("This sample has already been processed.", 409);
    }
    throw createServiceError(
      "Start processing before marking it complete.",
      409,
    );
  }

  const completedAt = now;
  const updatedProcessing = await LabTestProcessing.findOneAndUpdate(
    {
      _id: processing._id,
      status: LAB_PROCESSING_STATUS.IN_PROGRESS,
    },
    {
      $set: {
        status: LAB_PROCESSING_STATUS.COMPLETED,
        completedAt,
        completedBy: staffId,
        notes: notes || "",
      },
      $push: {
        history: {
          status: LAB_PROCESSING_STATUS.COMPLETED,
          changedAt: completedAt,
          changedBy: staffId,
          notes: notes || "",
        },
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updatedProcessing) {
    throw createServiceError(
      "Processing was already completed by another request.",
      409,
    );
  }

  const updatedSample = await LabSample.findOneAndUpdate(
    { _id: processing.sampleId, status: LAB_SAMPLE_STATUS.PROCESSING },
    {
      $set: { status: LAB_SAMPLE_STATUS.PROCESSED },
      $push: {
        statusHistory: {
          status: LAB_SAMPLE_STATUS.PROCESSED,
          changedAt: completedAt,
          changedBy: staffId,
          reason: "Processing completed.",
        },
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updatedSample) {
    throw createServiceError(
      "The sample is no longer in processing. Refresh and try again.",
      409,
    );
  }

  await recordLabActivity({
    staffId,
    action: LAB_ACTIVITY_ACTIONS.PROCESSING_COMPLETED,
    description: "Completed laboratory test processing.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_PROCESSING,
    referenceId: processing._id,
  });
  await refreshOrderStatus(processing.orderId);

  return {
    processing: serializeLabProcessing(updatedProcessing),
    sample: serializeLabSample(updatedSample),
  };
};

const buildOrderMetaMap = async (orderIds) => {
  const uniqueIds = [...new Set(orderIds.map(String))];
  if (uniqueIds.length === 0) return new Map();

  const orders = await LabOrder.find({ _id: { $in: uniqueIds } })
    .select(
      "_id orderNumber patientId doctorId appointmentId tests priority status createdAt",
    )
    .populate([
      { path: "patientId", select: "fullName phone dateOfBirth bloodGroup role" },
      { path: "doctorId", select: "fullName designation" },
      { path: "appointmentId", select: "scheduledAt type status reason" },
    ])
    .lean();

  return new Map(
    orders.map((order) => [
      String(order._id),
      {
        id: String(order._id),
        orderNumber: order.orderNumber,
        status: order.status,
        priority: order.priority,
        patient: serializeLabPatient(order.patientId),
        doctor: serializeLabDoctor(order.doctorId),
        appointment: serializeLabAppointment(order.appointmentId),
        tests: (order.tests || []).map((test) => ({
          id: String(test._id),
          testName: test.testName,
          testCode: test.testCode || "",
        })),
      },
    ]),
  );
};

const withTestMeta = (record, orderMap) => {
  const order = orderMap.get(String(record.orderId));
  const test = order?.tests?.find((item) => item.id === String(record.testId));
  return {
    order: order || null,
    test: test || null,
    testName: test?.testName || null,
  };
};

export const listLabSamples = async ({
  status,
  q = "",
  page = 1,
  limit = LAB_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  const filter = {};
  if (status) filter.status = status;

  if (q) {
    const orderIds = await LabOrder.find({
      orderNumber: new RegExp(escapeRegex(q.trim()), "i"),
    })
      .select("_id")
      .lean();
    const patientIds = await findPatientIdsBySearch(q);
    filter.$or = [
      { sampleIdentifier: new RegExp(escapeRegex(q.trim()), "i") },
      { orderId: { $in: orderIds.map((order) => order._id) } },
      { patientId: { $in: patientIds } },
    ];
  }

  const skip = (page - 1) * limit;
  const [samples, total] = await Promise.all([
    LabSample.find(filter)
      .select(
        "_id sampleIdentifier orderId testId patientId doctorId sampleType attempt previousSampleId isCurrent collectedAt collectedBy collectionNotes receivedAt receivedBy status rejectedAt rejectedBy rejectionReason recollectionReason statusHistory createdAt updatedAt",
      )
      .populate([
        { path: "collectedBy", select: "fullName" },
        { path: "receivedBy", select: "fullName" },
        { path: "rejectedBy", select: "fullName" },
        { path: "statusHistory.changedBy", select: "fullName" },
      ])
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabSample.countDocuments(filter),
  ]);

  const orderMap = await buildOrderMetaMap(samples.map((sample) => sample.orderId));

  return {
    samples: samples.map((sample) => {
      const meta = withTestMeta(sample, orderMap);
      return {
        ...serializeLabSample(sample),
        ...meta,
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

export const listLabProcessing = async ({
  status,
  q = "",
  page = 1,
  limit = LAB_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  const filter = {};
  if (status) filter.status = status;

  if (q) {
    const orderIds = await LabOrder.find({
      orderNumber: new RegExp(escapeRegex(q.trim()), "i"),
    })
      .select("_id")
      .lean();
    filter.$or = [
      { orderId: { $in: orderIds.map((order) => order._id) } },
    ];
  }

  const skip = (page - 1) * limit;
  const [records, total] = await Promise.all([
    LabTestProcessing.find(filter)
      .select(
        "_id orderId sampleId testId patientId status startedAt startedBy completedAt completedBy notes history createdAt updatedAt",
      )
      .populate([
        { path: "startedBy", select: "fullName" },
        { path: "completedBy", select: "fullName" },
        { path: "history.changedBy", select: "fullName" },
      ])
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabTestProcessing.countDocuments(filter),
  ]);

  const orderMap = await buildOrderMetaMap(records.map((record) => record.orderId));

  return {
    processing: records.map((record) => ({
      ...serializeLabProcessing(record),
      ...withTestMeta(record, orderMap),
    })),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

const resultPayload = (data) => {
  const numericValue =
    data.resultType === "numeric" ? Number(data.value) : null;
  return {
    resultType: data.resultType,
    value: data.value,
    numericValue: Number.isFinite(numericValue) ? numericValue : null,
    unit: data.unit || "",
    referenceRange: data.referenceRange || "",
    observations: data.observations || "",
  };
};

export const createLabResultDraft = async ({
  staffId,
  orderId,
  testId,
  data,
}) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  const order = await requireOrder(orderId);
  if (order.status === LAB_ORDER_STATUS.CANCELLED) {
    throw createServiceError("A cancelled order cannot receive results.", 409);
  }
  const test = validOrderTest(order, testId);

  const sample = await LabSample.findOne({
    orderId: order._id,
    testId: test._id,
    isCurrent: true,
  }).lean();
  if (!sample) {
    throw createServiceError(
      "Collect and process a sample before entering results.",
      409,
    );
  }
  if (
    [LAB_SAMPLE_STATUS.REJECTED, LAB_SAMPLE_STATUS.RECOLLECTION_REQUIRED].includes(
      sample.status,
    )
  ) {
    throw createServiceError(
      "A rejected sample cannot receive a laboratory result.",
      409,
    );
  }
  if (sample.status !== LAB_SAMPLE_STATUS.PROCESSED) {
    throw createServiceError(
      "Complete test processing before entering results.",
      409,
    );
  }

  const existing = await LabResult.findOne({
    orderId: order._id,
    testId: test._id,
    isCurrent: true,
  }).lean();

  if (existing) {
    if (existing.status === LAB_RESULT_STATUS.DRAFT) {
      throw createServiceError(
        "A draft already exists for this test. Update the existing draft instead.",
        409,
      );
    }
    if (existing.status === LAB_RESULT_STATUS.SUBMITTED) {
      throw createServiceError(
        "This result is awaiting verification and cannot be changed.",
        409,
      );
    }
    if (existing.status === LAB_RESULT_STATUS.APPROVED) {
      throw createServiceError(
        "Approved results cannot be edited. Use the amendment workflow.",
        409,
      );
    }
    if (existing.status === LAB_RESULT_STATUS.REJECTED) {
      await LabResult.updateOne(
        { _id: existing._id, isCurrent: true },
        { $set: { isCurrent: false } },
      );
    }
  }

  let result;
  try {
    result = await LabResult.create({
      orderId: order._id,
      sampleId: sample._id,
      testId: test._id,
      patientId: order.patientId?._id || order.patientId,
      doctorId: order.doctorId?._id || order.doctorId,
      version: existing ? existing.version + 1 : 1,
      isCurrent: true,
      amendsResultId:
        existing?.status === LAB_RESULT_STATUS.REJECTED ? existing._id : null,
      ...resultPayload(data),
      status: LAB_RESULT_STATUS.DRAFT,
      enteredBy: staffId,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "A result version already exists for this test. Refresh and try again.",
        409,
      );
    }
    throw error;
  }

  await refreshOrderStatus(order._id);
  await recordLabActivity({
    staffId,
    action: LAB_ACTIVITY_ACTIONS.RESULT_DRAFTED,
    description: `Saved a draft result for ${test.testName}.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_RESULT,
    referenceId: result._id,
  });

  return { result: serializeLabResult(result), testName: test.testName };
};

export const updateLabResultDraft = async ({ staffId, resultId, data }) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  if (!isValidId(resultId)) {
    throw createServiceError("Invalid result ID.", 400);
  }

  const result = await LabResult.findOne({
    _id: resultId,
    status: LAB_RESULT_STATUS.DRAFT,
    isCurrent: true,
  }).lean();

  if (!result) {
    throw createServiceError("Editable draft result not found.", 404);
  }
  if (String(result.enteredBy) !== String(staffId)) {
    throw createServiceError(
      "Only the technician who drafted this result can edit it.",
      403,
    );
  }

  const updated = await LabResult.findOneAndUpdate(
    {
      _id: result._id,
      status: LAB_RESULT_STATUS.DRAFT,
      enteredBy: staffId,
      isCurrent: true,
    },
    { $set: resultPayload(data) },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    throw createServiceError(
      "This draft changed while it was being saved. Refresh and try again.",
      409,
    );
  }

  await recordLabActivity({
    staffId,
    action: LAB_ACTIVITY_ACTIONS.RESULT_UPDATED,
    description: "Updated a draft laboratory result.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_RESULT,
    referenceId: updated._id,
  });

  return { result: serializeLabResult(updated) };
};

export const submitLabResult = async ({ staffId, resultId }) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  if (!isValidId(resultId)) {
    throw createServiceError("Invalid result ID.", 400);
  }

  const result = await LabResult.findOne({
    _id: resultId,
    status: LAB_RESULT_STATUS.DRAFT,
    isCurrent: true,
  }).lean();

  if (!result) {
    throw createServiceError("Draft result not found.", 404);
  }
  if (String(result.enteredBy) !== String(staffId)) {
    throw createServiceError(
      "Only the technician who drafted this result can submit it.",
      403,
    );
  }

  const submittedAt = new Date();
  const updated = await LabResult.findOneAndUpdate(
    {
      _id: result._id,
      status: LAB_RESULT_STATUS.DRAFT,
      enteredBy: staffId,
      isCurrent: true,
    },
    {
      $set: {
        status: LAB_RESULT_STATUS.SUBMITTED,
        submittedAt,
        submittedBy: staffId,
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    throw createServiceError(
      "This result was already submitted or changed. Refresh and try again.",
      409,
    );
  }

  await refreshOrderStatus(result.orderId);
  await recordLabActivity({
    staffId,
    action: LAB_ACTIVITY_ACTIONS.RESULT_SUBMITTED,
    description: "Submitted a laboratory result for verification.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_RESULT,
    referenceId: updated._id,
  });
  await notifyLaboratoryStaff({
    type: NOTIFICATION_TYPES.LAB_RESULT_SUBMITTED,
    title: "Laboratory result awaiting verification",
    message: "A laboratory result was submitted and is ready for review.",
    dedupeKey: `lab-result-submitted:${updated._id}`,
    includeSupervisors: true,
  });

  return { result: serializeLabResult(updated) };
};

export const amendApprovedLabResult = async ({
  staffId,
  resultId,
  data,
}) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  if (!isValidId(resultId)) {
    throw createServiceError("Invalid result ID.", 400);
  }

  const result = await LabResult.findOne({
    _id: resultId,
    status: LAB_RESULT_STATUS.APPROVED,
  }).lean();

  if (!result) {
    throw createServiceError("Approved result not found.", 404);
  }

  const existingCurrent = await LabResult.findOne({
    orderId: result.orderId,
    testId: result.testId,
    isCurrent: true,
  }).lean();
  if (
    existingCurrent &&
    existingCurrent.status === LAB_RESULT_STATUS.DRAFT
  ) {
    throw createServiceError(
      "An amendment draft already exists for this test.",
      409,
    );
  }
  if (
    existingCurrent &&
    existingCurrent.status === LAB_RESULT_STATUS.SUBMITTED
  ) {
    throw createServiceError(
      "An amendment is already awaiting verification.",
      409,
    );
  }

  const supersededAt = new Date();
  await LabResult.updateOne(
    { _id: result._id, isCurrent: true },
    {
      $set: {
        isCurrent: false,
        supersededAt,
        supersededBy: staffId,
      },
    },
  );

  let amendment;
  try {
    amendment = await LabResult.create({
      orderId: result.orderId,
      sampleId: result.sampleId,
      testId: result.testId,
      patientId: result.patientId,
      doctorId: result.doctorId,
      version: result.version + 1,
      isCurrent: true,
      amendsResultId: result._id,
      ...resultPayload(data),
      status: LAB_RESULT_STATUS.DRAFT,
      enteredBy: staffId,
    });
  } catch (error) {
    if (error.code === 11000) {
      await LabResult.updateOne(
        { _id: result._id },
        { $set: { isCurrent: true, supersededAt: null, supersededBy: null } },
      );
      throw createServiceError(
        "A result version already exists for this test. Refresh and try again.",
        409,
      );
    }
    throw error;
  }

  await recordLabActivity({
    staffId,
    action: LAB_ACTIVITY_ACTIONS.RESULT_AMENDED,
    description: "Started an amendment for an approved laboratory result.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_RESULT,
    referenceId: amendment._id,
  });

  return { result: serializeLabResult(amendment) };
};

const verifyResultReports = async ({
  result,
  decision,
  reason,
  verifierId,
  verifiedAt,
}) => {
  const reports = await LabReport.find({
    resultId: result._id,
    verificationStatus: LAB_REPORT_VERIFICATION_STATUS.PENDING,
  })
    .select("_id")
    .lean();

  if (reports.length === 0) return 0;

  await LabReport.updateMany(
    {
      _id: { $in: reports.map((report) => report._id) },
      verificationStatus: LAB_REPORT_VERIFICATION_STATUS.PENDING,
    },
    {
      $set: {
        verificationStatus: decision,
        verifiedAt,
        verifiedBy: verifierId,
        rejectionReason: decision === "rejected" ? reason : "",
      },
      $push: {
        verificationHistory: {
          decision,
          reason: reason || "",
          verifiedBy: verifierId,
          verifiedAt,
        },
      },
    },
  );

  return reports.length;
};

export const verifyLabResult = async ({
  staffId,
  resultId,
  decision,
  reason = "",
}) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  if (!isValidId(resultId)) {
    throw createServiceError("Invalid result ID.", 400);
  }
  if (decision === "rejected" && (!reason || !reason.trim())) {
    throw createServiceError("A rejection reason is required.", 400);
  }

  const result = await LabResult.findOne({
    _id: resultId,
    status: LAB_RESULT_STATUS.SUBMITTED,
    isCurrent: true,
  }).lean();

  if (!result) {
    throw createServiceError(
      "Only submitted results can be verified. Drafts and already verified results are not eligible.",
      409,
    );
  }

  if (String(result.submittedBy || result.enteredBy) === String(staffId)) {
    throw createServiceError(
      "You cannot verify a result that you submitted.",
      403,
    );
  }

  const verifiedAt = new Date();
  const status =
    decision === "approved"
      ? LAB_RESULT_STATUS.APPROVED
      : LAB_RESULT_STATUS.REJECTED;

  const updated = await LabResult.findOneAndUpdate(
    {
      _id: result._id,
      status: LAB_RESULT_STATUS.SUBMITTED,
      isCurrent: true,
    },
    {
      $set: {
        status,
        verifiedAt,
        verifiedBy: staffId,
        rejectionReason: decision === "rejected" ? reason.trim() : "",
      },
      $push: {
        verificationHistory: {
          decision,
          reason: reason.trim(),
          verifiedBy: staffId,
          verifiedAt,
          resultStatus: status,
        },
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    throw createServiceError(
      "This result was already verified by another request.",
      409,
    );
  }

  const reportCount = await verifyResultReports({
    result: updated,
    decision,
    reason: reason.trim(),
    verifierId: staffId,
    verifiedAt,
  });

  await refreshOrderStatus(result.orderId);
  await recordLabActivity({
    staffId,
    action:
      decision === "approved"
        ? LAB_ACTIVITY_ACTIONS.RESULT_APPROVED
        : LAB_ACTIVITY_ACTIONS.RESULT_REJECTED,
    description:
      decision === "approved"
        ? "Approved a laboratory result."
        : "Rejected a laboratory result and returned it for correction.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_RESULT,
    referenceId: updated._id,
  });
  await notifyUsers({
    recipientIds: [result.enteredBy],
    type:
      decision === "approved"
        ? NOTIFICATION_TYPES.LAB_RESULT_VERIFIED
        : NOTIFICATION_TYPES.LAB_RESULT_REJECTED,
    title:
      decision === "approved"
        ? "Laboratory result approved"
        : "Laboratory result returned for correction",
    message:
      decision === "approved"
        ? "Your submitted laboratory result has been approved."
        : `Your submitted laboratory result was rejected. Reason: ${reason.trim()}`,
    dedupeKey: `lab-result-verified:${updated._id}:${decision}`,
  });

  return {
    result: serializeLabResult(updated),
    reportCount,
  };
};

export const listLabResults = async ({
  status = "current",
  q = "",
  page = 1,
  limit = LAB_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  const filter = {};
  if (status === "current") {
    filter.isCurrent = true;
  } else {
    filter.status = status;
  }

  if (q) {
    const orderIds = await LabOrder.find({
      orderNumber: new RegExp(escapeRegex(q.trim()), "i"),
    })
      .select("_id")
      .lean();
    const patientIds = await findPatientIdsBySearch(q);
    filter.$or = [
      { orderId: { $in: orderIds.map((order) => order._id) } },
      { patientId: { $in: patientIds } },
    ];
  }

  const skip = (page - 1) * limit;
  const [results, total] = await Promise.all([
    LabResult.find(filter)
      .select(
        "_id orderId sampleId testId patientId doctorId version isCurrent amendsResultId resultType value numericValue unit referenceRange observations status enteredBy submittedAt submittedBy verifiedAt verifiedBy rejectionReason verificationHistory supersededAt supersededBy releasedAt releasedBy createdAt updatedAt",
      )
      .populate([
        { path: "enteredBy", select: "fullName" },
        { path: "submittedBy", select: "fullName" },
        { path: "verifiedBy", select: "fullName" },
        { path: "verificationHistory.verifiedBy", select: "fullName" },
      ])
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabResult.countDocuments(filter),
  ]);

  const orderMap = await buildOrderMetaMap(results.map((result) => result.orderId));

  return {
    results: results.map((result) => ({
      ...serializeLabResult(result),
      ...withTestMeta(result, orderMap),
    })),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const getLaboratoryVerificationQueue = async ({
  page = 1,
  limit = LAB_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  const skip = (page - 1) * limit;
  const [results, resultTotal, reports, reportTotal] = await Promise.all([
    LabResult.find({
      status: LAB_RESULT_STATUS.SUBMITTED,
      isCurrent: true,
    })
      .select(
        "_id orderId sampleId testId patientId doctorId version isCurrent amendsResultId resultType value numericValue unit referenceRange observations status enteredBy submittedAt submittedBy verifiedAt verifiedBy rejectionReason verificationHistory createdAt updatedAt",
      )
      .populate([
        { path: "enteredBy", select: "fullName" },
        { path: "submittedBy", select: "fullName" },
        { path: "verifiedBy", select: "fullName" },
        { path: "verificationHistory.verifiedBy", select: "fullName" },
      ])
      .sort({ submittedAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabResult.countDocuments({
      status: LAB_RESULT_STATUS.SUBMITTED,
      isCurrent: true,
    }),
    LabReport.find({
      verificationStatus: LAB_REPORT_VERIFICATION_STATUS.PENDING,
      orderId: { $ne: null },
    })
      .select(
        "_id orderId sampleId testId resultId patientId reportTitle testName reportDate status verificationStatus uploadedAt uploadedBy recordedBy document createdAt",
      )
      .populate([
        { path: "uploadedBy", select: "fullName" },
        { path: "recordedBy", select: "fullName" },
      ])
      .sort({ createdAt: 1, _id: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabReport.countDocuments({
      verificationStatus: LAB_REPORT_VERIFICATION_STATUS.PENDING,
      orderId: { $ne: null },
    }),
  ]);

  const orderMap = await buildOrderMetaMap(
    [...results, ...reports].map((record) => record.orderId),
  );

  return {
    results: results.map((result) => ({
      ...serializeLabResult(result),
      ...withTestMeta(result, orderMap),
    })),
    reports: reports.map((report) => ({
      ...serializeLabReport(report),
      ...withTestMeta(report, orderMap),
    })),
    pagination: {
      page,
      limit,
      resultsTotal: resultTotal,
      reportsTotal: reportTotal,
      resultsPages: Math.ceil(resultTotal / limit),
      reportsPages: Math.ceil(reportTotal / limit),
    },
  };
};

export const uploadLabReport = async ({
  staffId,
  orderId,
  file,
  data,
  storage = { uploadLabReportDocument },
  now = new Date(),
}) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  if (!file || !file.buffer) {
    throw createServiceError("Choose a laboratory report file to upload.", 400);
  }

  const order = await requireOrder(orderId);
  if (order.status === LAB_ORDER_STATUS.CANCELLED) {
    throw createServiceError("A cancelled order cannot receive reports.", 409);
  }
  const test = validOrderTest(order, data.testId);

  let sample = null;
  if (data.sampleId) {
    sample = await LabSample.findOne({
      _id: data.sampleId,
      orderId: order._id,
      testId: test._id,
    }).lean();
    if (!sample) {
      throw createServiceError(
        "The selected sample does not belong to this order and test.",
        400,
      );
    }
  } else {
    sample = await LabSample.findOne({
      orderId: order._id,
      testId: test._id,
      isCurrent: true,
    }).lean();
  }

  let result = null;
  if (data.resultId) {
    result = await LabResult.findOne({
      _id: data.resultId,
      orderId: order._id,
      testId: test._id,
    }).lean();
    if (!result) {
      throw createServiceError(
        "The selected result does not belong to this order and test.",
        400,
      );
    }
    if (result.status === LAB_RESULT_STATUS.APPROVED) {
      throw createServiceError(
        "Approved results cannot receive new reports. Use an amendment workflow.",
        409,
      );
    }
  }

  const uploaded = await storage.uploadLabReportDocument({
    buffer: file.buffer,
    mimeType: file.mimetype,
    originalFilename: file.originalname,
    orderId: String(order._id),
    patientId: String(order.patientId?._id || order.patientId),
    testId: String(test._id),
  });

  const reportDate = data.reportDate ? new Date(data.reportDate) : now;
  const report = await LabReport.create({
    patientId: order.patientId?._id || order.patientId,
    appointmentId: order.appointmentId?._id || order.appointmentId || null,
    reportTitle: data.reportTitle,
    testName: test.testName,
    testCategory: test.testCode || "",
    labName: data.labName || "ClinicFlow Laboratory",
    reportDate,
    status: "pending",
    uploadedAt: now,
    recordedBy: staffId,
    uploadedBy: staffId,
    orderId: order._id,
    sampleId: sample?._id || null,
    testId: test._id,
    resultId: result?._id || null,
    verificationStatus: LAB_REPORT_VERIFICATION_STATUS.PENDING,
    document: uploaded,
  });

  await recordLabActivity({
    staffId,
    action: LAB_ACTIVITY_ACTIONS.REPORT_UPLOADED,
    description: `Uploaded a laboratory report for ${test.testName}.`,
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_REPORT,
    referenceId: report._id,
  });
  await notifyLaboratoryStaff({
    type: NOTIFICATION_TYPES.LAB_REPORT_UPLOADED,
    title: "Laboratory report awaiting verification",
    message: "A laboratory report was uploaded and is ready for review.",
    dedupeKey: `lab-report-uploaded:${report._id}`,
    includeSupervisors: true,
  });

  const populated = await LabReport.findById(report._id)
    .select(
      "_id orderId sampleId testId resultId patientId reportTitle testName testCategory labName reportDate status verificationStatus uploadedAt uploadedBy recordedBy verifiedAt verifiedBy rejectionReason verificationHistory releasedAt releasedBy document createdAt",
    )
    .populate([
      { path: "uploadedBy", select: "fullName" },
      { path: "recordedBy", select: "fullName" },
    ])
    .lean();

  return { report: serializeLabReport(populated || report) };
};

export const verifyLabReport = async ({
  staffId,
  reportId,
  decision,
  reason = "",
}) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated staff identity is invalid.", 401);
  }
  if (!isValidId(reportId)) {
    throw createServiceError("Invalid report ID.", 400);
  }
  if (decision === "rejected" && (!reason || !reason.trim())) {
    throw createServiceError("A rejection reason is required.", 400);
  }

  const report = await LabReport.findOne({
    _id: reportId,
    verificationStatus: LAB_REPORT_VERIFICATION_STATUS.PENDING,
    orderId: { $ne: null },
  }).lean();

  if (!report) {
    throw createServiceError(
      "Only a pending laboratory report can be verified.",
      409,
    );
  }

  if (String(report.uploadedBy || report.recordedBy) === String(staffId)) {
    throw createServiceError(
      "You cannot verify a report that you uploaded.",
      403,
    );
  }

  const verifiedAt = new Date();
  const updated = await LabReport.findOneAndUpdate(
    {
      _id: report._id,
      verificationStatus: LAB_REPORT_VERIFICATION_STATUS.PENDING,
    },
    {
      $set: {
        verificationStatus: decision,
        verifiedAt,
        verifiedBy: staffId,
        rejectionReason: decision === "rejected" ? reason.trim() : "",
      },
      $push: {
        verificationHistory: {
          decision,
          reason: reason.trim(),
          verifiedBy: staffId,
          verifiedAt,
        },
      },
    },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    throw createServiceError(
      "This report was already verified by another request.",
      409,
    );
  }

  await recordLabActivity({
    staffId,
    action:
      decision === "approved"
        ? LAB_ACTIVITY_ACTIONS.REPORT_APPROVED
        : LAB_ACTIVITY_ACTIONS.REPORT_REJECTED,
    description:
      decision === "approved"
        ? "Approved a laboratory report."
        : "Rejected a laboratory report.",
    referenceType: STAFF_TASK_REFERENCE_TYPE.LAB_REPORT,
    referenceId: updated._id,
  });
  await notifyUsers({
    recipientIds: [report.uploadedBy || report.recordedBy],
    type: NOTIFICATION_TYPES.LAB_REPORT_VERIFIED,
    title:
      decision === "approved"
        ? "Laboratory report approved"
        : "Laboratory report returned",
    message:
      decision === "approved"
        ? "Your uploaded laboratory report has been approved."
        : `Your uploaded laboratory report was rejected. Reason: ${reason.trim()}`,
    dedupeKey: `lab-report-verified:${updated._id}:${decision}`,
  });

  return { report: serializeLabReport(updated) };
};

export const listLabReportsForOrder = async ({ orderId }) => {
  const order = await requireOrder(orderId);
  const reports = await LabReport.find({ orderId: order._id })
    .select(
      "_id orderId sampleId testId resultId patientId reportTitle testName testCategory labName reportDate status verificationStatus uploadedAt uploadedBy recordedBy verifiedAt verifiedBy rejectionReason verificationHistory releasedAt releasedBy document createdAt",
    )
    .populate([
      { path: "uploadedBy", select: "fullName" },
      { path: "recordedBy", select: "fullName" },
      { path: "verifiedBy", select: "fullName" },
      { path: "verificationHistory.verifiedBy", select: "fullName" },
    ])
    .sort({ createdAt: -1 })
    .lean();

  return { reports: reports.map(serializeLabReport) };
};

export const getLabReportDocumentContent = async ({
  reportId,
  download = false,
  ...options
}) => {
  if (!isValidId(reportId)) {
    throw createServiceError("Invalid report identifier.", 400);
  }

  const report = await LabReport.findOne({
    _id: reportId,
    orderId: { $ne: null },
  })
    .select("_id reportTitle document orderId")
    .lean();

  if (!report) {
    throw createServiceError("Laboratory report not found.", 404);
  }

  const order = await LabOrder.findById(report.orderId)
    .select("_id orderNumber")
    .lean();
  if (!order) {
    throw createServiceError("Laboratory report not found.", 404);
  }

  const document = report.document || {};
  if (
    !document.publicId ||
    !Number.isInteger(Number(document.version)) ||
    !document.format
  ) {
    throw createServiceError("No document is available for this report.", 404);
  }

  const metadata = serializeDocumentMetadata({
    sourceType: "lab-report",
    record: report,
    document,
  });
  return streamDocumentContent({ download, metadata, ...options });
};

export const createDoctorLabOrder = async ({
  doctorId,
  data,
  now = new Date(),
}) => {
  if (!isValidId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }

  const appointment = await Appointment.findOne({
    _id: data.appointmentId,
    doctorId,
  })
    .select("_id patientId doctorId scheduledAt")
    .lean();

  if (!appointment) {
    throw createServiceError(
      "Appointment not found for the authenticated doctor.",
      404,
    );
  }

  const consultation = await Consultation.findOne({
    appointmentId: appointment._id,
  })
    .select("_id")
    .lean();

  let order;
  let attempts = 0;
  do {
    attempts += 1;
    try {
      order = await LabOrder.create({
        orderNumber: generateIdentifier("LAB"),
        patientId: appointment.patientId,
        doctorId,
        appointmentId: appointment._id,
        consultationId: consultation?._id || null,
        tests: data.tests.map((test) => ({
          testName: test.testName,
          testCode: test.testCode || "",
          sampleType: test.sampleType || null,
          instructions: test.instructions || "",
        })),
        priority: data.priority || LAB_ORDER_PRIORITY.ROUTINE,
        clinicalInstructions: data.clinicalInstructions || "",
        status: LAB_ORDER_STATUS.PENDING,
        createdBy: doctorId,
      });
    } catch (error) {
      if (error.code === 11000 && attempts < 3) {
        order = null;
        continue;
      }
      throw error;
    }
  } while (!order);

  await notifyLaboratoryStaff({
    type: NOTIFICATION_TYPES.LAB_ORDER_CREATED,
    title: "New laboratory order",
    message: "A doctor has created a new laboratory order that requires processing.",
    dedupeKey: `lab-order-created:${order._id}`,
    includeSupervisors: false,
  });

  const details = await getLabOrderDetails({ orderId: String(order._id) });
  return { order: details };
};

export const listDoctorLabOrders = async ({
  doctorId,
  status = "all",
  page = 1,
  limit = LAB_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  if (!isValidId(doctorId)) {
    throw createServiceError("Authenticated doctor identity is invalid.", 401);
  }

  const filter = { doctorId };
  if (status === "released") {
    const orderIds = await LabResult.distinct("orderId", {
      doctorId,
      releasedAt: { $ne: null },
    });
    if (orderIds.length === 0) {
      return {
        orders: [],
        pagination: { page, limit, total: 0, pages: 0 },
      };
    }
    filter._id = { $in: orderIds };
  } else if (status && status !== "all") {
    filter.status = status;
  }

  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    LabOrder.find(filter)
      .select(
        "_id orderNumber patientId doctorId appointmentId tests priority clinicalInstructions status createdBy createdAt updatedAt",
      )
      .populate([
        { path: "patientId", select: "fullName phone dateOfBirth bloodGroup role" },
        { path: "doctorId", select: "fullName designation" },
        { path: "appointmentId", select: "scheduledAt type status reason" },
      ])
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    LabOrder.countDocuments(filter),
  ]);

  return {
    orders: await buildOrderDtos(orders),
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
};

export const releaseLabOrderToPatient = async ({
  doctorId,
  orderId,
  now = new Date(),
}) => {
  const order = await requireOrderForDoctor({ orderId, doctorId });

  const approvedResults = await LabResult.find({
    orderId: order._id,
    status: LAB_RESULT_STATUS.APPROVED,
    releasedAt: null,
  })
    .select("_id")
    .lean();

  const approvedReports = await LabReport.find({
    orderId: order._id,
    verificationStatus: LAB_REPORT_VERIFICATION_STATUS.APPROVED,
    status: { $ne: "available" },
  })
    .select("_id")
    .lean();

  if (approvedResults.length === 0 && approvedReports.length === 0) {
    throw createServiceError(
      "No verified laboratory results or reports are eligible for release.",
      409,
    );
  }

  if (approvedResults.length > 0) {
    await LabResult.updateMany(
      {
        _id: { $in: approvedResults.map((result) => result._id) },
        status: LAB_RESULT_STATUS.APPROVED,
        releasedAt: null,
      },
      { $set: { releasedAt: now, releasedBy: doctorId } },
    );
  }

  if (approvedReports.length > 0) {
    await LabReport.updateMany(
      {
        _id: { $in: approvedReports.map((report) => report._id) },
        verificationStatus: LAB_REPORT_VERIFICATION_STATUS.APPROVED,
        status: { $ne: "available" },
      },
      {
        $set: {
          status: "available",
          releasedAt: now,
          releasedBy: doctorId,
        },
      },
    );
  }

  const patientId = order.patientId?._id || order.patientId;
  await createAdministrativeMessageNotification({
    patientId,
    title: "Laboratory results released",
    message:
      "Verified laboratory results have been released to your patient portal.",
    dedupeKey: `lab-order-released:${order._id}:${now.toISOString()}`,
  });

  return {
    releasedResults: approvedResults.length,
    releasedReports: approvedReports.length,
    releasedAt: now,
  };
};

export const labServiceInternal = {
  buildOrderDto,
  buildOrderDtos,
  generateIdentifier,
  refreshOrderStatus,
  serializeLabPatient,
  serializeLabProcessing,
  serializeLabReport,
  serializeLabResult,
  serializeLabSample,
  workflowStatusFor,
};
