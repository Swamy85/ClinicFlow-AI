import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import DiagnosticReport from "../src/models/DiagnosticReport.js";
import Session from "../src/models/Session.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();
const makeSession = (userId, role = USER_ROLES.PATIENT) => {
  const original = Session.findOne;
  Session.findOne = () => ({ populate: async () => ({
    _id: new mongoose.Types.ObjectId(),
    expiresAt: new Date(Date.now() + 60_000),
    userId: { _id: userId, fullName: "Patient Example", email: "patient@example.test", role, status: "active", isEmailVerified: true },
  }) });
  return { cookie: `${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`, restore: () => { Session.findOne = original; } };
};

const makeReport = (id, patientId, overrides = {}) => ({
  _id: id,
  patientId,
  reportTitle: "Chest imaging report",
  diagnosticType: "x_ray",
  procedureName: "Chest X-ray",
  facilityName: "Diagnostic Centre",
  reportDate: new Date("2026-11-25T00:00:00.000Z"),
  uploadedAt: new Date("2026-11-25T10:00:00.000Z"),
  status: "available",
  document: { provider: "cloudinary", publicId: `private/${id}`, version: 1, format: "pdf", mimeType: "application/pdf", size: 1000, originalFilename: "report.pdf" },
  recordedBy: new mongoose.Types.ObjectId(),
  ...overrides,
});

describe("Patient diagnostic reports", () => {
  it("validates required report fields, diagnostic type, MIME type, and document size", async () => {
    const base = { patientId: patientA, reportTitle: "Scan report", diagnosticType: "mri", procedureName: "Brain MRI", reportDate: new Date() };
    const pendingByDefault = new DiagnosticReport(base);
    assert.equal(pendingByDefault.status, "pending");
    await assert.doesNotReject(pendingByDefault.validate());
    await assert.rejects(new DiagnosticReport({ ...base, diagnosticType: "unsupported" }).validate(), /diagnosticType/);
    await assert.rejects(new DiagnosticReport({ ...base, reportTitle: "" }).validate(), /reportTitle/);
    await assert.rejects(new DiagnosticReport({ ...base, document: { provider: "cloudinary", mimeType: "text/plain", size: 100 } }).validate(), /mimeType/);
    await assert.rejects(new DiagnosticReport({ ...base, document: { provider: "cloudinary", mimeType: "application/pdf", size: 26 * 1024 * 1024 } }).validate(), /size/);
  });

  it("requires authentication and rejects non-patient roles", async () => {
    assert.equal((await request(app).get("/api/v1/patients/me/diagnostic-reports")).status, 401);
    const session = makeSession(patientA, USER_ROLES.DOCTOR);
    try {
      const response = await request(app).get("/api/v1/patients/me/diagnostic-reports").set("Cookie", session.cookie);
      assert.equal(response.status, 403);
    } finally { session.restore(); }
  });

  it("returns only available reports owned by the session patient with allowlisted fields and pagination", async () => {
    const record = makeReport(new mongoose.Types.ObjectId(), patientA);
    let receivedFilter;
    let selectedFields;
    let sortFields;
    let skipValue;
    let limitValue;
    const originals = { find: DiagnosticReport.find, count: DiagnosticReport.countDocuments };
    DiagnosticReport.find = (filter) => {
      receivedFilter = filter;
      return { select(fields) { selectedFields = fields; return this; }, sort(fields) { sortFields = fields; return this; }, skip(value) { skipValue = value; return this; }, limit(value) { limitValue = value; return this; }, lean: async () => [record] };
    };
    DiagnosticReport.countDocuments = async (filter) => { assert.deepEqual(filter, receivedFilter); return 1; };
    const session = makeSession(patientA);
    try {
      const response = await request(app).get(`/api/v1/patients/me/diagnostic-reports?page=2&limit=5`).set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(String(receivedFilter.patientId), patientA.toString());
      assert.equal(receivedFilter.status, "available");
      assert.equal(skipValue, 5);
      assert.equal(limitValue, 5);
      assert.deepEqual(sortFields, { reportDate: -1, createdAt: -1 });
      assert.ok(selectedFields.includes("reportTitle"));
      assert.equal(selectedFields.includes("recordedBy"), false);
      assert.deepEqual(response.body.data.pagination, { page: 2, limit: 5, total: 1, totalPages: 1 });
      assert.deepEqual(response.body.data.reports[0], {
        id: String(record._id), reportTitle: "Chest imaging report", diagnosticType: "x_ray", procedureName: "Chest X-ray", facilityName: "Diagnostic Centre", reportDate: record.reportDate.toISOString(), uploadedAt: record.uploadedAt.toISOString(), status: "available", hasDocument: true,
      });
      const body = JSON.stringify(response.body);
      assert.equal(body.includes(record.document.publicId), false);
      assert.equal(body.includes("recordedBy"), false);
    } finally {
      session.restore(); DiagnosticReport.find = originals.find; DiagnosticReport.countDocuments = originals.count;
    }
  });

  it("rejects invalid pagination and client-provided ownership parameters", async () => {
    const session = makeSession(patientA);
    try {
      for (const query of ["?page=0", "?limit=51", "?page=1.5", `?patientId=${patientB}`]) {
        const response = await request(app).get(`/api/v1/patients/me/diagnostic-reports${query}`).set("Cookie", session.cookie);
        assert.equal(response.status, 400, query);
      }
    } finally { session.restore(); }
  });

  it("validates IDs and scopes document access to patient plus released status", async () => {
    const reportId = new mongoose.Types.ObjectId();
    const originals = DiagnosticReport.findOne;
    let receivedFilter;
    DiagnosticReport.findOne = (filter) => {
      receivedFilter = filter;
      return { select() { return this; }, lean: async () => null };
    };
    const session = makeSession(patientA);
    try {
      const badId = await request(app).get("/api/v1/patients/me/diagnostic-reports/nope/document").set("Cookie", session.cookie);
      assert.equal(badId.status, 400);
      const missing = await request(app).get(`/api/v1/patients/me/diagnostic-reports/${reportId}/document`).set("Cookie", session.cookie);
      assert.equal(missing.status, 404);
      assert.equal(String(receivedFilter.patientId), patientA.toString());
      assert.equal(receivedFilter.status, "available");
      assert.equal(String(receivedFilter._id), reportId.toString());
    } finally { session.restore(); DiagnosticReport.findOne = originals; }
  });
});

