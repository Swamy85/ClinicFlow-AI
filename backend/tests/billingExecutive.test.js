import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import Consultation from "../src/models/Consultation.js";
import Invoice from "../src/models/Invoice.js";
import LabOrder from "../src/models/LabOrder.js";
import LabTestPrice from "../src/models/LabTestPrice.js";
import Notification from "../src/models/Notification.js";
import Payment from "../src/models/Payment.js";
import Refund from "../src/models/Refund.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  BILLING_ACTIVITY_ACTIONS,
  BILLING_REFUND_RESERVING_STATUSES,
  BILLING_REFUND_STATUS,
} from "../src/constants/billing.js";
import { NOTIFICATION_TYPES } from "../src/constants/notification.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../src/constants/roles.js";
import { STAFF_ACTIVITY_CATEGORY } from "../src/constants/staff.js";
import {
  approveBillingRefund,
  billingServiceInternal,
  cancelBillingInvoice,
  completeBillingRefund,
  createBillingInvoice,
  failBillingRefund,
  getBillingDashboard,
  getBillingInvoiceDocument,
  getBillingPaymentReceipt,
  listBillingInvoices,
  listConsultationCharges,
  listLabCharges,
  processBillingRefund,
  recordBillingPayment,
  rejectBillingRefund,
  requestBillingRefund,
} from "../src/services/billing.service.js";
import {
  billingInvoiceCreateSchema,
  billingInvoiceListQuerySchema,
  billingPaymentCreateSchema,
  billingRefundCreateSchema,
} from "../src/validators/billing.validators.js";

const STAFF_ID = "64e000000000000000000101";
const COORDINATOR_ID = "64e000000000000000000102";
const RECEPTIONIST_ID = "64e000000000000000000103";
const PATIENT_ID = "64e000000000000000000201";
const OTHER_PATIENT_ID = "64e000000000000000000202";
const DOCTOR_ID = "64e000000000000000000301";
const APPOINTMENT_ID = "64e000000000000000000401";
const ORDER_ID = "64e000000000000000000501";
const TEST_ID = "64e000000000000000000502";
const INVOICE_ID = "64e000000000000000000601";
const PAYMENT_ID = "64e000000000000000000701";
const REFUND_ID = "64e000000000000000000801";

const oid = (value) => new mongoose.Types.ObjectId(value);
const PAST = new Date("2026-11-01T09:00:00.000Z");
const FUTURE = new Date("2099-01-01T00:00:00.000Z");
const cookie = `${AUTH_CONFIG.cookie.name}=${"c".repeat(64)}`;

const staffUser = (designation, id = STAFF_ID) => ({
  _id: oid(id),
  fullName: "Billing Staff",
  email: "billing@example.test",
  role: USER_ROLES.STAFF,
  designation,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
});

