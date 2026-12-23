import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import { authorizeRoles } from "../src/middleware/authorize.middleware.js";
import LabReport from "../src/models/LabReport.js";
import Session from "../src/models/Session.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();

const makeSessionStub = (userId, role = USER_ROLES.PATIENT) => {
  const token = "d".repeat(64);
  const originalFindOne = Session.findOne;
  Session.findOne = () => ({
    populate: async () => ({
      _id: new mongoose.Types.ObjectId(),
      expiresAt: new Date(Date.now() + 60_000),
      userId: {
        _id: userId,
        fullName: "Patient Example",
        email: "patient@example.test",
        role,
        status: "active",
        isEmailVerified: true,
      },
    }),
  });
  return {
    cookie: `${AUTH_CONFIG.cookie.name}=${token}`,
    restore: () => { Session.findOne = originalFindOne; },
    userId,
  };
};

const reportDateA = new Date("2026-11-25T00:00:00.000Z");

const baseReport = (id, patientId, reportDate, overrides = {}) => ({
  _id: id,
  patientId,
  reportTitle: "Complete Blood Count",
  testName: "CBC",
  testCategory: "Hematology",
  labName: "Central Laboratory",
  reportDate,
  status: "available",
  uploadedAt: new Date("2026-11-25T10:00:00.000Z"),
  document: overrides.withDocument
    ? {
        provider: "cloudinary",
        publicId: `clinicflow/lab-reports/${patientId}/${id}`,
        version: 1,
        format: "pdf",
        mimeType: "application/pdf",
        size: 123456,
        originalFilename: "cbc-report.pdf",
        uploadedAt: new Date("2026-11-25T10:00:00.000Z"),
      }
    : undefined,
  recordedBy: new mongoose.Types.ObjectId(),
  ...overrides,
});

