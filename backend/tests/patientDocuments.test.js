import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import LabReport from "../src/models/LabReport.js";
import DiagnosticReport from "../src/models/DiagnosticReport.js";
import Prescription from "../src/models/Prescription.js";
import Session from "../src/models/Session.js";
import {
  getDoctorPrescriptionDocumentContent,
  getPatientDocumentContent,
} from "../src/services/documentContent.service.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();
const makeSession = (userId, role = USER_ROLES.PATIENT) => {
  const original = Session.findOne;
  Session.findOne = () => ({ populate: async () => ({
    _id: new mongoose.Types.ObjectId(),
    expiresAt: new Date(Date.now() + 60_000),
    userId: { _id: userId, role, status: "active", isEmailVerified: true },
  }) });
  return { cookie: `${AUTH_CONFIG.cookie.name}=${"a".repeat(64)}`, restore: () => { Session.findOne = original; } };
};

const labDocument = (id, patientId, overrides = {}) => ({
  _id: id,
  patientId,
  reportTitle: "Blood panel",
  reportDate: new Date("2026-11-20T00:00:00.000Z"),
  uploadedAt: new Date("2026-11-21T00:00:00.000Z"),
  labName: "Central Laboratory",
  status: "available",
  document: { provider: "cloudinary", publicId: `private/lab/${id}`, version: 1, format: "pdf", mimeType: "application/pdf", size: 2048 },
  ...overrides,
});

