import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import DispensingRecord from "../src/models/DispensingRecord.js";
import InventoryAlert from "../src/models/InventoryAlert.js";
import Medicine from "../src/models/Medicine.js";
import MedicineBatch from "../src/models/MedicineBatch.js";
import Notification from "../src/models/Notification.js";
import Prescription from "../src/models/Prescription.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import StockTransaction from "../src/models/StockTransaction.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { NOTIFICATION_TYPES } from "../src/constants/notification.js";
import {
  STAFF_DESIGNATION_PERMISSIONS,
  STAFF_PERMISSIONS,
} from "../src/constants/permissions.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../src/constants/roles.js";
import {
  PHARMACY_ACTIVITY_ACTIONS,
  STOCK_TRANSACTION_TYPE,
} from "../src/constants/pharmacy.js";
import { STAFF_ACTIVITY_CATEGORY } from "../src/constants/staff.js";
import {
  adjustMedicineStock,
  createMedicine,
  dispensePrescription,
  getMedicineBatch,
  getPharmacyDashboard,
  getPharmacyPrescription,
  listInventoryAlerts,
  listMedicineBatches,
  listMedicines,
  listPharmacyPrescriptions,
  listStockTransactions,
  notifyPrescriptionFinalized,
  pharmacyServiceInternal,
  receiveMedicineStock,
  syncInventoryAlerts,
  updateMedicine,
} from "../src/services/pharmacy.service.js";
import {
  batchStatusFor,
  medicineMatchesPrescription,
  parsePrescribedQuantity,
} from "../src/utils/pharmacy.js";
import {
  dispenseCreateSchema,
  medicineCreateSchema,
  medicineUpdateSchema,
  prescriptionListQuerySchema,
  stockAdjustmentSchema,
  stockReceiveSchema,
} from "../src/validators/pharmacy.validators.js";

const STAFF_ID = "64e000000000000000000101";
const OTHER_STAFF_ID = "64e000000000000000000102";
const PATIENT_ID = "64e000000000000000000201";
const OTHER_PATIENT_ID = "64e000000000000000000202";
const DOCTOR_ID = "64e000000000000000000301";
const PRESCRIPTION_ID = "64e000000000000000000401";
const SECOND_PRESCRIPTION_ID = "64e000000000000000000402";
const THIRD_PRESCRIPTION_ID = "64e000000000000000000403";
const MEDICINE_ID = "64e000000000000000000501";
const OTHER_MEDICINE_ID = "64e000000000000000000502";
const BATCH_EARLY_ID = "64e000000000000000000601";
const BATCH_LATE_ID = "64e000000000000000000602";
const EXPIRED_BATCH_ID = "64e000000000000000000603";
const DISPENSING_ID = "64e000000000000000000701";
const ALERT_ID = "64e000000000000000000801";

const oid = (value) => new mongoose.Types.ObjectId(value);
const PAST = new Date("2026-11-01T09:00:00.000Z");
const NOW = new Date("2026-12-08T09:00:00.000Z");
const FUTURE = new Date("2028-01-01T00:00:00.000Z");
const NEAR_EXPIRY = new Date(NOW.getTime() + 5 * 24 * 60 * 60 * 1_000);
const cookie = `${AUTH_CONFIG.cookie.name}=${"c".repeat(64)}`;

const staffUser = (designation, id = STAFF_ID) => ({
  _id: oid(id),
  fullName: "Priya Pharmacist",
  email: "pharmacy@example.test",
  role: USER_ROLES.STAFF,
  designation,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
});

const patient = {
  _id: oid(PATIENT_ID),
  fullName: "Alex Patient",
  email: "alex.patient@example.test",
  phone: "9876543210",
  dateOfBirth: new Date("1990-05-12T00:00:00.000Z"),
  role: USER_ROLES.PATIENT,
  status: ACCOUNT_STATUS.ACTIVE,
};

const otherPatient = {
  _id: oid(OTHER_PATIENT_ID),
  fullName: "Blair Patient",
  email: "blair.patient@example.test",
  phone: "9876500000",
  role: USER_ROLES.PATIENT,
  status: ACCOUNT_STATUS.ACTIVE,
};

const doctor = {
  _id: oid(DOCTOR_ID),
  fullName: "Dana Doctor",
  role: USER_ROLES.DOCTOR,
  designation: "Physician",
};

const medicationDoc = (overrides = {}) => ({
  medicationName: "Paracetamol",
  genericName: "Acetaminophen",
  brandName: "Calpol",
  strength: "500 mg",
  dosage: "1 tablet",
  dosageUnit: "tablet",
  route: "oral",
  frequency: "Twice daily",
  duration: "5 days",
  quantity: "10 tablets",
  instructions: "Take after food",
  refills: 0,
  ...overrides,
});

const medicineDoc = (overrides = {}) => ({
  _id: oid(MEDICINE_ID),
  name: "Paracetamol",
  normalizedName: "paracetamol",
  genericName: "Acetaminophen",
  normalizedGenericName: "acetaminophen",
  brandName: "Calpol",
  normalizedBrandName: "calpol",
  sku: "PARA-500",
  category: "analgesic",
  dosageForm: "tablet",
  strength: "500 mg",
  normalizedStrength: "500 mg",
  unit: "tablet",
  manufacturer: "Acme Pharma",
  reorderLevel: 10,
  status: "active",
  createdAt: PAST,
  updatedAt: PAST,
  ...overrides,
});

const otherMedicineDoc = (overrides = {}) => ({
  ...medicineDoc(),
  _id: oid(OTHER_MEDICINE_ID),
  name: "Ibuprofen",
  normalizedName: "ibuprofen",
  genericName: "Ibuprofen",
  normalizedGenericName: "ibuprofen",
  brandName: "Brufen",
  normalizedBrandName: "brufen",
  sku: "IBU-400",
  category: "anti-inflammatory",
  strength: "400 mg",
  normalizedStrength: "400 mg",
  ...overrides,
});

const prescriptionDoc = (overrides = {}) => ({
  _id: oid(PRESCRIPTION_ID),
  prescriptionNumber: "RX-20261208-0001",
  patientId: patient,
  doctorId: doctor,
  appointmentId: null,
  issueDate: PAST,
  validUntil: FUTURE,
  status: "active",
  finalizedAt: PAST,
  releasedAt: PAST,
  supersededBy: null,
  medications: [medicationDoc()],
  instructions: "Complete the full course.",
  notes: null,
  createdAt: PAST,
  ...overrides,
});

const batchDoc = (overrides = {}) => ({
  _id: oid(BATCH_EARLY_ID),
  medicineId: oid(MEDICINE_ID),
  batchNumber: "BATCH-A",
  receivedQuantity: 100,
  remainingQuantity: 100,
  manufacturingDate: PAST,
  expiryDate: FUTURE,
  receivedAt: PAST,
  receivedBy: { _id: oid(STAFF_ID), fullName: "Priya Pharmacist" },
  supplierReference: "SUP-1",
  notes: "",
  createdAt: PAST,
  ...overrides,
});

const dispensingRecordDoc = (overrides = {}) => ({
  _id: oid(DISPENSING_ID),
  dispensingNumber: "DSP-20261208-ABCD1234",
  prescriptionId: {
    _id: oid(PRESCRIPTION_ID),
    prescriptionNumber: "RX-20261208-0001",
    status: "active",
    doctorId: doctor,
  },
  patientId: patient,
  pharmacistId: { _id: oid(STAFF_ID), fullName: "Priya Pharmacist" },
  items: [
    {
      medicationIndex: 0,
      medicationName: "Paracetamol",
      medicineId: medicineDoc(),
      prescribedQuantity: 10,
      quantity: 10,
      batchAllocations: [
        {
          batchId: oid(BATCH_EARLY_ID),
          batchNumber: "BATCH-A",
          quantity: 10,
          expiryDate: FUTURE,
        },
      ],
    },
  ],
  dispensedAt: NOW,
  notes: "",
  createdAt: NOW,
  ...overrides,
});

const chain = (value) => ({
  select() {
    return this;
  },
  populate() {
    return this;
  },
  sort() {
    return this;
  },
  skip() {
    return this;
  },
  limit() {
    return this;
  },
  lean: async () => value,
});

const aggregate = (value) => ({ exec: async () => value });

const createdDoc = (id, doc, extra = {}) => {
  const record = { _id: oid(id), ...doc, ...extra };
  record.toObject = () => record;
  return record;
};

const withSession = async (user, callback) => {
  const original = Session.findOne;
  Session.findOne = () => ({
    populate: async () => ({
      _id: "pharmacy-session",
      expiresAt: new Date(Date.now() + 60_000),
      userId: user,
    }),
  });
  try {
    return await callback();
  } finally {
    Session.findOne = original;
  }
};