describe("Patient lab reports", () => {
  it("requires an authenticated patient and rejects other roles", async () => {
    const unauthenticated = await request(app).get(
      "/api/v1/patients/me/lab-reports",
    );
    assert.equal(unauthenticated.status, 401);

    const session = makeSessionStub(patientA, USER_ROLES.DOCTOR);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/lab-reports")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 403);
      assert.equal(response.body.success, false);
    } finally {
      session.restore();
    }
  });

  it("returns only the authenticated patient's reports and ignores client patient IDs", async () => {
    const idA = new mongoose.Types.ObjectId();
    const recordA = baseReport(idA, patientA, reportDateA, {
      withDocument: true,
    });
    let receivedFilter;
    let sortFields;
    let skipValue;
    let limitValue;
    LabReport.find = (filter) => {
      receivedFilter = filter;
      return {
        select() { return this; },
        sort(fields) { sortFields = fields; return this; },
        skip(value) { skipValue = value; return this; },
        limit(value) { limitValue = value; return this; },
        lean: async () => [recordA],
      };
    };
    LabReport.countDocuments = async () => 1;
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .get(`/api/v1/patients/me/lab-reports?patientId=${patientB}`)
        .set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      // The client-supplied patientId (patientB) must be ignored; only the
      // authenticated session patient's id may scope the query.
      assert.equal(typeof receivedFilter.patientId, "string");
      assert.equal(receivedFilter.patientId.length, 24);
      assert.notEqual(receivedFilter.patientId, patientB.toString());
      assert.deepEqual(sortFields, { reportDate: -1, createdAt: -1 });
      assert.equal(skipValue, 0);
      assert.equal(limitValue, 10);
      assert.deepEqual(response.body.data.reports, [
        {
          id: recordA._id.toString(),
          reportTitle: "Complete Blood Count",
          testName: "CBC",
          testCategory: "Hematology",
          labName: "Central Laboratory",
          reportDate: reportDateA.toISOString(),
          uploadedAt: recordA.uploadedAt.toISOString(),
          status: "available",
          hasDocument: true,
        },
      ]);
      assert.deepEqual(response.body.data.pagination, {
        page: 1, limit: 10, total: 1, totalPages: 1,
      });
      assert.equal(
        JSON.stringify(response.body).includes(recordA.document.publicId),
        false,
      );
      assert.equal(JSON.stringify(response.body).includes("cloudinary"), false);
    } finally {
      session.restore();
      LabReport.find = undefined;
      LabReport.countDocuments = undefined;
    }
  });

  it("returns an empty collection for a patient without lab reports", async () => {
    LabReport.find = () => ({
      select() { return this; },
      sort() { return this; },
      skip() { return this; },
      limit() { return this; },
      lean: async () => [],
    });
    LabReport.countDocuments = async () => 0;
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/lab-reports")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.reports, []);
      assert.deepEqual(response.body.data.pagination, {
        page: 1, limit: 10, total: 0, totalPages: 0,
      });
    } finally {
      session.restore();
      LabReport.find = undefined;
      LabReport.countDocuments = undefined;
    }
  });

  it("handles a report without document metadata correctly", async () => {
    const idA = new mongoose.Types.ObjectId();
    const recordA = baseReport(idA, patientA, reportDateA, {
      withDocument: false,
      document: undefined,
    });
    LabReport.find = () => ({
      select() { return this; },
      sort() { return this; },
      skip() { return this; },
      limit() { return this; },
      lean: async () => [recordA],
    });
    LabReport.countDocuments = async () => 1;
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/lab-reports")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(response.body.data.reports[0].hasDocument, false);
    } finally {
      session.restore();
      LabReport.find = undefined;
      LabReport.countDocuments = undefined;
    }
  });

  it("paginates with a stable newest-first order", async () => {
    const idA = new mongoose.Types.ObjectId();
    const idB = new mongoose.Types.ObjectId();
    const idC = new mongoose.Types.ObjectId();
    const records = [
      baseReport(idC, patientA, new Date("2026-11-30T00:00:00.000Z")),
      baseReport(idA, patientA, reportDateA),
      baseReport(idB, patientA, new Date("2026-11-20T00:00:00.000Z")),
    ];
    let skipValue;
    let limitValue;
    LabReport.find = () => ({
      select() { return this; },
      sort() { return this; },
      skip(value) { skipValue = value; return this; },
      limit(value) { limitValue = value; return this; },
      lean: async () => records.slice(skipValue, skipValue + limitValue),
    });
    LabReport.countDocuments = async () => 3;
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/lab-reports?page=2&limit=1")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(skipValue, 1);
      assert.equal(limitValue, 1);
      assert.deepEqual(response.body.data.pagination, {
        page: 2, limit: 1, total: 3, totalPages: 3,
      });
      assert.equal(response.body.data.reports[0].id, idA.toString());
    } finally {
      session.restore();
      LabReport.find = undefined;
      LabReport.countDocuments = undefined;
    }
  });

  it("rejects invalid pagination and limits over 50", async () => {
    const session = makeSessionStub(patientA);
    try {
      for (const query of [
        "?page=0", "?page=-1", "?page=1.5", "?limit=0", "?limit=51", "?limit=abc",
      ]) {
        const response = await request(app)
          .get(`/api/v1/patients/me/lab-reports${query}`)
          .set("Cookie", session.cookie);
        assert.equal(response.status, 400, query);
        assert.equal(response.body.success, false);
      }
    } finally {
      session.restore();
    }
  });

  it("enforces patient-role access in the route middleware", () => {
    const middleware = authorizeRoles(USER_ROLES.PATIENT);
    let status;
    const response = {
      status(value) { status = value; return this; },
      json() { return this; },
    };
    middleware({ user: { role: USER_ROLES.STAFF } }, response, () =>
      assert.fail("must reject staff")
    );
    assert.equal(status, 403);
  });
});

describe("Patient lab report document access", () => {
  const reportId = new mongoose.Types.ObjectId();
  const cookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

  const availableReport = baseReport(reportId, patientA, reportDateA, {
    withDocument: true,
  });

  const reportWithoutDocument = baseReport(reportId, patientA, reportDateA, {
    withDocument: false,
    document: undefined,
  });

  const withDocumentStubs = async ({ statusRole = USER_ROLES.PATIENT, report, storageError } = {}, callback) => {
    const originals = {
      sessionFindOne: Session.findOne,
      reportFindOne: LabReport.findOne,
    };
    Session.findOne = () => ({ populate: async () => ({
      _id: "session",
      expiresAt: new Date(Date.now() + 60_000),
      userId: { _id: patientA, role: statusRole, status: "active", isEmailVerified: true },
    }) });
    LabReport.findOne = (filter) => ({
      select() { return this; },
      lean: async () => {
        if (report && String(filter.patientId) === String(report.patientId)) return report;
        return null;
      },
    });

    try { return await callback(); }
    finally {
      Session.findOne = originals.sessionFindOne;
      LabReport.findOne = originals.reportFindOne;
    }
  };

  const getDocument = (reportIdValue, query = "") =>
    request(app)
      .get(`/api/v1/patients/me/lab-reports/${reportIdValue}/document${query}`)
      .set("Cookie", cookie);

  it("requires authentication", async () => {
    const response = await request(app)
      .get(`/api/v1/patients/me/lab-reports/${reportId}/document`);
    assert.equal(response.status, 401);
  });

  it("rejects unauthorized roles", async () => {
    await withDocumentStubs({ statusRole: USER_ROLES.DOCTOR, report: availableReport }, async () => {
      assert.equal((await getDocument(reportId)).status, 403);
    });
  });

  it("rejects an invalid report identifier", async () => {
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/lab-reports/not-an-id/document")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 400);
      assert.equal(response.body.success, false);
    } finally {
      session.restore();
    }
  });

  it("returns 404 when the report has no document", async () => {
    await withDocumentStubs({ report: reportWithoutDocument }, async () => {
      const response = await getDocument(reportId);
      assert.equal(response.status, 404);
      assert.equal(response.body.success, false);
    });
  });

  it("returns 404 for another patient's report", async () => {
    const reportBelongingToB = baseReport(reportId, patientB, reportDateA, {
      withDocument: true,
    });
    await withDocumentStubs({ report: reportBelongingToB }, async () => {
      const response = await getDocument(reportId);
      assert.equal(response.status, 404);
    });
  });

  it("returns 404 when the report does not exist", async () => {
    await withDocumentStubs({ report: null }, async () => {
      const response = await getDocument(reportId);
      assert.equal(response.status, 404);
      assert.equal(response.body.success, false);
    });
  });
});