describe("Diagnostic report document service", () => {
  it("generates delivery URLs only for owned reports with documents", async () => {
    const reportId = new mongoose.Types.ObjectId();
    const report = makeReport(reportId, patientA);
    const original = DiagnosticReport.findOne;
    DiagnosticReport.findOne = (filter) => ({ select() { return this; }, lean: async () => { assert.equal(String(filter.patientId), patientA.toString()); return report; } });
    try {
      const { getDiagnosticReportDocument } = await import("../src/services/diagnosticReport.service.js");
      const result = await getDiagnosticReportDocument({ reportId: String(reportId), patientId: String(patientA), download: true, storage: { generateDocumentDeliveryUrl: (params) => { assert.deepEqual(params, { publicId: report.document.publicId, version: 1, format: "pdf", download: true }); return "https://signed.example/report.pdf"; } } });
      assert.equal(result.documentUrl, "https://signed.example/report.pdf");
    } finally { DiagnosticReport.findOne = original; }
  });

  it("returns not found for another patient's record or a record without a document", async () => {
    const reportId = new mongoose.Types.ObjectId();
    const original = DiagnosticReport.findOne;
    DiagnosticReport.findOne = () => ({ select() { return this; }, lean: async () => null });
    try {
      const { getDiagnosticReportDocument } = await import("../src/services/diagnosticReport.service.js");
      await assert.rejects(getDiagnosticReportDocument({ reportId: String(reportId), patientId: String(patientB) }), { statusCode: 404 });
      DiagnosticReport.findOne = () => ({ select() { return this; }, lean: async () => makeReport(reportId, patientA, { document: undefined }) });
      await assert.rejects(getDiagnosticReportDocument({ reportId: String(reportId), patientId: String(patientA) }), { statusCode: 404 });
    } finally { DiagnosticReport.findOne = original; }
  });
});