const withStubs = async (stubs, callback) => {
  const originals = stubs.map(([object, key]) => [object, key, object[key]]);
  stubs.forEach(([object, key, implementation]) => {
    object[key] = implementation;
  });
  try {
    return await callback();
  } finally {
    originals.forEach(([object, key, original]) => {
      object[key] = original;
    });
  }
};

// Every pharmacy service path touches inventory reconciliation. These defaults
// keep unrelated model methods from reaching a real database.
const defaultStubs = () => [
  [Prescription, "find", () => chain([])],
  [Prescription, "findById", () => chain(null)],
  [Medicine, "find", () => chain([])],
  [Medicine, "findById", () => chain(null)],
  [Medicine, "findOne", () => chain(null)],
  [Medicine, "create", async (doc) => createdDoc(MEDICINE_ID, doc)],
  [Medicine, "findOneAndUpdate", () => chain(null)],
  [Medicine, "countDocuments", async () => 0],
  [MedicineBatch, "find", () => chain([])],
  [MedicineBatch, "findById", () => chain(null)],
  [MedicineBatch, "findOneAndUpdate", () => chain(null)],
  [MedicineBatch, "updateOne", async () => ({ modifiedCount: 1 })],
  [MedicineBatch, "aggregate", () => aggregate([])],
  [MedicineBatch, "countDocuments", async () => 0],
  [
    MedicineBatch,
    "create",
    async (doc) => createdDoc(BATCH_EARLY_ID, doc, { receivedAt: NOW }),
  ],
  [MedicineBatch, "deleteOne", async () => ({ deletedCount: 1 })],
  [DispensingRecord, "find", () => chain([])],
  [DispensingRecord, "findById", () => chain(null)],
  [DispensingRecord, "findOne", () => chain(null)],
  [DispensingRecord, "create", async () => dispensingRecordDoc()],
  [DispensingRecord, "deleteOne", async () => ({ deletedCount: 1 })],
  [DispensingRecord, "aggregate", () => aggregate([])],
  [DispensingRecord, "countDocuments", async () => 0],
  [StockTransaction, "find", () => chain([])],
  [StockTransaction, "create", async (doc) => createdDoc(ALERT_ID, doc)],
  [StockTransaction, "insertMany", async (docs) => docs],
  [StockTransaction, "countDocuments", async () => 0],
  [InventoryAlert, "find", () => chain([])],
  [InventoryAlert, "findOne", () => chain(null)],
  [InventoryAlert, "findOneAndUpdate", () => chain(null)],
  [InventoryAlert, "create", async (doc) => createdDoc(ALERT_ID, doc)],
  [InventoryAlert, "countDocuments", async () => 0],
  [User, "find", () => chain([])],
  [Notification, "create", async (doc) => doc],
  [StaffActivity, "create", async (doc) => doc],
];

const stubs = (...overrides) => [...defaultStubs(), ...overrides];

const assertRejectsWithStatus = async (promise, statusCode, message) => {
  await assert.rejects(promise, (error) => {
    assert.equal(error.statusCode, statusCode, error.message);
    if (message) assert.match(error.message, message);
    return true;
  });
};

describe("Pharmacy quantity, expiry and matching utilities", () => {
  it("parses only a leading whole prescribed quantity", () => {
    assert.equal(parsePrescribedQuantity("10 tablets"), 10);
    assert.equal(parsePrescribedQuantity("10"), 10);
    assert.equal(parsePrescribedQuantity(7), 7);
    for (const value of [
      "take two tablets",
      "1.5 tablets",
      "0 tablets",
      "",
      null,
      undefined,
      0,
      -2,
    ]) {
      assert.equal(parsePrescribedQuantity(value), null, String(value));
    }
  });

  it("derives active, near-expiry, expired and depleted batch states", () => {
    assert.equal(
      batchStatusFor({ expiryDate: FUTURE, remainingQuantity: 5 }, { now: NOW }),
      "active",
    );
    assert.equal(
      batchStatusFor(
        { expiryDate: NEAR_EXPIRY, remainingQuantity: 5 },
        { now: NOW },
      ),
      "near_expiry",
    );
    assert.equal(
      batchStatusFor({ expiryDate: PAST, remainingQuantity: 5 }, { now: NOW }),
      "expired",
    );
    assert.equal(
      batchStatusFor({ expiryDate: FUTURE, remainingQuantity: 0 }, { now: NOW }),
      "depleted",
    );
  });

  it("matches only the prescribed medicine and strength", () => {
    const medicine = medicineDoc();
    assert.equal(medicineMatchesPrescription(medicine, medicationDoc()), true);
    assert.equal(
      medicineMatchesPrescription(
        medicine,
        medicationDoc({ strength: "650 mg" }),
      ),
      false,
    );
    assert.equal(
      medicineMatchesPrescription(
        medicine,
        medicationDoc({
          medicationName: "Ibuprofen",
          genericName: "",
          brandName: "",
        }),
      ),
      false,
    );
    assert.equal(
      medicineMatchesPrescription(otherMedicineDoc(), medicationDoc()),
      false,
    );
  });
});

describe("Pharmacy permissions", () => {
  it("grants pharmacists the pharmacy permissions and nothing to receptionists", () => {
    const granted =
      STAFF_DESIGNATION_PERMISSIONS[STAFF_DESIGNATIONS.PHARMACIST];
    for (const key of [
      "PHARMACY_VIEW",
      "MEDICATION_DISPENSE",
      "PHARMACY_STOCK_RECEIVE",
      "PHARMACY_STOCK_ADJUST",
      "PHARMACY_BATCH_MANAGE",
      "PHARMACY_THRESHOLD_MANAGE",
    ]) {
      assert.ok(
        granted.includes(STAFF_PERMISSIONS[key]),
        `pharmacist is missing ${key}`,
      );
    }
    const receptionist =
      STAFF_DESIGNATION_PERMISSIONS[STAFF_DESIGNATIONS.RECEPTIONIST];
    assert.equal(
      receptionist.some((permission) => permission.startsWith("pharmacy:")),
      false,
    );
  });
});

describe("Pharmacy request validation", () => {
  it("validates prescription and medicine list queries", () => {
    const query = prescriptionListQuerySchema.safeParse({});
    assert.equal(query.success, true);
    assert.equal(query.data.status, "all");
    assert.equal(query.data.page, 1);
    assert.equal(query.data.limit, 20);
    assert.equal(
      prescriptionListQuerySchema.safeParse({ status: "partially_dispensed" })
        .success,
      true,
    );
    assert.equal(
      prescriptionListQuerySchema.safeParse({ status: "draft" }).success,
      false,
    );
    assert.equal(
      prescriptionListQuerySchema.safeParse({ limit: 500 }).success,
      false,
    );
  });

  it("rejects client-supplied stock and duplicate medicine fields", () => {
    const valid = {
      name: "Paracetamol",
      category: "analgesic",
      dosageForm: "tablet",
      unit: "tablet",
      reorderLevel: 10,
    };
    assert.equal(medicineCreateSchema.safeParse(valid).success, true);
    assert.equal(
      medicineCreateSchema.safeParse({ ...valid, availableStock: 50 }).success,
      false,
    );
    assert.equal(
      medicineCreateSchema.safeParse({ ...valid, reorderLevel: -1 }).success,
      false,
    );
    assert.equal(
      medicineCreateSchema.safeParse({ category: "analgesic" }).success,
      false,
    );
    assert.equal(medicineUpdateSchema.safeParse({}).success, false);
    assert.equal(medicineUpdateSchema.safeParse({ status: "inactive" }).success, true);
  });

  it("validates stock receipt dates and whole quantities", () => {
    const valid = {
      batchNumber: "B-100",
      quantity: 25,
      expiryDate: "2099-01-01T00:00:00.000Z",
    };
    assert.equal(stockReceiveSchema.safeParse(valid).success, true);
    assert.equal(
      stockReceiveSchema.safeParse({
        ...valid,
        expiryDate: "2020-01-01T00:00:00.000Z",
      }).success,
      false,
      "expired stock cannot be received",
    );
    assert.equal(
      stockReceiveSchema.safeParse({ ...valid, quantity: 1.5 }).success,
      false,
    );
    assert.equal(
      stockReceiveSchema.safeParse({
        ...valid,
        manufacturingDate: "2099-02-01T00:00:00.000Z",
      }).success,
      false,
      "manufacturing date must precede expiry",
    );
  });

  it("validates adjustments and dispensing requests", () => {
    assert.equal(
      stockAdjustmentSchema.safeParse({
        batchId: BATCH_EARLY_ID,
        type: "adjustment_decrease",
        quantity: 2,
        reason: "Damaged packaging",
      }).success,
      true,
    );
    assert.equal(
      stockAdjustmentSchema.safeParse({
        batchId: BATCH_EARLY_ID,
        type: "adjustment_decrease",
        quantity: 2,
      }).success,
      false,
      "reason is required",
    );
    assert.equal(
      stockAdjustmentSchema.safeParse({
        batchId: BATCH_EARLY_ID,
        type: "dispensed",
        quantity: 2,
        reason: "Not an adjustment",
      }).success,
      false,
    );

    const validDispense = {
      items: [{ medicationIndex: 0, quantity: 5 }],
      idempotencyKey: "dispense-key-001",
    };
    assert.equal(dispenseCreateSchema.safeParse(validDispense).success, true);
    assert.equal(
      dispenseCreateSchema.safeParse({
        ...validDispense,
        items: [
          { medicationIndex: 0, quantity: 5 },
          { medicationIndex: 0, quantity: 1 },
        ],
      }).success,
      false,
      "a medication may appear once",
    );
    assert.equal(
      dispenseCreateSchema.safeParse({
        items: [{ medicationIndex: 0, quantity: 5, availableStock: 99 }],
      }).success,
      false,
      "client stock is not accepted",
    );
    assert.equal(
      dispenseCreateSchema.safeParse({
        items: [{ medicationIndex: 0, quantity: 0 }],
      }).success,
      false,
    );
  });
});

