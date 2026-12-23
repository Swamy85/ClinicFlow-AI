import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import Session from "../src/models/Session.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";

const patientId = new mongoose.Types.ObjectId().toString();
const appointmentId = new mongoose.Types.ObjectId().toString();
const anotherAppointmentId = new mongoose.Types.ObjectId().toString();
const doctorId = new mongoose.Types.ObjectId().toString();
const patientCookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

const withDetailStubs = async ({ status = "confirmed", ownerId = patientId, exists = true, omitOptional = false } = {}, callback) => {
  const originals = {
    sessionFindOne: Session.findOne,
    appointmentFindOne: Appointment.findOne,
  };
  const record = {
    _id: new mongoose.Types.ObjectId(appointmentId),
    patientId: new mongoose.Types.ObjectId(ownerId),
    doctorId: {
      _id: new mongoose.Types.ObjectId(doctorId),
      fullName: "Jordan Lee",
      designation: "Consultant",
      email: "private-doctor@example.test",
      profilePhoto: { secureUrl: "private-image-url" },
    },
    scheduledAt: new Date("2099-01-05T04:30:00.000Z"),
    durationMinutes: 30,
    type: "video",
    status,
    reason: "Patient-provided visit reason",
    cancellationReason: status === "cancelled" ? "Schedule changed" : "",
    cancelledAt: status === "cancelled" ? new Date("2098-12-01T00:00:00.000Z") : null,
    createdAt: new Date("2098-11-01T00:00:00.000Z"),
    slotReservationKey: new mongoose.Types.ObjectId(),
    rescheduleLockToken: new mongoose.Types.ObjectId(),
  };
  if (omitOptional) {
    delete record.doctorId;
    delete record.reason;
    delete record.cancellationReason;
    delete record.cancelledAt;
    delete record.createdAt;
  }

  Session.findOne = () => ({ populate: async () => ({
    _id: "session",
    expiresAt: new Date(Date.now() + 60_000),
    userId: {
      _id: patientId,
      fullName: "Patient Example",
      email: "patient@example.test",
      dateOfBirth: null,
      role: USER_ROLES.PATIENT,
      status: "active",
      isEmailVerified: true,
    },
  }) });
  Appointment.findOne = (filter) => ({
    select() { return this; },
    populate() { return this; },
    lean: async () => exists && filter._id.toString() === appointmentId && filter.patientId.toString() === patientId && ownerId === patientId
      ? { ...record }
      : null,
  });

  try { await callback({ record }); }
  finally {
    Session.findOne = originals.sessionFindOne;
    Appointment.findOne = originals.appointmentFindOne;
  }
};

const detailRequest = (cookie, id = appointmentId, query = "") => request(app)
  .get(`/api/v1/appointments/${id}${query}`)
  .set("Cookie", cookie);

describe("patient appointment details", () => {
  it("requires authentication and patient role", async () => {
    assert.equal((await request(app).get(`/api/v1/appointments/${appointmentId}`)).status, 401);
    await withDetailStubs({}, async () => {
      const original = Session.findOne;
      Session.findOne = () => ({ populate: async () => ({
        _id: "session",
        expiresAt: new Date(Date.now() + 60_000),
        userId: { _id: patientId, fullName: "Doctor", email: "doctor@example.test", dateOfBirth: null, role: USER_ROLES.DOCTOR, status: "active", isEmailVerified: true },
      }) });
      try { assert.equal((await detailRequest(patientCookie)).status, 403); }
      finally { Session.findOne = original; }
    });
  });

  it("returns approved owned-appointment fields and ignores a forged patient query", async () => {
    await withDetailStubs({}, async () => {
      const response = await detailRequest(patientCookie, appointmentId, `?patientId=${new mongoose.Types.ObjectId()}`);
      assert.equal(response.status, 200);
      const result = response.body.data.appointment;
      assert.equal(result.id, appointmentId);
      assert.equal(result.status, "confirmed");
      assert.equal(result.reason, "Patient-provided visit reason");
      assert.equal(result.doctor.name, "Jordan Lee");
      assert.equal(result.doctor.designation, "Consultant");
      assert.equal("patientId" in result, false);
      assert.equal("slotReservationKey" in result, false);
      assert.equal("rescheduleLockToken" in result, false);
      assert.equal("email" in result.doctor, false);
      assert.equal("profilePhoto" in result.doctor, false);
    });
  });

  it("supports every existing appointment status and returns cancellation data only when cancelled", async () => {
    for (const status of ["pending", "confirmed", "completed", "cancelled", "no_show"]) {
      await withDetailStubs({ status }, async () => {
        const response = await detailRequest(patientCookie);
        assert.equal(response.status, 200);
        const result = response.body.data.appointment;
        assert.equal(result.status, status);
        assert.equal(result.cancellationReason, status === "cancelled" ? "Schedule changed" : "");
        assert.equal(Boolean(result.cancelledAt), status === "cancelled");
      });
    }
  });

  it("does not disclose appointments owned by another patient or missing appointments", async () => {
    await withDetailStubs({ ownerId: new mongoose.Types.ObjectId().toString() }, async () => {
      assert.equal((await detailRequest(patientCookie)).status, 404);
    });
    await withDetailStubs({ exists: false }, async () => {
      assert.equal((await detailRequest(patientCookie)).status, 404);
    });
    await withDetailStubs({}, async () => {
      assert.equal((await detailRequest(patientCookie, anotherAppointmentId)).status, 404);
    });
  });

  it("handles appointments with missing optional doctor and note fields", async () => {
    await withDetailStubs({ omitOptional: true }, async () => {
      const response = await detailRequest(patientCookie);
      assert.equal(response.status, 200);
      assert.equal(response.body.data.appointment.doctor, null);
      assert.equal(response.body.data.appointment.reason, "");
      assert.equal("createdAt" in response.body.data.appointment, false);
    });
  });

  it("rejects invalid appointment IDs", async () => {
    await withDetailStubs({}, async () => {
      assert.equal((await detailRequest(patientCookie, "not-an-id")).status, 400);
    });
  });
});
