import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import Payment from "../src/models/Payment.js";
import Session from "../src/models/Session.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();
const paymentId = new mongoose.Types.ObjectId();
const invoiceId = new mongoose.Types.ObjectId();
const appointmentId = new mongoose.Types.ObjectId();

const makeSession = (userId = patientA, role = USER_ROLES.PATIENT) => {
  const original = Session.findOne;
  Session.findOne = () => ({ populate: async () => ({ _id: new mongoose.Types.ObjectId(), expiresAt: new Date(Date.now() + 60_000), userId: { _id: userId, role, status: "active", isEmailVerified: true } }) });
  return { cookie: `${AUTH_CONFIG.cookie.name}=${"b".repeat(64)}`, restore: () => { Session.findOne = original; } };
};

const paymentFixture = (overrides = {}) => ({
  _id: paymentId,
  transactionReference: "TXN-42019",
  patientId: patientA,
  transactionAt: new Date("2026-11-12T09:30:00.000Z"),
  paidAt: new Date("2026-11-12T09:31:00.000Z"),
  amount: 1250,
  currency: "INR",
  paymentMethod: "Card",
  paymentProvider: "ExamplePay",
  status: "successful",
  invoiceId: { _id: invoiceId, invoiceNumber: "INV-204", status: "paid", patientId: patientA },
  appointmentId: { _id: appointmentId, scheduledAt: new Date("2026-11-10T10:00:00.000Z"), type: "in_person", patientId: patientA, doctorId: { _id: new mongoose.Types.ObjectId(), fullName: "Dr Example", role: "doctor" } },
  paymentGatewayReference: "private-gateway-reference",
  rawProviderPayload: { cardToken: "private-token", secret: "private-secret" },
  __v: 4,
  ...overrides,
});