describe("Pharmacy prescription eligibility and allocation", () => {
  const {
    prescriptionEligibility,
    medicationDispensingState,
    dispensingStatusFor,
    findMatchingMedicine,
    allocateBatches,
  } = pharmacyServiceInternal;

  it("blocks draft, cancelled, expired, withheld and superseded prescriptions", () => {
    assert.equal(
      prescriptionEligibility(prescriptionDoc({ finalizedAt: null }), NOW).status,
      "ineligible",
    );
    assert.equal(
      prescriptionEligibility(prescriptionDoc({ status: "cancelled" }), NOW)
        .status,
      "cancelled",
    );
    assert.equal(
      prescriptionEligibility(prescriptionDoc({ status: "expired" }), NOW).status,
      "expired",
    );
    assert.equal(
      prescriptionEligibility(prescriptionDoc({ validUntil: PAST }), NOW).status,
      "expired",
    );
    assert.equal(
      prescriptionEligibility(prescriptionDoc({ status: "withheld" }), NOW)
        .status,
      "ineligible",
    );
    assert.equal(
      prescriptionEligibility(
        prescriptionDoc({ supersededBy: oid(SECOND_PRESCRIPTION_ID) }),
        NOW,
      ).status,
      "ineligible",
    );
    assert.equal(prescriptionEligibility(prescriptionDoc(), NOW).status, null);
  });

  it("derives partial and full dispensing status from recorded totals", () => {
    const partialTotals = new Map([
      [`${PRESCRIPTION_ID}:0`, 4],
    ]);
    const partial = dispensingStatusFor(
      prescriptionDoc({ _id: oid(PRESCRIPTION_ID) }),
      partialTotals,
      NOW,
    );
    assert.equal(partial.status, "partially_dispensed");
    assert.equal(partial.state.items[0].remainingQuantity, 6);

    const fullTotals = new Map([[`${PRESCRIPTION_ID}:0`, 10]]);
    const full = dispensingStatusFor(
      prescriptionDoc({ _id: oid(PRESCRIPTION_ID) }),
      fullTotals,
      NOW,
    );
    assert.equal(full.status, "fully_dispensed");

    const pending = dispensingStatusFor(
      prescriptionDoc({ _id: oid(PRESCRIPTION_ID) }),
      new Map(),
      NOW,
    );
    assert.equal(pending.status, "pending_dispensing");

    const ambiguous = medicationDispensingState(
      prescriptionDoc({
        _id: oid(PRESCRIPTION_ID),
        medications: [medicationDoc({ quantity: "take two" })],
      }),
      new Map(),
    );
    assert.equal(ambiguous.items[0].prescribedQuantity, null);
    assert.equal(ambiguous.allComplete, false);
  });

  it("prefers an exact catalog name when several medicines match", () => {
    const exact = medicineDoc({ _id: oid(OTHER_MEDICINE_ID), name: "Paracetamol" });
    const generic = otherMedicineDoc({
      _id: oid(MEDICINE_ID),
      name: "Acetaminophen",
      normalizedName: "acetaminophen",
      genericName: "Paracetamol",
      normalizedGenericName: "paracetamol",
    });
    assert.equal(
      String(findMatchingMedicine([generic, exact], medicationDoc())._id),
      String(exact._id),
    );
  });

  it("allocates earliest-expiry batches first and respects reservations", () => {
    const first = { _id: oid(BATCH_EARLY_ID), remainingQuantity: 5 };
    const second = { _id: oid(BATCH_LATE_ID), remainingQuantity: 5 };
    const reserved = new Map();
    const result = allocateBatches([first, second], 7, reserved);
    assert.equal(result.remaining, 0);
    assert.deepEqual(
      result.allocations.map((allocation) => allocation.quantity),
      [5, 2],
    );
    const next = allocateBatches([first, second], 4, reserved);
    assert.equal(next.remaining, 1, "already reserved stock cannot be reused");
    assert.deepEqual(
      next.allocations.map((allocation) => allocation.quantity),
      [3],
    );
  });
});

describe("Pharmacy prescription listing and detail", () => {
  it("lists finalized prescriptions with derived dispensing status", async () => {
    await withStubs(
      stubs(
        [Prescription, "find", () => chain([prescriptionDoc()])],
        [
          DispensingRecord,
          "aggregate",
          () =>
            aggregate([
              {
                _id: { prescriptionId: oid(PRESCRIPTION_ID), medicationIndex: 0 },
                quantity: 3,
              },
            ]),
        ],
      ),
      async () => {
        const result = await listPharmacyPrescriptions({
          staffId: STAFF_ID,
          now: NOW,
        });
        assert.equal(result.prescriptions.length, 1);
        const row = result.prescriptions[0];
        assert.equal(row.prescriptionNumber, "RX-20261208-0001");
        assert.equal(row.patient.name, "Alex Patient");
        assert.equal(row.patient.email, undefined);
        assert.equal(row.doctor.name, "Dana Doctor");
        assert.equal(row.dispensingStatus, "partially_dispensed");
        assert.equal(row.dispensedMedicationCount, 1);
      },
    );
  });

  it("filters by derived status and rejects an invalid staff identity", async () => {
    await withStubs(
      stubs(
        [Prescription, "find", () => chain([prescriptionDoc()])],
        [
          DispensingRecord,
          "aggregate",
          () =>
            aggregate([
              {
                _id: { prescriptionId: oid(PRESCRIPTION_ID), medicationIndex: 0 },
                quantity: 10,
              },
            ]),
        ],
      ),
      async () => {
        const fully = await listPharmacyPrescriptions({
          staffId: STAFF_ID,
          status: "fully_dispensed",
          now: NOW,
        });
        assert.equal(fully.prescriptions.length, 1);
        const pending = await listPharmacyPrescriptions({
          staffId: STAFF_ID,
          status: "pending_dispensing",
          now: NOW,
        });
        assert.equal(pending.prescriptions.length, 0);
      },
    );

    await assertRejectsWithStatus(
      listPharmacyPrescriptions({ staffId: "not-an-id", now: NOW }),
      401,
    );
  });

  it("returns medication stock detail without counting expired batches", async () => {
    await withStubs(
      stubs(
        [Prescription, "findById", () => chain(prescriptionDoc())],
        [Medicine, "find", () => chain([medicineDoc()])],
        [
          MedicineBatch,
          "find",
          () =>
            chain([
              batchDoc({
                _id: oid(BATCH_EARLY_ID),
                remainingQuantity: 2,
                expiryDate: FUTURE,
              }),
              batchDoc({
                _id: oid(EXPIRED_BATCH_ID),
                batchNumber: "BATCH-EXPIRED",
                remainingQuantity: 40,
                expiryDate: PAST,
              }),
            ]),
        ],
        [
          DispensingRecord,
          "aggregate",
          () =>
            aggregate([
              {
                _id: { prescriptionId: oid(PRESCRIPTION_ID), medicationIndex: 0 },
                quantity: 1,
              },
            ]),
        ],
        [DispensingRecord, "find", () => chain([])],
      ),
      async () => {
        const detail = await getPharmacyPrescription({
          staffId: STAFF_ID,
          prescriptionId: PRESCRIPTION_ID,
          now: NOW,
        });
        assert.equal(detail.dispensingStatus, "partially_dispensed");
        const item = detail.medications[0];
        assert.equal(item.remainingQuantity, 9);
        assert.equal(item.availableQuantity, 2);
        assert.equal(item.expiredQuantity, 40);
        assert.equal(item.stockStatus, "insufficient_stock");
        assert.equal(item.eligibleBatches.length, 1);
        assert.equal(item.eligibleBatches[0].batchNumber, "BATCH-A");
        assert.equal(detail.canDispense, true);
        assert.equal(detail.patient.email, undefined);
      },
    );
  });

  it("marks unlisted medicines and non-numeric quantities as not dispensable", async () => {
    await withStubs(
      stubs(
        [
          Prescription,
          "findById",
          () =>
            chain(
              prescriptionDoc({
                medications: [
                  medicationDoc({ quantity: "take two" }),
                  medicationDoc({ medicationName: "Amoxicillin", quantity: "6" }),
                ],
              }),
            ),
        ],
        [Medicine, "find", () => chain([])],
        [DispensingRecord, "find", () => chain([])],
      ),
      async () => {
        const detail = await getPharmacyPrescription({
          staffId: STAFF_ID,
          prescriptionId: PRESCRIPTION_ID,
          now: NOW,
        });
        assert.equal(
          detail.medications[0].stockStatus,
          "quantity_not_specified",
        );
        assert.equal(detail.medications[0].canDispense, false);
        assert.equal(
          detail.medications[1].stockStatus,
          "medicine_not_in_inventory",
        );
        assert.equal(detail.medications[1].canDispense, false);
        assert.equal(detail.canDispense, false);
      },
    );
  });

  it("rejects an invalid prescription identifier", async () => {
    await assertRejectsWithStatus(
      getPharmacyPrescription({
        staffId: STAFF_ID,
        prescriptionId: "nope",
        now: NOW,
      }),
      400,
    );
  });
});

