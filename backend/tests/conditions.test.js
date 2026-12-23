import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import MedicalCondition, { CONDITION_CATEGORIES, CONDITION_SEVERITIES, CONDITION_STATUSES } from "../src/models/MedicalCondition.js";
import Session from "../src/models/Session.js";
import { getPatientConditions } from "../src/services/patient.service.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();
const clinician = new mongoose.Types.ObjectId();

const makeSessionStub = (userId, role = USER_ROLES.PATIENT) => {
  const token = "f".repeat(64);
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

describe("Patient existing conditions", () => {
  it("rejects unauthenticated and non-patient requests", async () => {
    const unauthenticated = await request(app).get("/api/v1/patients/me/conditions");
    assert.equal(unauthenticated.status, 401);

    const session = makeSessionStub(patientA, USER_ROLES.DOCTOR);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/conditions")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 403);
      assert.equal(response.body.success, false);
    } finally {
      session.restore();
    }
  });

  it("returns patient-scoped records and ignores client-supplied patient IDs", async () => {
    const originalFind = MedicalCondition.find;
    const diagnosedAt = new Date("2022-04-05T00:00:00.000Z");
    const createdAt = new Date("2024-05-06T09:30:00.000Z");
    const condition = {
      _id: new mongoose.Types.ObjectId(),
      patientId: patientA,
      recordedBy: clinician,
      name: "Documented condition",
      category: "chronic",
      description: "Clinician documented details.",
      diagnosedAt,
      status: "active",
      severity: "moderate",
      notes: "Approved note.",
      createdAt,
      privateClinicalField: "must not be returned",
    };
    let receivedFilter;
    let selectedFields;
    let sortFields;
    MedicalCondition.find = (filter) => {
      receivedFilter = filter;
      return {
        select(fields) { selectedFields = fields; return this; },
        sort(fields) { sortFields = fields; return this; },
        lean: async () => [condition],
      };
    };
    const session = makeSessionStub(patientA);

    try {
      const response = await request(app)
        .get(`/api/v1/patients/me/conditions?patientId=${patientB}`)
        .set("Cookie", session.cookie);

      assert.equal(response.status, 200);
      assert.deepEqual(receivedFilter, { patientId: patientA.toString() });
      assert.equal(selectedFields, "name category description diagnosedAt status severity notes createdAt");
      assert.deepEqual(sortFields, { diagnosedAt: -1, createdAt: -1 });
      assert.deepEqual(response.body.data.conditions, [{
        id: condition._id.toString(),
        name: "Documented condition",
        category: "chronic",
        description: "Clinician documented details.",
        diagnosedAt: diagnosedAt.toISOString(),
        status: "active",
        severity: "moderate",
        notes: "Approved note.",
        recordedAt: createdAt.toISOString(),
      }]);
      const body = JSON.stringify(response.body);
      assert.equal(body.includes("patient@example.test"), false);
      assert.equal(body.includes("recordedBy"), false);
      assert.equal(body.includes("privateClinicalField"), false);
    } finally {
      session.restore();
      MedicalCondition.find = originalFind;
    }
  });

  it("returns an empty collection when no conditions are recorded", async () => {
    const originalFind = MedicalCondition.find;
    MedicalCondition.find = () => ({
      select() { return this; },
      sort() { return this; },
      lean: async () => [],
    });
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/conditions")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.conditions, []);
    } finally {
      session.restore();
      MedicalCondition.find = originalFind;
    }
  });

  it("validates names, provenance, enums, lengths, and diagnosis dates", async () => {
    const valid = new MedicalCondition({
      patientId: patientA,
      recordedBy: clinician,
      name: "Documented condition",
      category: CONDITION_CATEGORIES[0],
      status: CONDITION_STATUSES[0],
      severity: CONDITION_SEVERITIES[0],
      diagnosedAt: new Date("2020-01-01T00:00:00.000Z"),
    });
    await valid.validate();

    const optional = new MedicalCondition({
      patientId: patientA,
      recordedBy: clinician,
      name: "Minimal condition",
    });
    await optional.validate();
    assert.equal(optional.category, undefined);
    assert.equal(optional.status, undefined);
    assert.equal(optional.severity, undefined);
    assert.equal(optional.diagnosedAt, null);

    for (const invalidFields of [
      { name: "   " },
      { name: "x".repeat(121) },
      { category: "appointment_reason" },
      { status: "suspected" },
      { severity: "critical" },
      { diagnosedAt: "not-a-date" },
      { diagnosedAt: new Date(Date.now() + 60_000) },
      { description: "x".repeat(2001) },
      { notes: "x".repeat(1001) },
    ]) {
      const invalid = new MedicalCondition({
        patientId: patientA,
        recordedBy: clinician,
        name: "Valid name",
        ...invalidFields,
      });
      await assert.rejects(invalid.validate(), mongoose.Error.ValidationError);
    }
  });

  it("rejects malformed authenticated patient identities", async () => {
    await assert.rejects(getPatientConditions("not-an-object-id"), { statusCode: 401 });
  });
});