describe("Lab report document service", () => {
  const reportId = new mongoose.Types.ObjectId();
  const patientId = new mongoose.Types.ObjectId().toString();
  const differentPatientId = new mongoose.Types.ObjectId().toString();

  const availableReport = {
    _id: reportId,
    patientId,
    document: {
      provider: "cloudinary",
      publicId: `clinicflow/lab-reports/${patientId}/${reportId}`,
      version: 1,
      format: "pdf",
    },
  };

  const reportWithoutDocument = {
    _id: reportId,
    patientId,
    document: undefined,
  };

  it("returns a signed document URL for an owned report with a document", async () => {
    const { getLabReportDocument } = await import(
      "../src/services/labReport.service.js"
    );
    const originalFindOne = LabReport.findOne;
    LabReport.findOne = () => ({
      select() { return this; },
      lean: async () => availableReport,
    });
    try {
      const result = await getLabReportDocument({
        reportId: reportId.toString(),
        patientId,
        storage: {
          generateDocumentDeliveryUrl: () => "https://res.cloudinary.com/example/image/authenticated/s--abc123--/v1/report.pdf",
        },
      });
      assert.equal(result.documentUrl, "https://res.cloudinary.com/example/image/authenticated/s--abc123--/v1/report.pdf");
    } finally {
      LabReport.findOne = originalFindOne;
    }
  });

  it("enforces patient ownership at the service layer", async () => {
    const { getLabReportDocument } = await import(
      "../src/services/labReport.service.js"
    );
    const originalFindOne = LabReport.findOne;
    LabReport.findOne = () => ({
      select() { return this; },
      lean: async () => null,
    });
    try {
      await assert.rejects(
        getLabReportDocument({
          reportId: reportId.toString(),
          patientId: differentPatientId,
        }),
        { statusCode: 404 }
      );
    } finally {
      LabReport.findOne = originalFindOne;
    }
  });

  it("returns 404 when the report has no document", async () => {
    const { getLabReportDocument } = await import(
      "../src/services/labReport.service.js"
    );
    const originalFindOne = LabReport.findOne;
    LabReport.findOne = () => ({
      select() { return this; },
      lean: async () => reportWithoutDocument,
    });
    try {
      await assert.rejects(
        getLabReportDocument({ reportId: reportId.toString(), patientId }),
        { statusCode: 404 }
      );
    } finally {
      LabReport.findOne = originalFindOne;
    }
  });

  it("handles storage failures safely", async () => {
    const { getLabReportDocument } = await import(
      "../src/services/labReport.service.js"
    );
    const originalFindOne = LabReport.findOne;
    LabReport.findOne = () => ({
      select() { return this; },
      lean: async () => availableReport,
    });
    const storageError = new Error("Document storage is temporarily unavailable.");
    storageError.statusCode = 502;
    try {
      await assert.rejects(
        getLabReportDocument({
          reportId: reportId.toString(),
          patientId,
          storage: { generateDocumentDeliveryUrl: () => { throw storageError; } },
        }),
        { statusCode: 502 }
      );
    } finally {
      LabReport.findOne = originalFindOne;
    }
  });

  it("rejects an invalid report identifier", async () => {
    const { getLabReportDocument } = await import(
      "../src/services/labReport.service.js"
    );
    await assert.rejects(
      getLabReportDocument({ reportId: "not-an-id", patientId }),
      { statusCode: 400 }
    );
  });
});