describe("Pharmacy dispensing workflow", () => {
  const setupDispense = ({
    prescription = prescriptionDoc(),
    medicines = [medicineDoc()],
    batches = [batchDoc({ remainingQuantity: 50 })],
    totals = [],
    createImpl,
    findOneAndUpdateImpl,
    onInsert,
    alertAggregate = [{ _id: oid(MEDICINE_ID), availableQuantity: 50 }],
  } = {}) => {
    const createdItems = [];
    const insertedRows = [];
    const batchUpdates = [];
    const dispensed = dispensingRecordDoc();
    return stubs(
      [Prescription, "findById", () => chain(prescription)],
      [Medicine, "find", () => chain(medicines)],
      [MedicineBatch, "find", () => chain(batches)],
      [
        DispensingRecord,
        "aggregate",
        () => aggregate(totals),
      ],
      [
        MedicineBatch,
        "findOneAndUpdate",
        findOneAndUpdateImpl ||
          ((filter, update) => {
            batchUpdates.push({ filter, update });
            const source =
              batches.find(
                (batch) => String(batch._id) === String(filter._id),
              ) || batches[0];
            return chain({
              ...source,
              remainingQuantity:
                Number(source?.remainingQuantity || 0) +
                Number(update?.$inc?.remainingQuantity || 0),
            });
          }),
      ],
      [
        DispensingRecord,
        "create",
        createImpl ||
          (async (doc) => {
            createdItems.push(doc);
            return createdDoc(DISPENSING_ID, doc, {
              dispensingNumber: "DSP-20261208-ABCD1234",
            });
          }),
      ],
      [DispensingRecord, "findById", () => chain(dispensed)],
      [
        StockTransaction,
        "insertMany",
        async (docs) => {
          insertedRows.push(...docs);
          if (onInsert) await onInsert(docs);
          return docs;
        },
      ],
      [MedicineBatch, "aggregate", () => aggregate(alertAggregate)],
    );
  };

  it("dispenses a full quantity, decrements stock and records audit and notification", async () => {
    const created = [];
    const inserted = [];
    const activities = [];
    const notifications = [];
    await withStubs(
      setupDispense({
        createImpl: async (doc) => {
          created.push(doc);
          return createdDoc(DISPENSING_ID, doc, {
            dispensingNumber: "DSP-20261208-ABCD1234",
          });
        },
        onInsert: (docs) => {
          inserted.push(...docs);
        },
      }).concat([
        [
          StaffActivity,
          "create",
          async (doc) => {
            activities.push(doc);
            return doc;
          },
        ],
        [
          Notification,
          "create",
          async (doc) => {
            notifications.push(doc);
            return doc;
          },
        ],
      ]),
      async () => {
        const result = await dispensePrescription({
          staffId: STAFF_ID,
          prescriptionId: PRESCRIPTION_ID,
          items: [{ medicationIndex: 0, quantity: 10 }],
          now: NOW,
        });
        assert.equal(result.dispensing.dispensingNumber, "DSP-20261208-ABCD1234");
        assert.equal(created.length, 1);
        assert.equal(created[0].items[0].quantity, 10);
        assert.equal(inserted.length, 1);
        assert.equal(inserted[0].type, STOCK_TRANSACTION_TYPE.DISPENSED);
        assert.ok(
          activities.some(
            (activity) =>
              activity.action ===
              PHARMACY_ACTIVITY_ACTIONS.DISPENSING_COMPLETED,
          ),
        );
        assert.ok(
          notifications.some(
            (notification) =>
              notification.type ===
              NOTIFICATION_TYPES.PRESCRIPTION_FULLY_DISPENSED,
          ),
        );
      },
    );
  });

  it("records a partial dispensing and keeps the remainder", async () => {
    const notifications = [];
    const activities = [];
    await withStubs(
      setupDispense().concat([
        [
          Notification,
          "create",
          async (doc) => {
            notifications.push(doc);
            return doc;
          },
        ],
        [
          StaffActivity,
          "create",
          async (doc) => {
            activities.push(doc);
            return doc;
          },
        ],
      ]),
      async () => {
        await dispensePrescription({
          staffId: STAFF_ID,
          prescriptionId: PRESCRIPTION_ID,
          items: [{ medicationIndex: 0, quantity: 4 }],
          now: NOW,
        });
        assert.ok(
          notifications.some(
            (notification) =>
              notification.type ===
              NOTIFICATION_TYPES.PRESCRIPTION_PARTIALLY_DISPENSED,
          ),
        );
        assert.ok(
          activities.some(
            (activity) =>
              activity.action === PHARMACY_ACTIVITY_ACTIONS.DISPENSING_PARTIAL,
          ),
        );
      },
    );
  });

  it("prevents over-dispensing beyond the remaining prescribed quantity", async () => {
    let updated = 0;
    await withStubs(
      setupDispense({
        totals: [
          {
            _id: { prescriptionId: oid(PRESCRIPTION_ID), medicationIndex: 0 },
            quantity: 8,
          },
        ],
        findOneAndUpdateImpl: () => {
          updated += 1;
          return chain(null);
        },
      }),
      async () => {
        await assertRejectsWithStatus(
          dispensePrescription({
            staffId: STAFF_ID,
            prescriptionId: PRESCRIPTION_ID,
            items: [{ medicationIndex: 0, quantity: 3 }],
            now: NOW,
          }),
          409,
          /only 2 remain/,
        );
        assert.equal(updated, 0);
      },
    );
  });

  it("prevents dispensing draft, cancelled and expired prescriptions", async () => {
    for (const [prescription, pattern] of [
      [prescriptionDoc({ finalizedAt: null }), /not finalized/],
      [prescriptionDoc({ status: "cancelled" }), /cancelled/],
      [prescriptionDoc({ validUntil: PAST }), /valid-until/],
    ]) {
      await withStubs(
        setupDispense({ prescription }),
        async () => {
          await assertRejectsWithStatus(
            dispensePrescription({
              staffId: STAFF_ID,
              prescriptionId: PRESCRIPTION_ID,
              items: [{ medicationIndex: 0, quantity: 1 }],
              now: NOW,
            }),
            409,
            pattern,
          );
        },
      );
    }
  });

  it("refuses non-whole prescribed quantities and client stock references", async () => {
    await withStubs(
      setupDispense({
        prescription: prescriptionDoc({
          medications: [medicationDoc({ quantity: "take two" })],
        }),
      }),
      async () => {
        await assertRejectsWithStatus(
          dispensePrescription({
            staffId: STAFF_ID,
            prescriptionId: PRESCRIPTION_ID,
            items: [{ medicationIndex: 0, quantity: 1 }],
            now: NOW,
          }),
          409,
          /not a dispensable whole number/,
        );
      },
    );
  });

  it("rejects unauthorized medicine substitution", async () => {
    await withStubs(
      setupDispense({ medicines: [otherMedicineDoc()] }),
      async () => {
        await assertRejectsWithStatus(
          dispensePrescription({
            staffId: STAFF_ID,
            prescriptionId: PRESCRIPTION_ID,
            items: [
              { medicationIndex: 0, medicineId: OTHER_MEDICINE_ID, quantity: 1 },
            ],
            now: NOW,
          }),
          409,
          /Substitution is not permitted/,
        );
      },
    );
  });

  it("reports insufficient non-expired stock", async () => {
    await withStubs(
      setupDispense({
        batches: [batchDoc({ remainingQuantity: 2 })],
      }),
      async () => {
        await assertRejectsWithStatus(
          dispensePrescription({
            staffId: STAFF_ID,
            prescriptionId: PRESCRIPTION_ID,
            items: [{ medicationIndex: 0, quantity: 5 }],
            now: NOW,
          }),
          409,
          /Insufficient non-expired stock/,
        );
      },
    );
  });

  it("never allocates or dispenses expired batches", async () => {
    await withStubs(
      setupDispense({
        batches: [
          batchDoc({
            _id: oid(EXPIRED_BATCH_ID),
            remainingQuantity: 100,
            expiryDate: PAST,
          }),
        ],
      }),
      async () => {
        await assertRejectsWithStatus(
          dispensePrescription({
            staffId: STAFF_ID,
            prescriptionId: PRESCRIPTION_ID,
            items: [{ medicationIndex: 0, quantity: 5 }],
            now: NOW,
          }),
          409,
          /Insufficient non-expired stock/,
        );
      },
    );
  });

  it("allocates across batches in earliest-expiry-first order", async () => {
    const created = [];
    const updates = [];
    const batches = [
      batchDoc({
        _id: oid(BATCH_LATE_ID),
        batchNumber: "BATCH-LATE",
        remainingQuantity: 100,
        expiryDate: FUTURE,
      }),
      batchDoc({
        _id: oid(BATCH_EARLY_ID),
        batchNumber: "BATCH-EARLY",
        remainingQuantity: 3,
        expiryDate: NEAR_EXPIRY,
      }),
    ];
    await withStubs(
      setupDispense({
        batches,
        createImpl: async (doc) => {
          created.push(doc);
          return createdDoc(DISPENSING_ID, doc, {
            dispensingNumber: "DSP-20261208-ABCD1234",
          });
        },
        findOneAndUpdateImpl: (filter, update) => {
          updates.push({ filter, update });
          const source = batches.find(
            (batch) => String(batch._id) === String(filter._id),
          );
          return chain({
            ...source,
            remainingQuantity:
              source.remainingQuantity + update.$inc.remainingQuantity,
          });
        },
      }),
      async () => {
        await dispensePrescription({
          staffId: STAFF_ID,
          prescriptionId: PRESCRIPTION_ID,
          items: [{ medicationIndex: 0, quantity: 5 }],
          now: NOW,
        });
        assert.equal(String(updates[0].filter._id), BATCH_EARLY_ID);
        assert.equal(String(updates[1].filter._id), BATCH_LATE_ID);
        assert.deepEqual(
          created[0].items[0].batchAllocations.map(
            (allocation) => allocation.quantity,
          ),
          [3, 2],
        );
      },
    );
  });

  it("compensates earlier batch decrements when a concurrent update fails", async () => {
    const updateOneCalls = [];
    let call = 0;
    const batches = [
      batchDoc({
        _id: oid(BATCH_EARLY_ID),
        remainingQuantity: 3,
        expiryDate: NEAR_EXPIRY,
      }),
      batchDoc({
        _id: oid(BATCH_LATE_ID),
        remainingQuantity: 100,
        expiryDate: FUTURE,
      }),
    ];
    await withStubs(
      setupDispense({
        batches,
        findOneAndUpdateImpl: () => {
          call += 1;
          if (call === 1) {
            return chain({ ...batches[0], remainingQuantity: 0 });
          }
          return chain(null);
        },
      }).concat([
        [
          MedicineBatch,
          "updateOne",
          async (filter, update) => {
            updateOneCalls.push({ filter, update });
            return { modifiedCount: 1 };
          },
        ],
      ]),
      async () => {
        await assertRejectsWithStatus(
          dispensePrescription({
            staffId: STAFF_ID,
            prescriptionId: PRESCRIPTION_ID,
            items: [{ medicationIndex: 0, quantity: 5 }],
            now: NOW,
          }),
          409,
          /changed during dispensing/,
        );
        assert.equal(updateOneCalls.length, 1);
        assert.ok(updateOneCalls[0].update.$inc.remainingQuantity > 0);
      },
    );
  });

  it("returns the existing record for a repeated idempotency key", async () => {
    let updated = 0;
    await withStubs(
      stubs(
        [
          DispensingRecord,
          "findOne",
          () => chain({ _id: oid(DISPENSING_ID), prescriptionId: oid(PRESCRIPTION_ID) }),
        ],
        [DispensingRecord, "findById", () => chain(dispensingRecordDoc())],
        [
          MedicineBatch,
          "findOneAndUpdate",
          () => {
            updated += 1;
            return chain(null);
          },
        ],
      ),
      async () => {
        const result = await dispensePrescription({
          staffId: STAFF_ID,
          prescriptionId: PRESCRIPTION_ID,
          items: [{ medicationIndex: 0, quantity: 10 }],
          idempotencyKey: "repeat-key-001",
          now: NOW,
        });
        assert.equal(result.dispensing.dispensingNumber, "DSP-20261208-ABCD1234");
        assert.equal(updated, 0);
      },
    );
  });

  it("rolls back stock and removes the record when the ledger insert fails", async () => {
    const updateOneCalls = [];
    const deletes = [];
    await withStubs(
      setupDispense({
        onInsert: async () => {
          throw new Error("ledger unavailable");
        },
      }).concat([
        [
          MedicineBatch,
          "updateOne",
          async (filter, update) => {
            updateOneCalls.push({ filter, update });
            return { modifiedCount: 1 };
          },
        ],
        [
          DispensingRecord,
          "deleteOne",
          async (filter) => {
            deletes.push(filter);
            return { deletedCount: 1 };
          },
        ],
      ]),
      async () => {
        await assert.rejects(
          dispensePrescription({
            staffId: STAFF_ID,
            prescriptionId: PRESCRIPTION_ID,
            items: [{ medicationIndex: 0, quantity: 10 }],
            now: NOW,
          }),
          /ledger unavailable/,
        );
        assert.equal(deletes.length, 1);
        assert.equal(updateOneCalls.length, 1, "batch stock is compensated");
        assert.ok(updateOneCalls[0].update.$inc.remainingQuantity > 0);
      },
    );
  });
});

