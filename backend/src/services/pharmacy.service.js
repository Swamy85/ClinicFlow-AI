import { randomBytes } from "node:crypto";

import mongoose from "mongoose";

import DispensingRecord from "../models/DispensingRecord.js";
import InventoryAlert from "../models/InventoryAlert.js";
import Medicine from "../models/Medicine.js";
import MedicineBatch from "../models/MedicineBatch.js";
import Notification from "../models/Notification.js";
import Prescription from "../models/Prescription.js";
import StockTransaction from "../models/StockTransaction.js";
import User from "../models/User.js";
import logger from "../config/logger.js";

import {
  BATCH_STATUS,
  DISPENSING_STATUS,
  INVENTORY_ALERT_STATUS,
  INVENTORY_ALERT_TYPE,
  MEDICINE_STATUS,
  PHARMACY_ACTIVITY_ACTIONS,
  PHARMACY_EXPIRY_WARNING_DAYS,
  PHARMACY_LIMITS,
  STOCK_DECREASE_TYPES,
  STOCK_TRANSACTION_TYPE,
} from "../constants/pharmacy.js";
import { NOTIFICATION_TYPES } from "../constants/notification.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../constants/roles.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_REFERENCE_TYPE,
} from "../constants/staff.js";
import {
  batchStatusFor,
  medicineMatchesPrescription,
  normalizeBatchNumber,
  normalizePharmacyText,
  parsePrescribedQuantity,
} from "../utils/pharmacy.js";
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

const truncateText = (value, maxlength) =>
  String(value || "").replace(/\s+/g, " ").trim().slice(0, maxlength);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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

const requireStaff = (staffId) => {
  if (!isValidId(staffId)) {
    throw createServiceError("Authenticated pharmacist identity is invalid.", 401);
  }
};

const recordPharmacyActivity = (
  actorId,
  action,
  description,
  referenceType,
  referenceId,
) => {
  if (!actorId) return Promise.resolve();
  return recordStaffActivity({
    actorId,
    category: STAFF_ACTIVITY_CATEGORY.PHARMACY,
    action,
    description: truncateText(description, 300),
    referenceType,
    referenceId,
  });
};

const notifyRecipients = async ({
  recipientIds,
  type,
  title,
  message,
  dedupeKey,
}) => {
  if (!Array.isArray(recipientIds)) return;
  const validRecipientIds = recipientIds.filter(Boolean);
  if (validRecipientIds.length === 0) return;
  if (!(await isNotificationTypeEnabled(type))) return;
  await Promise.allSettled(
    validRecipientIds.map((recipientId) =>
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
            "Could not create pharmacy notification",
          );
        }
      }),
    ),
  );
};

const findPharmacistIds = async () => {
  const users = await User.find({
    role: USER_ROLES.STAFF,
    designation: "pharmacist",
    status: ACCOUNT_STATUS.ACTIVE,
  })
    .select("_id")
    .lean();
  return users.map((user) => user._id);
};

const notifyPharmacists = async ({ type, title, message, dedupeKey }) => {
  const recipientIds = await findPharmacistIds();
  await notifyRecipients({ recipientIds, type, title, message, dedupeKey });
};

// Called from doctor prescription finalization. Best-effort only; a pharmacy
// notification must never roll back a finalized clinical prescription.
export const notifyPrescriptionFinalized = async ({
  prescriptionId,
  prescriptionNumber,
  patientId,
  doctorId,
}) => {
  try {
    const recipientIds = await findPharmacistIds();
    await notifyRecipients({
      recipientIds,
      type: NOTIFICATION_TYPES.PRESCRIPTION_READY_FOR_DISPENSING,
      title: "Prescription ready for dispensing",
      message: `Prescription ${prescriptionNumber} is finalized and ready for pharmacy review.`,
      dedupeKey: `prescription-ready:${prescriptionId}:${patientId}:${doctorId}`,
    });
  } catch (error) {
    logger.warn(
      { errorName: error.name, prescriptionId: String(prescriptionId || "") },
      "Could not notify pharmacists about a finalized prescription",
    );
  }
};

const isPopulated = (value, field) =>
  Boolean(
    value &&
      typeof value === "object" &&
      !(value instanceof mongoose.Types.ObjectId) &&
      value[field] !== undefined,
  );

const serializeStaffRef = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "fullName")) return { id, name: null };
  return { id, name: value.fullName || null };
};

const serializePatient = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "fullName")) {
    return {
      id,
      name: null,
      phone: null,
      dateOfBirth: null,
    };
  }
  return {
    id,
    name: value.fullName || null,
    phone: value.phone || null,
    dateOfBirth: serializeDateOnly(value.dateOfBirth),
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

const serializeMedicineRef = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "name")) return { id, name: null };
  return {
    id,
    name: value.name || null,
    strength: value.strength || null,
    unit: value.unit || null,
  };
};

const serializeBatchRef = (value) => {
  if (!value) return null;
  const id = normalizeId(value);
  if (!isPopulated(value, "batchNumber")) {
    return { id, batchNumber: null, expiryDate: null };
  }
  return {
    id,
    batchNumber: value.batchNumber || null,
    expiryDate: serializeDateOnly(value.expiryDate),
  };
};

const serializeMedicine = (medicine, stock = {}) => ({
  id: String(medicine._id),
  name: medicine.name,
  genericName: medicine.genericName || null,
  brandName: medicine.brandName || null,
  sku: medicine.sku || null,
  category: medicine.category || null,
  dosageForm: medicine.dosageForm || null,
  strength: medicine.strength || null,
  unit: medicine.unit || null,
  manufacturer: medicine.manufacturer || null,
  reorderLevel: Number.isFinite(Number(medicine.reorderLevel))
    ? Number(medicine.reorderLevel)
    : 0,
  status: medicine.status || MEDICINE_STATUS.ACTIVE,
  availableStock: Number.isFinite(Number(stock.availableStock))
    ? Number(stock.availableStock)
    : undefined,
  expiredStock: Number.isFinite(Number(stock.expiredStock))
    ? Number(stock.expiredStock)
    : undefined,
  batchCount: Number.isFinite(Number(stock.batchCount))
    ? Number(stock.batchCount)
    : undefined,
  isLowStock:
    typeof stock.availableStock === "number"
      ? stock.availableStock <= Number(medicine.reorderLevel || 0)
      : undefined,
  createdAt: serializeDate(medicine.createdAt),
  updatedAt: serializeDate(medicine.updatedAt),
});

const serializeBatch = (batch, { now = new Date() } = {}) => ({
  id: String(batch._id),
  medicine: serializeMedicineRef(batch.medicineId),
  batchNumber: batch.batchNumber,
  receivedQuantity: Number(batch.receivedQuantity) || 0,
  remainingQuantity: Number(batch.remainingQuantity) || 0,
  manufacturingDate: serializeDateOnly(batch.manufacturingDate),
  expiryDate: serializeDateOnly(batch.expiryDate),
  receivedAt: serializeDate(batch.receivedAt),
  receivedBy: serializeStaffRef(batch.receivedBy),
  supplierReference: batch.supplierReference || null,
  notes: batch.notes || null,
  status: batchStatusFor(batch, { now }),
  daysToExpiry: batch.expiryDate
    ? Math.ceil(
        (new Date(batch.expiryDate).getTime() - now.getTime()) /
          (24 * 60 * 60 * 1_000),
      )
    : null,
  createdAt: serializeDate(batch.createdAt),
});

const serializeStockTransaction = (transaction) => ({
  id: String(transaction._id),
  medicine: serializeMedicineRef(transaction.medicineId),
  batch: serializeBatchRef(transaction.batchId),
  type: transaction.type,
  quantity: Number(transaction.quantity) || 0,
  direction: STOCK_DECREASE_TYPES.includes(transaction.type) ? "out" : "in",
  reason: transaction.reason,
  actor: serializeStaffRef(transaction.actorId),
  referenceType: transaction.referenceType || null,
  referenceId: transaction.referenceId
    ? String(transaction.referenceId)
    : null,
  batchBalanceAfter: Number(transaction.batchBalanceAfter) || 0,
  createdAt: serializeDate(transaction.createdAt),
});

const serializeDispensingItem = (item) => ({
  medicationIndex: item.medicationIndex,
  medicationName: item.medicationName,
  medicine: serializeMedicineRef(item.medicineId),
  prescribedQuantity: Number(item.prescribedQuantity) || 0,
  quantity: Number(item.quantity) || 0,
  batchAllocations: (item.batchAllocations || []).map((allocation) => ({
    batchId: String(allocation.batchId),
    batchNumber: allocation.batchNumber,
    quantity: Number(allocation.quantity) || 0,
    expiryDate: serializeDateOnly(allocation.expiryDate),
  })),
});

