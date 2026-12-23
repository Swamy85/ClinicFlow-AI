import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import AppointmentSlotLock from "../src/models/AppointmentSlotLock.js";
import DoctorAvailability from "../src/models/DoctorAvailability.js";
import Notification from "../src/models/Notification.js";
import Session from "../src/models/Session.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../src/constants/roles.js";

const patientId = new mongoose.Types.ObjectId().toString();
const otherPatientId = new mongoose.Types.ObjectId().toString();
const doctorId = new mongoose.Types.ObjectId().toString();
const appointmentId = new mongoose.Types.ObjectId().toString();
const reservationKey = new mongoose.Types.ObjectId();
const originalStart = new Date("2099-01-05T04:30:00.000Z");
const replacementStart = "2099-01-05T05:00:00.000Z";
const replacementDate = "2099-01-05";

const withRescheduleStubs = async ({
  role = USER_ROLES.PATIENT,
  ownerId = patientId,
  status = "confirmed",
  appointmentStart = originalStart,
  existingStatus = ACCOUNT_STATUS.ACTIVE,
  accepting = true,
  failCommit = false,
  failNotification = false,
  occupiedReplacement = false,
  expiredReplacement = false,
  otherAppointments = [],
  failInsert = false,
} = {}, callback) => {
  const originals = {
    sessionFindOne: Session.findOne,
    userFindById: User.findById,
    appointmentFindOne: Appointment.findOne,
    appointmentFindOneAndUpdate: Appointment.findOneAndUpdate,
    appointmentUpdateOne: Appointment.updateOne,
    appointmentFind: Appointment.find,
    availabilityFindOne: DoctorAvailability.findOne,
    lockFind: AppointmentSlotLock.find,
    lockDeleteMany: AppointmentSlotLock.deleteMany,
    lockInsertMany: AppointmentSlotLock.insertMany,
    lockUpdateMany: AppointmentSlotLock.updateMany,
    lockUpdateOne: AppointmentSlotLock.updateOne,
    notificationCreate: Notification.create,
  };
  const currentAppointment = {
    _id: new mongoose.Types.ObjectId(appointmentId),
    patientId: new mongoose.Types.ObjectId(ownerId),
    doctorId: new mongoose.Types.ObjectId(doctorId),
    scheduledAt: appointmentStart,
    durationMinutes: 30,
    type: "video",
    reason: "private reason stays unchanged",
    status,
    slotReservationKey: reservationKey,
    rescheduleLockToken: null,
    rescheduleLockExpiresAt: null,
    updatedAt: new Date("2090-01-01T00:00:00.000Z"),
  };
  const locks = new Map();
  const notificationDocuments = [];
  const lockKey = (slotStart) => `${doctorId}:${new Date(slotStart).toISOString()}`;
  const oldExpiry = new Date(appointmentStart.getTime() + 30 * 60_000 + 86_400_000);
  for (const offset of [0, 15]) {
    const start = new Date(appointmentStart.getTime() + offset * 60_000);
    locks.set(lockKey(start), {
      doctorId,
      slotStart: start,
      reservationKey,
      expiresAt: oldExpiry,
    });
  }
  if (occupiedReplacement) {
    const start = new Date(replacementStart);
    locks.set(lockKey(start), {
      doctorId,
      slotStart: start,
      reservationKey: new mongoose.Types.ObjectId(),
      expiresAt: new Date("2099-01-07T00:00:00.000Z"),
    });
  }
  if (expiredReplacement) {
    const start = new Date(replacementStart);
    locks.set(lockKey(start), {
      doctorId,
      slotStart: start,
      reservationKey: new mongoose.Types.ObjectId(),
      expiresAt: new Date("2000-01-01T00:00:00.000Z"),
    });
  }

  Session.findOne = () => ({
    populate: async () => ({
      _id: "session-id",
      expiresAt: new Date(Date.now() + 60_000),
      userId: {
        _id: patientId,
        fullName: "Patient Example",
        email: "patient@example.test",
        role,
        status: ACCOUNT_STATUS.ACTIVE,
        isEmailVerified: true,
      },
    }),
  });
  User.findById = (id) => ({
    select: async () => id.toString() === doctorId
      ? { _id: doctorId, role: USER_ROLES.DOCTOR, status: existingStatus, isEmailVerified: true }
      : { _id: patientId, role: USER_ROLES.PATIENT, status: ACCOUNT_STATUS.ACTIVE, isEmailVerified: true },
  });
  Appointment.findOne = (filter) => ({
    select() { return this; },
    lean: async () => {
      const targetTime = filter.scheduledAt;
      if (filter.patientId?.toString() !== ownerId) return null;
      if (targetTime && currentAppointment.scheduledAt.getTime() !== targetTime.getTime()) return null;
      if (filter.slotReservationKey && currentAppointment.slotReservationKey?.toString() !== filter.slotReservationKey.toString()) return null;
      return { ...currentAppointment };
    },
  });
  Appointment.findOneAndUpdate = async (filter, update) => {
    if (filter._id.toString() !== appointmentId || filter.patientId.toString() !== patientId) return null;
    if (filter.scheduledAt && currentAppointment.scheduledAt.getTime() !== filter.scheduledAt.getTime()) return null;
    if (filter.status?.$in && !filter.status.$in.includes(currentAppointment.status)) return null;
    if (filter.$or && currentAppointment.rescheduleLockToken && currentAppointment.rescheduleLockExpiresAt > new Date()) return null;
    if (filter.rescheduleLockToken && currentAppointment.rescheduleLockToken?.toString() !== filter.rescheduleLockToken.toString()) return null;
    if (update.$set?.rescheduleLockToken) {
      currentAppointment.rescheduleLockToken = update.$set.rescheduleLockToken;
      currentAppointment.rescheduleLockExpiresAt = update.$set.rescheduleLockExpiresAt;
      return { ...currentAppointment };
    }
    if (failCommit) return null;
    Object.assign(currentAppointment, update.$set || {});
    if (update.$unset) {
      for (const field of Object.keys(update.$unset)) currentAppointment[field] = null;
    }
    currentAppointment.updatedAt = new Date();
    return { ...currentAppointment };
  };
  Appointment.updateOne = async (filter) => {
    if (currentAppointment.rescheduleLockToken?.toString() === filter.rescheduleLockToken?.toString()) {
      currentAppointment.rescheduleLockToken = null;
      currentAppointment.rescheduleLockExpiresAt = null;
    }
    return { modifiedCount: 1 };
  };
  Appointment.find = (filter) => ({
    select() { return this; },
    lean: async () => {
      if (filter._id?.$ne?.toString() === appointmentId) return otherAppointments;
      return [
        ...(filter._id?.$ne ? [] : [{ scheduledAt: appointmentStart, durationMinutes: 30 }]),
        ...otherAppointments,
      ];
    },
  });
  DoctorAvailability.findOne = () => ({
    lean: async () => ({
      doctorId,
      timezone: "Asia/Kolkata",
      slotDurationMinutes: 30,
      isAcceptingAppointments: accepting,
      weeklySchedule: [{ dayOfWeek: 1, isAvailable: true, workingHours: [{ startTime: "10:00", endTime: "11:00" }], breaks: [] }],
      dateOverrides: [],
    }),
  });
  AppointmentSlotLock.find = (filter) => ({
    select() { return this; },
    lean: async () => [...locks.values()].filter((lock) =>
      lock.doctorId.toString() === filter.doctorId.toString() &&
      filter.slotStart.$in.some((slot) => slot.getTime() === lock.slotStart.getTime()) &&
      lock.expiresAt > new Date() &&
      (filter.reservationKey?.$ne
        ? lock.reservationKey.toString() !== filter.reservationKey.$ne.toString()
        : !filter.reservationKey || lock.reservationKey.toString() === filter.reservationKey.toString())
    ),
  });
  AppointmentSlotLock.deleteMany = async (filter) => {
    for (const [key, lock] of locks) {
      const slotMatch = !filter.slotStart ||
        (filter.slotStart.$in && filter.slotStart.$in.some((slot) => slot.getTime() === lock.slotStart.getTime())) ||
        (filter.slotStart.$nin && !filter.slotStart.$nin.some((slot) => slot.getTime() === lock.slotStart.getTime()));
      const ownerMatch = !filter.reservationKey || lock.reservationKey.toString() === filter.reservationKey.toString();
      const expiredMatch = !filter.expiresAt || lock.expiresAt <= filter.expiresAt.$lte;
      if (lock.doctorId.toString() === filter.doctorId.toString() && slotMatch && ownerMatch && expiredMatch) locks.delete(key);
    }
    return { deletedCount: 0 };
  };
  AppointmentSlotLock.insertMany = async (documents) => {
    if (failInsert) throw new Error("lock store unavailable");
    for (const lock of documents) {
      const key = lockKey(lock.slotStart);
      if (locks.has(key)) {
        const error = new Error("duplicate slot");
        error.code = 11000;
        throw error;
      }
    }
    documents.forEach((lock) => locks.set(lockKey(lock.slotStart), lock));
    return documents;
  };
  AppointmentSlotLock.updateMany = async (filter, update) => {
    for (const lock of locks.values()) {
      if (lock.reservationKey.toString() === filter.reservationKey.toString() &&
          filter.slotStart.$in.some((slot) => slot.getTime() === lock.slotStart.getTime())) {
        Object.assign(lock, update.$set);
      }
    }
    return { modifiedCount: 0 };
  };
  AppointmentSlotLock.updateOne = async (filter, update) => {
    const lock = locks.get(lockKey(filter.slotStart));
    if (lock && lock.reservationKey.toString() === filter.reservationKey.toString()) Object.assign(lock, update.$set);
    return { modifiedCount: 1 };
  };
  Notification.create = async (document) => {
    if (failNotification) throw new Error("notification unavailable");
    notificationDocuments.push(document);
    withRescheduleStubs.lastNotification = document;
  };

  try {
    await callback({ appointment: currentAppointment, locks, lockKey, notificationDocuments });
  } finally {
    Session.findOne = originals.sessionFindOne;
    User.findById = originals.userFindById;
    Appointment.findOne = originals.appointmentFindOne;
    Appointment.findOneAndUpdate = originals.appointmentFindOneAndUpdate;
    Appointment.updateOne = originals.appointmentUpdateOne;
    Appointment.find = originals.appointmentFind;
    DoctorAvailability.findOne = originals.availabilityFindOne;
    AppointmentSlotLock.find = originals.lockFind;
    AppointmentSlotLock.deleteMany = originals.lockDeleteMany;
    AppointmentSlotLock.insertMany = originals.lockInsertMany;
    AppointmentSlotLock.updateMany = originals.lockUpdateMany;
    AppointmentSlotLock.updateOne = originals.lockUpdateOne;
    Notification.create = originals.notificationCreate;
  }
};