describe("Pharmacy stock management", () => {
  it("receives stock into a new batch and appends a ledger transaction", async () => {
    const batchCreates = [];
    const transactions = [];
    const activities = [];
    await withStubs(
      stubs(
        [Medicine, "findById", () => chain(medicineDoc())],
        [
          MedicineBatch,
          "create",
          async (doc) => {
            batchCreates.push(doc);
            return createdDoc(BATCH_EARLY_ID, doc, { receivedAt: NOW });
          },
        ],
        [
          StockTransaction,
          "create",
          async (doc) => {
            transactions.push(doc);
            return createdDoc(ALERT_ID, doc);
          },
        ],
        [StaffActivity, "create", async (doc) => {
          activities.push(doc);
          return doc;
        }],
        [
          MedicineBatch,
          "aggregate",
          () => aggregate([{ _id: oid(MEDICINE_ID), availableQuantity: 50 }]),
        ],
      ),
      async () => {
        const result = await receiveMedicineStock({
          staffId: STAFF_ID,
          medicineId: MEDICINE_ID,
          batchNumber: "b-100",
          quantity: 20,
          expiryDate: FUTURE.toISOString(),
          now: NOW,
        });
        assert.equal(batchCreates[0].batchNumber, "B-100");
        assert.equal(batchCreates[0].remainingQuantity, 20);
        assert.equal(result.batch.remainingQuantity, 20);
        assert.equal(transactions[0].type, STOCK_TRANSACTION_TYPE.STOCK_RECEIVED);
        assert.equal(transactions[0].quantity, 20);
        assert.equal(transactions[0].batchBalanceAfter, 20);
        assert.ok(
          activities.some(
            (activity) => activity.action === PHARMACY_ACTIVITY_ACTIONS.STOCK_RECEIVED,
          ),
        );
      },
    );
  });

  it("rejects expired receipts, bad manufacturing dates and duplicate batches", async () => {
    await withStubs(
      stubs([Medicine, "findById", () => chain(medicineDoc())]),
      async () => {
        await assertRejectsWithStatus(
          receiveMedicineStock({
            staffId: STAFF_ID,
            medicineId: MEDICINE_ID,
            batchNumber: "B-EXPIRED",
            quantity: 5,
            expiryDate: PAST.toISOString(),
            now: NOW,
          }),
          400,
          /Expired stock/,
        );
        await assertRejectsWithStatus(
          receiveMedicineStock({
            staffId: STAFF_ID,
            medicineId: MEDICINE_ID,
            batchNumber: "B-DATES",
            quantity: 5,
            manufacturingDate: FUTURE.toISOString(),
            expiryDate: NEAR_EXPIRY.toISOString(),
            now: NOW,
          }),
          400,
          /Manufacturing date/,
        );
      },
    );

    await withStubs(
      stubs(
        [Medicine, "findById", () => chain(medicineDoc())],
        [
          MedicineBatch,
          "create",
          async () => {
            const error = new Error("duplicate");
            error.code = 11000;
            throw error;
          },
        ],
      ),
      async () => {
        await assertRejectsWithStatus(
          receiveMedicineStock({
            staffId: STAFF_ID,
            medicineId: MEDICINE_ID,
            batchNumber: "BATCH-A",
            quantity: 5,
            expiryDate: FUTURE.toISOString(),
            now: NOW,
          }),
          409,
          /already exists/,
        );
      },
    );
  });

  it("adjusts stock downward with a reason and appends a ledger row", async () => {
    const transactions = [];
    const batch = batchDoc({ remainingQuantity: 10 });
    await withStubs(
      stubs(
        [MedicineBatch, "findById", () => chain(batch)],
        [Medicine, "findById", () => chain(medicineDoc())],
        [
          MedicineBatch,
          "findOneAndUpdate",
          () => chain({ ...batch, remainingQuantity: 7 }),
        ],
        [
          StockTransaction,
          "create",
          async (doc) => {
            transactions.push(doc);
            return createdDoc(ALERT_ID, doc);
          },
        ],
      ),
      async () => {
        const result = await adjustMedicineStock({
          staffId: STAFF_ID,
          batchId: BATCH_EARLY_ID,
          type: "adjustment_decrease",
          quantity: 3,
          reason: "Damaged packaging",
          now: NOW,
        });
        assert.equal(result.batch.remainingQuantity, 7);
        assert.equal(
          transactions[0].type,
          STOCK_TRANSACTION_TYPE.ADJUSTMENT_DECREASE,
        );
        assert.equal(transactions[0].reason, "Damaged packaging");
      },
    );
  });

  it("prevents negative stock and invalid expired-stock removal", async () => {
    await withStubs(
      stubs(
        [MedicineBatch, "findById", () => chain(batchDoc({ remainingQuantity: 2 }))],
        [Medicine, "findById", () => chain(medicineDoc())],
        [MedicineBatch, "findOneAndUpdate", () => chain(null)],
      ),
      async () => {
        await assertRejectsWithStatus(
          adjustMedicineStock({
            staffId: STAFF_ID,
            batchId: BATCH_EARLY_ID,
            type: "adjustment_decrease",
            quantity: 5,
            reason: "Cycle count correction",
            now: NOW,
          }),
          409,
          /exceeds the remaining quantity/,
        );
      },
    );

    await withStubs(
      stubs(
        [MedicineBatch, "findById", () => chain(batchDoc({ expiryDate: FUTURE }))],
        [Medicine, "findById", () => chain(medicineDoc())],
      ),
      async () => {
        await assertRejectsWithStatus(
          adjustMedicineStock({
            staffId: STAFF_ID,
            batchId: BATCH_EARLY_ID,
            type: "expired_removal",
            quantity: 1,
            reason: "Expired",
            now: NOW,
          }),
          409,
          /only allowed for an expired batch/,
        );
      },
    );
  });
});