const serializeDispensingRecord = (record) => {
  const items = record.items || [];
  return {
    id: String(record._id),
    dispensingNumber: record.dispensingNumber,
    prescription: record.prescriptionId
      ? {
          id: normalizeId(record.prescriptionId),
          prescriptionNumber: isPopulated(
            record.prescriptionId,
            "prescriptionNumber",
          )
            ? record.prescriptionId.prescriptionNumber
            : null,
          status: isPopulated(record.prescriptionId, "status")
            ? record.prescriptionId.status
            : null,
          doctor: isPopulated(record.prescriptionId, "doctorId")
            ? serializeDoctor(record.prescriptionId.doctorId)
            : null,
        }
      : null,
    patient: serializePatient(record.patientId),
    pharmacist: serializeStaffRef(record.pharmacistId),
    items: items.map(serializeDispensingItem),
    itemCount: items.length,
    totalQuantity: items.reduce(
      (sum, item) => sum + (Number(item.quantity) || 0),
      0,
    ),
    dispensedAt: serializeDate(record.dispensedAt),
    notes: record.notes || null,
    createdAt: serializeDate(record.createdAt),
  };
};

const serializeAlert = (alert) => ({
  id: String(alert._id),
  type: alert.type,
  status: alert.status,
  medicine: serializeMedicineRef(alert.medicineId),
  batch: serializeBatchRef(alert.batchId),
  threshold: Number.isFinite(Number(alert.threshold))
    ? Number(alert.threshold)
    : null,
  availableQuantity: Number.isFinite(Number(alert.availableQuantity))
    ? Number(alert.availableQuantity)
    : null,
  message: alert.message,
  openedAt: serializeDate(alert.openedAt),
  resolvedAt: serializeDate(alert.resolvedAt),
  resolutionReason: alert.resolutionReason || null,
});

const paginationFor = (page, limit, total) => ({
  page,
  limit,
  total,
  pages: Math.ceil(total / limit),
});

// patientId and doctorId must stay in the projection so Mongoose can populate
// them; the serializers then expose only the pharmacy-safe subset.
const PRESCRIPTION_LIST_SELECT = [
  "prescriptionNumber",
  "issueDate",
  "validUntil",
  "status",
  "medications",
  "finalizedAt",
  "releasedAt",
  "supersededBy",
  "patientId",
  "doctorId",
  "appointmentId",
  "createdAt",
].join(" ");

const DISPENSING_STATUS_FILTER_MAP = Object.freeze({
  pending_dispensing: DISPENSING_STATUS.PENDING,
  partially_dispensed: DISPENSING_STATUS.PARTIALLY_DISPENSED,
  fully_dispensed: DISPENSING_STATUS.FULLY_DISPENSED,
  cancelled: DISPENSING_STATUS.CANCELLED,
  expired: DISPENSING_STATUS.EXPIRED,
});

const prescriptionEligibility = (prescription, now) => {
  if (!prescription.finalizedAt) {
    return {
      status: DISPENSING_STATUS.INELIGIBLE,
      reason: "Prescription is not finalized and cannot be dispensed.",
    };
  }
  if (prescription.supersededBy) {
    return {
      status: DISPENSING_STATUS.INELIGIBLE,
      reason: "This prescription has been superseded by an amendment.",
    };
  }
  if (prescription.status === "cancelled") {
    return {
      status: DISPENSING_STATUS.CANCELLED,
      reason: "This prescription has been cancelled.",
    };
  }
  if (prescription.status === "expired") {
    return {
      status: DISPENSING_STATUS.EXPIRED,
      reason: "This prescription has expired.",
    };
  }
  if (prescription.status === "withheld") {
    return {
      status: DISPENSING_STATUS.INELIGIBLE,
      reason: "This prescription is withheld from dispensing.",
    };
  }
  if (!["active", "completed"].includes(prescription.status)) {
    return {
      status: DISPENSING_STATUS.INELIGIBLE,
      reason: "This prescription is not in a dispensable state.",
    };
  }
  if (
    prescription.validUntil &&
    new Date(prescription.validUntil).getTime() <= now.getTime()
  ) {
    return {
      status: DISPENSING_STATUS.EXPIRED,
      reason: "This prescription is past its valid-until date.",
    };
  }
  return { status: null, reason: null };
};

const dispensedTotalsFor = async (prescriptionIds) => {
  if (prescriptionIds.length === 0) return new Map();
  const rows = await DispensingRecord.aggregate([
    { $match: { prescriptionId: { $in: prescriptionIds } } },
    { $unwind: "$items" },
    {
      $group: {
        _id: {
          prescriptionId: "$prescriptionId",
          medicationIndex: "$items.medicationIndex",
        },
        quantity: { $sum: "$items.quantity" },
      },
    },
  ]).exec();
  const totals = new Map();
  rows.forEach((row) => {
    const key = `${String(row._id.prescriptionId)}:${row._id.medicationIndex}`;
    totals.set(key, (totals.get(key) || 0) + (Number(row.quantity) || 0));
  });
  return totals;
};

const medicationDispensingState = (prescription, dispensedTotals) => {
  const medications = Array.isArray(prescription.medications)
    ? prescription.medications
    : [];
  let anyDispensed = false;
  let allComplete = medications.length > 0;

  const items = medications.map((medication, index) => {
    const prescribedQuantity = parsePrescribedQuantity(medication.quantity);
    const dispensedQuantity =
      dispensedTotals.get(`${String(prescription._id)}:${index}`) || 0;
    const remainingQuantity =
      prescribedQuantity === null
        ? null
        : Math.max(prescribedQuantity - dispensedQuantity, 0);
    if (dispensedQuantity > 0) anyDispensed = true;
    if (prescribedQuantity === null || remainingQuantity > 0) {
      allComplete = false;
    }
    return {
      index,
      medicationName: medication.medicationName,
      prescribedQuantity,
      dispensedQuantity,
      remainingQuantity,
    };
  });

  return { items, anyDispensed, allComplete };
};

const dispensingStatusFor = (prescription, totals, now) => {
  const eligibility = prescriptionEligibility(prescription, now);
  const state = medicationDispensingState(prescription, totals);
  if (eligibility.status && eligibility.status !== DISPENSING_STATUS.PENDING) {
    return {
      status: eligibility.status,
      reason: eligibility.reason,
      state,
    };
  }
  if (state.allComplete) {
    return {
      status: DISPENSING_STATUS.FULLY_DISPENSED,
      reason: null,
      state,
    };
  }
  if (state.anyDispensed) {
    return {
      status: DISPENSING_STATUS.PARTIALLY_DISPENSED,
      reason: null,
      state,
    };
  }
  return { status: DISPENSING_STATUS.PENDING, reason: null, state };
};

const serializePrescriptionSummary = (prescription, totals, now) => {
  const dispensing = dispensingStatusFor(prescription, totals, now);
  return {
    id: String(prescription._id),
    prescriptionNumber: prescription.prescriptionNumber,
    issueDate: serializeDate(prescription.issueDate),
    validUntil: serializeDate(prescription.validUntil),
    status: prescription.status,
    finalizedAt: serializeDate(prescription.finalizedAt),
    releasedAt: serializeDate(prescription.releasedAt),
    patient: serializePatient(prescription.patientId),
    doctor: serializeDoctor(prescription.doctorId),
    medicationCount: Array.isArray(prescription.medications)
      ? prescription.medications.length
      : 0,
    dispensedMedicationCount: dispensing.state.items.filter(
      (item) => item.dispensedQuantity > 0,
    ).length,
    dispensingStatus: dispensing.status,
    dispensingStatusReason: dispensing.reason,
  };
};

const findMatchingMedicine = (medicines, medication) =>
  medicines
    .filter((medicine) => medicineMatchesPrescription(medicine, medication))
    .sort((left, right) => {
      const prescribedName = normalizePharmacyText(medication.medicationName);
      const leftExact =
        left.normalizedName === prescribedName ||
        left.normalizedGenericName === prescribedName ||
        left.normalizedBrandName === prescribedName;
      const rightExact =
        right.normalizedName === prescribedName ||
        right.normalizedGenericName === prescribedName ||
        right.normalizedBrandName === prescribedName;
      if (leftExact === rightExact) return String(left._id).localeCompare(String(right._id));
      return leftExact ? -1 : 1;
    })[0] || null;

const stockForMedicines = async (medicineIds, now) => {
  if (medicineIds.length === 0) return { batches: [], byMedicine: new Map() };
  const batches = await MedicineBatch.find({
    medicineId: { $in: medicineIds },
  })
    .populate({ path: "receivedBy", select: "fullName" })
    .sort({ expiryDate: 1, _id: 1 })
    .lean();
  const byMedicine = new Map();
  batches.forEach((batch) => {
    const key = String(batch.medicineId?._id || batch.medicineId);
    if (!byMedicine.has(key)) byMedicine.set(key, []);
    byMedicine.get(key).push(batch);
  });
  return { batches, byMedicine };
};