const rescheduleRequest = (cookie, body = { scheduledAt: replacementStart }, id = appointmentId) =>
  request(app)
    .patch(`/api/v1/appointments/${id}/reschedule`)
    .set("Cookie", cookie)
    .send(body);

describe("patient appointment rescheduling", () => {
  it("requires authentication and patient authorization", async () => {
    const missing = await request(app).patch(`/api/v1/appointments/${appointmentId}/reschedule`).send({ scheduledAt: replacementStart });
    assert.equal(missing.status, 401);
    await withRescheduleStubs({ role: USER_ROLES.DOCTOR }, async () => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 403);
    });
  });

  it("reschedules an owned upcoming appointment and preserves its type and reason", async () => {
    await withRescheduleStubs({}, async ({ appointment }) => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 200);
      assert.equal(new Date(response.body.data.appointment.scheduledAt).toISOString(), replacementStart);
      assert.equal(response.body.data.appointment.status, "confirmed");
      assert.equal(response.body.data.appointment.type, "video");
      assert.equal("patientId" in response.body.data.appointment, false);
      assert.equal("reason" in response.body.data.appointment, false);
      assert.equal("slotReservationKey" in response.body.data.appointment, false);
      assert.equal(appointment.reason, "private reason stays unchanged");
      assert.equal(withRescheduleStubs.lastNotification.type, "appointment_rescheduled");
    });
  });

  it("rejects invalid IDs, malformed bodies, forged patient IDs, and past target times", async () => {
    await withRescheduleStubs({}, async () => {
      const cookie = `${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`;
      assert.equal((await rescheduleRequest(cookie, { scheduledAt: replacementStart }, "bad-id")).status, 400);
      assert.equal((await rescheduleRequest(cookie, { scheduledAt: "2000-01-01T00:00:00.000Z" })).status, 400);
      assert.equal((await rescheduleRequest(cookie, { scheduledAt: replacementStart, patientId: otherPatientId })).status, 400);
    });
  });

  it("does not reveal or modify an appointment owned by another patient", async () => {
    await withRescheduleStubs({ ownerId: otherPatientId }, async ({ appointment }) => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 404);
      assert.equal(appointment.scheduledAt.toISOString(), originalStart.toISOString());
    });
  });

  it("rejects ineligible appointments, past appointments, and doctors not accepting requests", async () => {
    const cookie = `${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`;
    await withRescheduleStubs({ status: "cancelled" }, async () => {
      assert.equal((await rescheduleRequest(cookie)).status, 409);
    });
    await withRescheduleStubs({ appointmentStart: new Date("2000-01-01T00:00:00.000Z") }, async () => {
      assert.equal((await rescheduleRequest(cookie)).status, 409);
    });
    await withRescheduleStubs({ existingStatus: ACCOUNT_STATUS.SUSPENDED }, async () => {
      assert.equal((await rescheduleRequest(cookie)).status, 404);
    });
    await withRescheduleStubs({ accepting: false }, async () => {
      assert.equal((await rescheduleRequest(cookie)).status, 409);
    });
  });

  it("ignores the appointment being moved during availability checks and rejects occupied slots", async () => {
    await withRescheduleStubs({}, async ({ appointment }) => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 200);
      assert.equal(appointment.scheduledAt.toISOString(), replacementStart);
    });
    await withRescheduleStubs({ occupiedReplacement: true }, async ({ appointment }) => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 409);
      assert.equal(appointment.scheduledAt.toISOString(), originalStart.toISOString());
    });
    await withRescheduleStubs({
      otherAppointments: [{ scheduledAt: new Date(replacementStart), durationMinutes: 30 }],
    }, async ({ appointment }) => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 409);
      assert.equal(appointment.scheduledAt.toISOString(), originalStart.toISOString());
    });
    await withRescheduleStubs({ expiredReplacement: true }, async ({ appointment }) => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 200);
      assert.equal(appointment.scheduledAt.toISOString(), replacementStart);
    });
  });

  it("preserves the original appointment and cleans target locks when the conditional update loses", async () => {
    await withRescheduleStubs({ failCommit: true }, async ({ appointment, locks, lockKey, notificationDocuments }) => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 409);
      assert.equal(appointment.scheduledAt.toISOString(), originalStart.toISOString());
      assert.equal(locks.has(lockKey(replacementStart)), false);
      assert.equal(notificationDocuments.length, 0);
    });
    await withRescheduleStubs({ failInsert: true }, async ({ appointment }) => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 500);
      assert.equal(appointment.scheduledAt.toISOString(), originalStart.toISOString());
    });
  });

  it("serializes concurrent reschedules of the same appointment and does not fail on notification errors", async () => {
    await withRescheduleStubs({}, async ({ appointment }) => {
      const cookie = `${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`;
      const responses = await Promise.all([rescheduleRequest(cookie), rescheduleRequest(cookie)]);
      assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
      assert.equal(appointment.scheduledAt.toISOString(), replacementStart);
    });
    await withRescheduleStubs({ failNotification: true }, async () => {
      const response = await rescheduleRequest(`${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`);
      assert.equal(response.status, 200);
    });
  });
});