describe("Pharmacy medicine catalog", () => {
  it("creates a normalized medicine and rejects duplicates", async () => {
    const activities = [];
    await withStubs(
      stubs(
        [Medicine, "findOne", () => chain(null)],
        [
          Medicine,
          "create",
          async (doc) =>
            createdDoc(
              MEDICINE_ID,
              doc,
              { normalizedName: "paracetamol", createdAt: PAST },
            ),
        ],
        [
          StaffActivity,
          "create",
          async (doc) => {
            activities.push(doc);
            return doc;
          },
        ],
        [
          MedicineBatch,
          "aggregate",
          () => aggregate([{ _id: oid(MEDICINE_ID), availableQuantity: 50 }]),
        ],
      ),
      async () => {
        const result = await createMedicine({
          staffId: STAFF_ID,
          name: "Paracetamol",
          category: "analgesic",
          dosageForm: "tablet",
          unit: "tablet",
          reorderLevel: 10,
          now: NOW,
        });
        assert.equal(result.medicine.name, "Paracetamol");
        assert.ok(
          activities.some(
            (activity) =>
              activity.action === PHARMACY_ACTIVITY_ACTIONS.MEDICINE_CREATED,
          ),
        );
      },
    );

    await withStubs(
      stubs([Medicine, "findOne", () => chain({ _id: oid(OTHER_MEDICINE_ID) })]),
      async () => {
        await assertRejectsWithStatus(
          createMedicine({
            staffId: STAFF_ID,
            name: "Paracetamol",
            category: "analgesic",
            dosageForm: "tablet",
            unit: "tablet",
            reorderLevel: 10,
            now: NOW,
          }),
          409,
          /already exists/,
        );
      },
    );
  });

  it("updates medicines but rejects duplicates and missing records", async () => {
    await withStubs(
      stubs(
        [Medicine, "findById", () => chain(medicineDoc())],
        [Medicine, "findOne", () => chain({ _id: oid(OTHER_MEDICINE_ID) })],
      ),
      async () => {
        await assertRejectsWithStatus(
          updateMedicine({
            staffId: STAFF_ID,
            medicineId: MEDICINE_ID,
            name: "Paracetamol Extra",
            now: NOW,
          }),
          409,
          /already exists/,
        );
      },
    );

    await withStubs(
      stubs([Medicine, "findById", () => chain(null)]),
      async () => {
        await assertRejectsWithStatus(
          updateMedicine({
            staffId: STAFF_ID,
            medicineId: MEDICINE_ID,
            name: "Paracetamol",
            now: NOW,
          }),
          404,
        );
      },
    );
  });

  it("lists medicines with eligible and expired stock separated", async () => {
    await withStubs(
      stubs(
        [Medicine, "find", () => chain([medicineDoc()])],
        [Medicine, "countDocuments", async () => 1],
        [
          MedicineBatch,
          "aggregate",
          () =>
            aggregate([
              {
                _id: oid(MEDICINE_ID),
                availableStock: 7,
                expiredStock: 5,
                batchCount: 2,
              },
            ]),
        ],
      ),
      async () => {
        const result = await listMedicines({
          staffId: STAFF_ID,
          q: "para",
          now: NOW,
        });
        assert.equal(result.medicines.length, 1);
        assert.equal(result.medicines[0].availableStock, 7);
        assert.equal(result.medicines[0].expiredStock, 5);
        assert.equal(result.medicines[0].isLowStock, true);
      },
    );
  });
});

describe("Pharmacy batches and expiry tracking", () => {
  it("filters near-expiry and expired batches on the server", async () => {
    const filters = [];
    await withStubs(
      stubs(
        [
          MedicineBatch,
          "find",
          (filter) => {
            filters.push(filter);
            return chain([]);
          },
        ],
      ),
      async () => {
        await listMedicineBatches({
          staffId: STAFF_ID,
          status: "near_expiry",
          now: NOW,
        });
        await listMedicineBatches({
          staffId: STAFF_ID,
          status: "expired",
          now: NOW,
        });
        assert.ok(filters[0].expiryDate.$gt instanceof Date);
        assert.ok(filters[0].expiryDate.$lte instanceof Date);
        assert.deepEqual(filters[0].remainingQuantity, { $gt: 0 });
        assert.ok(filters[1].expiryDate.$lte instanceof Date);
      },
    );
  });

  it("returns batch status and its append-only movement history", async () => {
    const expired = batchDoc({ expiryDate: PAST, remainingQuantity: 4 });
    await withStubs(
      stubs(
        [MedicineBatch, "findById", () => chain(expired)],
        [
          StockTransaction,
          "find",
          () =>
            chain([
              {
                _id: oid(ALERT_ID),
                medicineId: medicineDoc(),
                batchId: {
                  _id: oid(EXPIRED_BATCH_ID),
                  batchNumber: "BATCH-A",
                  expiryDate: PAST,
                },
                type: "stock_received",
                quantity: 4,
                reason: "Received",
                actorId: { _id: oid(STAFF_ID), fullName: "Priya Pharmacist" },
                batchBalanceAfter: 4,
                createdAt: PAST,
              },
            ]),
        ],
      ),
      async () => {
        const result = await getMedicineBatch({
          staffId: STAFF_ID,
          batchId: EXPIRED_BATCH_ID,
          now: NOW,
        });
        assert.equal(result.batch.status, "expired");
        assert.equal(result.transactions[0].direction, "in");
      },
    );
  });

  it("lists stock movements for the ledger view", async () => {
    await withStubs(
      stubs(
        [
          StockTransaction,
          "find",
          () =>
            chain([
              {
                _id: oid(ALERT_ID),
                medicineId: medicineDoc(),
                batchId: {
                  _id: oid(BATCH_EARLY_ID),
                  batchNumber: "BATCH-A",
                  expiryDate: FUTURE,
                },
                type: "dispensed",
                quantity: 2,
                reason: "Dispensed",
                actorId: { _id: oid(STAFF_ID), fullName: "Priya Pharmacist" },
                batchBalanceAfter: 8,
                createdAt: NOW,
              },
            ]),
        ],
        [StockTransaction, "countDocuments", async () => 1],
      ),
      async () => {
        const result = await listStockTransactions({
          staffId: STAFF_ID,
          now: NOW,
        });
        assert.equal(result.transactions.length, 1);
        assert.equal(result.transactions[0].direction, "out");
        assert.equal(result.pagination.total, 1);
      },
    );
  });
});