const itemStockState = (medication, medicine, batches, dispensed, now) => {
  const prescribedQuantity = parsePrescribedQuantity(medication.quantity);
  const remainingQuantity =
    prescribedQuantity === null
      ? null
      : Math.max(prescribedQuantity - dispensed, 0);
  const eligibleBatches = batches.filter(
    (batch) =>
      Number(batch.remainingQuantity) > 0 &&
      new Date(batch.expiryDate).getTime() > now.getTime(),
  );
  const availableQuantity = eligibleBatches.reduce(
    (sum, batch) => sum + Number(batch.remainingQuantity || 0),
    0,
  );
  const expiredQuantity = batches
    .filter(
      (batch) =>
        Number(batch.remainingQuantity) > 0 &&
        new Date(batch.expiryDate).getTime() <= now.getTime(),
    )
    .reduce((sum, batch) => sum + Number(batch.remainingQuantity || 0), 0);

  let stockStatus = "available";
  if (prescribedQuantity === null) stockStatus = "quantity_not_specified";
  else if (remainingQuantity <= 0) stockStatus = "dispensed";
  else if (!medicine) stockStatus = "medicine_not_in_inventory";
  else if (availableQuantity <= 0) stockStatus = "out_of_stock";
  else if (availableQuantity < remainingQuantity) stockStatus = "insufficient_stock";

  return {
    prescribedQuantity,
    dispensedQuantity: dispensed,
    remainingQuantity,
    availableQuantity,
    expiredQuantity,
    stockStatus,
    eligibleBatches: eligibleBatches.map((batch) => ({
      id: String(batch._id),
      batchNumber: batch.batchNumber,
      remainingQuantity: Number(batch.remainingQuantity) || 0,
      expiryDate: serializeDateOnly(batch.expiryDate),
      status: batchStatusFor(batch, { now }),
    })),
  };
};

const serializePrescriptionDetail = async ({
  prescription,
  totals,
  now,
}) => {
  const activeMedicines = await Medicine.find({ status: MEDICINE_STATUS.ACTIVE })
    .select(
      "name normalizedName genericName normalizedGenericName brandName normalizedBrandName strength normalizedStrength unit",
    )
    .limit(2_000)
    .lean();
  const medications = Array.isArray(prescription.medications)
    ? prescription.medications
    : [];
  const matches = medications.map((medication) =>
    findMatchingMedicine(activeMedicines, medication),
  );
  const medicineIds = [
    ...new Set(matches.filter(Boolean).map((medicine) => String(medicine._id))),
  ].map(toObjectId);
  const { byMedicine } = await stockForMedicines(medicineIds, now);
  const dispensing = dispensingStatusFor(prescription, totals, now);

  const items = medications.map((medication, index) => {
    const medicine = matches[index];
    const batches = medicine
      ? byMedicine.get(String(medicine._id)) || []
      : [];
    const dispensedQuantity =
      totals.get(`${String(prescription._id)}:${index}`) || 0;
    const stock = itemStockState(
      medication,
      medicine,
      batches,
      dispensedQuantity,
      now,
    );
    const canDispense =
      !dispensing.reason &&
      Boolean(medicine) &&
      stock.remainingQuantity > 0 &&
      stock.availableQuantity > 0;
    return {
      index,
      medicationName: medication.medicationName,
      genericName: medication.genericName || null,
      brandName: medication.brandName || null,
      strength: medication.strength || null,
      dosage: medication.dosage || null,
      dosageUnit: medication.dosageUnit || null,
      route: medication.route || null,
      frequency: medication.frequency || null,
      duration: medication.duration || null,
      quantityText: medication.quantity || null,
      instructions: medication.instructions || null,
      refills: Number.isInteger(medication.refills) ? medication.refills : null,
      medicine: medicine ? serializeMedicine(medicine) : null,
      canDispense,
      ...stock,
    };
  });

  const history = await DispensingRecord.find({
    prescriptionId: prescription._id,
  })
    .populate({ path: "pharmacistId", select: "fullName" })
    .sort({ dispensedAt: -1, _id: -1 })
    .limit(100)
    .lean();

  return {
    ...serializePrescriptionSummary(prescription, totals, now),
    instructions: prescription.instructions || null,
    notes: prescription.notes || null,
    appointment: prescription.appointmentId
      ? {
          id: normalizeId(prescription.appointmentId),
          scheduledAt: isPopulated(prescription.appointmentId, "scheduledAt")
            ? serializeDate(prescription.appointmentId.scheduledAt)
            : null,
          type: isPopulated(prescription.appointmentId, "type")
            ? prescription.appointmentId.type
            : null,
        }
      : null,
    medications: items,
    dispensingHistory: history.map(serializeDispensingRecord),
    canDispense: !dispensing.reason && items.some((item) => item.canDispense),
  };
};

const buildPrescriptionFilter = async ({ q }) => {
  const filter = {
    finalizedAt: { $ne: null },
    supersededBy: null,
    status: { $in: ["active", "completed", "cancelled", "expired", "withheld"] },
  };
  if (!q) return filter;
  const regex = new RegExp(escapeRegex(q), "i");
  const patients = await User.find({
    role: USER_ROLES.PATIENT,
    $or: [{ fullName: regex }, { phone: regex }],
  })
    .select("_id")
    .limit(50)
    .lean();
  const or = [
    { prescriptionNumber: regex },
    { "medications.medicationName": regex },
    { "medications.genericName": regex },
    { "medications.brandName": regex },
  ];
  if (patients.length > 0) {
    or.push({ patientId: { $in: patients.map((patient) => patient._id) } });
  }
  filter.$or = or;
  return filter;
};

export const listPharmacyPrescriptions = async ({
  staffId,
  status = "all",
  q = "",
  page = 1,
  limit = PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
  now = new Date(),
}) => {
  requireStaff(staffId);
  const filter = await buildPrescriptionFilter({ q });
  const prescriptions = await Prescription.find(filter)
    .select(PRESCRIPTION_LIST_SELECT)
    .populate({
      path: "patientId",
      select: "fullName phone dateOfBirth role status",
    })
    .populate({ path: "doctorId", select: "fullName designation" })
    .sort({ issueDate: -1, _id: -1 })
    .limit(PHARMACY_LIMITS.MAX_PRESCRIPTION_SCAN)
    .lean();
  const totals = await dispensedTotalsFor(
    prescriptions.map((prescription) => prescription._id),
  );
  let rows = prescriptions.map((prescription) =>
    serializePrescriptionSummary(prescription, totals, now),
  );
  if (status !== "all") {
    const expected = DISPENSING_STATUS_FILTER_MAP[status];
    rows = rows.filter((row) => row.dispensingStatus === expected);
  }
  const total = rows.length;
  const start = (page - 1) * limit;
  return {
    prescriptions: rows.slice(start, start + limit),
    pagination: paginationFor(page, limit, total),
  };
};

export const getPharmacyPrescription = async ({
  staffId,
  prescriptionId,
  now = new Date(),
}) => {
  requireStaff(staffId);
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }
  const prescription = await Prescription.findById(prescriptionId)
    .populate({
      path: "patientId",
      select: "fullName phone dateOfBirth role status",
    })
    .populate({ path: "doctorId", select: "fullName designation" })
    .populate({ path: "appointmentId", select: "scheduledAt type status" })
    .lean();
  if (!prescription) {
    throw createServiceError("Prescription not found.", 404);
  }
  const totals = await dispensedTotalsFor([prescription._id]);
  return serializePrescriptionDetail({ prescription, totals, now });
};

const rollbackBatchAllocations = async (allocations) => {
  await Promise.allSettled(
    allocations.map((allocation) =>
      MedicineBatch.updateOne(
        { _id: allocation.batchId },
        { $inc: { remainingQuantity: allocation.quantity } },
      ),
    ),
  );
};

const allocateBatches = (batches, needed, reserved) => {
  const allocations = [];
  let remaining = needed;
  for (const batch of batches) {
    if (remaining <= 0) break;
    const configured = Number(batch.remainingQuantity) || 0;
    const alreadyReserved = reserved.get(String(batch._id)) || 0;
    const available = Math.max(configured - alreadyReserved, 0);
    if (available <= 0) continue;
    const take = Math.min(available, remaining);
    allocations.push({ batch, quantity: take });
    reserved.set(String(batch._id), alreadyReserved + take);
    remaining -= take;
  }
  return { allocations, remaining };
};

