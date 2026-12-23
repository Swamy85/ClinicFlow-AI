import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import Prescription from "../src/models/Prescription.js";
import Session from "../src/models/Session.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();
const doctorId = new mongoose.Types.ObjectId();
const makeSession = (userId, role = USER_ROLES.PATIENT) => {
  const original = Session.findOne;
  Session.findOne = () => ({ populate: async () => ({
    _id: new mongoose.Types.ObjectId(),
    expiresAt: new Date(Date.now() + 60_000),
    userId: { _id: userId, role, status: "active", isEmailVerified: true },
  }) });
  return { cookie: `${AUTH_CONFIG.cookie.name}=${"e".repeat(64)}`, restore: () => { Session.findOne = original; } };
};

const makePrescription = (id, patientId, overrides = {}) => ({
  _id: id,
  patientId,
  doctorId: { _id: doctorId, fullName: "Dr. Example", designation: "Physician", email: "private@example.test", password: "private" },
  appointmentId: { _id: new mongoose.Types.ObjectId(), patientId, scheduledAt: new Date("2026-12-01T10:00:00.000Z"), type: "video", status: "completed" },
  prescriptionNumber: "RX-12345",
  issueDate: new Date("2026-11-20T00:00:00.000Z"),
  validUntil: new Date("2026-12-20T00:00:00.000Z"),
  status: "active",
  releasedAt: new Date("2026-11-20T09:00:00.000Z"),
  notes: "Follow the clinician's instructions.",
  medications: [{ medicationName: "Medication A", strength: "10 mg", dosage: "1 tablet", route: "oral", frequency: "Once daily", duration: "7 days", quantity: "7 tablets", instructions: "Take with water", refills: 1, _id: new mongoose.Types.ObjectId(), privateField: "hidden" }],
  document: { provider: "cloudinary", publicId: `private/prescriptions/${id}`, version: 2, format: "pdf", mimeType: "application/pdf", size: 1000, originalFilename: "rx.pdf" },
  recordedBy: new mongoose.Types.ObjectId(), internalField: "hidden",
  ...overrides,
});

const queryStub = (result, capture = {}) => ({
  select(fields) { capture.fields = fields; return this; },
  populate(options) { (capture.populates ||= []).push(options); return this; },
  sort(fields) { capture.sort = fields; return this; },
  skip(value) { capture.skip = value; return this; },
  limit(value) { capture.limit = value; return this; },
  lean: async () => result,
});

