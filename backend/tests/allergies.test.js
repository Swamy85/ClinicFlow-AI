import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import Allergy, { ALLERGY_CATEGORIES, ALLERGY_SEVERITIES, ALLERGY_STATUSES } from "../src/models/Allergy.js";
import Session from "../src/models/Session.js";
import { getPatientAllergies } from "../src/services/patient.service.js";

const patientA = new mongoose.Types.ObjectId();
const patientB = new mongoose.Types.ObjectId();
const clinician = new mongoose.Types.ObjectId();

const makeSessionStub = (userId, role = USER_ROLES.PATIENT) => {
  const token = "e".repeat(64);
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

describe("Patient allergies", () => {
  it("rejects unauthenticated and non-patient requests", async () => {
    const unauthenticated = await request(app).get("/api/v1/patients/me/allergies");
    assert.equal(unauthenticated.status, 401);

    const session = makeSessionStub(patientA, USER_ROLES.STAFF);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/allergies")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 403);
      assert.equal(response.body.success, false);
    } finally {
      session.restore();
    }
  });

  it("returns multiple records scoped to the authenticated patient with explicit serialization", async () => {
    const originalFind = Allergy.find;
    const identifiedAt = new Date("2020-02-03T00:00:00.000Z");
    const createdAt = new Date("2024-03-04T10:15:00.000Z");
    const first = {
      _id: new mongoose.Types.ObjectId(),
      patientId: patientA,
      recordedBy: clinician,
      name: "Substance A",
      category: "food",
      reaction: "Recorded reaction",
      severity: "moderate",
      identifiedAt,
      notes: "Clinician recorded note.",
      status: "active",
      createdAt,
      password: "must not be returned",
    };
    const second = {
      _id: new mongoose.Types.ObjectId(),
      patientId: patientA,
      recordedBy: clinician,
      name: "Substance B",
      reaction: "",
      notes: "",
      createdAt,
      staffOnly: "must not be returned",
    };
    let receivedFilter;
    let selectedFields;
    let sortFields;
    Allergy.find = (filter) => {
      receivedFilter = filter;
      return {
        select(fields) { selectedFields = fields; return this; },
        sort(fields) { sortFields = fields; return this; },
        lean: async () => [first, second],
      };
    };
    const session = makeSessionStub(patientA);

    try {
      const response = await request(app)
        .get(`/api/v1/patients/me/allergies?patientId=${patientB}`)
        .set("Cookie", session.cookie);

      assert.equal(response.status, 200);
      assert.deepEqual(receivedFilter, { patientId: patientA.toString() });
      assert.equal(selectedFields, "name category reaction severity identifiedAt notes status createdAt");
      assert.deepEqual(sortFields, { identifiedAt: -1, createdAt: -1 });
      assert.deepEqual(response.body.data.allergies, [
        {
          id: first._id.toString(), name: "Substance A", category: "food",
          reaction: "Recorded reaction", severity: "moderate",
          identifiedAt: identifiedAt.toISOString(), notes: "Clinician recorded note.",
          status: "active", recordedAt: createdAt.toISOString(),
        },
        {
          id: second._id.toString(), name: "Substance B", category: null,
          reaction: "", severity: null, identifiedAt: null, notes: "",
          status: null, recordedAt: createdAt.toISOString(),
        },
      ]);
      const body = JSON.stringify(response.body);
      assert.equal(body.includes("patient@example.test"), false);
      assert.equal(body.includes("recordedBy"), false);
      assert.equal(body.includes("must not be returned"), false);
    } finally {
      session.restore();
      Allergy.find = originalFind;
    }
  });

  it("returns an empty allergy list without implying the patient has no allergies", async () => {
    const originalFind = Allergy.find;
    Allergy.find = () => ({
      select() { return this; },
      sort() { return this; },
      lean: async () => [],
    });
    const session = makeSessionStub(patientA);
    try {
      const response = await request(app)
        .get("/api/v1/patients/me/allergies")
        .set("Cookie", session.cookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.allergies, []);
      assert.equal(JSON.stringify(response.body).toLowerCase().includes("no known allergies"), false);
    } finally {
      session.restore();
      Allergy.find = originalFind;
    }
  });

  it("validates allergy name, provenance, optional category, severity, and status", async () => {
    const valid = new Allergy({
      patientId: patientA,
      recordedBy: clinician,
      name: "Allergy name",
      category: ALLERGY_CATEGORIES[0],
      severity: ALLERGY_SEVERITIES[0],
      status: ALLERGY_STATUSES[0],
    });
    await valid.validate();

    const optional = new Allergy({ patientId: patientA, recordedBy: clinician, name: "Minimal record" });
    await optional.validate();

    const missingName = new Allergy({ patientId: patientA, recordedBy: clinician, name: "   " });
    await assert.rejects(missingName.validate(), mongoose.Error.ValidationError);

    for (const invalidFields of [
      { category: "appointment_reason" },
      { severity: "critical" },
      { status: "unverified_guess" },
      { name: "x".repeat(121) },
      { identifiedAt: new Date(Date.now() + 60_000) },
      { reaction: "x".repeat(501) },
      { notes: "x".repeat(1001) },
    ]) {
      const invalid = new Allergy({
        patientId: patientA,
        recordedBy: clinician,
        name: "Valid name",
        ...invalidFields,
      });
      await assert.rejects(invalid.validate(), mongoose.Error.ValidationError);
    }
  });

  it("rejects malformed authenticated patient identities in the read service", async () => {
    await assert.rejects(getPatientAllergies("not-an-object-id"), { statusCode: 401 });
  });
});
