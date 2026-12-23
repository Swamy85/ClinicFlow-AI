import test, { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import { authorizeRoles } from "../src/middleware/authorize.middleware.js";
import MedicalHistory, { MEDICAL_HISTORY_CATEGORIES } from "../src/models/MedicalHistory.js";
import Session from "../src/models/Session.js";
import { getPatientMedicalHistory } from "../src/services/patient.service.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();
const clinician = new mongoose.Types.ObjectId();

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
  };
};

describe("Patient medical history", () => {
  it("requires an authenticated patient and rejects other roles", async () => {
    const unauthenticated = await request(app).get("/api/v1/patients/me/medical-history");
    assert.equal(unauthenticated.status, 401);

    const session = makeSessionStub(patientA, USER_ROLES.DOCTOR);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/medical-history")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 403);
      assert.equal(response.body.success, false);
    } finally {
      session.restore();
    }
  });

  it("scopes reads to the authenticated patient and ignores client patient IDs", async () => {
    const originalFind = MedicalHistory.find;
    const occurredAt = new Date("2021-04-03T00:00:00.000Z");
    const createdAt = new Date("2023-06-01T10:00:00.000Z");
    const record = {
      _id: new mongoose.Types.ObjectId(),
      category: "surgery",
      title: "Historical procedure",
      description: "Recorded by the clinic.",
      occurredAt,
      createdAt,
      patientId: patientA,
      recordedBy: clinician,
      privateStaffNote: "must not be serialized",
    };
    let receivedFilter;
    let selectedFields;
    let sortFields;
    MedicalHistory.find = (filter) => {
      receivedFilter = filter;
      return {
        select(fields) {
          selectedFields = fields;
          return this;
        },
        sort(fields) {
          sortFields = fields;
          return this;
        },
        lean: async () => [record],
      };
    };
    const session = makeSessionStub(patientA);

    try {
      const response = await request(app)
        .get(`/api/v1/patients/me/medical-history?patientId=${patientB}`)
        .set("Cookie", session.cookie);

      assert.equal(response.status, 200);
      assert.deepEqual(receivedFilter, { patientId: patientA.toString() });
      assert.equal(selectedFields, "category title description occurredAt createdAt");
      assert.deepEqual(sortFields, { occurredAt: -1, createdAt: -1 });
      assert.deepEqual(response.body.data.medicalHistory, [{
        id: record._id.toString(),
        category: "surgery",
        title: "Historical procedure",
        description: "Recorded by the clinic.",
        occurredAt: occurredAt.toISOString(),
        recordedAt: createdAt.toISOString(),
      }]);
      assert.equal(JSON.stringify(response.body).includes("patient@example.test"), false);
      assert.equal(JSON.stringify(response.body).includes("privateStaffNote"), false);
      assert.equal(JSON.stringify(response.body).includes(clinician.toString()), false);
    } finally {
      session.restore();
      MedicalHistory.find = originalFind;
    }
  });

  it("returns an empty collection for a patient without history", async () => {
    const originalFind = MedicalHistory.find;
    MedicalHistory.find = () => ({
      select() { return this; },
      sort() { return this; },
      lean: async () => [],
    });
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/medical-history")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.medicalHistory, []);
    } finally {
      session.restore();
      MedicalHistory.find = originalFind;
    }
  });

  it("validates required provenance, category, and field lengths", async () => {
    const valid = new MedicalHistory({
      patientId: patientA,
      recordedBy: clinician,
      category: MEDICAL_HISTORY_CATEGORIES[0],
      title: "Historical event",
      description: "Recorded history.",
    });
    await valid.validate();

    const missingProvenance = new MedicalHistory({
      patientId: patientA,
      category: "diagnosis",
      title: "Documented diagnosis",
    });
    await assert.rejects(missingProvenance.validate(), mongoose.Error.ValidationError);

    const invalid = new MedicalHistory({
      patientId: patientA,
      recordedBy: clinician,
      category: "appointment_reason",
      title: "x".repeat(121),
      description: "x".repeat(2001),
    });
    await assert.rejects(invalid.validate(), mongoose.Error.ValidationError);
  });

  it("enforces patient-role access in the route middleware", () => {
    const middleware = authorizeRoles(USER_ROLES.PATIENT);
    let status;
    const response = {
      status(value) { status = value; return this; },
      json() { return this; },
    };
    middleware({ user: { role: USER_ROLES.STAFF } }, response, () => assert.fail("must reject staff"));
    assert.equal(status, 403);
  });
});

test("medical history service rejects malformed authenticated identities", async () => {
  await assert.rejects(getPatientMedicalHistory("not-an-object-id"), { statusCode: 401 });
});
