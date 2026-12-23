import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import AppointmentSlotLock from "../src/models/AppointmentSlotLock.js";
import Notification from "../src/models/Notification.js";
import Session from "../src/models/Session.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";

const patientId = new mongoose.Types.ObjectId().toString();
const anotherPatientId = new mongoose.Types.ObjectId().toString();
const doctorId = new mongoose.Types.ObjectId().toString();
const appointmentId = new mongoose.Types.ObjectId().toString();
const reservationKey = new mongoose.Types.ObjectId();
const startsAt = new Date("2099-01-05T04:30:00.000Z");

const withStubs = async ({
  status = "confirmed",
  ownerId = patientId,
  failLockCleanup = false,
  failNotification = false,
} = {}, callback) => {
  const originalMethods = {
    sessionFindOne: Session.findOne,
    appointmentFindOne: Appointment.findOne,
    appointmentFindOneAndUpdate: Appointment.findOneAndUpdate,
    lockDeleteMany: AppointmentSlotLock.deleteMany,
    notificationCreate: Notification.create,
  };
  const appointment = {
    _id: new mongoose.Types.ObjectId(appointmentId),
    patientId: new mongoose.Types.ObjectId(ownerId),
    doctorId: new mongoose.Types.ObjectId(doctorId),
    scheduledAt: startsAt,
    durationMinutes: 30,
    type: "video",
    reason: "existing appointment note",
    status,
    cancellationReason: "",
    cancelledAt: null,
    slotReservationKey: reservationKey,
    deleted: false,
  };
  const initialLocks = [
    { doctorId, reservationKey: reservationKey.toString(), slotStart: startsAt },
    { doctorId, reservationKey: new mongoose.Types.ObjectId().toString(), slotStart: new Date(startsAt.getTime() + 15 * 60_000) },
    { doctorId: anotherPatientId, reservationKey: reservationKey.toString(), slotStart: startsAt },
  ];
  let locks = [...initialLocks];
  const notifications = [];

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
    lean: async () => {
      if (ownerId !== patientId || filter.patientId?.toString() !== patientId || filter._id?.toString() !== appointmentId) return null;
      if (filter.cancellationOperationId) {
        return appointment.cancellationOperationId?.toString() === filter.cancellationOperationId.toString() ? { ...appointment } : null;
      }
      return { ...appointment };
    },
  });
  Appointment.findOneAndUpdate = async (filter, update) => {
    if (filter.patientId.toString() !== patientId || filter._id.toString() !== appointmentId) return null;
    if (!filter.status.$in.includes(appointment.status) || appointment.scheduledAt.getTime() !== filter.scheduledAt.$eq.getTime() || appointment.scheduledAt <= filter.scheduledAt.$gt) return null;
    Object.assign(appointment, update.$set);
    return { ...appointment };
  };
  AppointmentSlotLock.deleteMany = async (filter) => {
    if (failLockCleanup) throw new Error("lock store unavailable");
    const before = locks.length;
    const retained = locks.filter((lock) => !(lock.doctorId.toString() === filter.doctorId.toString() && lock.reservationKey.toString() === filter.reservationKey.toString()));
    locks.splice(0, locks.length, ...retained);
    return { deletedCount: before - locks.length };
  };
  Notification.create = async (document) => {
    if (failNotification) throw new Error("notification unavailable");
    notifications.push(document);
  };

  try {
    await callback({ appointment, get locks() { return locks; }, initialLocks, notifications });
  } finally {
    Session.findOne = originalMethods.sessionFindOne;
    Appointment.findOne = originalMethods.appointmentFindOne;
    Appointment.findOneAndUpdate = originalMethods.appointmentFindOneAndUpdate;
    AppointmentSlotLock.deleteMany = originalMethods.lockDeleteMany;
    Notification.create = originalMethods.notificationCreate;
  }
};

const cancelRequest = (cookie, body = {}) => request(app)
  .patch(`/api/v1/appointments/${appointmentId}/cancel`)
  .set("Cookie", cookie)
  .send(body);

