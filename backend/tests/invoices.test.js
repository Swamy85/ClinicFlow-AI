import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import Invoice from "../src/models/Invoice.js";
import Session from "../src/models/Session.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();
const invoiceId = new mongoose.Types.ObjectId();
const makeSession = (userId = patientA, role = USER_ROLES.PATIENT) => {
  const original = Session.findOne;
  Session.findOne = () => ({ populate: async () => ({ _id: new mongoose.Types.ObjectId(), expiresAt: new Date(Date.now() + 60_000), userId: { _id: userId, role, status: "active", isEmailVerified: true } }) });
  return { cookie: `${AUTH_CONFIG.cookie.name}=${"a".repeat(64)}`, restore: () => { Session.findOne = original; } };
};

const invoiceFixture = (overrides = {}) => ({
  _id: invoiceId,
  invoiceNumber: "INV-1042",
  patientId: patientA,
  issuedAt: new Date("2026-11-01T00:00:00.000Z"),
  dueDate: new Date("2026-11-20T00:00:00.000Z"),
  currency: "INR",
  status: "issued",
  subtotal: 1000,
  total: 1000,
  items: [{ description: "Consultation", quantity: 1, unitPrice: 1000, lineTotal: 1000, internalCode: "secret" }],
  taxes: [{ name: "Tax", amount: 0, internalCode: "secret" }],
  discount: { amount: 0, description: "Courtesy" },
  document: { provider: "cloudinary", publicId: "private/invoices/1042", version: 1, format: "pdf" },
  internalPaymentToken: "must-not-leak",
  __v: 7,
  ...overrides,
});