const withSession = async (user, callback) => {
  const original = Session.findOne;
  Session.findOne = () => ({
    populate: async () => ({
      _id: "billing-session",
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

const patient = {
  _id: oid(PATIENT_ID),
  fullName: "Alex Patient",
  email: "alex.patient@example.test",
  phone: "9876543210",
  role: USER_ROLES.PATIENT,
  status: ACCOUNT_STATUS.ACTIVE,
};

const doctor = {
  _id: oid(DOCTOR_ID),
  fullName: "Dana Doctor",
  role: USER_ROLES.DOCTOR,
  designation: "Physician",
  doctorProfile: {
    consultationFees: [
      { type: "in_person", amount: 800, currency: "INR" },
      { type: "video", amount: 500, currency: "INR" },
    ],
  },
};

const appointment = {
  _id: oid(APPOINTMENT_ID),
  patientId: oid(PATIENT_ID),
  doctorId: oid(DOCTOR_ID),
  scheduledAt: PAST,
  completedAt: PAST,
  type: "in_person",
  status: "completed",
};

const labTest = {
  _id: oid(TEST_ID),
  testName: "Complete Blood Count",
  testCode: "CBC",
  sampleType: "blood",
  instructions: "Fasting not required",
};

const labOrder = {
  _id: oid(ORDER_ID),
  orderNumber: "LAB-0001",
  patientId: oid(PATIENT_ID),
  doctorId: oid(DOCTOR_ID),
  appointmentId: oid(APPOINTMENT_ID),
  consultationId: null,
  tests: [labTest],
  priority: "routine",
  status: "completed",
  createdAt: PAST,
};

const invoiceDocument = (overrides = {}) => ({
  _id: oid(INVOICE_ID),
  invoiceNumber: "INV-20261101-ABCD1234",
  patientId: patient,
  appointmentId: { ...appointment, doctorId: doctor },
  consultationId: null,
  labOrderIds: [],
  issuedAt: PAST,
  dueDate: FUTURE,
  items: [
    {
      description: "In-person consultation - Dana Doctor",
      quantity: 1,
      unitPrice: 1000,
      lineTotal: 1000,
      sourceType: "consultation",
      sourceId: oid(APPOINTMENT_ID),
      testId: null,
    },
  ],
  subtotal: 1000,
  total: 1000,
  amountPaid: 0,
  refundedAmount: 0,
  balance: 1000,
  currency: "INR",
  status: "unpaid",
  notes: "",
  recordedBy: { _id: oid(STAFF_ID), fullName: "Billing Staff" },
  issuedBy: null,
  cancelledBy: null,
  cancellationReason: "",
  history: [],
  createdAt: PAST,
  updatedAt: PAST,
  ...overrides,
});

const paymentDocument = (overrides = {}) => ({
  _id: oid(PAYMENT_ID),
  receiptNumber: "RCPT-20261101-AAAA1111",
  transactionReference: "TXN-20261101-AAAA1111",
  patientId: patient,
  invoiceId: {
    _id: oid(INVOICE_ID),
    invoiceNumber: "INV-20261101-ABCD1234",
    status: "partially_paid",
    subtotal: 1000,
    total: 1000,
    amountPaid: 400,
    refundedAmount: 0,
    balance: 600,
    currency: "INR",
    patientId: oid(PATIENT_ID),
    issuedAt: PAST,
    dueDate: FUTURE,
  },
  amount: 400,
  currency: "INR",
  paymentMethod: "cash",
  paymentProvider: "manual",
  status: "successful",
  transactionAt: PAST,
  paidAt: PAST,
  refundAmount: 0,
  notes: "",
  recordedBy: { _id: oid(STAFF_ID), fullName: "Billing Staff" },
  ...overrides,
});

const refundDocument = (overrides = {}) => ({
  _id: oid(REFUND_ID),
  refundNumber: "RFD-20261101-BBBB2222",
  paymentId: {
    _id: oid(PAYMENT_ID),
    receiptNumber: "RCPT-20261101-AAAA1111",
    transactionReference: "TXN-20261101-AAAA1111",
    amount: 1000,
    currency: "INR",
    status: "successful",
  },
  invoiceId: {
    _id: oid(INVOICE_ID),
    invoiceNumber: "INV-20261101-ABCD1234",
    status: "partially_paid",
    total: 1000,
    balance: 600,
    currency: "INR",
  },
  patientId: patient,
  amount: 300,
  currency: "INR",
  reason: "Duplicate payment collected at the counter.",
  status: BILLING_REFUND_STATUS.PENDING_APPROVAL,
  requestedBy: { _id: oid(STAFF_ID), fullName: "Billing Staff" },
  requestedAt: PAST,
  approvedBy: null,
  approvedAt: null,
  rejectedBy: null,
  rejectedAt: null,
  rejectionReason: "",
  processedBy: null,
  processedAt: null,
  processingReference: "",
  completedBy: null,
  completedAt: null,
  completionReference: "",
  failedBy: null,
  failedAt: null,
  failureReason: "",
  history: [],
  createdAt: PAST,
  updatedAt: PAST,
  ...overrides,
});

const notifications = [];
const activities = [];
const baseNotificationStubs = () => [
  [Notification, "create", async (value) => {
    notifications.push(value);
    return value;
  }],
  [StaffActivity, "create", async (value) => {
    activities.push(value);
    return value;
  }],
];

const resetCaptures = () => {
  notifications.length = 0;
  activities.length = 0;
};

const invoiceDetailsStubs = () => [
  [Invoice, "findById", () => chain(invoiceDocument())],
  [Payment, "find", () => chain([])],
  [Refund, "find", () => chain([])],
];

describe("Billing Executive access control", () => {
  it("requires authentication, staff role and the billing view permission", async () => {
    resetCaptures();
    assert.equal((await request(app).get("/api/v1/staff/billing/patients")).status, 401);

    await withSession({ ...patient, _id: oid(PATIENT_ID) }, async () => {
      assert.equal(
        (await request(app).get("/api/v1/staff/billing/patients").set("Cookie", cookie)).status,
        403,
      );
    });

    await withSession(
      staffUser(STAFF_DESIGNATIONS.RECEPTIONIST, RECEPTIONIST_ID),
      async () => {
        assert.equal(
          (await request(app)
            .get("/api/v1/staff/billing/patients")
            .set("Cookie", cookie)).status,
          403,
        );
      },
    );

    await withSession(staffUser(STAFF_DESIGNATIONS.BILLING_EXECUTIVE), async () => {
      await withStubs(
        [
          [User, "find", () => chain([patient])],
          [User, "countDocuments", async () => 1],
        ],
        async () => {
          const response = await request(app)
            .get("/api/v1/staff/billing/patients?q=alex")
            .set("Cookie", cookie);
          assert.equal(response.status, 200);
          assert.equal(response.body.data.patients[0].name, "Alex Patient");
        },
      );
    });
  });

  it("separates refund approval, refund request and payment recording permissions", async () => {
    await withSession(staffUser(STAFF_DESIGNATIONS.BILLING_EXECUTIVE), async () => {
      const approval = await request(app)
        .post(`/api/v1/staff/billing/refunds/${REFUND_ID}/approve`)
        .set("Cookie", cookie)
        .send({});
      assert.equal(approval.status, 403, "billing executive cannot approve refunds");

      await withStubs(
        [
          [Payment, "findById", () => chain(null)],
          [Refund, "findById", () => ({ lean: async () => null })],
        ],
        async () => {
          const requestRefund = await request(app)
            .post("/api/v1/staff/billing/refunds")
            .set("Cookie", cookie)
            .send({
              paymentId: PAYMENT_ID,
              amount: 100,
              reason: "Customer request",
            });
          assert.equal(requestRefund.status, 404, "billing executive can request a refund");
        },
      );
    });

    await withSession(staffUser(STAFF_DESIGNATIONS.CLINIC_COORDINATOR, COORDINATOR_ID), async () => {
      const payment = await request(app)
        .post(`/api/v1/staff/billing/invoices/${INVOICE_ID}/payments`)
        .set("Cookie", cookie)
        .send({ amount: 100, paymentMethod: "cash" });
      assert.equal(payment.status, 403, "coordinator cannot record payments");

      const refundRequest = await request(app)
        .post("/api/v1/staff/billing/refunds")
        .set("Cookie", cookie)
        .send({ paymentId: PAYMENT_ID, amount: 100, reason: "Customer request" });
      assert.equal(refundRequest.status, 403, "coordinator cannot request refunds");

      await withStubs(
        [
          [Refund, "findById", () => ({ lean: async () => null })],
        ],
        async () => {
          const approval = await request(app)
            .post(`/api/v1/staff/billing/refunds/${REFUND_ID}/approve`)
            .set("Cookie", cookie)
            .send({});
          assert.equal(approval.status, 404, "coordinator can reach refund approval");
        },
      );
    });
  });
});

describe("Billing request validation and money safety", () => {
  it("rejects client-supplied totals, statuses and balances", () => {
    const valid = {
      patientId: PATIENT_ID,
      items: [{ description: "Procedure", quantity: 1, unitPrice: 250.5 }],
    };
    assert.equal(billingInvoiceCreateSchema.safeParse(valid).success, true);
    for (const extra of [
      { total: 1 },
      { subtotal: 1 },
      { discount: 10 },
      { status: "paid" },
      { balance: 0 },
    ]) {
      assert.equal(
        billingInvoiceCreateSchema.safeParse({ ...valid, ...extra }).success,
        false,
        JSON.stringify(extra),
      );
    }
    assert.equal(
      billingInvoiceCreateSchema.safeParse({
        ...valid,
        items: [{ description: "Procedure", quantity: 1, unitPrice: 10.123 }],
      }).success,
      false,
      "unit price must use at most two decimals",
    );
  });

  it("validates payments and refund reasons", () => {
    assert.equal(
      billingPaymentCreateSchema.safeParse({
        amount: 100,
        paymentMethod: "cash",
      }).success,
      true,
    );
    assert.equal(
      billingPaymentCreateSchema.safeParse({ amount: 0, paymentMethod: "cash" }).success,
      false,
    );
    assert.equal(
      billingPaymentCreateSchema.safeParse({ amount: 100, paymentMethod: "crypto" }).success,
      false,
    );
    assert.equal(
      billingRefundCreateSchema.safeParse({
        paymentId: PAYMENT_ID,
        amount: 100,
      }).success,
      false,
      "refund reason is required",
    );
    assert.equal(
      billingInvoiceListQuerySchema.safeParse({ status: "unknown" }).success,
      false,
    );
  });
});

describe("Invoice creation and calculation", () => {
  it("calculates manual invoice totals on the backend and records audit history", async () => {
    resetCaptures();
    let createdPayload = null;
    let createAttempts = 0;
    await withStubs(
      [
        [User, "findOne", () => chain(patient)],
        [Invoice, "find", () => chain([])],
        [Invoice, "create", async (payload) => {
          createAttempts += 1;
          createdPayload = payload;
          if (createAttempts === 1) {
            const error = new Error("duplicate");
            error.code = 11000;
            error.keyPattern = { invoiceNumber: 1 };
            throw error;
          }
          return { _id: oid(INVOICE_ID), ...payload };
        }],
        ...invoiceDetailsStubs(),
        ...baseNotificationStubs(),
      ],
      async () => {
        const result = await createBillingInvoice({
          staffId: STAFF_ID,
          patientId: PATIENT_ID,
          items: [
            { description: "Dressing", quantity: 2, unitPrice: 300.25 },
            { description: "Injection", quantity: 1, unitPrice: 50 },
          ],
          notes: "Counter invoice",
        });
        assert.equal(result.invoice.invoiceNumber.startsWith("INV-"), true);
        assert.equal(result.invoice.amountPaid, 0);
        assert.equal(result.invoice.balance, 1000);
      },
    );

    assert.equal(createAttempts, 2, "unique invoice number generation retries");
    assert.equal(createdPayload.subtotal, 650.5);
    assert.equal(createdPayload.total, 650.5);
    assert.equal(createdPayload.balance, 650.5);
    assert.equal(createdPayload.status, "draft");
    assert.equal(createdPayload.currency, "INR");
    assert.equal(createdPayload.items[0].lineTotal, 600.5);
    assert.equal(createdPayload.items[0].sourceType, "manual");
    assert.equal(
      activities.some(
        (activity) =>
          activity.category === STAFF_ACTIVITY_CATEGORY.BILLING &&
          activity.action === BILLING_ACTIVITY_ACTIONS.INVOICE_CREATED,
      ),
      true,
    );
  });

  it("creates consultation charges from the doctor pricing configuration", async () => {
    resetCaptures();
    let createdPayload = null;
    await withStubs(
      [
        [User, "findOne", (filter) => chain(filter.role === USER_ROLES.PATIENT ? patient : doctor)],
        [Appointment, "findOne", () => chain(appointment)],
        [Consultation, "findOne", () => chain(null)],
        [Invoice, "find", () => chain([])],
        [Invoice, "create", async (payload) => {
          createdPayload = payload;
          return { _id: oid(INVOICE_ID), ...payload };
        }],
        ...invoiceDetailsStubs(),
        ...baseNotificationStubs(),
      ],
      async () => {
        await createBillingInvoice({
          staffId: STAFF_ID,
          patientId: PATIENT_ID,
          appointmentId: APPOINTMENT_ID,
          issue: true,
        });
      },
    );

    assert.equal(createdPayload.items.length, 1);
    assert.equal(createdPayload.items[0].unitPrice, 800);
    assert.equal(createdPayload.items[0].lineTotal, 800);
    assert.equal(createdPayload.items[0].sourceType, "consultation");
    assert.equal(
      createdPayload.items[0].chargeKey,
      `consultation:${APPOINTMENT_ID}`,
    );
    assert.equal(createdPayload.total, 800);
    assert.equal(createdPayload.status, "unpaid");
    assert.equal(
      notifications.some((notification) => notification.type === NOTIFICATION_TYPES.INVOICE_ISSUED),
      true,
    );
  });

  it("prevents duplicate consultation billing", async () => {
    resetCaptures();
    let createCalled = false;
    await withStubs(
      [
        [User, "findOne", (filter) => chain(filter.role === USER_ROLES.PATIENT ? patient : doctor)],
        [Appointment, "findOne", () => chain(appointment)],
        [Consultation, "findOne", () => chain(null)],
        [Invoice, "find", () =>
          chain([
            {
              invoiceNumber: "INV-EXISTING",
              items: [{ chargeKey: `consultation:${APPOINTMENT_ID}` }],
            },
          ])],
        [Invoice, "create", async () => {
          createCalled = true;
          return {};
        }],
        ...invoiceDetailsStubs(),
        ...baseNotificationStubs(),
      ],
      async () => {
        await assert.rejects(
          createBillingInvoice({
            staffId: STAFF_ID,
            patientId: PATIENT_ID,
            appointmentId: APPOINTMENT_ID,
          }),
          (error) => error.statusCode === 409 && /already invoiced/i.test(error.message),
        );
      },
    );
    assert.equal(createCalled, false);
  });

  it("surfaces missing consultation pricing instead of inventing a fee", async () => {
    const noFeeDoctor = {
      ...doctor,
      doctorProfile: { consultationFees: [{ type: "video", amount: 500, currency: "INR" }] },
    };
    await withStubs(
      [
        [User, "findOne", (filter) => chain(filter.role === USER_ROLES.PATIENT ? patient : noFeeDoctor)],
        [Appointment, "findOne", () => chain(appointment)],
        [Consultation, "findOne", () => chain(null)],
        [Invoice, "find", () => chain([])],
      ],
      async () => {
        await assert.rejects(
          createBillingInvoice({
            staffId: STAFF_ID,
            patientId: PATIENT_ID,
            appointmentId: APPOINTMENT_ID,
          }),
          (error) =>
            error.statusCode === 409 &&
            /pricing configuration is required/i.test(error.message),
        );
      },
    );
  });
});

describe("Consultation and laboratory charge catalogs", () => {
  it("lists consultation charges with configured fees and billed state", async () => {
    await withStubs(
      [
        [Appointment, "find", () =>
          chain([
            {
              ...appointment,
              patientId: patient,
              doctorId: doctor,
            },
          ])],
        [Appointment, "countDocuments", async () => 1],
        [Consultation, "find", () => chain([])],
        [Invoice, "find", () => chain([])],
      ],
      async () => {
        const result = await listConsultationCharges({ patientId: PATIENT_ID });
        assert.equal(result.consultations.length, 1);
        assert.equal(result.consultations[0].fee, 800);
        assert.equal(result.consultations[0].pricingConfigured, true);
        assert.equal(result.consultations[0].billed, false);
        assert.equal(result.consultations[0].doctor.name, "Dana Doctor");
      },
    );
  });

  it("marks consultation pricing as required when no fee is configured", async () => {
    const noFeeDoctor = {
      ...doctor,
      doctorProfile: { consultationFees: [{ type: "video", amount: 500, currency: "INR" }] },
    };
    await withStubs(
      [
        [Appointment, "find", () =>
          chain([{ ...appointment, patientId: patient, doctorId: noFeeDoctor }])],
        [Appointment, "countDocuments", async () => 1],
        [Consultation, "find", () => chain([])],
        [Invoice, "find", () => chain([])],
      ],
      async () => {
        const result = await listConsultationCharges({ patientId: PATIENT_ID });
        assert.equal(result.consultations[0].pricingConfigured, false);
        assert.equal(result.consultations[0].fee, null);
      },
    );
  });

  it("lists laboratory charges from configuration and exposes missing prices", async () => {
    const price = {
      testCode: "CBC",
      testName: "Complete Blood Count",
      normalizedName: "complete blood count",
      amount: 250,
      currency: "INR",
      active: true,
    };
    await withStubs(
      [
        [LabOrder, "find", () => chain([{ ...labOrder, patientId: patient, doctorId: doctor }])],
        [LabOrder, "countDocuments", async () => 1],
        [LabTestPrice, "find", () => chain([price])],
        [Invoice, "find", () => chain([])],
      ],
      async () => {
        const result = await listLabCharges({ patientId: PATIENT_ID });
        assert.equal(result.orders[0].tests[0].price, 250);
        assert.equal(result.orders[0].tests[0].pricingConfigured, true);
        assert.equal(result.orders[0].pricingRequired, false);
      },
    );

    await withStubs(
      [
        [LabOrder, "find", () => chain([{ ...labOrder, patientId: patient, doctorId: doctor }])],
        [LabOrder, "countDocuments", async () => 1],
        [LabTestPrice, "find", () => chain([])],
        [Invoice, "find", () => chain([])],
      ],
      async () => {
        const result = await listLabCharges({ patientId: PATIENT_ID });
        assert.equal(result.orders[0].tests[0].pricingConfigured, false);
        assert.equal(result.orders[0].tests[0].price, null);
        assert.equal(result.orders[0].pricingRequired, true);
      },
    );
  });

  it("creates laboratory charges from configured prices and rejects missing prices", async () => {
    let createdPayload = null;
    const price = {
      testCode: "CBC",
      testName: "Complete Blood Count",
      normalizedName: "complete blood count",
      amount: 250.75,
      currency: "INR",
      active: true,
    };
    await withStubs(
      [
        [User, "findOne", () => chain(patient)],
        [LabOrder, "find", () => chain([labOrder])],
        [LabTestPrice, "find", () => chain([price])],
        [Invoice, "find", () => chain([])],
        [Invoice, "create", async (payload) => {
          createdPayload = payload;
          return { _id: oid(INVOICE_ID), ...payload };
        }],
        ...invoiceDetailsStubs(),
        ...baseNotificationStubs(),
      ],
      async () => {
        await createBillingInvoice({
          staffId: STAFF_ID,
          patientId: PATIENT_ID,
          labTests: [{ orderId: ORDER_ID, testId: TEST_ID }],
        });
      },
    );
    assert.equal(createdPayload.items[0].unitPrice, 250.75);
    assert.equal(createdPayload.items[0].sourceType, "lab_test");
    assert.equal(createdPayload.items[0].chargeKey, `lab:${ORDER_ID}:${TEST_ID}`);
    assert.equal(createdPayload.labOrderIds.length, 1);

    let createCalled = false;
    await withStubs(
      [
        [User, "findOne", () => chain(patient)],
        [LabOrder, "find", () => chain([labOrder])],
        [LabTestPrice, "find", () => chain([])],
        [Invoice, "find", () => chain([])],
        [Invoice, "create", async () => {
          createCalled = true;
          return {};
        }],
      ],
      async () => {
        await assert.rejects(
          createBillingInvoice({
            staffId: STAFF_ID,
            patientId: PATIENT_ID,
            labTests: [{ orderId: ORDER_ID, testId: TEST_ID }],
          }),
          (error) =>
            error.statusCode === 409 &&
            /pricing configuration is required/i.test(error.message),
        );
      },
    );
    assert.equal(createCalled, false);
  });

  it("prevents duplicate laboratory billing", async () => {
    let createCalled = false;
    await withStubs(
      [
        [User, "findOne", () => chain(patient)],
        [LabOrder, "find", () => chain([labOrder])],
        [LabTestPrice, "find", () =>
          chain([
            {
              testCode: "CBC",
              normalizedName: "complete blood count",
              amount: 250,
              currency: "INR",
              active: true,
            },
          ])],
        [Invoice, "find", () =>
          chain([
            {
              invoiceNumber: "INV-EXISTING",
              items: [{ chargeKey: `lab:${ORDER_ID}:${TEST_ID}` }],
            },
          ])],
        [Invoice, "create", async () => {
          createCalled = true;
          return {};
        }],
      ],
      async () => {
        await assert.rejects(
          createBillingInvoice({
            staffId: STAFF_ID,
            patientId: PATIENT_ID,
            labTests: [{ orderId: ORDER_ID, testId: TEST_ID }],
          }),
          (error) => error.statusCode === 409,
        );
      },
    );
    assert.equal(createCalled, false);
  });
});

describe("Payment recording", () => {
  const paymentStubs = ({
    reservedInvoice,
    invoice = invoiceDocument(),
    payment = paymentDocument(),
    reserve = true,
  }) => {
    const captures = {
      payment: null,
      invoiceUpdate: null,
      reserveCondition: null,
      reserveOptions: null,
    };
    return {
      captures,
      stubs: [
        [Payment, "findOne", () => chain(null)],
        [Invoice, "findById", () => chain(invoice)],
        [Invoice, "findOneAndUpdate", (filter, update, options) => {
          captures.reserveCondition = filter;
          captures.reserveOptions = options;
          return {
            lean: async () => (reserve ? reservedInvoice : null),
          };
        }],
        [Payment, "create", async (payload) => {
          captures.payment = payload;
          return { _id: oid(PAYMENT_ID), ...payload };
        }],
        [Invoice, "updateOne", async (filter, update) => {
          captures.invoiceUpdate = { filter, update };
          return { acknowledged: true };
        }],
        [Payment, "findById", () => chain(payment)],
        [Refund, "find", () => chain([])],
        [Refund, "aggregate", () => aggregate([])],
        ...baseNotificationStubs(),
      ],
    };
  };

  it("records a partial payment, recalculates the invoice and creates a receipt", async () => {
    resetCaptures();
    const reserved = invoiceDocument({ amountPaid: 400, balance: 600, status: "unpaid" });
    const { captures, stubs } = paymentStubs({ reservedInvoice: reserved });
    await withStubs(stubs, async () => {
      const result = await recordBillingPayment({
        staffId: STAFF_ID,
        invoiceId: INVOICE_ID,
        amount: 400,
        paymentMethod: "cash",
        transactionReference: "TX-100",
      });
      assert.equal(result.payment.amount, 400);
      assert.equal(result.payment.status, "successful");
    });
    assert.equal(captures.payment.amount, 400);
    assert.equal(captures.payment.paymentProvider, "manual");
    assert.match(captures.payment.receiptNumber, /^RCPT-/);
    assert.equal(captures.reserveCondition.status.$in.includes("unpaid"), true);
    assert.equal(captures.reserveOptions.updatePipeline, true);
    assert.equal(captures.invoiceUpdate.update.$set.status, "partially_paid");
    assert.equal(
      notifications.some(
        (notification) => notification.type === NOTIFICATION_TYPES.PAYMENT_RECORDED,
      ),
      true,
    );
    assert.equal(
      activities.some(
        (activity) => activity.action === BILLING_ACTIVITY_ACTIONS.PAYMENT_RECORDED,
      ),
      true,
    );
  });

  it("records a full payment and marks the invoice paid", async () => {
    resetCaptures();
    const reserved = invoiceDocument({
      amountPaid: 1000,
      balance: 0,
      status: "unpaid",
      paidAt: null,
    });
    const { captures, stubs } = paymentStubs({
      reservedInvoice: reserved,
      invoice: invoiceDocument(),
      payment: paymentDocument({ amount: 1000 }),
    });
    await withStubs(stubs, async () => {
      await recordBillingPayment({
        staffId: STAFF_ID,
        invoiceId: INVOICE_ID,
        amount: 1000,
        paymentMethod: "upi",
      });
    });
    assert.equal(captures.invoiceUpdate.update.$set.status, "paid");
    assert.ok(captures.invoiceUpdate.update.$set.paidAt instanceof Date);
    assert.equal(
      notifications.some(
        (notification) => notification.type === NOTIFICATION_TYPES.INVOICE_PAID,
      ),
      true,
    );
  });

  it("rejects overpayment and prevents duplicate payment requests", async () => {
    let paymentCreated = false;
    await withStubs(
      [
        [Payment, "findOne", () => chain(null)],
        [Invoice, "findById", () => chain(invoiceDocument({ balance: 100, total: 1000, amountPaid: 900 }))],
        [Invoice, "findOneAndUpdate", () => ({ lean: async () => null })],
        [Payment, "create", async () => {
          paymentCreated = true;
          return {};
        }],
        ...baseNotificationStubs(),
      ],
      async () => {
        await assert.rejects(
          recordBillingPayment({
            staffId: STAFF_ID,
            invoiceId: INVOICE_ID,
            amount: 200,
            paymentMethod: "cash",
          }),
          (error) => error.statusCode === 409 && /exceeds/i.test(error.message),
        );
      },
    );
    assert.equal(paymentCreated, false);

    let duplicateCreateCalled = false;
    await withStubs(
      [
        [Payment, "findOne", () => chain({ _id: oid(PAYMENT_ID), invoiceId: oid(INVOICE_ID) })],
        [Payment, "findById", () => chain(paymentDocument())],
        [Refund, "find", () => chain([])],
        [Refund, "aggregate", () => aggregate([])],
        [Payment, "create", async () => {
          duplicateCreateCalled = true;
          return {};
        }],
      ],
      async () => {
        const result = await recordBillingPayment({
          staffId: STAFF_ID,
          invoiceId: INVOICE_ID,
          amount: 400,
          paymentMethod: "cash",
          idempotencyKey: "payment-retry-0001",
        });
        assert.equal(result.payment.id, PAYMENT_ID);
      },
    );
    assert.equal(duplicateCreateCalled, false);
  });

  it("rejects duplicate transaction references and concurrent overpayment reservations", async () => {
    let paymentCreated = false;
    await withStubs(
      [
        [Payment, "findOne", () => chain({ _id: oid(PAYMENT_ID) })],
        [Invoice, "findById", () => chain(invoiceDocument())],
        [Payment, "create", async () => {
          paymentCreated = true;
          return {};
        }],
      ],
      async () => {
        await assert.rejects(
          recordBillingPayment({
            staffId: STAFF_ID,
            invoiceId: INVOICE_ID,
            amount: 400,
            paymentMethod: "cash",
            transactionReference: "TX-DUPLICATE",
          }),
          (error) => error.statusCode === 409 && /transaction reference/i.test(error.message),
        );
      },
    );
    assert.equal(paymentCreated, false);

    await withStubs(
      [
        [Payment, "findOne", () => chain(null)],
        [Invoice, "findById", () =>
          chain(invoiceDocument({ amountPaid: 900, balance: 100, total: 1000 }))],
        [Invoice, "findOneAndUpdate", () => ({ lean: async () => null })],
        [Payment, "create", async () => {
          paymentCreated = true;
          return {};
        }],
      ],
      async () => {
        await assert.rejects(
          recordBillingPayment({
            staffId: STAFF_ID,
            invoiceId: INVOICE_ID,
            amount: 100,
            paymentMethod: "cash",
          }),
          (error) => error.statusCode === 409 && /exceeds/i.test(error.message),
        );
      },
    );
    assert.equal(paymentCreated, false);
  });
});

describe("Refund workflow", () => {
  const requestStubs = ({ reservedTotal = 0, reservedStatuses = null } = {}) => {
    const captures = { refund: null, aggregateMatch: null };
    return {
      captures,
      stubs: [
        [Payment, "findById", () =>
          chain({
            _id: oid(PAYMENT_ID),
            patientId: oid(PATIENT_ID),
            invoiceId: oid(INVOICE_ID),
            amount: 1000,
            currency: "INR",
            status: "successful",
            refundAmount: 0,
          })],
        [Invoice, "findOne", () => chain(invoiceDocument())],
        [Refund, "aggregate", (pipeline) => {
          captures.aggregateMatch = pipeline[0].$match;
          return aggregate(
            reservedTotal > 0
              ? [{ _id: oid(PAYMENT_ID), total: reservedTotal }]
              : [],
          );
        }],
        [Refund, "create", async (payload) => {
          captures.refund = payload;
          return { _id: oid(REFUND_ID), ...payload };
        }],
        [Refund, "findById", () => chain(refundDocument())],
        [User, "find", () => chain([{ _id: oid(COORDINATOR_ID) }])],
        ...baseNotificationStubs(),
      ],
    };
  };

  it("requests a refund, reserves it for approval and notifies approvers", async () => {
    resetCaptures();
    const { captures, stubs } = requestStubs();
    await withStubs(stubs, async () => {
      const result = await requestBillingRefund({
        staffId: STAFF_ID,
        paymentId: PAYMENT_ID,
        amount: 300,
        reason: "Duplicate payment collected at the counter.",
      });
      assert.equal(result.refund.status, BILLING_REFUND_STATUS.PENDING_APPROVAL);
    });
    assert.equal(captures.refund.amount, 300);
    assert.equal(captures.refund.status, BILLING_REFUND_STATUS.PENDING_APPROVAL);
    assert.equal(
      captures.aggregateMatch.status.$in.includes(BILLING_REFUND_STATUS.PENDING_APPROVAL),
      true,
    );
    assert.equal(
      captures.aggregateMatch.status.$in.includes(BILLING_REFUND_STATUS.FAILED),
      false,
    );
    assert.equal(
      notifications.some(
        (notification) => notification.type === NOTIFICATION_TYPES.REFUND_REQUESTED,
      ),
      true,
    );
    assert.equal(
      activities.some(
        (activity) => activity.action === BILLING_ACTIVITY_ACTIONS.REFUND_REQUESTED,
      ),
      true,
    );
  });

  it("rejects refunds above the eligible amount, including pending refunds", async () => {
    let refundCreated = false;
    const { stubs } = requestStubs({ reservedTotal: 900 });
    await withStubs(
      [
        ...stubs,
        [Refund, "create", async () => {
          refundCreated = true;
          return {};
        }],
      ],
      async () => {
        await assert.rejects(
          requestBillingRefund({
            staffId: STAFF_ID,
            paymentId: PAYMENT_ID,
            amount: 200,
            reason: "Customer request",
          }),
          (error) => error.statusCode === 409 && /exceeds/i.test(error.message),
        );
      },
    );
    assert.equal(refundCreated, false);
  });

  it("prevents self-approval and keeps approval separate from completion", async () => {
    let paymentUpdated = false;
    let invoiceUpdated = false;
    await withStubs(
      [
        [Refund, "findById", () =>
          chain(refundDocument({ requestedBy: oid(STAFF_ID) }))],
      ],
      async () => {
        await assert.rejects(
          approveBillingRefund({ staffId: STAFF_ID, refundId: REFUND_ID }),
          (error) => error.statusCode === 409 && /cannot approve/i.test(error.message),
        );
      },
    );

    let current = refundDocument({ requestedBy: oid(STAFF_ID) });
    await withStubs(
      [
        [Refund, "findById", () => chain(current)],
        [Refund, "findOneAndUpdate", () => ({
          lean: async () => {
            current = refundDocument({
              status: BILLING_REFUND_STATUS.APPROVED,
              approvedBy: { _id: oid(COORDINATOR_ID) },
              approvedAt: PAST,
              requestedBy: oid(STAFF_ID),
            });
            return current;
          },
        })],
        [Payment, "findOneAndUpdate", async () => {
          paymentUpdated = true;
          return {};
        }],
        [Invoice, "findOneAndUpdate", async () => {
          invoiceUpdated = true;
          return {};
        }],
        ...baseNotificationStubs(),
      ],
      async () => {
        const result = await approveBillingRefund({
          staffId: COORDINATOR_ID,
          refundId: REFUND_ID,
        });
        assert.equal(result.refund.status, BILLING_REFUND_STATUS.APPROVED);
      },
    );
    assert.equal(paymentUpdated, false, "approval must not claim money was transferred");
    assert.equal(invoiceUpdated, false, "approval must not alter invoice balances");
  });

  it("rejects a refund request with a reason and moves approved refunds to processing", async () => {
    let current = refundDocument({ status: BILLING_REFUND_STATUS.PENDING_APPROVAL });
    await withStubs(
      [
        [Refund, "findById", () => chain(current)],
        [Refund, "findOneAndUpdate", () => ({
          lean: async () => {
            current = refundDocument({
              status: BILLING_REFUND_STATUS.REJECTED,
              rejectedBy: { _id: oid(COORDINATOR_ID) },
              rejectedAt: PAST,
              rejectionReason: "Payment was valid.",
            });
            return current;
          },
        })],
        ...baseNotificationStubs(),
      ],
      async () => {
        const result = await rejectBillingRefund({
          staffId: COORDINATOR_ID,
          refundId: REFUND_ID,
          reason: "Payment was valid.",
        });
        assert.equal(result.refund.status, BILLING_REFUND_STATUS.REJECTED);
      },
    );

    current = refundDocument({ status: BILLING_REFUND_STATUS.APPROVED });
    await withStubs(
      [
        [Refund, "findById", () => chain(current)],
        [Refund, "findOneAndUpdate", () => ({
          lean: async () => {
            current = refundDocument({
              status: BILLING_REFUND_STATUS.PROCESSING,
              processedBy: { _id: oid(STAFF_ID) },
              processedAt: PAST,
            });
            return current;
          },
        })],
        ...baseNotificationStubs(),
      ],
      async () => {
        const result = await processBillingRefund({
          staffId: STAFF_ID,
          refundId: REFUND_ID,
          reference: "BANK-REF-1",
        });
        assert.equal(result.refund.status, BILLING_REFUND_STATUS.PROCESSING);
      },
    );
  });

  it("requires an actual reference and a processing refund before completion", async () => {
    let paymentUpdated = false;
    await withStubs(
      [
        [Refund, "findById", () => chain(refundDocument({ status: BILLING_REFUND_STATUS.PROCESSING }))],
        [Payment, "findOneAndUpdate", async () => {
          paymentUpdated = true;
          return {};
        }],
      ],
      async () => {
        await assert.rejects(
          completeBillingRefund({
            staffId: STAFF_ID,
            refundId: REFUND_ID,
            reference: "",
          }),
          (error) => error.statusCode === 400,
        );
      },
    );
    assert.equal(paymentUpdated, false);

    await withStubs(
      [
        [Refund, "findById", () => chain(refundDocument({ status: BILLING_REFUND_STATUS.APPROVED }))],
      ],
      async () => {
        await assert.rejects(
          completeBillingRefund({
            staffId: STAFF_ID,
            refundId: REFUND_ID,
            reference: "BANK-REF-1",
          }),
          (error) => error.statusCode === 409,
        );
      },
    );
  });

  it("completes a processing refund, updates payment and invoice balances, and audits it", async () => {
    resetCaptures();
    let paymentPipeline = null;
    let paymentOptions = null;
    let invoicePipeline = null;
    let invoiceOptions = null;
    let invoiceStatusUpdate = null;
    let current = refundDocument({ status: BILLING_REFUND_STATUS.PROCESSING });
    await withStubs(
      [
        [Refund, "findById", () => chain(current)],
        [Payment, "findOneAndUpdate", (filter, pipeline, options) => {
          paymentPipeline = pipeline;
          paymentOptions = options;
          return {
            lean: async () =>
              paymentDocument({ refundAmount: 300, status: "partially_refunded" }),
          };
        }],
        [Invoice, "findOneAndUpdate", (filter, pipeline, options) => {
          invoicePipeline = pipeline;
          invoiceOptions = options;
          return {
            lean: async () =>
              invoiceDocument({
                amountPaid: 1000,
                refundedAmount: 300,
                balance: 300,
                status: "unpaid",
              }),
          };
        }],
        [Invoice, "updateOne", async (filter, update) => {
          invoiceStatusUpdate = update;
          return { acknowledged: true };
        }],
        [Refund, "findOneAndUpdate", () => ({
          lean: async () => {
            current = refundDocument({
              status: BILLING_REFUND_STATUS.COMPLETED,
              completedBy: { _id: oid(STAFF_ID) },
              completedAt: PAST,
              completionReference: "BANK-REF-1",
            });
            return current;
          },
        })],
        ...baseNotificationStubs(),
      ],
      async () => {
        const result = await completeBillingRefund({
          staffId: STAFF_ID,
          refundId: REFUND_ID,
          reference: "BANK-REF-1",
        });
        assert.equal(result.refund.status, BILLING_REFUND_STATUS.COMPLETED);
      },
    );
    assert.ok(Array.isArray(paymentPipeline));
    assert.ok(Array.isArray(invoicePipeline));
    assert.equal(paymentOptions.updatePipeline, true);
    assert.equal(invoiceOptions.updatePipeline, true);
    assert.equal(invoiceStatusUpdate.$set.status, "partially_paid");
    assert.equal(
      notifications.some(
        (notification) => notification.type === NOTIFICATION_TYPES.REFUND_COMPLETED,
      ),
      true,
    );
    assert.equal(
      activities.some(
        (activity) => activity.action === BILLING_ACTIVITY_ACTIONS.REFUND_COMPLETED,
      ),
      true,
    );
  });

  it("records failed refund processing without changing payment or invoice balances", async () => {
    resetCaptures();
    let paymentUpdated = false;
    let invoiceUpdated = false;
    let current = refundDocument({ status: BILLING_REFUND_STATUS.PROCESSING });
    await withStubs(
      [
        [Refund, "findById", () => chain(current)],
        [Refund, "findOneAndUpdate", () => ({
          lean: async () => {
            current = refundDocument({
              status: BILLING_REFUND_STATUS.FAILED,
              failedBy: { _id: oid(STAFF_ID) },
              failedAt: PAST,
              failureReason: "Bank rejected the transfer.",
            });
            return current;
          },
        })],
        [Payment, "findOneAndUpdate", async () => {
          paymentUpdated = true;
          return {};
        }],
        [Invoice, "findOneAndUpdate", async () => {
          invoiceUpdated = true;
          return {};
        }],
        ...baseNotificationStubs(),
      ],
      async () => {
        const result = await failBillingRefund({
          staffId: STAFF_ID,
          refundId: REFUND_ID,
          reason: "Bank rejected the transfer.",
        });
        assert.equal(result.refund.status, BILLING_REFUND_STATUS.FAILED);
      },
    );
    assert.equal(paymentUpdated, false);
    assert.equal(invoiceUpdated, false);
    assert.equal(
      activities.some(
        (activity) => activity.action === BILLING_ACTIVITY_ACTIONS.REFUND_FAILED,
      ),
      true,
    );
  });
});

describe("Outstanding payments and dashboard", () => {
  it("lists only collectible outstanding invoices with due-date sorting", async () => {
    let capturedFilter = null;
    let capturedSort = null;
    await withStubs(
      [
        [Invoice, "find", (filter) => {
          capturedFilter = filter;
          return {
            select() { return this; },
            populate() { return this; },
            sort(value) { capturedSort = value; return this; },
            skip() { return this; },
            limit() { return this; },
            lean: async () => [],
          };
        }],
        [Invoice, "countDocuments", async () => 0],
      ],
      async () => {
        await listBillingInvoices({
          staffId: STAFF_ID,
          outstandingOnly: true,
          status: "all",
          sort: "dueDate",
          order: "asc",
        });
      },
    );
    assert.deepEqual(capturedFilter.status.$in, ["unpaid", "partially_paid", "overdue"]);
    assert.deepEqual(capturedSort, { dueDate: 1, _id: 1 });
  });

  it("calculates paid, partial and fully refunded balances consistently", () => {
    const paid = billingServiceInternal.deriveInvoiceStatus({
      status: "unpaid",
      total: 1000,
      amountPaid: 1000,
      refundedAmount: 0,
      balance: 0,
      dueDate: FUTURE,
    });
    assert.equal(paid, "paid");

    const partial = billingServiceInternal.deriveInvoiceStatus({
      status: "unpaid",
      total: 1000,
      amountPaid: 1000,
      refundedAmount: 400,
      balance: 400,
      dueDate: FUTURE,
    });
    assert.equal(partial, "partially_paid");
    assert.equal(
      billingServiceInternal.invoiceBalance({
        total: 1000,
        amountPaid: 1000,
        refundedAmount: 400,
        balance: 400,
      }),
      400,
    );

    const refunded = billingServiceInternal.deriveInvoiceStatus({
      status: "unpaid",
      total: 1000,
      amountPaid: 1000,
      refundedAmount: 1000,
      balance: 1000,
      dueDate: FUTURE,
    });
    assert.equal(refunded, "refunded");

    const pendingRefund = billingServiceInternal.deriveInvoiceStatus({
      status: "partially_paid",
      total: 1000,
      amountPaid: 500,
      refundedAmount: 0,
      balance: 500,
      dueDate: FUTURE,
    });
    assert.equal(pendingRefund, "partially_paid", "pending refunds do not reduce paid value");
  });

  it("returns operational metrics and hides pending refund requests without approval permission", async () => {
    let refundFilters = [];
    await withStubs(
      [
        [Invoice, "aggregate", () =>
          aggregate([
            {
              totalInvoices: 4,
              totalInvoiced: 4000,
              totalCollected: 2500,
              totalOutstanding: 1500,
              partiallyPaidInvoices: 1,
              overdueInvoices: 1,
              paidInvoices: 2,
              refundedInvoices: 0,
            },
          ])],
        [Payment, "find", () => chain([paymentDocument()])],
        [Refund, "find", (filter) => {
          refundFilters.push(filter);
          return chain([]);
        }],
        [StaffActivity, "find", () => chain([])],
      ],
      async () => {
        const result = await getBillingDashboard({
          staffId: STAFF_ID,
          canApproveRefunds: false,
        });
        assert.equal(result.metrics.totalOutstanding, 1500);
        assert.equal(result.metrics.pendingRefundRequests, null);
        assert.equal(result.pendingRefundRequests.length, 0);
      },
    );
    assert.equal(
      refundFilters.some((filter) => filter.status === BILLING_REFUND_STATUS.PENDING_APPROVAL),
      false,
    );

    refundFilters = [];
    await withStubs(
      [
        [Invoice, "aggregate", () => aggregate([{ totalInvoices: 0 }])],
        [Payment, "find", () => chain([])],
        [Refund, "find", (filter) => {
          refundFilters.push(filter);
          return chain([]);
        }],
        [StaffActivity, "find", () => chain([])],
      ],
      async () => {
        await getBillingDashboard({
          staffId: COORDINATOR_ID,
          canApproveRefunds: true,
        });
      },
    );
    assert.equal(
      refundFilters.some((filter) => filter.status === BILLING_REFUND_STATUS.PENDING_APPROVAL),
      true,
    );
  });

  it("blocks cancellation when payments have not been refunded", async () => {
    await withStubs(
      [
        [Invoice, "findOneAndUpdate", () => ({ populate() { return this; }, lean: async () => null })],
        [Invoice, "findById", () =>
          chain({ status: "partially_paid", amountPaid: 500, refundedAmount: 0 })],
      ],
      async () => {
        await assert.rejects(
          cancelBillingInvoice({
            staffId: STAFF_ID,
            invoiceId: INVOICE_ID,
            reason: "Patient requested cancellation.",
          }),
          (error) => error.statusCode === 409 && /refunded/i.test(error.message),
        );
      },
    );
  });
});

describe("Receipts, documents and patient privacy", () => {
  it("limits receipts to completed refunds and hides internal staff notes", async () => {
    let refundFilter = null;
    await withStubs(
      [
        [Payment, "findById", () => chain(paymentDocument({ refundAmount: 300 }))],
        [Refund, "find", (filter) => {
          refundFilter = filter;
          return chain([
            {
              _id: oid(REFUND_ID),
              refundNumber: "RFD-1",
              amount: 300,
              currency: "INR",
              status: BILLING_REFUND_STATUS.COMPLETED,
              completionReference: "BANK-REF-1",
              completedAt: PAST,
            },
          ]);
        }],
      ],
      async () => {
        const receipt = await getBillingPaymentReceipt({
          staffId: STAFF_ID,
          paymentId: PAYMENT_ID,
        });
        assert.equal(receipt.refunds.length, 1);
        assert.equal(receipt.refunds[0].completionReference, "BANK-REF-1");
        assert.equal(receipt.payment.netAmount, 100);
        assert.equal(JSON.stringify(receipt).includes("rejectionReason"), false);
        assert.equal(JSON.stringify(receipt).includes("history"), false);
      },
    );
    assert.equal(refundFilter.status, BILLING_REFUND_STATUS.COMPLETED);
  });

  it("requires a real invoice document and staff access for document links", async () => {
    await withStubs(
      [
        [Invoice, "findById", () => chain({ document: undefined })],
      ],
      async () => {
        await assert.rejects(
          getBillingInvoiceDocument({ staffId: STAFF_ID, invoiceId: INVOICE_ID }),
          (error) => error.statusCode === 404,
        );
      },
    );
  });

  it("keeps the refund reservation statuses explicit and excludes failed refunds", () => {
    assert.deepEqual(BILLING_REFUND_RESERVING_STATUSES, [
      BILLING_REFUND_STATUS.REQUESTED,
      BILLING_REFUND_STATUS.PENDING_APPROVAL,
      BILLING_REFUND_STATUS.APPROVED,
      BILLING_REFUND_STATUS.PROCESSING,
    ]);
    assert.equal(
      BILLING_REFUND_RESERVING_STATUSES.includes(BILLING_REFUND_STATUS.FAILED),
      false,
    );
    assert.equal(
      BILLING_REFUND_RESERVING_STATUSES.includes(BILLING_REFUND_STATUS.REJECTED),
      false,
    );
  });

  it("does not expose another patient's records through the patient portal", async () => {
    const originalFind = Invoice.find;
    const originalCount = Invoice.countDocuments;
    let capturedFilter = null;
    Invoice.find = (filter) => {
      capturedFilter = filter;
      return {
        select() { return this; },
        populate() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => [],
      };
    };
    Invoice.countDocuments = async () => 0;
    try {
      await withSession(
        { ...patient, _id: oid(OTHER_PATIENT_ID), isEmailVerified: true },
        async () => {
        const response = await request(app)
          .get(`/api/v1/patients/me/invoices?patientId=${PATIENT_ID}`)
          .set("Cookie", cookie);
        assert.equal(response.status, 400, "strict query rejects a foreign patient selector");
        const valid = await request(app)
          .get("/api/v1/patients/me/invoices")
          .set("Cookie", cookie);
        assert.equal(valid.status, 200);
        },
      );
    } finally {
      Invoice.find = originalFind;
      Invoice.countDocuments = originalCount;
    }
    assert.equal(String(capturedFilter.patientId), OTHER_PATIENT_ID);
  });
});