describe("Pharmacy low-stock and expiry alerts", () => {
  it("creates a low-stock alert and notification once", async () => {
    const alerts = [];
    const notifications = [];
    const activities = [];
    await withStubs(
      stubs(
        [Medicine, "find", () => chain([medicineDoc({ reorderLevel: 10 })])],
        [
          MedicineBatch,
          "aggregate",
          () => aggregate([{ _id: oid(MEDICINE_ID), availableQuantity: 2 }]),
        ],
        [MedicineBatch, "find", () => chain([])],
        [InventoryAlert, "findOne", () => chain(null)],
        [
          InventoryAlert,
          "create",
          async (doc) => {
            alerts.push(doc);
            return createdDoc(ALERT_ID, doc, { openedAt: NOW });
          },
        ],
        [InventoryAlert, "find", () => chain([])],
        [User, "find", () => chain([{ _id: oid(STAFF_ID) }])],
        [
          Notification,
          "create",
          async (doc) => {
            notifications.push(doc);
            return doc;
          },
        ],
        [
          StaffActivity,
          "create",
          async (doc) => {
            activities.push(doc);
            return doc;
          },
        ],
      ),
      async () => {
        await syncInventoryAlerts({ now: NOW, actorId: STAFF_ID });
        assert.equal(alerts.length, 1);
        assert.equal(alerts[0].type, "low_stock");
        assert.equal(alerts[0].availableQuantity, 2);
        assert.ok(
          notifications.some(
            (notification) => notification.type === NOTIFICATION_TYPES.LOW_STOCK_ALERT,
          ),
        );
        assert.ok(
          activities.some(
            (activity) =>
              activity.action ===
              PHARMACY_ACTIVITY_ACTIONS.LOW_STOCK_ALERT_CREATED,
          ),
        );
      },
    );
  });

  it("creates near-expiry and expired-stock alerts for eligible batches", async () => {
    const alerts = [];
    const medicine = medicineDoc({ reorderLevel: 0 });
    const nearBatch = batchDoc({
      _id: oid(BATCH_EARLY_ID),
      batchNumber: "BATCH-NEAR",
      medicineId: medicine,
      remainingQuantity: 4,
      expiryDate: NEAR_EXPIRY,
    });
    const expiredBatch = batchDoc({
      _id: oid(EXPIRED_BATCH_ID),
      batchNumber: "BATCH-EXPIRED",
      medicineId: medicine,
      remainingQuantity: 6,
      expiryDate: PAST,
    });
    await withStubs(
      stubs(
        [Medicine, "find", () => chain([medicine])],
        [
          MedicineBatch,
          "aggregate",
          () => aggregate([{ _id: oid(MEDICINE_ID), availableQuantity: 4 }]),
        ],
        [MedicineBatch, "find", () => chain([nearBatch, expiredBatch])],
        [InventoryAlert, "findOne", () => chain(null)],
        [
          InventoryAlert,
          "create",
          async (doc) => {
            alerts.push(doc);
            return createdDoc(ALERT_ID, doc, { openedAt: NOW });
          },
        ],
        [InventoryAlert, "find", () => chain([])],
        [User, "find", () => chain([])],
      ),
      async () => {
        const result = await syncInventoryAlerts({ now: NOW });
        assert.equal(result.nearExpiry, 1);
        assert.equal(result.expired, 1);
        const near = alerts.find((alert) => alert.type === "near_expiry");
        const expired = alerts.find((alert) => alert.type === "expired_stock");
        assert.ok(near, "near-expiry alert was created");
        assert.ok(expired, "expired-stock alert was created");
        assert.equal(near.dedupeKey, `near_expiry:${BATCH_EARLY_ID}`);
        assert.equal(expired.dedupeKey, `expired:${EXPIRED_BATCH_ID}`);
        assert.equal(expired.availableQuantity, 6);
      },
    );
  });

  it("deduplicates an unresolved low-stock condition", async () => {
    let created = 0;
    await withStubs(
      stubs(
        [Medicine, "find", () => chain([medicineDoc({ reorderLevel: 10 })])],
        [
          MedicineBatch,
          "aggregate",
          () => aggregate([{ _id: oid(MEDICINE_ID), availableQuantity: 2 }]),
        ],
        [MedicineBatch, "find", () => chain([])],
        [InventoryAlert, "findOne", () => chain({ _id: oid(ALERT_ID) })],
        [
          InventoryAlert,
          "create",
          async (doc) => {
            created += 1;
            return createdDoc(ALERT_ID, doc);
          },
        ],
        [InventoryAlert, "find", () => chain([])],
      ),
      async () => {
        await syncInventoryAlerts({ now: NOW });
        assert.equal(created, 0);
      },
    );
  });

  it("resolves a low-stock alert after replenishment", async () => {
    const notifications = [];
    const resolutions = [];
    await withStubs(
      stubs(
        [Medicine, "find", () => chain([medicineDoc({ reorderLevel: 10 })])],
        [
          MedicineBatch,
          "aggregate",
          () => aggregate([{ _id: oid(MEDICINE_ID), availableQuantity: 50 }]),
        ],
        [MedicineBatch, "find", () => chain([])],
        [
          InventoryAlert,
          "find",
          () =>
            chain([
              {
                _id: oid(ALERT_ID),
                type: "low_stock",
                medicineId: oid(MEDICINE_ID),
                message: "Paracetamol is low on stock.",
              },
            ]),
        ],
        [
          InventoryAlert,
          "findOneAndUpdate",
          (filter, update) => {
            resolutions.push({ filter, update });
            return chain({ _id: oid(ALERT_ID), ...update.$set });
          },
        ],
        [User, "find", () => chain([{ _id: oid(STAFF_ID) }])],
        [
          Notification,
          "create",
          async (doc) => {
            notifications.push(doc);
            return doc;
          },
        ],
      ),
      async () => {
        await syncInventoryAlerts({ now: NOW, actorId: STAFF_ID });
        assert.equal(resolutions.length, 1);
        assert.equal(resolutions[0].update.$set.status, "resolved");
        assert.ok(
          notifications.some(
            (notification) =>
              notification.type === NOTIFICATION_TYPES.LOW_STOCK_RESOLVED,
          ),
        );
      },
    );
  });

  it("lists alerts for the pharmacy dashboard", async () => {
    await withStubs(
      stubs(
        [Medicine, "find", () => chain([])],
        [MedicineBatch, "find", () => chain([])],
        [
          InventoryAlert,
          "find",
          () =>
            chain([
              {
                _id: oid(ALERT_ID),
                type: "low_stock",
                status: "open",
                medicineId: medicineDoc({ reorderLevel: 10 }),
                batchId: null,
                threshold: 10,
                availableQuantity: 2,
                message: "Paracetamol is low on stock.",
                openedAt: PAST,
              },
            ]),
        ],
        [InventoryAlert, "countDocuments", async () => 1],
      ),
      async () => {
        const result = await listInventoryAlerts({
          staffId: STAFF_ID,
          type: "low_stock",
          now: NOW,
        });
        assert.equal(result.alerts.length, 1);
        assert.equal(result.alerts[0].medicine.name, "Paracetamol");
        assert.equal(result.pagination.total, 1);
      },
    );
  });
});