export const dispensePrescription = async ({
  staffId,
  prescriptionId,
  items,
  notes = "",
  idempotencyKey,
  now = new Date(),
}) => {
  requireStaff(staffId);
  if (!isValidId(prescriptionId)) {
    throw createServiceError("Invalid prescription ID.", 400);
  }
  if (!Array.isArray(items) || items.length === 0) {
    throw createServiceError("Select at least one medicine to dispense.", 400);
  }

  if (idempotencyKey) {
    const existing = await DispensingRecord.findOne({ idempotencyKey })
      .select("_id prescriptionId")
      .lean();
    if (existing) {
      if (String(existing.prescriptionId) !== String(prescriptionId)) {
        throw createServiceError(
          "This dispensing key was already used for another prescription.",
          409,
        );
      }
      return getDispensingRecord({
        staffId,
        dispensingId: String(existing._id),
      });
    }
  }

  const prescription = await Prescription.findById(prescriptionId)
    .populate({
      path: "patientId",
      select: "fullName phone dateOfBirth role status",
    })
    .populate({ path: "doctorId", select: "fullName designation" })
    .lean();
  if (!prescription) {
    throw createServiceError("Prescription not found.", 404);
  }
  const eligibility = prescriptionEligibility(prescription, now);
  if (eligibility.reason) {
    throw createServiceError(eligibility.reason, 409);
  }

  const medications = Array.isArray(prescription.medications)
    ? prescription.medications
    : [];
  const totals = await dispensedTotalsFor([prescription._id]);
  const activeMedicines = await Medicine.find({ status: MEDICINE_STATUS.ACTIVE })
    .select(
      "name normalizedName genericName normalizedGenericName brandName normalizedBrandName strength normalizedStrength unit",
    )
    .limit(2_000)
    .lean();

  const seenIndexes = new Set();
  const resolved = [];
  for (const requestItem of items) {
    const index = Number(requestItem.medicationIndex);
    if (!Number.isInteger(index) || index < 0 || index >= medications.length) {
      throw createServiceError("A selected medicine does not belong to this prescription.", 400);
    }
    if (seenIndexes.has(index)) {
      throw createServiceError("Each prescribed medicine may appear only once.", 400);
    }
    seenIndexes.add(index);

    const medication = medications[index];
    const prescribedQuantity = parsePrescribedQuantity(medication.quantity);
    if (prescribedQuantity === null) {
      throw createServiceError(
        `The prescribed quantity for ${medication.medicationName} is not a dispensable whole number.`,
        409,
      );
    }
    const dispensedQuantity =
      totals.get(`${String(prescription._id)}:${index}`) || 0;
    const remainingQuantity = Math.max(
      prescribedQuantity - dispensedQuantity,
      0,
    );
    const quantity = Number(requestItem.quantity);
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw createServiceError("Dispensing quantities must be whole numbers.", 400);
    }
    if (remainingQuantity <= 0) {
      throw createServiceError(
        `${medication.medicationName} has already been fully dispensed.`,
        409,
      );
    }
    if (quantity > remainingQuantity) {
      throw createServiceError(
        `Cannot dispense ${quantity} of ${medication.medicationName}; only ${remainingQuantity} remain on the prescription.`,
        409,
      );
    }

    let medicine = null;
    if (requestItem.medicineId) {
      if (!isValidId(requestItem.medicineId)) {
        throw createServiceError("Invalid medicine ID.", 400);
      }
      medicine =
        activeMedicines.find(
          (candidate) => String(candidate._id) === String(requestItem.medicineId),
        ) || null;
      if (!medicine || !medicineMatchesPrescription(medicine, medication)) {
        throw createServiceError(
          `The selected medicine does not match the prescribed medicine ${medication.medicationName}. Substitution is not permitted.`,
          409,
        );
      }
    } else {
      medicine = findMatchingMedicine(activeMedicines, medication);
    }
    if (!medicine) {
      throw createServiceError(
        `${medication.medicationName} is not available in the medicine inventory.`,
        409,
      );
    }

    resolved.push({
      index,
      medication,
      prescribedQuantity,
      dispensedQuantity,
      quantity,
      medicine,
    });
  }

  const medicineIds = [
    ...new Set(resolved.map((item) => String(item.medicine._id))),
  ].map(toObjectId);
  const batches = await MedicineBatch.find({
    medicineId: { $in: medicineIds },
    remainingQuantity: { $gt: 0 },
    expiryDate: { $gt: now },
  })
    .sort({ expiryDate: 1, _id: 1 })
    .lean();

  const reserved = new Map();
  const planned = [];
  for (const item of resolved) {
    const candidates = batches
      .filter(
        (batch) =>
          String(batch.medicineId) === String(item.medicine._id) &&
          Number(batch.remainingQuantity) > 0 &&
          new Date(batch.expiryDate).getTime() > now.getTime(),
      )
      .sort(
        (left, right) =>
          new Date(left.expiryDate).getTime() -
            new Date(right.expiryDate).getTime() ||
          String(left._id).localeCompare(String(right._id)),
      );
    const { allocations, remaining } = allocateBatches(
      candidates,
      item.quantity,
      reserved,
    );
    if (remaining > 0) {
      throw createServiceError(
        `Insufficient non-expired stock for ${item.medication.medicationName}.`,
        409,
      );
    }
    planned.push({ ...item, allocations });
  }

  const applied = [];
  let record = null;
  let persisted = false;
  try {
    for (const item of planned) {
      for (const allocation of item.allocations) {
        const updated = await MedicineBatch.findOneAndUpdate(
          {
            _id: allocation.batch._id,
            remainingQuantity: { $gte: allocation.quantity },
            expiryDate: { $gt: now },
          },
          { $inc: { remainingQuantity: -allocation.quantity } },
          { new: true },
        ).lean();
        if (!updated) {
          throw createServiceError(
            `Stock for ${item.medication.medicationName} changed during dispensing. Please review the available batches and try again.`,
            409,
          );
        }
        applied.push({
          batchId: allocation.batch._id,
          quantity: allocation.quantity,
          balanceAfter: Number(updated.remainingQuantity) || 0,
        });
      }
    }

    const payloadItems = planned.map((item) => ({
      medicationIndex: item.index,
      medicationName: item.medication.medicationName,
      medicineId: item.medicine._id,
      prescribedQuantity: item.prescribedQuantity,
      quantity: item.quantity,
      batchAllocations: item.allocations.map((allocation) => ({
        batchId: allocation.batch._id,
        batchNumber: allocation.batch.batchNumber,
        quantity: allocation.quantity,
        expiryDate: allocation.batch.expiryDate,
      })),
    }));

    record = await DispensingRecord.create({
      dispensingNumber: generateIdentifier("DSP"),
      prescriptionId: prescription._id,
      patientId: prescription.patientId?._id || prescription.patientId,
      pharmacistId: toObjectId(staffId),
      items: payloadItems,
      dispensedAt: now,
      notes: truncateText(notes, PHARMACY_LIMITS.MAX_NOTES_LENGTH),
      idempotencyKey: idempotencyKey || null,
    });

    const transactionRows = [];
    planned.forEach((item) => {
      item.allocations.forEach((allocation) => {
        const appliedRow = applied.find(
          (row) =>
            String(row.batchId) === String(allocation.batch._id) &&
            row.quantity === allocation.quantity,
        );
        transactionRows.push({
          medicineId: allocation.batch.medicineId,
          batchId: allocation.batch._id,
          type: STOCK_TRANSACTION_TYPE.DISPENSED,
          quantity: allocation.quantity,
          reason: `Dispensed against prescription ${prescription.prescriptionNumber}.`,
          actorId: toObjectId(staffId),
          referenceType: "dispensing",
          referenceId: record._id,
          batchBalanceAfter: appliedRow?.balanceAfter || 0,
        });
      });
    });
    try {
      await StockTransaction.insertMany(transactionRows, { ordered: true });
    } catch (error) {
      await DispensingRecord.deleteOne({ _id: record._id });
      record = null;
      throw error;
    }
    persisted = true;
  } catch (error) {
    if (!persisted && applied.length > 0) {
      await rollbackBatchAllocations(applied);
    }
    if (error.code === 11000 && error.keyPattern?.idempotencyKey) {
      const existing = await DispensingRecord.findOne({ idempotencyKey })
        .select("_id prescriptionId")
        .lean();
      if (existing && String(existing.prescriptionId) === String(prescriptionId)) {
        return getDispensingRecord({
          staffId,
          dispensingId: String(existing._id),
        });
      }
    }
    throw error;
  }

  const nextTotals = new Map(totals);
  planned.forEach((item) => {
    const key = `${String(prescription._id)}:${item.index}`;
    nextTotals.set(key, (nextTotals.get(key) || 0) + item.quantity);
  });
  const nextState = dispensingStatusFor(prescription, nextTotals, now);
  const partial = nextState.status === DISPENSING_STATUS.PARTIALLY_DISPENSED;

  await recordPharmacyActivity(
    staffId,
    partial
      ? PHARMACY_ACTIVITY_ACTIONS.DISPENSING_PARTIAL
      : PHARMACY_ACTIVITY_ACTIONS.DISPENSING_COMPLETED,
    `Dispensing ${record.dispensingNumber} recorded for prescription ${prescription.prescriptionNumber}.`,
    STAFF_TASK_REFERENCE_TYPE.DISPENSING,
    record._id,
  );

  const patientRecipient =
    prescription.patientId?._id || prescription.patientId;
  if (patientRecipient) {
    await notifyRecipients({
      recipientIds: [patientRecipient],
      type: partial
        ? NOTIFICATION_TYPES.PRESCRIPTION_PARTIALLY_DISPENSED
        : NOTIFICATION_TYPES.PRESCRIPTION_FULLY_DISPENSED,
      title: partial
        ? "Prescription partly dispensed"
        : "Prescription fully dispensed",
      message: partial
        ? `Some medicines for prescription ${prescription.prescriptionNumber} have been dispensed. The pharmacy can continue with the remaining quantity.`
        : `Prescription ${prescription.prescriptionNumber} has been fully dispensed.`,
      dedupeKey: `dispensing:${record._id}:patient`,
    });
  }

  await safeSyncInventoryAlerts({ now, actorId: staffId });

  return getDispensingRecord({
    staffId,
    dispensingId: String(record._id),
  });
};