describe("Patient payment history", () => {
  it("requires authentication and patient role", async () => {
    assert.equal((await request(app).get("/api/v1/patients/me/payments")).status, 401);
    const session = makeSession(patientA, USER_ROLES.STAFF);
    try { assert.equal((await request(app).get("/api/v1/patients/me/payments").set("Cookie", session.cookie)).status, 403); }
    finally { session.restore(); }
  });

  it("lists patient-scoped transactions, filters by supported status, sorts newest first and returns approved fields", async () => {
    const originalFind = Payment.find;
    const originalCount = Payment.countDocuments;
    let capturedFilter;
    let sortOrder;
    const populateOptions = [];
    Payment.find = (filter) => {
      capturedFilter = filter;
      const query = {
        select(fields) { assert.match(fields, /transactionReference/); return this; },
        populate(option) { populateOptions.push(option); return this; },
        sort(value) { sortOrder = value; return this; }, skip() { return this; }, limit() { return this; },
        lean: async () => [paymentFixture()],
      };
      return query;
    };
    Payment.countDocuments = async (filter) => { assert.deepEqual(filter, capturedFilter); return 21; };
    const session = makeSession();
    try {
      const rejected = await request(app).get(`/api/v1/patients/me/payments?patientId=${patientB}`).set("Cookie", session.cookie);
      assert.equal(rejected.status, 400);
      const response = await request(app).get("/api/v1/patients/me/payments?page=2&limit=5&status=successful").set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(String(capturedFilter.patientId), patientA.toString());
      assert.equal(capturedFilter.status, "successful");
      assert.deepEqual(sortOrder, { transactionAt: -1, _id: -1 });
      assert.deepEqual(response.body.data.pagination, { page: 2, limit: 5, total: 21, totalPages: 5 });
      assert.deepEqual(response.body.data.payments[0], {
        id: String(paymentId), transactionReference: "TXN-42019", transactionDate: "2026-11-12T09:30:00.000Z", amount: 1250, currency: "INR", paymentMethod: "Card", paymentProvider: "ExamplePay", status: "successful",
        invoice: { id: String(invoiceId), invoiceNumber: "INV-204", status: "paid" },
        appointment: { id: String(appointmentId), scheduledAt: "2026-11-10T10:00:00.000Z", type: "in_person", providerName: "Dr Example" },
      });
      assert.equal(populateOptions[0].match.patientId, patientA.toString());
      assert.deepEqual(populateOptions[0].match.status.$in, ["issued", "unpaid", "partially_paid", "paid", "overdue", "cancelled", "refunded"]);
      const json = JSON.stringify(response.body);
      assert.equal(json.includes("private-gateway-reference"), false);
      assert.equal(json.includes("private-token"), false);
      assert.equal(json.includes("__v"), false);
      assert.equal(json.includes("patientA"), false);
    } finally { session.restore(); Payment.find = originalFind; Payment.countDocuments = originalCount; }
  });

  it("validates pagination and transaction statuses", async () => {
    const session = makeSession();
    try {
      for (const query of ["?page=0", "?limit=51", "?status=unknown", "?status=all&patientId=abc"]) {
        assert.equal((await request(app).get(`/api/v1/patients/me/payments${query}`).set("Cookie", session.cookie)).status, 400, query);
      }
    } finally { session.restore(); }
  });

  it("returns a valid empty history and zero result count", async () => {
    const originalFind = Payment.find;
    const originalCount = Payment.countDocuments;
    Payment.find = () => ({ select() { return this; }, populate() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; }, lean: async () => [] });
    Payment.countDocuments = async () => 0;
    const session = makeSession();
    try {
      const response = await request(app).get("/api/v1/patients/me/payments").set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.payments, []);
      assert.deepEqual(response.body.data.pagination, { page: 1, limit: 10, total: 0, totalPages: 0 });
    } finally { session.restore(); Payment.find = originalFind; Payment.countDocuments = originalCount; }
  });

  it("returns a patient-scoped payment detail with refund data and safe failure text only", async () => {
    const original = Payment.findOne;
    let capturedFilter;
    let selectedFields;
    const populateOptions = [];
    Payment.findOne = (filter) => {
      capturedFilter = filter;
      return { select(fields) { selectedFields = fields; return this; }, populate(value) { populateOptions.push(value); return this; }, lean: async () => paymentFixture({ status: "partially_refunded", refundAmount: 300, refundedAt: new Date("2026-11-14T00:00:00.000Z"), originalTransactionReference: "TXN-ORIGINAL", patientSafeFailureMessage: "Bearer private-token see https://internal.example/error" }) };
    };
    const session = makeSession();
    try {
      const response = await request(app).get(`/api/v1/patients/me/payments/${paymentId}`).set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(String(capturedFilter._id), String(paymentId));
      assert.equal(String(capturedFilter.patientId), patientA.toString());
      assert.match(selectedFields, /patientSafeFailureMessage/);
      assert.deepEqual(response.body.data.payment.refund, { amount: 300, refundedAt: "2026-11-14T00:00:00.000Z", originalTransactionReference: "TXN-ORIGINAL", status: "partially_refunded" });
      assert.equal(response.body.data.payment.failureMessage, null, "failure explanation is only serialized for failed payments");
      assert.equal(JSON.stringify(response.body).includes("private-token"), false);
      assert.equal(JSON.stringify(response.body).includes("private-secret"), false);
      assert.ok(populateOptions[0].match.patientId);
    } finally { session.restore(); Payment.findOne = original; }
  });

  it("sanitizes approved failed-payment explanations and does not count failures as successful summaries", async () => {
    const original = Payment.findOne;
    Payment.findOne = () => ({ select() { return this; }, populate() { return this; }, lean: async () => paymentFixture({ status: "failed", paidAt: null, patientSafeFailureMessage: "Payment could not be completed.\nContact support at https://help.example and Bearer abc.secret" }) });
    const session = makeSession();
    try {
      const response = await request(app).get(`/api/v1/patients/me/payments/${paymentId}`).set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(response.body.data.payment.status, "failed");
      assert.equal(response.body.data.payment.failureMessage, "Payment could not be completed. Contact support at [link removed] and [authentication detail removed]");
      assert.equal(response.body.data.payment.paidAt, null);
    } finally { session.restore(); Payment.findOne = original; }
  });

  it("returns 404 for another patient's payment and 400 for an invalid ID", async () => {
    const original = Payment.findOne;
    Payment.findOne = () => ({ select() { return this; }, populate() { return this; }, lean: async () => null });
    const session = makeSession();
    try {
      assert.equal((await request(app).get(`/api/v1/patients/me/payments/${patientB}`).set("Cookie", session.cookie)).status, 404);
      assert.equal((await request(app).get("/api/v1/patients/me/payments/nope").set("Cookie", session.cookie)).status, 400);
    } finally { session.restore(); Payment.findOne = original; }
  });
});