describe("Patient downloadable document library", () => {
  it("requires patient authentication and rejects non-patient roles", async () => {
    assert.equal((await request(app).get("/api/v1/patients/me/documents")).status, 401);
    const session = makeSession(patientA, USER_ROLES.DOCTOR);
    try {
      assert.equal((await request(app).get("/api/v1/patients/me/documents").set("Cookie", session.cookie)).status, 403);
    } finally { session.restore(); }
  });

  it("queries all eligible sources, applies global pagination and type filtering, and serializes only approved metadata", async () => {
    const record = labDocument(new mongoose.Types.ObjectId(), patientA);
    const originalAggregate = LabReport.aggregate;
    let capturedPipeline;
    const prescriptionItem = { sourceType: "prescription", sourceRecordId: new mongoose.Types.ObjectId(), title: "Prescription RX-7", documentDate: new Date("2026-11-18T00:00:00.000Z"), fileType: "pdf", fileSize: 1024, sourceName: "Dr. Example" };
    LabReport.aggregate = (pipeline) => {
      capturedPipeline = pipeline;
      return { allowDiskUse(value) { assert.equal(value, true); return this; }, exec: async () => [{
        metadata: [{ total: pipeline.some((stage) => stage.$match?.sourceType) ? 1 : 17 }],
        documents: (pipeline.some((stage) => stage.$match?.sourceType) ? [
          { sourceType: "lab-report", sourceRecordId: record._id, title: record.reportTitle, documentDate: record.reportDate, uploadedAt: record.uploadedAt, fileType: "pdf", fileSize: 2048, sourceName: record.labName },
        ] : [
          { sourceType: "lab-report", sourceRecordId: record._id, title: record.reportTitle, documentDate: record.reportDate, uploadedAt: record.uploadedAt, fileType: "pdf", fileSize: 2048, sourceName: record.labName, document: record.document },
          prescriptionItem,
        ]),
      }] };
    };
    const session = makeSession(patientA);
    try {
      const response = await request(app).get("/api/v1/patients/me/documents?page=2&limit=5&type=all").set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.pagination, { page: 2, limit: 5, total: 17, totalPages: 4 });
      assert.equal(response.body.data.documents.length, 2);
      assert.deepEqual(response.body.data.documents[0], {
        id: `lab-report:${record._id}`, sourceType: "lab-report", sourceRecordId: String(record._id), title: "Blood panel", documentDate: record.reportDate.toISOString(), uploadedAt: record.uploadedAt.toISOString(), fileType: "pdf", fileSize: 2048, sourceName: "Central Laboratory", downloadAvailable: true,
      });
      assert.equal(JSON.stringify(response.body).includes(record.document.publicId), false);
      const pipelineText = JSON.stringify(capturedPipeline);
      assert.equal(pipelineText.includes("diagnosticreports"), true);
      assert.equal(pipelineText.includes("prescriptions"), true);
      assert.equal(pipelineText.includes("releasedAt"), true);
      assert.equal(pipelineText.includes('"$group"'), true);
      assert.equal(pipelineText.includes('"documentKey"'), true);
      const dedupeStage = capturedPipeline.find((stage) => stage.$group);
      assert.deepEqual(dedupeStage.$group, { _id: "$documentKey", document: { $first: "$$ROOT" } });
      assert.equal((pipelineText.match(/"status":"available"/g) || []).length, 2);
      assert.equal(pipelineText.includes('"$in":["active","completed","cancelled","expired"]'), true);
      assert.equal(pipelineText.includes('"$skip":5'), true);
      assert.equal(pipelineText.includes('"$limit":5'), true);
      assert.equal(pipelineText.includes('"$sort"'), true);
      assert.ok((pipelineText.match(/patientId/g) || []).length >= 3);
      const filteredResponse = await request(app).get("/api/v1/patients/me/documents?type=lab-report").set("Cookie", session.cookie);
      assert.equal(filteredResponse.status, 200);
      assert.equal(capturedPipeline.some((stage) => stage.$match?.sourceType === "lab-report"), true);
      assert.equal(filteredResponse.body.data.documents.length, 1);
    } finally { session.restore(); LabReport.aggregate = originalAggregate; }
  });

  it("validates pagination, type filters, and rejects client-supplied patient identity", async () => {
    const session = makeSession(patientA);
    try {
      for (const query of ["?page=0", "?limit=51", "?type=unknown", `?patientId=${patientB}`]) {
        const response = await request(app).get(`/api/v1/patients/me/documents${query}`).set("Cookie", session.cookie);
        assert.equal(response.status, 400, query);
      }
    } finally { session.restore(); }
  });

  it("returns empty results and propagates source aggregation failures instead of partial results", async () => {
    const originalAggregate = LabReport.aggregate;
    const session = makeSession(patientA);
    try {
      LabReport.aggregate = () => ({ allowDiskUse() { return this; }, exec: async () => [{ metadata: [], documents: [] }] });
      const empty = await request(app).get("/api/v1/patients/me/documents").set("Cookie", session.cookie);
      assert.equal(empty.status, 200);
      assert.deepEqual(empty.body.data.documents, []);
      assert.deepEqual(empty.body.data.pagination, { page: 1, limit: 10, total: 0, totalPages: 0 });
      LabReport.aggregate = () => ({ allowDiskUse() { return this; }, exec: async () => { throw new Error("aggregate failed"); } });
      const failed = await request(app).get("/api/v1/patients/me/documents").set("Cookie", session.cookie);
      assert.equal(failed.status, 500);
      assert.equal(failed.body.success, false);
    } finally { session.restore(); LabReport.aggregate = originalAggregate; }
  });
});