const stockSummaryFor = async (medicineIds, now) => {
  if (medicineIds.length === 0) return new Map();
  const rows = await MedicineBatch.aggregate([
    { $match: { medicineId: { $in: medicineIds } } },
    {
      $group: {
        _id: "$medicineId",
        availableStock: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gt: ["$remainingQuantity", 0] },
                  { $gt: ["$expiryDate", now] },
                ],
              },
              "$remainingQuantity",
              0,
            ],
          },
        },
        expiredStock: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gt: ["$remainingQuantity", 0] },
                  { $lte: ["$expiryDate", now] },
                ],
              },
              "$remainingQuantity",
              0,
            ],
          },
        },
        batchCount: { $sum: 1 },
      },
    },
  ]).exec();
  const map = new Map();
  rows.forEach((row) => map.set(String(row._id), row));
  return map;
};

export const listMedicines = async ({
  staffId,
  q = "",
  category,
  status = "all",
  page = 1,
  limit = PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
  now = new Date(),
}) => {
  requireStaff(staffId);
  const filter = {};
  if (status !== "all") filter.status = status;
  if (category) filter.category = category;
  if (q) {
    const regex = new RegExp(escapeRegex(q), "i");
    filter.$or = [
      { name: regex },
      { genericName: regex },
      { brandName: regex },
      { sku: regex },
      { manufacturer: regex },
    ];
  }
  const [medicines, total] = await Promise.all([
    Medicine.find(filter)
      .sort({ name: 1, strength: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Medicine.countDocuments(filter),
  ]);
  const stock = await stockSummaryFor(
    medicines.map((medicine) => medicine._id),
    now,
  );
  return {
    medicines: medicines.map((medicine) =>
      serializeMedicine(medicine, stock.get(String(medicine._id)) || {}),
    ),
    pagination: paginationFor(page, limit, total),
  };
};

export const getMedicine = async ({ staffId, medicineId, now = new Date() }) => {
  requireStaff(staffId);
  if (!isValidId(medicineId)) {
    throw createServiceError("Invalid medicine ID.", 400);
  }
  const medicine = await Medicine.findById(medicineId).lean();
  if (!medicine) throw createServiceError("Medicine not found.", 404);
  const batches = await MedicineBatch.find({ medicineId })
    .populate({ path: "receivedBy", select: "fullName" })
    .sort({ expiryDate: 1, _id: 1 })
    .lean();
  const transactions = await StockTransaction.find({ medicineId })
    .populate({ path: "batchId", select: "batchNumber expiryDate" })
    .populate({ path: "actorId", select: "fullName" })
    .sort({ createdAt: -1, _id: -1 })
    .limit(100)
    .lean();
  const availableStock = batches
    .filter(
      (batch) =>
        Number(batch.remainingQuantity) > 0 &&
        new Date(batch.expiryDate).getTime() > now.getTime(),
    )
    .reduce((sum, batch) => sum + Number(batch.remainingQuantity || 0), 0);
  const expiredStock = batches
    .filter(
      (batch) =>
        Number(batch.remainingQuantity) > 0 &&
        new Date(batch.expiryDate).getTime() <= now.getTime(),
    )
    .reduce((sum, batch) => sum + Number(batch.remainingQuantity || 0), 0);
  return {
    medicine: serializeMedicine(medicine, {
      availableStock,
      expiredStock,
      batchCount: batches.length,
    }),
    batches: batches.map((batch) => serializeBatch(batch, { now })),
    recentTransactions: transactions.map(serializeStockTransaction),
  };
};

const normalizedMedicineKeys = (data) => ({
  normalizedName: normalizePharmacyText(data.name),
  normalizedGenericName: normalizePharmacyText(data.genericName),
  normalizedBrandName: normalizePharmacyText(data.brandName),
  normalizedStrength: normalizePharmacyText(data.strength),
});

const medicineDuplicateFilter = (keys, sku, excludeId) => {
  const or = [
    {
      normalizedName: keys.normalizedName,
      normalizedStrength: keys.normalizedStrength,
    },
  ];
  if (sku) or.push({ sku });
  return {
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    $or: or,
  };
};

export const createMedicine = async ({ staffId, now = new Date(), ...data }) => {
  requireStaff(staffId);
  const keys = normalizedMedicineKeys(data);
  const sku = data.sku ? data.sku.toUpperCase() : null;
  const duplicate = await Medicine.findOne(
    medicineDuplicateFilter(keys, sku),
  )
    .select("_id")
    .lean();
  if (duplicate) {
    throw createServiceError(
      "A medicine with the same name, strength or code already exists.",
      409,
    );
  }
  let medicine;
  try {
    medicine = await Medicine.create({
      name: data.name,
      ...keys,
      genericName: data.genericName || "",
      brandName: data.brandName || "",
      sku,
      category: data.category,
      dosageForm: data.dosageForm,
      strength: data.strength || "",
      unit: data.unit,
      manufacturer: data.manufacturer || "",
      reorderLevel: data.reorderLevel,
      status: data.status || MEDICINE_STATUS.ACTIVE,
      createdBy: toObjectId(staffId),
      updatedBy: toObjectId(staffId),
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "A medicine with the same name, strength or code already exists.",
        409,
      );
    }
    throw error;
  }
  await recordPharmacyActivity(
    staffId,
    PHARMACY_ACTIVITY_ACTIONS.MEDICINE_CREATED,
    `Medicine ${medicine.name} added to the catalog.`,
    STAFF_TASK_REFERENCE_TYPE.MEDICINE,
    medicine._id,
  );
  await safeSyncInventoryAlerts({ now, actorId: staffId });
  return { medicine: serializeMedicine(medicine.toObject()) };
};

export const updateMedicine = async ({
  staffId,
  medicineId,
  now = new Date(),
  ...data
}) => {
  requireStaff(staffId);
  if (!isValidId(medicineId)) {
    throw createServiceError("Invalid medicine ID.", 400);
  }
  const existing = await Medicine.findById(medicineId).lean();
  if (!existing) throw createServiceError("Medicine not found.", 404);

  const merged = {
    name: data.name !== undefined ? data.name : existing.name,
    genericName:
      data.genericName !== undefined ? data.genericName : existing.genericName,
    brandName:
      data.brandName !== undefined ? data.brandName : existing.brandName,
    strength: data.strength !== undefined ? data.strength : existing.strength,
  };
  const keys = normalizedMedicineKeys(merged);
  const sku =
    data.sku !== undefined
      ? data.sku
        ? data.sku.toUpperCase()
        : null
      : existing.sku || null;
  const duplicate = await Medicine.findOne(
    medicineDuplicateFilter(keys, sku, existing._id),
  )
    .select("_id")
    .lean();
  if (duplicate) {
    throw createServiceError(
      "A medicine with the same name, strength or code already exists.",
      409,
    );
  }

  const update = { ...keys, sku, updatedBy: toObjectId(staffId) };
  [
    "name",
    "genericName",
    "brandName",
    "category",
    "dosageForm",
    "strength",
    "unit",
    "manufacturer",
    "reorderLevel",
    "status",
  ].forEach((field) => {
    if (data[field] !== undefined) update[field] = data[field];
  });

  let medicine;
  try {
    medicine = await Medicine.findOneAndUpdate(
      { _id: medicineId },
      { $set: update },
      { new: true, runValidators: true },
    ).lean();
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "A medicine with the same name, strength or code already exists.",
        409,
      );
    }
    throw error;
  }
  if (!medicine) throw createServiceError("Medicine not found.", 404);

  await recordPharmacyActivity(
    staffId,
    PHARMACY_ACTIVITY_ACTIONS.MEDICINE_UPDATED,
    `Medicine ${medicine.name} was updated.`,
    STAFF_TASK_REFERENCE_TYPE.MEDICINE,
    medicine._id,
  );
  await safeSyncInventoryAlerts({ now, actorId: staffId });
  return { medicine: serializeMedicine(medicine) };
};