describe("Patient invoice access", () => {
  it("requires authentication and patient role", async () => {
    assert.equal((await request(app).get("/api/v1/patients/me/invoices")).status, 401);
    const session = makeSession(patientA, USER_ROLES.DOCTOR);
    try {
      assert.equal((await request(app).get("/api/v1/patients/me/invoices").set("Cookie", session.cookie)).status, 403);
    } finally { session.restore(); }
  });

  it("lists only issued patient invoices with pagination and never honors client patient IDs", async () => {
    const originalFind = Invoice.find;
    const originalCount = Invoice.countDocuments;
    let capturedFilter;
    let capturedProjection;
    Invoice.find = (filter) => {
      capturedFilter = filter;
      const query = {
        select(fields) { capturedProjection = fields; return this; },
        populate() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; },
        lean: async () => [invoiceFixture()],
      };
      return query;
    };
    Invoice.countDocuments = async (filter) => { assert.deepEqual(filter, capturedFilter); return 1; };
    const session = makeSession();
    try {
      const response = await request(app).get(`/api/v1/patients/me/invoices?page=2&limit=5&status=issued&patientId=${patientB}`).set("Cookie", session.cookie);
      assert.equal(response.status, 400, "strict query validation rejects a supplied patient ID");
      const valid = await request(app).get("/api/v1/patients/me/invoices?page=2&limit=5&status=issued").set("Cookie", session.cookie);
      assert.equal(valid.status, 200);
      assert.deepEqual(capturedFilter.patientId, patientA.toString());
      assert.equal(capturedFilter.status, "issued");
      assert.deepEqual(valid.body.data.pagination, { page: 2, limit: 5, total: 1, totalPages: 1 });
      assert.deepEqual(valid.body.data.invoices[0], {
        id: String(invoiceId), invoiceNumber: "INV-1042", issuedAt: "2026-11-01T00:00:00.000Z", dueDate: "2026-11-20T00:00:00.000Z", currency: "INR", total: 1000, amountPaid: 0, refundedAmount: 0, balance: 1000, status: "issued", appointment: null, documentAvailable: true,
      });
      assert.match(capturedProjection, /invoiceNumber/);
      assert.equal(JSON.stringify(valid.body).includes("private/invoices"), false);
      assert.equal(JSON.stringify(valid.body).includes("internalPaymentToken"), false);
      assert.equal(JSON.stringify(valid.body).includes("__v"), false);
    } finally { session.restore(); Invoice.find = originalFind; Invoice.countDocuments = originalCount; }
  });

  it("validates query pagination and supported status values", async () => {
    const session = makeSession();
    try {
      for (const query of ["?page=0", "?limit=51", "?status=draft", "?status=unrecognized"]) {
        assert.equal((await request(app).get(`/api/v1/patients/me/invoices${query}`).set("Cookie", session.cookie)).status, 400, query);
      }
    } finally { session.restore(); }
  });

  it("returns an empty paginated result when no invoice records are available", async () => {
    const originalFind = Invoice.find;
    const originalCount = Invoice.countDocuments;
    Invoice.find = () => ({ select() { return this; }, populate() { return this; }, sort() { return this; }, skip() { return this; }, limit() { return this; }, lean: async () => [] });
    Invoice.countDocuments = async () => 0;
    const session = makeSession();
    try {
      const response = await request(app).get("/api/v1/patients/me/invoices").set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.invoices, []);
      assert.deepEqual(response.body.data.pagination, { page: 1, limit: 10, total: 0, totalPages: 0 });
    } finally { session.restore(); Invoice.find = originalFind; Invoice.countDocuments = originalCount; }
  });

  it("returns itemized stored amounts and hides payment/provider internals in details", async () => {
    const originalFindOne = Invoice.findOne;
    let capturedFilter;
    Invoice.findOne = (filter) => {
      capturedFilter = filter;
      return { select() { return this; }, populate() { return this; }, lean: async () => invoiceFixture() };
    };
    const session = makeSession();
    try {
      const response = await request(app).get(`/api/v1/patients/me/invoices/${invoiceId}`).set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(String(capturedFilter._id), String(invoiceId));
      assert.deepEqual(capturedFilter.patientId, patientA.toString());
      assert.deepEqual(response.body.data.invoice.items, [{ description: "Consultation", quantity: 1, unitPrice: 1000, lineTotal: 1000 }]);
      assert.equal(response.body.data.invoice.total, 1000);
      assert.equal(JSON.stringify(response.body).includes("private/invoices"), false);
      assert.equal(JSON.stringify(response.body).includes("internalPaymentToken"), false);
      assert.equal(JSON.stringify(response.body).includes("internalCode"), false);
      assert.equal(JSON.stringify(response.body).includes("__v"), false);
    } finally { session.restore(); Invoice.findOne = originalFindOne; }
  });

  it("returns 404 for a foreign or missing invoice and 400 for an invalid identifier", async () => {
    const original = Invoice.findOne;
    Invoice.findOne = () => ({ select() { return this; }, populate() { return this; }, lean: async () => null });
    const session = makeSession();
    try {
      assert.equal((await request(app).get(`/api/v1/patients/me/invoices/${patientB}`).set("Cookie", session.cookie)).status, 404);
      assert.equal((await request(app).get("/api/v1/patients/me/invoices/not-an-id").set("Cookie", session.cookie)).status, 400);
    } finally { session.restore(); Invoice.findOne = original; }
  });

  it("creates secure document links only from patient-owned issued invoice metadata", async () => {
    const original = Invoice.findOne;
    let filter;
    Invoice.findOne = (value) => { filter = value; return { select() { return this; }, lean: async () => invoiceFixture() }; };
    const session = makeSession();
    const originalCloud = [process.env.CLOUDINARY_CLOUD_NAME, process.env.CLOUDINARY_API_KEY, process.env.CLOUDINARY_API_SECRET];
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    process.env.CLOUDINARY_API_KEY = "test-key";
    process.env.CLOUDINARY_API_SECRET = "test-secret";
    try {
      const response = await request(app).get(`/api/v1/patients/me/invoices/${invoiceId}/document?download=1`).set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(filter.patientId, patientA.toString());
      assert.deepEqual(filter.status, { $in: ["issued", "unpaid", "partially_paid", "paid", "overdue", "cancelled", "refunded"] });
      assert.match(response.body.data.documentUrl, /fl_attachment/);
      assert.deepEqual(Object.keys(response.body.data), ["documentUrl"]);
      assert.match(response.body.data.documentUrl, /^https:\/\//);
      const invalid = await request(app).get(`/api/v1/patients/me/invoices/${invoiceId}/document?url=https://example.com`).set("Cookie", session.cookie);
      assert.equal(invalid.status, 400);
    } finally {
      session.restore(); Invoice.findOne = original;
      ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"].forEach((key, index) => originalCloud[index] === undefined ? delete process.env[key] : process.env[key] = originalCloud[index]);
    }
  });

  it("does not expose drafts and returns a not-found response when no released invoice document exists", async () => {
    const original = Invoice.findOne;
    let filter;
    Invoice.findOne = (value) => { filter = value; return { select() { return this; }, lean: async () => null }; };
    const session = makeSession();
    try {
      const response = await request(app).get(`/api/v1/patients/me/invoices/${invoiceId}/document`).set("Cookie", session.cookie);
      assert.equal(response.status, 404);
      assert.deepEqual(filter.status, { $in: ["issued", "unpaid", "partially_paid", "paid", "overdue", "cancelled", "refunded"] });
    } finally { session.restore(); Invoice.findOne = original; }
  });
});

describe("Invoice schema validation", () => {
  it("requires controlled status, currency, item details, and stored totals", async () => {
    const base = { invoiceNumber: "INV-1", patientId: patientA, issuedAt: new Date("2026-01-01"), items: [{ description: "Consultation", quantity: 1, unitPrice: 100, lineTotal: 100 }], subtotal: 100, total: 100, currency: "USD", status: "issued" };
    assert.equal(await new Invoice(base).validate().then(() => true, () => false), true);
    assert.equal(await new Invoice({ ...base, currency: "US" }).validate().then(() => true, () => false), false);
    assert.equal(await new Invoice({ ...base, status: "unknown" }).validate().then(() => true, () => false), false);
    assert.equal(await new Invoice({ ...base, items: [] }).validate().then(() => true, () => false), false);
  });
});