describe("Patient prescriptions", () => {
  it("defaults new prescriptions to draft and validates medication fields and lifecycle values", async () => {
    const base = { patientId: patientA, doctorId, prescriptionNumber: "RX-1", issueDate: new Date(), medications: [{ medicationName: "Medicine" }] };
    const draft = new Prescription(base);
    assert.equal(draft.status, "draft");
    assert.equal(draft.releasedAt, null);
    await assert.doesNotReject(draft.validate());
    await assert.rejects(new Prescription({ ...base, status: "released-by-patient" }).validate(), /status/);
    await assert.rejects(new Prescription({ ...base, medications: [{ medicationName: "" }] }).validate(), /medicationName/);
    await assert.rejects(new Prescription({ ...base, medications: [{ medicationName: "Medicine", refills: -1 }] }).validate(), /refills/);
  });

  it("requires authentication and patient role", async () => {
    assert.equal((await request(app).get("/api/v1/patients/me/prescriptions")).status, 401);
    const session = makeSession(patientA, USER_ROLES.DOCTOR);
    try {
      assert.equal((await request(app).get("/api/v1/patients/me/prescriptions").set("Cookie", session.cookie)).status, 403);
    } finally { session.restore(); }
  });

  it("lists only explicitly released owned prescriptions with pagination, filters, and serialization", async () => {
    const record = makePrescription(new mongoose.Types.ObjectId(), patientA);
    const original = { find: Prescription.find, count: Prescription.countDocuments };
    const captured = {};
    let countFilter;
    Prescription.find = (filter) => { captured.filter = filter; return queryStub([record], captured); };
    Prescription.countDocuments = async (filter) => { countFilter = filter; return 1; };
    const session = makeSession(patientA);
    try {
      const response = await request(app).get("/api/v1/patients/me/prescriptions?page=2&limit=5&status=active").set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(String(captured.filter.patientId), patientA.toString());
      assert.deepEqual(captured.filter.releasedAt, { $ne: null });
      assert.deepEqual(captured.filter.status, "active");
      assert.deepEqual(countFilter, captured.filter);
      assert.deepEqual(captured.sort, { issueDate: -1, createdAt: -1 });
      assert.equal(captured.skip, 5);
      assert.equal(captured.limit, 5);
      assert.deepEqual(response.body.data.pagination, { page: 2, limit: 5, total: 1, totalPages: 1 });
      const item = response.body.data.prescriptions[0];
      assert.deepEqual(item, {
        id: String(record._id),
        prescriptionNumber: "RX-12345",
        issueDate: record.issueDate.toISOString(),
        validUntil: record.validUntil.toISOString(),
        doctor: { id: String(doctorId), name: "Dr. Example", designation: "Physician" },
        status: "active",
        finalizedAt: null,
        releasedAt: record.releasedAt.toISOString(),
        isSuperseded: false,
        amendmentNumber: 0,
        supersededBy: null,
        medicationCount: 1,
        hasDocument: true,
        documentFileType: "pdf",
        documentSize: 1000,
      });
      const body = JSON.stringify(response.body);
      assert.equal(body.includes("private@example.test"), false);
      assert.equal(body.includes(record.document.publicId), false);
      assert.equal(body.includes("recordedBy"), false);
    } finally { session.restore(); Prescription.find = original.find; Prescription.countDocuments = original.count; }
  });

  it("validates status and pagination and rejects ownership override parameters", async () => {
    const session = makeSession(patientA);
    try {
      for (const query of ["?page=0", "?limit=51", "?limit=abc", "?status=draft", `?patientId=${patientB}`]) {
        const response = await request(app).get(`/api/v1/patients/me/prescriptions${query}`).set("Cookie", session.cookie);
        assert.equal(response.status, 400, query);
      }
    } finally { session.restore(); }
  });

  it("returns an empty list for a patient with no released prescriptions", async () => {
    const original = { find: Prescription.find, count: Prescription.countDocuments };
    Prescription.find = () => queryStub([]);
    Prescription.countDocuments = async () => 0;
    const session = makeSession(patientA);
    try {
      const response = await request(app).get("/api/v1/patients/me/prescriptions").set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.prescriptions, []);
      assert.deepEqual(response.body.data.pagination, { page: 1, limit: 10, total: 0, totalPages: 0 });
    } finally { session.restore(); Prescription.find = original.find; Prescription.countDocuments = original.count; }
  });

  it("serializes prescription details and medication allowlists for the owner", async () => {
    const record = makePrescription(new mongoose.Types.ObjectId(), patientA);
    const original = Prescription.findOne;
    const captured = {};
    Prescription.findOne = (filter) => { captured.filter = filter; return queryStub(record, captured); };
    const session = makeSession(patientA);
    try {
      const response = await request(app).get(`/api/v1/patients/me/prescriptions/${record._id}`).set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.equal(String(captured.filter.patientId), patientA.toString());
      assert.deepEqual(captured.filter.releasedAt, { $ne: null });
      const result = response.body.data.prescription;
      assert.equal(result.medications[0].medicationName, "Medication A");
      assert.equal(result.medications[0].refills, 1);
      assert.equal("_id" in result.medications[0], false);
      assert.equal("privateField" in result.medications[0], false);
      assert.equal(result.doctor.name, "Dr. Example");
      assert.deepEqual(result.appointment, { id: String(record.appointmentId._id), scheduledAt: record.appointmentId.scheduledAt.toISOString(), type: "video", status: "completed" });
      const body = JSON.stringify(response.body);
      assert.equal(body.includes("private@example.test"), false);
      assert.equal(body.includes("internalField"), false);
      assert.equal(body.includes(record.document.publicId), false);
    } finally { session.restore(); Prescription.findOne = original; }
  });

  it("returns 400 for invalid IDs and 404 for missing, foreign, or unreleased prescriptions", async () => {
    const original = Prescription.findOne;
    Prescription.findOne = () => queryStub(null);
    const session = makeSession(patientA);
    try {
      assert.equal((await request(app).get("/api/v1/patients/me/prescriptions/not-an-id").set("Cookie", session.cookie)).status, 400);
      assert.equal((await request(app).get(`/api/v1/patients/me/prescriptions/${new mongoose.Types.ObjectId()}`).set("Cookie", session.cookie)).status, 404);
    } finally { session.restore(); Prescription.findOne = original; }
  });
});

describe("Prescription document access", () => {
  it("returns a signed document URL for an owned released prescription", async () => {
    const id = new mongoose.Types.ObjectId();
    const record = makePrescription(id, patientA);
    const original = Prescription.findOne;
    const captured = {};
    Prescription.findOne = (filter) => { captured.filter = filter; return queryStub(record); };
    try {
      const { getPatientPrescriptionDocument } = await import("../src/services/prescription.service.js");
      const result = await getPatientPrescriptionDocument({ patientId: String(patientA), prescriptionId: String(id), download: true, storage: { generateDocumentDeliveryUrl: (args) => { assert.deepEqual(args, { publicId: record.document.publicId, version: 2, format: "pdf", download: true }); return "https://signed.example/prescription.pdf"; } } });
      assert.equal(result.documentUrl, "https://signed.example/prescription.pdf");
      assert.equal(String(captured.filter.patientId), patientA.toString());
      assert.deepEqual(captured.filter.releasedAt, { $ne: null });
    } finally { Prescription.findOne = original; }
  });

  it("denies missing, foreign, unreleased, or documentless prescription access", async () => {
    const id = new mongoose.Types.ObjectId();
    const original = Prescription.findOne;
    const { getPatientPrescriptionDocument } = await import("../src/services/prescription.service.js");
    Prescription.findOne = () => queryStub(null);
    try {
      await assert.rejects(getPatientPrescriptionDocument({ patientId: String(patientB), prescriptionId: String(id) }), { statusCode: 404 });
      Prescription.findOne = () => queryStub(makePrescription(id, patientA, { document: undefined }));
      await assert.rejects(getPatientPrescriptionDocument({ patientId: String(patientA), prescriptionId: String(id) }), { statusCode: 404 });
      await assert.rejects(getPatientPrescriptionDocument({ patientId: String(patientA), prescriptionId: "bad-id" }), { statusCode: 400 });
    } finally { Prescription.findOne = original; }
  });
});