export const receiveMedicineStock = async ({
  staffId,
  medicineId,
  batchNumber,
  quantity,
  manufacturingDate,
  expiryDate,
  supplierReference,
  notes,
  now = new Date(),
}) => {
  requireStaff(staffId);
  if (!isValidId(medicineId)) {
    throw createServiceError("Invalid medicine ID.", 400);
  }
  const medicine = await Medicine.findById(medicineId).lean();
  if (!medicine) throw createServiceError("Medicine not found.", 404);
  if (medicine.status !== MEDICINE_STATUS.ACTIVE) {
    throw createServiceError("Stock cannot be received for an inactive medicine.", 409);
  }
  const expiry = new Date(expiryDate);
  if (Number.isNaN(expiry.getTime()) || expiry.getTime() <= now.getTime()) {
    throw createServiceError("Expired stock cannot be received.", 400);
  }
  if (manufacturingDate) {
    const manufactured = new Date(manufacturingDate);
    if (
      Number.isNaN(manufactured.getTime()) ||
      manufactured.getTime() >= expiry.getTime()
    ) {
      throw createServiceError(
        "Manufacturing date must be before the expiry date.",
        400,
      );
    }
  }

  let batch;
  try {
    batch = await MedicineBatch.create({
      medicineId,
      batchNumber: normalizeBatchNumber(batchNumber),
      receivedQuantity: quantity,
      remainingQuantity: quantity,
      manufacturingDate: manufacturingDate ? new Date(manufacturingDate) : null,
      expiryDate: expiry,
      receivedAt: now,
      receivedBy: toObjectId(staffId),
      supplierReference: truncateText(
        supplierReference,
        PHARMACY_LIMITS.MAX_TEXT_LENGTH,
      ),
      notes: truncateText(notes, PHARMACY_LIMITS.MAX_NOTES_LENGTH),
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "This batch number already exists for the medicine.",
        409,
      );
    }
    throw error;
  }

  try {
    await StockTransaction.create({
      medicineId,
      batchId: batch._id,
      type: STOCK_TRANSACTION_TYPE.STOCK_RECEIVED,
      quantity,
      reason: `Stock received for batch ${batch.batchNumber}.`,
      actorId: toObjectId(staffId),
      referenceType: "batch",
      referenceId: batch._id,
      batchBalanceAfter: quantity,
    });
  } catch (error) {
    await MedicineBatch.deleteOne({ _id: batch._id });
    throw error;
  }

  await recordPharmacyActivity(
    staffId,
    PHARMACY_ACTIVITY_ACTIONS.STOCK_RECEIVED,
    `Received ${quantity} ${medicine.unit} of ${medicine.name} in batch ${batch.batchNumber}.`,
    STAFF_TASK_REFERENCE_TYPE.MEDICINE_BATCH,
    batch._id,
  );
  await safeSyncInventoryAlerts({ now, actorId: staffId });
  return {
    batch: serializeBatch(batch.toObject(), { now }),
    medicine: serializeMedicine(medicine),
  };
};

export const adjustMedicineStock = async ({
  staffId,
  batchId,
  type,
  quantity,
  reason,
  now = new Date(),
}) => {
  requireStaff(staffId);
  if (!isValidId(batchId)) {
    throw createServiceError("Invalid batch ID.", 400);
  }
  const batch = await MedicineBatch.findById(batchId).lean();
  if (!batch) throw createServiceError("Medicine batch not found.", 404);
  const medicine = await Medicine.findById(batch.medicineId).lean();
  if (!medicine) throw createServiceError("Medicine not found.", 404);
  if (type === STOCK_TRANSACTION_TYPE.EXPIRED_REMOVAL) {
    if (new Date(batch.expiryDate).getTime() > now.getTime()) {
      throw createServiceError(
        "Expired-stock removal is only allowed for an expired batch.",
        409,
      );
    }
  }

  let updated;
  if (type === STOCK_TRANSACTION_TYPE.ADJUSTMENT_INCREASE) {
    updated = await MedicineBatch.findOneAndUpdate(
      { _id: batchId },
      { $inc: { remainingQuantity: quantity } },
      { new: true, runValidators: true },
    ).lean();
  } else {
    updated = await MedicineBatch.findOneAndUpdate(
      {
        _id: batchId,
        remainingQuantity: { $gte: quantity },
      },
      { $inc: { remainingQuantity: -quantity } },
      { new: true, runValidators: true },
    ).lean();
  }
  if (!updated) {
    throw createServiceError(
      "The adjustment exceeds the remaining quantity in this batch.",
      409,
    );
  }

  let transaction;
  try {
    transaction = await StockTransaction.create({
      medicineId: batch.medicineId,
      batchId: batch._id,
      type,
      quantity,
      reason: truncateText(reason, PHARMACY_LIMITS.MAX_REASON_LENGTH),
      actorId: toObjectId(staffId),
      referenceType: "adjustment",
      referenceId: batch._id,
      batchBalanceAfter: Number(updated.remainingQuantity) || 0,
    });
  } catch (error) {
    await MedicineBatch.updateOne(
      { _id: batchId },
      {
        $inc: {
          remainingQuantity:
            type === STOCK_TRANSACTION_TYPE.ADJUSTMENT_INCREASE
              ? -quantity
              : quantity,
        },
      },
    );
    throw error;
  }

  await recordPharmacyActivity(
    staffId,
    PHARMACY_ACTIVITY_ACTIONS.STOCK_ADJUSTED,
    `${type.replaceAll("_", " ")} of ${quantity} ${medicine.unit} recorded for batch ${batch.batchNumber}.`,
    STAFF_TASK_REFERENCE_TYPE.MEDICINE_BATCH,
    batch._id,
  );
  await safeSyncInventoryAlerts({ now, actorId: staffId });
  return {
    batch: serializeBatch(updated, { now }),
    transaction: serializeStockTransaction(transaction.toObject()),
  };
};