describe("Patient document downloads", () => {
  it("rechecks lab ownership and available status before creating the signed URL", async () => {
    const id = new mongoose.Types.ObjectId();
    const record = labDocument(id, patientA);
    const original = LabReport.findOne;
    let receivedFilter;
    LabReport.findOne = (filter) => {
      receivedFilter = filter;
      return { select() { return this; }, lean: async () => record };
    };
    const originalEnv = { cloud: process.env.CLOUDINARY_CLOUD_NAME, key: process.env.CLOUDINARY_API_KEY, secret: process.env.CLOUDINARY_API_SECRET };
    process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
    process.env.CLOUDINARY_API_KEY = "test-key";
    process.env.CLOUDINARY_API_SECRET = "test-secret";
    const session = makeSession(patientA);
    try {
      const response = await request(app).get(`/api/v1/patients/me/documents/lab-report/${id}/download?download=1`).set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(String(receivedFilter._id), String(id));
      assert.equal(String(receivedFilter.patientId), patientA.toString());
      assert.equal(receivedFilter.status, "available");
      assert.match(response.body.data.documentUrl, /image\/authenticated\/s--/);
      assert.match(response.body.data.documentUrl, /fl_attachment/);
    } finally {
      session.restore();
      LabReport.findOne = original;
      if (originalEnv.cloud === undefined) delete process.env.CLOUDINARY_CLOUD_NAME; else process.env.CLOUDINARY_CLOUD_NAME = originalEnv.cloud;
      if (originalEnv.key === undefined) delete process.env.CLOUDINARY_API_KEY; else process.env.CLOUDINARY_API_KEY = originalEnv.key;
      if (originalEnv.secret === undefined) delete process.env.CLOUDINARY_API_SECRET; else process.env.CLOUDINARY_API_SECRET = originalEnv.secret;
    }
  });

  it("rejects unsupported source types, invalid IDs, foreign ownership and unavailable documents", async () => {
    const session = makeSession(patientA);
    const original = LabReport.findOne;
    LabReport.findOne = () => ({ select() { return this; }, lean: async () => null });
    try {
      assert.equal((await request(app).get(`/api/v1/patients/me/documents/arbitrary/${new mongoose.Types.ObjectId()}/download`).set("Cookie", session.cookie)).status, 400);
      assert.equal((await request(app).get("/api/v1/patients/me/documents/lab-report/not-an-id/download").set("Cookie", session.cookie)).status, 400);
      assert.equal((await request(app).get(`/api/v1/patients/me/documents/lab-report/${new mongoose.Types.ObjectId()}/download`).set("Cookie", session.cookie)).status, 404);
    } finally { session.restore(); LabReport.findOne = original; }
  });

  it("dispatches diagnostic and prescription downloads through source-specific release and ownership checks", async () => {
    const reportId = new mongoose.Types.ObjectId();
    const prescriptionId = new mongoose.Types.ObjectId();
    const originalDiagnostic = DiagnosticReport.findOne;
    const originalPrescription = Prescription.findOne;
    let diagnosticFilter;
    let prescriptionFilter;
    DiagnosticReport.findOne = (filter) => { diagnosticFilter = filter; return { select() { return this; }, lean: async () => ({ document: { publicId: "private/diagnostic", version: 1, format: "pdf" } }) }; };
    Prescription.findOne = (filter) => { prescriptionFilter = filter; return { select() { return this; }, lean: async () => ({ document: { publicId: "private/prescription", version: 1, format: "pdf" } }) }; };
    try {
      const { getPatientDocumentDownload } = await import("../src/services/patientDocument.service.js");
      const storage = { generateDocumentDeliveryUrl: ({ publicId }) => `https://signed.example/${publicId}` };
      assert.equal((await getPatientDocumentDownload({ patientId: String(patientA), sourceType: "diagnostic-report", sourceRecordId: String(reportId), storage })).documentUrl, "https://signed.example/private/diagnostic");
      assert.equal(diagnosticFilter.status, "available");
      assert.equal(String(diagnosticFilter.patientId), patientA.toString());
      assert.equal((await getPatientDocumentDownload({ patientId: String(patientA), sourceType: "prescription", sourceRecordId: String(prescriptionId), storage })).documentUrl, "https://signed.example/private/prescription");
      assert.deepEqual(prescriptionFilter.releasedAt, { $ne: null });
      assert.deepEqual(prescriptionFilter.status, { $in: ["active", "completed", "cancelled", "expired"] });
      assert.equal(String(prescriptionFilter.patientId), patientA.toString());
    } finally { DiagnosticReport.findOne = originalDiagnostic; Prescription.findOne = originalPrescription; }
  });
});

