import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import request from "supertest";
import mongoose from "mongoose";

import app from "../src/app.js";
import Session from "../src/models/Session.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { authorizeRoles } from "../src/middleware/authorize.middleware.js";
import { USER_ROLES } from "../src/constants/roles.js";
import { getCurrentUser } from "../src/controllers/auth.controller.js";

describe("ClinicFlow AI API", () => {
  it("should return the API welcome message", async () => {
    const response = await request(app).get("/");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(
      response.body.message,
      "Welcome to ClinicFlow AI API"
    );
  });

  it("should return API version information", async () => {
    const response = await request(app).get("/api/v1");

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.apiVersion, "v1");
  });

  it("should return 404 for an unknown route", async () => {
    const response = await request(app).get("/unknown-test-route");

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.equal(response.body.statusCode, 404);
  });

  it("should require authentication for upcoming patient appointments", async () => {
    const response = await request(app).get(
      "/api/v1/appointments/upcoming"
    );

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Authentication required");
  });

  it("should authenticate with a tab-scoped bearer token and prefer it to cookies", async () => {
    const originalFindOne = Session.findOne;
    const patientId = new mongoose.Types.ObjectId();
    const acceptedToken = "1".repeat(64);
    let queriedTokenHash;
    Session.findOne = (filter) => {
      queriedTokenHash = filter.tokenHash;
      return {
        populate: async () => ({
          _id: { toString: () => "tab-session" },
          expiresAt: new Date(Date.now() + 60_000),
          userId: {
            _id: patientId,
            fullName: "Tab Patient",
            email: "tab-patient@example.test",
            role: USER_ROLES.PATIENT,
            status: "active",
            isEmailVerified: true,
          },
        }),
      };
    };

    try {
      const response = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${acceptedToken}`)
        .set("Cookie", `${AUTH_CONFIG.cookie.name}=${"2".repeat(64)}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.data.user.id, patientId.toString());
      assert.equal(response.body.data.user.role, USER_ROLES.PATIENT);
      assert.equal(
        queriedTokenHash,
        createHash("sha256").update(acceptedToken).digest("hex")
      );

      const emptyTab = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", "Bearer")
        .set("Cookie", `${AUTH_CONFIG.cookie.name}=${"2".repeat(64)}`);
      assert.equal(emptyTab.status, 401);
      assert.equal(emptyTab.body.message, "Authentication required");
    } finally {
      Session.findOne = originalFindOne;
    }
  });

  it("should require authentication for patient appointment statistics", async () => {
    const response = await request(app).get(
      "/api/v1/appointments/statistics"
    );

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Authentication required");
  });

  it("should require authentication for patient recent activity", async () => {
    const response = await request(app).get(
      "/api/v1/appointments/recent-activity"
    );

    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, "Authentication required");
  });

  it("should require authentication for notification retrieval and read actions", async () => {
    const requests = await Promise.all([
      request(app).get("/api/v1/notifications"),
      request(app).patch("/api/v1/notifications/read-all"),
      request(app).patch(
        "/api/v1/notifications/64b000000000000000000001/read"
      ),
    ]);

    for (const response of requests) {
      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
      assert.equal(response.body.message, "Authentication required");
    }
  });

  it("should require authentication for emergency contact actions", async () => {
    const responses = await Promise.all([
      request(app).get("/api/v1/patients/me/emergency-contact"),
      request(app).put("/api/v1/patients/me/emergency-contact").send({}),
      request(app).delete("/api/v1/patients/me/emergency-contact"),
    ]);

    for (const response of responses) {
      assert.equal(response.status, 401);
      assert.equal(response.body.message, "Authentication required");
    }
  });

  it("should require authentication for patient profile photo actions", async () => {
    const responses = await Promise.all([
      request(app).get("/api/v1/patients/me/profile-photo"),
      request(app).post("/api/v1/patients/me/profile-photo"),
      request(app).delete("/api/v1/patients/me/profile-photo"),
    ]);
    for (const response of responses) {
      assert.equal(response.status, 401);
      assert.equal(response.body.message, "Authentication required");
    }
  });

  it("should update only the authenticated patient's name and expose it through /auth/me", async () => {
    const originalSessionFindOne = Session.findOne;
    const originalUserFindOneAndUpdate = User.findOneAndUpdate;
    const token = "d".repeat(64);
    const patientObjectId = new mongoose.Types.ObjectId();
    const authenticatedPatient = {
      _id: patientObjectId,
      fullName: "Patient Example",
      email: "patient@example.test",
      dateOfBirth: null,
      bloodGroup: null,
      role: USER_ROLES.PATIENT,
      designation: null,
      status: "active",
      isEmailVerified: true,
    };
    let receivedFilter;
    let receivedUpdate;
    let receivedOptions;
    let selectedFields;
    Session.findOne = () => ({
      populate: async () => ({
        _id: { toString: () => "session-id" },
        expiresAt: new Date(Date.now() + 60_000),
        userId: authenticatedPatient,
      }),
    });
    User.findOneAndUpdate = (filter, update, options) => {
      receivedFilter = filter;
      receivedUpdate = update;
      receivedOptions = options;
      return {
        select(fields) { selectedFields = fields; return this; },
        lean: async () => {
          authenticatedPatient.fullName = update.$set.fullName;
          authenticatedPatient.dateOfBirth = update.$set.dateOfBirth;
          authenticatedPatient.bloodGroup = update.$set.bloodGroup;
          return {
            fullName: authenticatedPatient.fullName,
            dateOfBirth: authenticatedPatient.dateOfBirth,
            bloodGroup: authenticatedPatient.bloodGroup,
          };
        },
      };
    };

    try {
      const cookie = `${AUTH_CONFIG.cookie.name}=${token}`;
      const updated = await request(app)
        .patch("/api/v1/patients/me/profile")
        .set("Cookie", cookie)
        .send({ fullName: "  Jamie   Example ", dateOfBirth: "1990-02-28", bloodGroup: "O+" });

      assert.equal(updated.status, 200);
      assert.deepEqual(updated.body.data.user, {
        fullName: "Jamie Example",
        dateOfBirth: "1990-02-28",
        bloodGroup: "O+",
      });
      assert.deepEqual(receivedFilter, { _id: patientObjectId.toString(), role: USER_ROLES.PATIENT });
      assert.deepEqual(receivedUpdate, { $set: {
        fullName: "Jamie Example",
        dateOfBirth: new Date("1990-02-28T00:00:00.000Z"),
        bloodGroup: "O+",
      } });
      assert.deepEqual(receivedOptions, { new: true, runValidators: true });
      assert.equal(selectedFields, "fullName dateOfBirth bloodGroup");

      const currentUser = await request(app).get("/api/v1/auth/me").set("Cookie", cookie);
      assert.equal(currentUser.status, 200);
      assert.equal(currentUser.body.data.user.fullName, "Jamie Example");
      assert.equal(currentUser.body.data.user.dateOfBirth, "1990-02-28");
      assert.equal(currentUser.body.data.user.bloodGroup, "O+");
      assert.equal(Object.hasOwn(currentUser.body.data.user, "password"), false);

      const unexpectedField = await request(app)
        .patch("/api/v1/patients/me/profile")
        .set("Cookie", cookie)
        .send({ fullName: "Another Name", role: USER_ROLES.DOCTOR });
      assert.equal(unexpectedField.status, 400);
      assert.deepEqual(receivedUpdate, { $set: {
        fullName: "Jamie Example",
        dateOfBirth: new Date("1990-02-28T00:00:00.000Z"),
        bloodGroup: "O+",
      } });

      const attemptedEmailChange = await request(app)
        .patch("/api/v1/patients/me/profile")
        .set("Cookie", cookie)
        .send({ fullName: "Jamie Example", email: "new@example.test" });
      assert.equal(attemptedEmailChange.status, 400);
    } finally {
      Session.findOne = originalSessionFindOne;
      User.findOneAndUpdate = originalUserFindOneAndUpdate;
    }
  });

  it("should reject unauthenticated and non-patient profile updates", async () => {
    const unauthenticated = await request(app)
      .patch("/api/v1/patients/me/profile")
      .send({ fullName: "Jamie Example" });
    assert.equal(unauthenticated.status, 401);

    const originalSessionFindOne = Session.findOne;
    Session.findOne = () => ({
      populate: async () => ({
        _id: { toString: () => "session-id" },
        expiresAt: new Date(Date.now() + 60_000),
        userId: {
          _id: new mongoose.Types.ObjectId(),
          fullName: "Doctor Example",
          email: "doctor@example.test",
          role: USER_ROLES.DOCTOR,
          designation: "doctor",
          status: "active",
          isEmailVerified: true,
        },
      }),
    });
    try {
      const response = await request(app)
        .patch("/api/v1/patients/me/profile")
        .set("Cookie", `${AUTH_CONFIG.cookie.name}=${"e".repeat(64)}`)
        .send({ fullName: "Jamie Example" });
      assert.equal(response.status, 403);
    } finally {
      Session.findOne = originalSessionFindOne;
    }
  });

  it("should serialize /auth/me without emergency contact or internal fields", () => {
    let body;
    const response = {
      status(code) {
        assert.equal(code, 200);
        return this;
      },
      json(value) {
        body = value;
        return this;
      },
    };

    getCurrentUser(
      {
        user: {
          id: "patient-id",
          fullName: "Patient Example",
          email: "patient@example.test",
          role: USER_ROLES.PATIENT,
          designation: null,
          status: "active",
          profilePhotoUrl: "https://res.cloudinary.com/private/signed.jpg",
          emergencyContact: { name: "Private Person" },
          password: "secret",
        },
        session: { id: "session-id", expiresAt: new Date(), token: "secret" },
      },
      response
    );

    assert.deepEqual(Object.keys(body.data.user).sort(), [
      "bloodGroup",
      "dateOfBirth",
      "designation",
      "email",
      "fullName",
      "id",
      "profilePhotoUrl",
      "role",
      "status",
    ]);
    assert.deepEqual(Object.keys(body.data.session).sort(), ["expiresAt", "id"]);
    assert.equal(body.data.user.profilePhotoUrl, "https://res.cloudinary.com/private/signed.jpg");
    assert.equal(JSON.stringify(body).includes("Private Person"), false);
    assert.equal(JSON.stringify(body).includes("secret"), false);
  });

  it("should reject non-patient sessions from all emergency contact actions", async () => {
    const originalFindOne = Session.findOne;
    const token = "a".repeat(64);
    Session.findOne = () => ({
      populate: async () => ({
        _id: { toString: () => "session-id" },
        expiresAt: new Date(Date.now() + 60_000),
        userId: {
          _id: new mongoose.Types.ObjectId(),
          fullName: "Doctor Example",
          email: "doctor@example.test",
          role: USER_ROLES.DOCTOR,
          designation: "doctor",
          status: "active",
          isEmailVerified: true,
          emergencyContact: { name: "Must not be accessible" },
          profilePhoto: { secureUrl: "https://private.example/photo" },
        },
      }),
    });

    try {
      const cookie = `${AUTH_CONFIG.cookie.name}=${token}`;
      const responses = await Promise.all([
        request(app)
          .get("/api/v1/patients/me/emergency-contact")
          .set("Cookie", cookie),
        request(app)
          .put("/api/v1/patients/me/emergency-contact")
          .set("Cookie", cookie)
          .send({ name: "Someone", relationship: "Friend", phone: "+1 555 123 4567" }),
        request(app)
          .delete("/api/v1/patients/me/emergency-contact")
          .set("Cookie", cookie),
        request(app)
          .get("/api/v1/patients/me/profile-photo")
          .set("Cookie", cookie),
        request(app)
          .post("/api/v1/patients/me/profile-photo")
          .set("Cookie", cookie),
        request(app)
          .delete("/api/v1/patients/me/profile-photo")
          .set("Cookie", cookie),
      ]);

      for (const response of responses) {
        assert.equal(response.status, 403);
        assert.equal(response.body.success, false);
        assert.equal(response.body.message, "You do not have permission to access this resource");
      }
    } finally {
      Session.findOne = originalFindOne;
    }
  });

  it("should validate patient profile-photo uploads before storage", async () => {
    const originalFindOne = Session.findOne;
    const token = "c".repeat(64);
    Session.findOne = () => ({
      populate: async () => ({
        _id: "session-id",
        expiresAt: new Date(Date.now() + 60_000),
        userId: {
          _id: new mongoose.Types.ObjectId(),
          fullName: "Patient Example",
          email: "patient@example.test",
          role: USER_ROLES.PATIENT,
          status: "active",
          isEmailVerified: true,
        },
      }),
    });
    try {
      const cookie = `${AUTH_CONFIG.cookie.name}=${token}`;
      const unsupported = await request(app)
        .post("/api/v1/patients/me/profile-photo")
        .set("Cookie", cookie)
        .attach("photo", Buffer.from("<svg/>"), { filename: "photo.svg", contentType: "image/svg+xml" });
      const mismatch = await request(app)
        .post("/api/v1/patients/me/profile-photo")
        .set("Cookie", cookie)
        .attach("photo", Buffer.from("not an image"), { filename: "photo.png", contentType: "image/png" });
      const oversized = await request(app)
        .post("/api/v1/patients/me/profile-photo")
        .set("Cookie", cookie)
        .attach("photo", Buffer.alloc(5 * 1024 * 1024 + 1, 1), { filename: "photo.jpg", contentType: "image/jpeg" });

      assert.equal(unsupported.status, 400);
      assert.equal(mismatch.status, 400);
      assert.equal(oversized.status, 413);
    } finally {
      Session.findOne = originalFindOne;
    }
  });

  it("should save and return emergency contact through the authenticated patient routes", async () => {
    const originalSessionFindOne = Session.findOne;
    const originalUserFindOne = User.findOne;
    const originalUserFindOneAndUpdate = User.findOneAndUpdate;
    const token = "b".repeat(64);
    const patientObjectId = new mongoose.Types.ObjectId();
    const savedContact = {
      name: "Jamie Example",
      relationship: "Sibling",
      phone: "+1 (555) 123-4567",
    };
    let updateFilter;
    let updateDocument;
    let updateOptions;
    let selectedUpdateFields;
    let readFilter;
    let selectedReadFields;
    let updateCount = 0;

    Session.findOne = () => ({
      populate: async () => ({
        _id: { toString: () => "session-id" },
        expiresAt: new Date(Date.now() + 60_000),
        userId: {
          _id: patientObjectId,
          fullName: "Patient Example",
          email: "patient@example.test",
          role: USER_ROLES.PATIENT,
          designation: null,
          status: "active",
          isEmailVerified: true,
        },
      }),
    });
    User.findOneAndUpdate = (filter, update, options) => {
      updateCount += 1;
      updateFilter = filter;
      updateDocument = update;
      updateOptions = options;
      return {
        select(fields) {
          selectedUpdateFields = fields;
          return this;
        },
        lean: async () => ({ emergencyContact: update.$set.emergencyContact }),
      };
    };
    User.findOne = (filter) => {
      readFilter = filter;
      return {
        select(fields) {
          selectedReadFields = fields;
          return this;
        },
        lean: async () => ({ emergencyContact: savedContact }),
      };
    };

    try {
      const cookie = `${AUTH_CONFIG.cookie.name}=${token}`;
      const savedResponse = await request(app)
        .put("/api/v1/patients/me/emergency-contact")
        .set("Cookie", cookie)
        .send({
          name: " Jamie   Example ",
          relationship: " Sibling ",
          phone: " +1 (555) 123-4567 ",
        });

      assert.equal(savedResponse.status, 200);
      assert.deepEqual(savedResponse.body.data.emergencyContact, savedContact);
      assert.deepEqual(updateFilter, {
        _id: patientObjectId.toString(),
        role: USER_ROLES.PATIENT,
      });
      assert.deepEqual(updateDocument, { $set: { emergencyContact: savedContact } });
      assert.deepEqual(updateOptions, { new: true, runValidators: true });
      assert.equal(selectedUpdateFields, "emergencyContact");

      const readResponse = await request(app)
        .get("/api/v1/patients/me/emergency-contact")
        .set("Cookie", cookie);
      assert.equal(readResponse.status, 200);
      assert.deepEqual(readResponse.body.data.emergencyContact, savedContact);
      assert.deepEqual(readFilter, {
        _id: patientObjectId.toString(),
        role: USER_ROLES.PATIENT,
      });
      assert.equal(selectedReadFields, "emergencyContact");

      const maliciousScopeResponse = await request(app)
        .put("/api/v1/patients/me/emergency-contact")
        .set("Cookie", cookie)
        .send({ ...savedContact, patientId: "another-patient" });
      assert.equal(maliciousScopeResponse.status, 400);
      assert.equal(updateCount, 1);
    } finally {
      Session.findOne = originalSessionFindOne;
      User.findOne = originalUserFindOne;
      User.findOneAndUpdate = originalUserFindOneAndUpdate;
    }
  });

  it("should reject non-patient roles from patient-only routes", () => {
    const middleware = authorizeRoles(USER_ROLES.PATIENT);
    let responseStatus;
    let responseBody;
    let nextCalled = false;
    const response = {
      status(code) {
        responseStatus = code;
        return this;
      },
      json(body) {
        responseBody = body;
        return this;
      },
    };

    middleware(
      { user: { role: USER_ROLES.DOCTOR } },
      response,
      () => { nextCalled = true; }
    );

    assert.equal(responseStatus, 403);
    assert.equal(responseBody.success, false);
    assert.equal(nextCalled, false);
  });
});