export const listMedicineBatches = async ({
  staffId,
  medicineId,
  status = "all",
  q = "",
  page = 1,
  limit = PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
  now = new Date(),
}) => {
  requireStaff(staffId);
  const filter = {};
  if (medicineId) filter.medicineId = medicineId;
  if (status === BATCH_STATUS.ACTIVE) {
    filter.remainingQuantity = { $gt: 0 };
    filter.expiryDate = {
      $gt: new Date(now.getTime() + PHARMACY_EXPIRY_WARNING_DAYS * 86_400_000),
    };
  } else if (status === BATCH_STATUS.NEAR_EXPIRY) {
    filter.remainingQuantity = { $gt: 0 };
    filter.expiryDate = {
      $gt: now,
      $lte: new Date(
        now.getTime() + PHARMACY_EXPIRY_WARNING_DAYS * 86_400_000,
      ),
    };
  } else if (status === BATCH_STATUS.EXPIRED) {
    filter.expiryDate = { $lte: now };
  } else if (status === BATCH_STATUS.DEPLETED) {
    filter.remainingQuantity = { $lte: 0 };
    filter.expiryDate = { $gt: now };
  }
  if (q) {
    const regex = new RegExp(escapeRegex(q), "i");
    const medicines = await Medicine.find({
      $or: [{ name: regex }, { genericName: regex }, { brandName: regex }, { sku: regex }],
    })
      .select("_id")
      .limit(50)
      .lean();
    filter.$or = [
      { batchNumber: regex },
      { medicineId: { $in: medicines.map((medicine) => medicine._id) } },
    ];
  }
  const [batches, total] = await Promise.all([
    MedicineBatch.find(filter)
      .populate({
        path: "medicineId",
        select: "name genericName brandName strength unit sku",
      })
      .populate({ path: "receivedBy", select: "fullName" })
      .sort({ expiryDate: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    MedicineBatch.countDocuments(filter),
  ]);
  return {
    batches: batches.map((batch) => serializeBatch(batch, { now })),
    pagination: paginationFor(page, limit, total),
  };
};

export const getMedicineBatch = async ({
  staffId,
  batchId,
  now = new Date(),
}) => {
  requireStaff(staffId);
  if (!isValidId(batchId)) {
    throw createServiceError("Invalid batch ID.", 400);
  }
  const batch = await MedicineBatch.findById(batchId)
    .populate({
      path: "medicineId",
      select: "name genericName brandName strength unit sku reorderLevel",
    })
    .populate({ path: "receivedBy", select: "fullName" })
    .lean();
  if (!batch) throw createServiceError("Medicine batch not found.", 404);
  const transactions = await StockTransaction.find({ batchId })
    .populate({ path: "actorId", select: "fullName" })
    .populate({ path: "batchId", select: "batchNumber expiryDate" })
    .sort({ createdAt: -1, _id: -1 })
    .limit(200)
    .lean();
  return {
    batch: serializeBatch(batch, { now }),
    transactions: transactions.map(serializeStockTransaction),
  };
};

export const listStockTransactions = async ({
  staffId,
  medicineId,
  batchId,
  type = "all",
  q = "",
  page = 1,
  limit = PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  requireStaff(staffId);
  const filter = {};
  if (medicineId) filter.medicineId = medicineId;
  if (batchId) filter.batchId = batchId;
  if (type !== "all") filter.type = type;
  if (q) {
    const regex = new RegExp(escapeRegex(q), "i");
    const medicines = await Medicine.find({
      $or: [{ name: regex }, { genericName: regex }, { brandName: regex }, { sku: regex }],
    })
      .select("_id")
      .limit(50)
      .lean();
    const batches = await MedicineBatch.find({ batchNumber: regex })
      .select("_id")
      .limit(50)
      .lean();
    filter.$or = [
      { medicineId: { $in: medicines.map((medicine) => medicine._id) } },
      { batchId: { $in: batches.map((batch) => batch._id) } },
    ];
  }
  const [transactions, total] = await Promise.all([
    StockTransaction.find(filter)
      .populate({ path: "medicineId", select: "name strength unit" })
      .populate({ path: "batchId", select: "batchNumber expiryDate" })
      .populate({ path: "actorId", select: "fullName" })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    StockTransaction.countDocuments(filter),
  ]);
  return {
    transactions: transactions.map(serializeStockTransaction),
    pagination: paginationFor(page, limit, total),
  };
};

export const listDispensingRecords = async ({
  staffId,
  prescriptionId,
  patientId,
  q = "",
  page = 1,
  limit = PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
}) => {
  requireStaff(staffId);
  const filter = {};
  if (prescriptionId) filter.prescriptionId = prescriptionId;
  if (patientId) filter.patientId = patientId;
  if (q) {
    const regex = new RegExp(escapeRegex(q), "i");
    const patients = await User.find({
      role: USER_ROLES.PATIENT,
      $or: [{ fullName: regex }, { phone: regex }],
    })
      .select("_id")
      .limit(50)
      .lean();
    const prescriptions = await Prescription.find({ prescriptionNumber: regex })
      .select("_id")
      .limit(50)
      .lean();
    filter.$or = [
      { dispensingNumber: regex },
      { patientId: { $in: patients.map((patient) => patient._id) } },
      {
        prescriptionId: {
          $in: prescriptions.map((prescription) => prescription._id),
        },
      },
    ];
  }
  const [records, total] = await Promise.all([
    DispensingRecord.find(filter)
      .populate({
        path: "patientId",
        select: "fullName phone dateOfBirth role status",
      })
      .populate({ path: "pharmacistId", select: "fullName" })
      .populate({
        path: "prescriptionId",
        select: "prescriptionNumber status doctorId",
        populate: { path: "doctorId", select: "fullName designation" },
      })
      .sort({ dispensedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    DispensingRecord.countDocuments(filter),
  ]);
  return {
    dispensings: records.map(serializeDispensingRecord),
    pagination: paginationFor(page, limit, total),
  };
};

export const getDispensingRecord = async ({ staffId, dispensingId }) => {
  requireStaff(staffId);
  if (!isValidId(dispensingId)) {
    throw createServiceError("Invalid dispensing ID.", 400);
  }
  const record = await DispensingRecord.findById(dispensingId)
    .populate({
      path: "patientId",
      select: "fullName phone dateOfBirth role status",
    })
    .populate({ path: "pharmacistId", select: "fullName" })
    .populate({
      path: "prescriptionId",
      select: "prescriptionNumber status issueDate doctorId",
      populate: { path: "doctorId", select: "fullName designation" },
    })
    .lean();
  if (!record) throw createServiceError("Dispensing record not found.", 404);
  return { dispensing: serializeDispensingRecord(record) };
};

const ensureAlert = async ({
  type,
  medicine,
  batch = null,
  dedupeKey,
  threshold = null,
  availableQuantity = null,
  message,
  now,
  actorId,
}) => {
  const existing = await InventoryAlert.findOne({
    dedupeKey,
    status: INVENTORY_ALERT_STATUS.OPEN,
  })
    .select("_id")
    .lean();
  if (existing) return false;
  let alert;
  try {
    alert = await InventoryAlert.create({
      type,
      medicineId: medicine._id,
      batchId: batch?._id || null,
      status: INVENTORY_ALERT_STATUS.OPEN,
      dedupeKey,
      threshold,
      availableQuantity,
      message,
      openedAt: now,
    });
  } catch (error) {
    if (error.code === 11000) return false;
    throw error;
  }
  if (type === INVENTORY_ALERT_TYPE.LOW_STOCK) {
    await notifyPharmacists({
      type: NOTIFICATION_TYPES.LOW_STOCK_ALERT,
      title: "Low stock alert",
      message,
      dedupeKey: `low-stock:${alert._id}`,
    });
    await recordPharmacyActivity(
      actorId,
      PHARMACY_ACTIVITY_ACTIONS.LOW_STOCK_ALERT_CREATED,
      message,
      STAFF_TASK_REFERENCE_TYPE.INVENTORY_ALERT,
      alert._id,
    );
  } else {
    await notifyPharmacists({
      type:
        type === INVENTORY_ALERT_TYPE.EXPIRED_STOCK
          ? NOTIFICATION_TYPES.EXPIRED_BATCH
          : NOTIFICATION_TYPES.NEAR_EXPIRY_BATCH,
      title:
        type === INVENTORY_ALERT_TYPE.EXPIRED_STOCK
          ? "Expired stock"
          : "Batch nearing expiry",
      message,
      dedupeKey: `inventory-alert:${alert._id}`,
    });
    await recordPharmacyActivity(
      actorId,
      PHARMACY_ACTIVITY_ACTIONS.EXPIRY_ALERT_CREATED,
      message,
      STAFF_TASK_REFERENCE_TYPE.INVENTORY_ALERT,
      alert._id,
    );
  }
  return true;
};

const resolveAlerts = async ({
  filter,
  reason,
  now,
  actorId,
  notify = false,
}) => {
  const alerts = await InventoryAlert.find({
    ...filter,
    status: INVENTORY_ALERT_STATUS.OPEN,
  })
    .select("_id type medicineId message")
    .lean();
  for (const alert of alerts) {
    const resolved = await InventoryAlert.findOneAndUpdate(
      { _id: alert._id, status: INVENTORY_ALERT_STATUS.OPEN },
      {
        $set: {
          status: INVENTORY_ALERT_STATUS.RESOLVED,
          resolvedAt: now,
          resolvedBy: actorId ? toObjectId(actorId) : null,
          resolutionReason: truncateText(reason, 300),
        },
      },
      { new: true },
    ).lean();
    if (!resolved) continue;
    if (notify && alert.type === INVENTORY_ALERT_TYPE.LOW_STOCK) {
      await notifyPharmacists({
        type: NOTIFICATION_TYPES.LOW_STOCK_RESOLVED,
        title: "Low stock resolved",
        message: `${alert.message} Stock has been replenished above the reorder level.`,
        dedupeKey: `low-stock-resolved:${alert._id}`,
      });
    }
    await recordPharmacyActivity(
      actorId,
      alert.type === INVENTORY_ALERT_TYPE.LOW_STOCK
        ? PHARMACY_ACTIVITY_ACTIONS.LOW_STOCK_ALERT_RESOLVED
        : PHARMACY_ACTIVITY_ACTIONS.EXPIRY_ALERT_RESOLVED,
      `Inventory alert resolved: ${alert.message}`,
      STAFF_TASK_REFERENCE_TYPE.INVENTORY_ALERT,
      alert._id,
    );
  }
  return alerts.length;
};

export const syncInventoryAlerts = async ({
  now = new Date(),
  actorId = null,
} = {}) => {
  const medicines = await Medicine.find({ status: MEDICINE_STATUS.ACTIVE })
    .select("name unit reorderLevel")
    .lean();
  const stockRows = await MedicineBatch.aggregate([
    {
      $match: {
        remainingQuantity: { $gt: 0 },
      },
    },
    {
      $group: {
        _id: "$medicineId",
        availableQuantity: {
          $sum: {
            $cond: [{ $gt: ["$expiryDate", now] }, "$remainingQuantity", 0],
          },
        },
      },
    },
  ]).exec();
  const availableMap = new Map(
    stockRows.map((row) => [String(row._id), Number(row.availableQuantity) || 0]),
  );

  let lowStock = 0;
  for (const medicine of medicines) {
    const availableQuantity = availableMap.get(String(medicine._id)) || 0;
    const threshold = Number(medicine.reorderLevel) || 0;
    if (availableQuantity <= threshold) {
      const created = await ensureAlert({
        type: INVENTORY_ALERT_TYPE.LOW_STOCK,
        medicine,
        dedupeKey: `low_stock:${medicine._id}`,
        threshold,
        availableQuantity,
        message: `${medicine.name} is low on stock: ${availableQuantity} ${medicine.unit} available, reorder level ${threshold}.`,
        now,
        actorId,
      });
      if (created) lowStock += 1;
    } else {
      await resolveAlerts({
        filter: {
          type: INVENTORY_ALERT_TYPE.LOW_STOCK,
          medicineId: medicine._id,
        },
        reason: "Stock replenished above the reorder level.",
        now,
        actorId,
        notify: true,
      });
    }
  }

  const batches = await MedicineBatch.find({ remainingQuantity: { $gt: 0 } })
    .populate({ path: "medicineId", select: "name unit reorderLevel" })
    .select("batchNumber expiryDate remainingQuantity medicineId")
    .lean();
  const medicineMap = new Map(
    medicines.map((medicine) => [String(medicine._id), medicine]),
  );
  let nearExpiry = 0;
  let expired = 0;
  const nearExpiryBatchIds = new Set();
  const expiredBatchIds = new Set();
  const warningTime =
    now.getTime() + PHARMACY_EXPIRY_WARNING_DAYS * 24 * 60 * 60 * 1_000;

  for (const batch of batches) {
    const medicine =
      medicineMap.get(String(batch.medicineId?._id || batch.medicineId)) ||
      batch.medicineId;
    if (!medicine || !medicine.name) continue;
    const expiry = new Date(batch.expiryDate);
    if (expiry.getTime() <= now.getTime()) {
      expiredBatchIds.add(String(batch._id));
      const created = await ensureAlert({
        type: INVENTORY_ALERT_TYPE.EXPIRED_STOCK,
        medicine,
        batch,
        dedupeKey: `expired:${batch._id}`,
        availableQuantity: Number(batch.remainingQuantity) || 0,
        message: `${medicine.name} batch ${batch.batchNumber} expired on ${expiry.toISOString().slice(0, 10)} with ${batch.remainingQuantity} ${medicine.unit} remaining.`,
        now,
        actorId,
      });
      if (created) expired += 1;
      await resolveAlerts({
        filter: {
          type: INVENTORY_ALERT_TYPE.NEAR_EXPIRY,
          batchId: batch._id,
        },
        reason: "Batch has expired.",
        now,
        actorId,
      });
    } else if (expiry.getTime() <= warningTime) {
      nearExpiryBatchIds.add(String(batch._id));
      const created = await ensureAlert({
        type: INVENTORY_ALERT_TYPE.NEAR_EXPIRY,
        medicine,
        batch,
        dedupeKey: `near_expiry:${batch._id}`,
        availableQuantity: Number(batch.remainingQuantity) || 0,
        message: `${medicine.name} batch ${batch.batchNumber} expires on ${expiry.toISOString().slice(0, 10)} with ${batch.remainingQuantity} ${medicine.unit} remaining.`,
        now,
        actorId,
      });
      if (created) nearExpiry += 1;
    } else {
      await resolveAlerts({
        filter: {
          type: INVENTORY_ALERT_TYPE.NEAR_EXPIRY,
          batchId: batch._id,
        },
        reason: "Batch expiry is outside the warning window.",
        now,
        actorId,
      });
    }
  }

  // Resolve persisted expiry alerts whose batch has been depleted, removed, or
  // has moved outside the warning window. Without this reconciliation an alert
  // would stay open forever once its batch left the remaining-quantity query.
  const openExpiryAlerts = await InventoryAlert.find({
    status: INVENTORY_ALERT_STATUS.OPEN,
    type: {
      $in: [INVENTORY_ALERT_TYPE.NEAR_EXPIRY, INVENTORY_ALERT_TYPE.EXPIRED_STOCK],
    },
  })
    .select("_id type batchId")
    .lean();
  const staleNearExpiry = [];
  const staleExpired = [];
  openExpiryAlerts.forEach((alert) => {
    const batchId = alert.batchId ? String(alert.batchId) : null;
    if (alert.type === INVENTORY_ALERT_TYPE.NEAR_EXPIRY) {
      if (!batchId || !nearExpiryBatchIds.has(batchId)) {
        staleNearExpiry.push(alert._id);
      }
    } else if (alert.type === INVENTORY_ALERT_TYPE.EXPIRED_STOCK) {
      if (!batchId || !expiredBatchIds.has(batchId)) {
        staleExpired.push(alert._id);
      }
    }
  });
  if (staleNearExpiry.length > 0) {
    await resolveAlerts({
      filter: {
        _id: { $in: staleNearExpiry },
        type: INVENTORY_ALERT_TYPE.NEAR_EXPIRY,
      },
      reason: "Batch no longer requires an expiry warning.",
      now,
      actorId,
    });
  }
  if (staleExpired.length > 0) {
    await resolveAlerts({
      filter: {
        _id: { $in: staleExpired },
        type: INVENTORY_ALERT_TYPE.EXPIRED_STOCK,
      },
      reason: "Expired stock is no longer present in this batch.",
      now,
      actorId,
    });
  }

  return { lowStock, nearExpiry, expired };
};

// Alert reconciliation is secondary to the primary inventory action. A logging
// failure to refresh alerts must never roll back recorded stock or dispensing.
const safeSyncInventoryAlerts = async (args) => {
  try {
    return await syncInventoryAlerts(args);
  } catch (error) {
    logger.warn(
      { errorName: error.name, errorCode: error.code },
      "Could not sync pharmacy inventory alerts",
    );
    return null;
  }
};

export const listInventoryAlerts = async ({
  staffId,
  type = INVENTORY_ALERT_TYPE.LOW_STOCK,
  status = INVENTORY_ALERT_STATUS.OPEN,
  page = 1,
  limit = PHARMACY_LIMITS.DEFAULT_LIST_LIMIT,
  now = new Date(),
}) => {
  requireStaff(staffId);
  await safeSyncInventoryAlerts({ now, actorId: staffId });
  const filter = { type };
  if (status !== "all") filter.status = status;
  const [alerts, total] = await Promise.all([
    InventoryAlert.find(filter)
      .populate({
        path: "medicineId",
        select: "name genericName brandName strength unit reorderLevel",
      })
      .populate({ path: "batchId", select: "batchNumber expiryDate" })
      .sort({ openedAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    InventoryAlert.countDocuments(filter),
  ]);
  return {
    alerts: alerts.map(serializeAlert),
    pagination: paginationFor(page, limit, total),
  };
};

export const getPharmacyDashboard = async ({
  staffId,
  now = new Date(),
}) => {
  requireStaff(staffId);
  await safeSyncInventoryAlerts({ now, actorId: staffId });

  const prescriptionFilter = {
    finalizedAt: { $ne: null },
    supersededBy: null,
    status: { $in: ["active", "completed", "cancelled", "expired", "withheld"] },
  };
  const prescriptions = await Prescription.find(prescriptionFilter)
    .select(PRESCRIPTION_LIST_SELECT)
    .limit(PHARMACY_LIMITS.MAX_PRESCRIPTION_SCAN)
    .lean();
  const totals = await dispensedTotalsFor(
    prescriptions.map((prescription) => prescription._id),
  );
  const statusCounts = {
    pending: 0,
    partially_dispensed: 0,
    fully_dispensed: 0,
  };
  prescriptions.forEach((prescription) => {
    const status = dispensingStatusFor(prescription, totals, now).status;
    if (status === DISPENSING_STATUS.PENDING) statusCounts.pending += 1;
    if (status === DISPENSING_STATUS.PARTIALLY_DISPENSED) {
      statusCounts.partially_dispensed += 1;
    }
    if (status === DISPENSING_STATUS.FULLY_DISPENSED) {
      statusCounts.fully_dispensed += 1;
    }
  });

  const [
    totalMedicines,
    lowStockAlertCount,
    nearExpiryCount,
    expiredCount,
    recentDispensings,
    recentTransactions,
  ] = await Promise.all([
    Medicine.countDocuments({ status: MEDICINE_STATUS.ACTIVE }),
    InventoryAlert.countDocuments({
      type: INVENTORY_ALERT_TYPE.LOW_STOCK,
      status: INVENTORY_ALERT_STATUS.OPEN,
    }),
    InventoryAlert.countDocuments({
      type: INVENTORY_ALERT_TYPE.NEAR_EXPIRY,
      status: INVENTORY_ALERT_STATUS.OPEN,
    }),
    InventoryAlert.countDocuments({
      type: INVENTORY_ALERT_TYPE.EXPIRED_STOCK,
      status: INVENTORY_ALERT_STATUS.OPEN,
    }),
    DispensingRecord.find({})
      .populate({ path: "patientId", select: "fullName phone" })
      .populate({ path: "pharmacistId", select: "fullName" })
      .populate({
        path: "prescriptionId",
        select: "prescriptionNumber status doctorId",
        populate: { path: "doctorId", select: "fullName designation" },
      })
      .sort({ dispensedAt: -1, _id: -1 })
      .limit(5)
      .lean(),
    StockTransaction.find({})
      .populate({ path: "medicineId", select: "name strength unit" })
      .populate({ path: "batchId", select: "batchNumber expiryDate" })
      .populate({ path: "actorId", select: "fullName" })
      .sort({ createdAt: -1, _id: -1 })
      .limit(5)
      .lean(),
  ]);

  return {
    metrics: {
      pendingPrescriptions: statusCounts.pending,
      partiallyDispensedPrescriptions: statusCounts.partially_dispensed,
      fullyDispensedPrescriptions: statusCounts.fully_dispensed,
      totalMedicines,
      lowStockMedicines: lowStockAlertCount,
      nearExpiryBatches: nearExpiryCount,
      expiredBatches: expiredCount,
    },
    recentDispensings: recentDispensings.map(serializeDispensingRecord),
    recentStockTransactions: recentTransactions.map(serializeStockTransaction),
  };
};

// Exported for focused unit tests of quantity parsing and eligibility.
export const pharmacyServiceInternal = Object.freeze({
  prescriptionEligibility,
  medicationDispensingState,
  dispensingStatusFor,
  findMatchingMedicine,
  allocateBatches,
});