const patientCookie = `${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`;

describe("patient appointment cancellation", () => {
  it("requires authentication and patient role", async () => {
    assert.equal((await request(app).patch(`/api/v1/appointments/${appointmentId}/cancel`).send({})).status, 401);
    await withStubs({}, async () => {
      // Replace session identity for this request to verify role authorization.
      const original = Session.findOne;
      Session.findOne = () => ({ populate: async () => ({ _id: "session", expiresAt: new Date(Date.now() + 60_000), userId: { _id: patientId, fullName: "Doctor Example", email: "doctor@example.test", dateOfBirth: null, role: USER_ROLES.DOCTOR, status: "active", isEmailVerified: true } }) });
      try { assert.equal((await cancelRequest(patientCookie)).status, 403); }
      finally { Session.findOne = original; }
    });
  });

  it("cancels an owned upcoming appointment, keeps the record, and returns no private fields", async () => {
    await withStubs({}, async ({ appointment, initialLocks, notifications, locks }) => {
      const response = await cancelRequest(patientCookie, { cancellationReason: "Schedule changed" });
      assert.equal(response.status, 200);
      assert.equal(response.body.data.appointment.status, "cancelled");
      assert.equal(appointment.cancellationReason, "Schedule changed");
      assert.equal(appointment.reason, "existing appointment note");
      assert.equal(appointment.deleted, false);
      assert.equal("slotReservationKey" in response.body.data.appointment, false);
      assert.equal("patientId" in response.body.data.appointment, false);
      assert.equal("cancellationOperationId" in response.body.data.appointment, false);
      assert.equal(locks.length, initialLocks.length - 1);
      assert.equal(locks.some((lock) => lock.doctorId === doctorId && lock.reservationKey === reservationKey.toString()), false);
      assert.equal(locks.some((lock) => lock.doctorId === anotherPatientId), true);
      assert.equal(notifications.length, 1);
      assert.equal(notifications[0].type, "appointment_cancelled");
    });
  });

  it("rejects forged patient IDs, invalid IDs, malformed reasons, and other owners", async () => {
    await withStubs({ ownerId: anotherPatientId }, async () => {
      assert.equal((await cancelRequest(patientCookie)).status, 404);
    });
    await withStubs({}, async () => {
      assert.equal((await request(app).patch("/api/v1/appointments/bad-id/cancel").set("Cookie", patientCookie).send({})).status, 400);
      assert.equal((await cancelRequest(patientCookie, { patientId: anotherPatientId })).status, 400);
      assert.equal((await cancelRequest(patientCookie, { cancellationReason: "x".repeat(301) })).status, 400);
    });
  });

  it("rejects completed, cancelled, no-show, and past appointments without notifying", async () => {
    for (const ineligibleStatus of ["completed", "cancelled", "no_show"]) {
      await withStubs({ status: ineligibleStatus }, async ({ notifications }) => {
        assert.equal((await cancelRequest(patientCookie)).status, 409);
        assert.equal(notifications.length, 0);
      });
    }
    await withStubs({}, async ({ appointment, notifications }) => {
      appointment.scheduledAt = new Date("2000-01-01T00:00:00.000Z");
      assert.equal((await cancelRequest(patientCookie)).status, 409);
      assert.equal(notifications.length, 0);
    });
  });

  it("allows only one concurrent cancellation and does not create duplicate notifications", async () => {
    await withStubs({}, async ({ appointment, notifications }) => {
      const results = await Promise.all([cancelRequest(patientCookie), cancelRequest(patientCookie)]);
      assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
      assert.equal(appointment.status, "cancelled");
      assert.equal(notifications.length, 1);
    });
  });

  it("treats lock cleanup and notification failures as best effort after commit", async () => {
    await withStubs({ failLockCleanup: true, failNotification: true }, async ({ appointment }) => {
      const response = await cancelRequest(patientCookie);
      assert.equal(response.status, 200);
      assert.equal(appointment.status, "cancelled");
    });
  });
});