describe("Patient document content delivery", () => {
  const contentStorage = ({ publicId = "private/content" } = {}) => ({
    generateDocumentDeliveryUrl: ({ publicId: resolvedPublicId, version, format, download }) =>
      `https://res.cloudinary.com/test-cloud/image/authenticated/s--sig--/${resolvedPublicId}?v=${version}&f=${format}&dl=${download}`,
  });

  it("streams an authorized document with inline disposition and correct mime type and filename", async () => {
    const id = new mongoose.Types.ObjectId();
    const record = labDocument(id, patientA);
    const originalLabFindOne = LabReport.findOne;
    LabReport.findOne = () => ({ select() { return this; }, lean: async () => record });
    const content = Buffer.from("%PDF-1.4\nauthentic lab report bytes");
    const fetchCalls = [];
    try {
      const result = await getPatientDocumentContent({
        patientId: String(patientA),
        sourceType: "lab-report",
        sourceRecordId: String(id),
        download: false,
        storage: contentStorage(),
        fetcher: async (url, options) => {
          fetchCalls.push({ url, options });
          return {
            ok: true,
            headers: { get: (name) => (name === "content-type" ? "application/pdf" : null) },
            arrayBuffer: async () => content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength),
          };
        },
      });

      assert.equal(result.buffer.toString("utf8"), "%PDF-1.4\nauthentic lab report bytes");
      assert.equal(result.mimeType, "application/pdf");
      assert.equal(result.disposition, "inline");
      assert.equal(result.sourceType, "lab-report");
      assert.equal(result.sourceRecordId, String(id));
      assert.equal(result.filename, `lab-report-${id}.pdf`);
      assert.equal(fetchCalls.length, 1);
      assert.match(fetchCalls[0].url, /dl=false/);
    } finally { LabReport.findOne = originalLabFindOne; }
  });

  it("streams released prescription content with attachment disposition for downloads", async () => {
    const id = new mongoose.Types.ObjectId();
    const record = labDocument(id, patientA, { document: { provider: "cloudinary", publicId: "private/prescription-doc", version: 3, format: "pdf", mimeType: "application/pdf", size: 1024 } });
    const originalPrescription = Prescription.findOne;
    Prescription.findOne = () => ({ select() { return this; }, lean: async () => record });
    const content = Buffer.from("%PDF-1.4\nprescription release bytes");
    try {
      const inline = await getPatientDocumentContent({
        patientId: String(patientA),
        sourceType: "prescription",
        sourceRecordId: String(id),
        download: false,
        storage: contentStorage(),
        fetcher: async () => ({
          ok: true,
          headers: { get: (name) => (name === "content-type" ? "application/pdf" : null) },
          arrayBuffer: async () => content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength),
        }),
      });
      assert.equal(inline.disposition, "inline");

      const attachment = await getPatientDocumentContent({
        patientId: String(patientA),
        sourceType: "prescription",
        sourceRecordId: String(id),
        download: true,
        storage: contentStorage(),
        fetcher: async () => ({
          ok: true,
          headers: { get: (name) => (name === "content-type" ? "application/pdf" : null) },
          arrayBuffer: async () => content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength),
        }),
      });
      assert.equal(attachment.disposition, "attachment");
    } finally { Prescription.findOne = originalPrescription; }
  });

  it("rejects HTML or mismatched content returned for a stored PDF", async () => {
    const id = new mongoose.Types.ObjectId();
    const record = labDocument(id, patientA);
    const originalLabFindOne = LabReport.findOne;
    LabReport.findOne = () => ({ select() { return this; }, lean: async () => record });
    try {
      await assert.rejects(
        getPatientDocumentContent({
          patientId: String(patientA),
          sourceType: "lab-report",
          sourceRecordId: String(id),
          storage: contentStorage(),
          fetcher: async () => ({
            ok: true,
            headers: { get: () => "text/html" },
            arrayBuffer: async () => Buffer.from("<html>not a PDF</html>"),
          }),
        }),
        (error) => error.statusCode === 502 && /unsupported or mismatched/i.test(error.message)
      );
    } finally { LabReport.findOne = originalLabFindOne; }
  });

  it("streams a doctor's own prescription document through an authorized content path", async () => {
    const id = new mongoose.Types.ObjectId();
    const doctorId = new mongoose.Types.ObjectId();
    const record = labDocument(id, patientA, {
      doctorId,
      document: { provider: "cloudinary", publicId: "private/doctor/prescription", version: 5, format: "pdf", mimeType: "application/pdf", size: 128, originalFilename: "rx-123.pdf" },
    });
    const originalFindOne = Prescription.findOne;
    let requestedFilter;
    Prescription.findOne = (filter) => {
      requestedFilter = filter;
      return { select() { return this; }, lean: async () => record };
    };
    try {
      const content = Buffer.from("%PDF-1.4\ndoctor prescription");
      const result = await getDoctorPrescriptionDocumentContent({
        doctorId: String(doctorId),
        prescriptionId: String(id),
        download: true,
        storage: contentStorage(),
        fetcher: async () => ({
          ok: true,
          headers: { get: () => "application/pdf" },
          arrayBuffer: async () => content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength),
        }),
      });
      assert.equal(String(requestedFilter.doctorId), String(doctorId));
      assert.equal(result.disposition, "attachment");
      assert.equal(result.filename, "rx-123.pdf");
      assert.equal(result.mimeType, "application/pdf");
    } finally { Prescription.findOne = originalFindOne; }
  });

  it("rejects missing documents, invalid identifiers, invalid patient identity, and cross-patient access", async () => {
    const originalLabFindOne = LabReport.findOne;
    LabReport.findOne = () => ({ select() { return this; }, lean: async () => null });
    try {
      const missing = await getPatientDocumentContent({
        patientId: String(patientA),
        sourceType: "lab-report",
        sourceRecordId: new mongoose.Types.ObjectId().toString(),
        storage: contentStorage(),
        fetcher: async () => ({ ok: true, headers: { get: () => null }, arrayBuffer: async () => Buffer.alloc(0) }),
      }).then(
        () => null,
        (error) => error
      );
      assert.equal(missing.statusCode, 404);

      const invalidId = await getPatientDocumentContent({
        patientId: String(patientA),
        sourceType: "lab-report",
        sourceRecordId: "not-an-id",
        storage: contentStorage(),
        fetcher: async () => ({ ok: true, headers: { get: () => null }, arrayBuffer: async () => Buffer.alloc(0) }),
      }).then(
        () => null,
        (error) => error
      );
      assert.equal(invalidId.statusCode, 400);

      const invalidPatient = await getPatientDocumentContent({
        patientId: "invalid-patient",
        sourceType: "lab-report",
        sourceRecordId: new mongoose.Types.ObjectId().toString(),
        storage: contentStorage(),
        fetcher: async () => ({ ok: true, headers: { get: () => null }, arrayBuffer: async () => Buffer.alloc(0) }),
      }).then(
        () => null,
        (error) => error
      );
      assert.equal(invalidPatient.statusCode, 401);

      const crossPatientRecord = labDocument(new mongoose.Types.ObjectId(), patientA);
      const originalFindOne = LabReport.findOne;
      LabReport.findOne = (filter) => ({
        select() { return this; },
        lean: async () => (String(filter.patientId) === String(patientA) ? crossPatientRecord : null),
      });
      const crossPatient = await getPatientDocumentContent({
        patientId: String(patientB),
        sourceType: "lab-report",
        sourceRecordId: String(crossPatientRecord._id),
        storage: contentStorage(),
        fetcher: async () => ({ ok: true, headers: { get: () => null }, arrayBuffer: async () => Buffer.alloc(0) }),
      }).then(
        () => null,
        (error) => error
      );
      assert.equal(crossPatient.statusCode, 404);
    } finally { LabReport.findOne = originalLabFindOne; }
  });
});