describe("Payment schema and financial integrity", () => {
  it("returns status counts from only the authenticated patient's payment records", async () => {
    const original = Payment.aggregate;
    let capturedPipeline;
    Payment.aggregate = (pipeline) => { capturedPipeline = pipeline; return { exec: async () => [
      { _id: "successful", count: 2, latestTransactionAt: new Date("2026-11-20T12:00:00.000Z") },
      { _id: "pending", count: 1, latestTransactionAt: new Date("2026-11-21T12:00:00.000Z") },
      { _id: "processing", count: 2, latestTransactionAt: new Date("2026-11-22T12:00:00.000Z") },
      { _id: "failed", count: 3, latestTransactionAt: new Date("2026-11-19T12:00:00.000Z") },
      { _id: "cancelled", count: 1, latestTransactionAt: new Date("2026-11-18T12:00:00.000Z") },
      { _id: "refunded", count: 1, latestTransactionAt: new Date("2026-11-17T12:00:00.000Z") },
      { _id: "partially_refunded", count: 2, latestTransactionAt: new Date("2026-11-16T12:00:00.000Z") },
    ] }; };
    const session = makeSession();
    try {
      assert.equal((await request(app).get("/api/v1/patients/me/payments/status-summary?patientId=foreign").set("Cookie", session.cookie)).status, 400);
      const response = await request(app).get("/api/v1/patients/me/payments/status-summary").set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.summary, {
        counts: { pending: 1, processing: 2, successful: 2, failed: 3, cancelled: 1, refunded: 1, partially_refunded: 2 },
        totalTransactions: 12,
        latestTransactionAt: "2026-11-22T12:00:00.000Z",
      });
      assert.equal(String(capturedPipeline[0].$match.patientId), patientA.toString());
      assert.deepEqual(capturedPipeline[0].$match.status.$in, ["pending", "processing", "successful", "failed", "cancelled", "refunded", "partially_refunded"]);
      assert.deepEqual(capturedPipeline[1].$group, { _id: "$status", count: { $sum: 1 }, latestTransactionAt: { $max: "$transactionAt" } });
      assert.equal("amountTotals" in response.body.data.summary, false);
      assert.equal(JSON.stringify(response.body).includes("invoice"), false);
    } finally { session.restore(); Payment.aggregate = original; }
  });

  it("returns zero counts and no latest date for an empty history", async () => {
    const original = Payment.aggregate;
    Payment.aggregate = () => ({ exec: async () => [] });
    const session = makeSession();
    try {
      const response = await request(app).get("/api/v1/patients/me/payments/status-summary").set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.summary.counts, { pending: 0, processing: 0, successful: 0, failed: 0, cancelled: 0, refunded: 0, partially_refunded: 0 });
      assert.equal(response.body.data.summary.totalTransactions, 0);
      assert.equal(response.body.data.summary.latestTransactionAt, null);
    } finally { session.restore(); Payment.aggregate = original; }
  });

  it("protects payment status summary from unauthenticated and non-patient access", async () => {
    assert.equal((await request(app).get("/api/v1/patients/me/payments/status-summary")).status, 401);
    const session = makeSession(patientA, USER_ROLES.ADMIN);
    try { assert.equal((await request(app).get("/api/v1/patients/me/payments/status-summary").set("Cookie", session.cookie)).status, 403); }
    finally { session.restore(); }
  });

  it("validates currency and lifecycle statuses without creating transaction data", async () => {
    const valid = { transactionReference: "TXN-1", patientId: patientA, amount: 10, currency: "EUR", status: "successful", transactionAt: new Date("2026-01-01") };
    assert.equal(await new Payment(valid).validate().then(() => true, () => false), true);
    assert.equal(await new Payment({ ...valid, currency: "EU" }).validate().then(() => true, () => false), false);
    assert.equal(await new Payment({ ...valid, status: "complete" }).validate().then(() => true, () => false), false);
    assert.equal(await new Payment({ ...valid, amount: -1 }).validate().then(() => true, () => false), false);
  });

  it("uses stored transaction amount and currency independently and reports unsuccessful statuses as records only", async () => {
    const original = Payment.find;
    const originalCount = Payment.countDocuments;
    const records = [paymentFixture({ amount: 100, currency: "USD", status: "successful" }), paymentFixture({ _id: new mongoose.Types.ObjectId(), transactionReference: "TXN-2", amount: 5000, currency: "JPY", status: "failed" }), paymentFixture({ _id: new mongoose.Types.ObjectId(), transactionReference: "TXN-3", amount: 20, currency: "USD", status: "pending" })];
    Payment.find = () => ({ select() { return this; }, populate() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; }, lean: async () => records });
    Payment.countDocuments = async () => records.length;
    const session = makeSession();
    try {
      const response = await request(app).get("/api/v1/patients/me/payments").set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.payments.map(({ amount, currency, status }) => ({ amount, currency, status })), [
        { amount: 100, currency: "USD", status: "successful" },
        { amount: 5000, currency: "JPY", status: "failed" },
        { amount: 20, currency: "USD", status: "pending" },
      ]);
      assert.equal(response.body.data.successfulTotals, undefined, "no misleading mixed-currency or status-agnostic total is produced");
    } finally { session.restore(); Payment.find = original; Payment.countDocuments = originalCount; }
  });
});