describe("Pharmacy dashboard", () => {
  it("summarizes prescriptions, stock alerts and recent activity", async () => {
    const pending = prescriptionDoc({ _id: oid(PRESCRIPTION_ID) });
    const partial = prescriptionDoc({
      _id: oid(SECOND_PRESCRIPTION_ID),
      prescriptionNumber: "RX-PARTIAL",
    });
    const completed = prescriptionDoc({
      _id: oid(THIRD_PRESCRIPTION_ID),
      prescriptionNumber: "RX-FULL",
    });
    await withStubs(
      stubs(
        [Prescription, "find", () => chain([pending, partial, completed])],
        [
          DispensingRecord,
          "aggregate",
          () =>
            aggregate([
              {
                _id: {
                  prescriptionId: oid(SECOND_PRESCRIPTION_ID),
                  medicationIndex: 0,
                },
                quantity: 2,
              },
              {
                _id: {
                  prescriptionId: oid(THIRD_PRESCRIPTION_ID),
                  medicationIndex: 0,
                },
                quantity: 10,
              },
            ]),
        ],
        [Medicine, "countDocuments", async () => 4],
        [
          MedicineBatch,
          "aggregate",
          () => aggregate([{ _id: oid(MEDICINE_ID), availableQuantity: 50 }]),
        ],
        [MedicineBatch, "find", () => chain([])],
        [InventoryAlert, "find", () => chain([])],
        [
          InventoryAlert,
          "countDocuments",
          async (filter) => {
            if (filter.type === "low_stock") return 2;
            if (filter.type === "near_expiry") return 1;
            if (filter.type === "expired_stock") return 1;
            return 0;
          },
        ],
        [
          DispensingRecord,
          "find",
          () => chain([dispensingRecordDoc()]),
        ],
        [
          StockTransaction,
          "find",
          () =>
            chain([
              {
                _id: oid(ALERT_ID),
                medicineId: medicineDoc(),
                batchId: {
                  _id: oid(BATCH_EARLY_ID),
                  batchNumber: "BATCH-A",
                  expiryDate: FUTURE,
                },
                type: "stock_received",
                quantity: 10,
                direction: "in",
                reason: "Received",
                actorId: { _id: oid(STAFF_ID), fullName: "Priya Pharmacist" },
                batchBalanceAfter: 10,
                createdAt: NOW,
              },
            ]),
        ],
      ),
      async () => {
        const result = await getPharmacyDashboard({
          staffId: STAFF_ID,
          now: NOW,
        });
        assert.equal(result.metrics.pendingPrescriptions, 1);
        assert.equal(result.metrics.partiallyDispensedPrescriptions, 1);
        assert.equal(result.metrics.fullyDispensedPrescriptions, 1);
        assert.equal(result.metrics.totalMedicines, 4);
        assert.equal(result.metrics.lowStockMedicines, 2);
        assert.equal(result.metrics.nearExpiryBatches, 1);
        assert.equal(result.metrics.expiredBatches, 1);
        assert.equal(result.recentDispensings.length, 1);
        assert.equal(result.recentStockTransactions.length, 1);
      },
    );
  });
});

describe("Pharmacy notifications and audit integration", () => {
  it("notifies active pharmacists when a prescription is finalized", async () => {
    const notifications = [];
    await withStubs(
      stubs(
        [User, "find", () => chain([{ _id: oid(STAFF_ID) }])],
        [
          Notification,
          "create",
          async (doc) => {
            notifications.push(doc);
            return doc;
          },
        ],
      ),
      async () => {
        await notifyPrescriptionFinalized({
          prescriptionId: PRESCRIPTION_ID,
          prescriptionNumber: "RX-1",
          patientId: PATIENT_ID,
          doctorId: DOCTOR_ID,
        });
        assert.equal(notifications.length, 1);
        assert.equal(
          notifications[0].type,
          NOTIFICATION_TYPES.PRESCRIPTION_READY_FOR_DISPENSING,
        );
        assert.match(notifications[0].dedupeKey, /prescription-ready:/);
      },
    );
  });

  it("stays harmless when no pharmacist is active", async () => {
    await withStubs(
      stubs(
        [User, "find", () => chain([])],
        [
          Notification,
          "create",
          async () => {
            throw new Error("should not create");
          },
        ],
      ),
      async () => {
        await notifyPrescriptionFinalized({
          prescriptionId: PRESCRIPTION_ID,
          prescriptionNumber: "RX-1",
          patientId: PATIENT_ID,
          doctorId: DOCTOR_ID,
        });
      },
    );
  });
});

describe("Pharmacy API access control", () => {
  it("requires authentication and staff pharmacy permissions", async () => {
    assert.equal(
      (await request(app).get("/api/v1/staff/pharmacy/dashboard")).status,
      401,
    );

    await withSession({ ...patient }, async () => {
      assert.equal(
        (
          await request(app)
            .get("/api/v1/staff/pharmacy/dashboard")
            .set("Cookie", cookie)
        ).status,
        403,
      );
    });

    await withSession(
      staffUser(STAFF_DESIGNATIONS.RECEPTIONIST),
      async () => {
        assert.equal(
          (
            await request(app)
              .get("/api/v1/staff/pharmacy/dashboard")
              .set("Cookie", cookie)
          ).status,
          403,
        );
        assert.equal(
          (
            await request(app)
              .post("/api/v1/staff/pharmacy/medicines")
              .set("Cookie", cookie)
              .send({
                name: "Paracetamol",
                category: "analgesic",
                dosageForm: "tablet",
                unit: "tablet",
                reorderLevel: 10,
              })
          ).status,
          403,
        );
      },
    );
  });

  it("serves the dashboard and prescription endpoints to pharmacists", async () => {
    await withSession(staffUser(STAFF_DESIGNATIONS.PHARMACIST), async () => {
      await withStubs(stubs(), async () => {
        const dashboard = await request(app)
          .get("/api/v1/staff/pharmacy/dashboard")
          .set("Cookie", cookie);
        assert.equal(dashboard.status, 200);
        assert.equal(dashboard.body.data.metrics.totalMedicines, 0);
      });

      await withStubs(
        stubs(
          [Prescription, "find", () => chain([prescriptionDoc()])],
          [
            DispensingRecord,
            "aggregate",
            () =>
              aggregate([
                {
                  _id: {
                    prescriptionId: oid(PRESCRIPTION_ID),
                    medicationIndex: 0,
                  },
                  quantity: 10,
                },
              ]),
          ],
        ),
        async () => {
          const response = await request(app)
            .get("/api/v1/staff/pharmacy/prescriptions")
            .set("Cookie", cookie);
          assert.equal(response.status, 200);
          assert.equal(response.body.data.prescriptions.length, 1);
          assert.equal(
            response.body.data.prescriptions[0].dispensingStatus,
            "fully_dispensed",
          );
        },
      );

      const invalid = await request(app)
        .get("/api/v1/staff/pharmacy/prescriptions/not-an-id")
        .set("Cookie", cookie);
      assert.equal(invalid.status, 400);

      const invalidDispense = await request(app)
        .post(`/api/v1/staff/pharmacy/prescriptions/${PRESCRIPTION_ID}/dispense`)
        .set("Cookie", cookie)
        .send({});
      assert.equal(invalidDispense.status, 400);
    });
  });

  it("creates a medicine through the protected route", async () => {
    await withSession(staffUser(STAFF_DESIGNATIONS.PHARMACIST), async () => {
      await withStubs(
        stubs(
          [Medicine, "findOne", () => chain(null)],
          [
            Medicine,
            "create",
            async (doc) =>
              createdDoc(MEDICINE_ID, doc, {
                normalizedName: "paracetamol",
              }),
          ],
          [
            MedicineBatch,
            "aggregate",
            () => aggregate([{ _id: oid(MEDICINE_ID), availableQuantity: 50 }]),
          ],
        ),
        async () => {
          const response = await request(app)
            .post("/api/v1/staff/pharmacy/medicines")
            .set("Cookie", cookie)
            .send({
              name: "Paracetamol",
              category: "analgesic",
              dosageForm: "tablet",
              unit: "tablet",
              reorderLevel: 10,
            });
          assert.equal(response.status, 201);
          assert.equal(response.body.data.medicine.name, "Paracetamol");
        },
      );
    });
  });

  it("does not expose inventory or other patients' dispensing to patients", async () => {
    await withSession({ ...otherPatient }, async () => {
      for (const path of [
        "/api/v1/staff/pharmacy/prescriptions",
        "/api/v1/staff/pharmacy/medicines",
        "/api/v1/staff/pharmacy/dispensings",
        "/api/v1/staff/pharmacy/alerts",
      ]) {
        assert.equal(
          (await request(app).get(path).set("Cookie", cookie)).status,
          403,
          path,
        );
      }
    });
  });
});
