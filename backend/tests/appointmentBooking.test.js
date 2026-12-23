import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";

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
const doctorId = new mongoose.Types.ObjectId().toString();
const scheduledAt = "2099-01-05T04:30:00.000Z"; // 10:00 in Asia/Kolkata.
const testDate = "2099-01-05";

const withBookingStubs = async ({
  role = USER_ROLES.PATIENT,
  doctorExists = true,
  doctorStatus = ACCOUNT_STATUS.ACTIVE,
  accepting = true,
  existingAppointments = [],
  insertLocks,
  failNotification = false,
} = {}, callback) => {
  const original = {
    sessionFindOne: Session.findOne,
    userFindById: User.findById,
    availabilityFindOne: DoctorAvailability.findOne,
    appointmentFind: Appointment.find,
    appointmentCreate: Appointment.create,
    lockFind: AppointmentSlotLock.find,
    lockDeleteMany: AppointmentSlotLock.deleteMany,
    lockInsertMany: AppointmentSlotLock.insertMany,
    notificationCreate: Notification.create,
  };
  const heldSlots = new Map();
  let createdAppointments = 0;
  const availability = {
    doctorId,
    timezone: "Asia/Kolkata",
    slotDurationMinutes: 30,
    isAcceptingAppointments: accepting,
    weeklySchedule: [{
      dayOfWeek: 1,
      isAvailable: true,
      workingHours: [{ startTime: "10:00", endTime: "11:00" }],
      breaks: [],
    }],
    dateOverrides: [],
  };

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
      ? doctorExists ? { _id: doctorId, role: USER_ROLES.DOCTOR, status: doctorStatus, isEmailVerified: true } : null
      : { _id: patientId, role: USER_ROLES.PATIENT, status: ACCOUNT_STATUS.ACTIVE, isEmailVerified: true },
  });
  DoctorAvailability.findOne = () => ({ lean: async () => availability });
  Appointment.find = () => ({ select() { return this; }, lean: async () => existingAppointments });
  AppointmentSlotLock.find = () => ({ select() { return this; }, lean: async () => [] });
  AppointmentSlotLock.deleteMany = async ({ reservationKey, slotStart }) => {
    if (reservationKey) {
      for (const [slot, lock] of heldSlots) {
        if (lock.reservationKey === reservationKey.toString()) heldSlots.delete(slot);
      }
      return { deletedCount: 0 };
    }
    for (const slot of slotStart?.$in || []) {
      const key = slot.toISOString();
      if (heldSlots.get(key)?.expiresAt <= new Date()) heldSlots.delete(key);
    }
    return { deletedCount: 0 };
  };
  AppointmentSlotLock.insertMany = async (documents) => {
    if (insertLocks) return insertLocks(documents, heldSlots);
    for (const lock of documents) {
      const key = lock.slotStart.toISOString();
      if (heldSlots.has(key)) {
        const error = new Error("duplicate slot");
        error.code = 11000;
        throw error;
      }
    }
    documents.forEach((lock) => heldSlots.set(lock.slotStart.toISOString(), {
      reservationKey: lock.reservationKey.toString(),
      expiresAt: lock.expiresAt,
    }));
    return documents;
  };
  Appointment.create = async (document) => {
    createdAppointments += 1;
    return {
      _id: new mongoose.Types.ObjectId(),
      ...document,
      status: "pending",
      createdAt: new Date(),
    };
  };
  Notification.create = async () => {
    if (failNotification) throw new Error("notification store unavailable");
  };

  try {
    await callback({ heldSlots, getCreatedCount: () => createdAppointments });
  } finally {
    Session.findOne = original.sessionFindOne;
    User.findById = original.userFindById;
    DoctorAvailability.findOne = original.availabilityFindOne;
    Appointment.find = original.appointmentFind;
    Appointment.create = original.appointmentCreate;
    AppointmentSlotLock.find = original.lockFind;
    AppointmentSlotLock.deleteMany = original.lockDeleteMany;
    AppointmentSlotLock.insertMany = original.lockInsertMany;
    Notification.create = original.notificationCreate;
  }
};

const bookingRequest = (cookie) => request(app)
  .post("/api/v1/appointments")
  .set("Cookie", cookie)
  .send({ doctorId, scheduledAt, type: "in_person", reason: "Checkup" });

describe("patient appointment booking", () => {
  it("requires a patient session and rejects non-patient accounts", async () => {
    const unauthenticated = await request(app).post("/api/v1/appointments").send({ doctorId, scheduledAt });
    assert.equal(unauthenticated.status, 401);

    await withBookingStubs({ role: USER_ROLES.DOCTOR }, async () => {
      const response = await bookingRequest(`${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`);
      assert.equal(response.status, 403);
    });
  });

  it("books an available slot with server-owned patient and status fields and a privacy-safe response", async () => {
    await withBookingStubs({}, async ({ getCreatedCount }) => {
      const response = await bookingRequest(`${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`);
      assert.equal(response.status, 201);
      assert.equal(response.body.data.appointment.doctorId, doctorId);
      assert.equal(response.body.data.appointment.status, "pending");
      assert.equal(response.body.data.appointment.durationMinutes, 30);
      assert.equal("patientId" in response.body.data.appointment, false);
      assert.equal("reason" in response.body.data.appointment, false);
      assert.equal("slotReservationKey" in response.body.data.appointment, false);
      assert.equal(getCreatedCount(), 1);
    });
  });

  it("rejects client-supplied ownership, malformed IDs, and past slots", async () => {
    await withBookingStubs({}, async () => {
      const cookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;
      const forged = await request(app).post("/api/v1/appointments").set("Cookie", cookie).send({ doctorId, scheduledAt, patientId: doctorId });
      const invalidDoctor = await request(app).post("/api/v1/appointments").set("Cookie", cookie).send({ doctorId: "bad", scheduledAt });
      const past = await request(app).post("/api/v1/appointments").set("Cookie", cookie).send({ doctorId, scheduledAt: "2000-01-01T00:00:00.000Z" });
      assert.equal(forged.status, 400);
      assert.equal(invalidDoctor.status, 400);
      assert.equal(past.status, 400);
    });
  });

  it("rejects ineligible doctors and doctors not accepting bookings", async () => {
    const cookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;
    await withBookingStubs({ doctorExists: false }, async () => {
      const response = await bookingRequest(cookie);
      assert.equal(response.status, 404);
    });
    await withBookingStubs({ doctorStatus: ACCOUNT_STATUS.SUSPENDED }, async () => {
      const response = await bookingRequest(cookie);
      assert.equal(response.status, 404);
    });
    await withBookingStubs({ accepting: false }, async () => {
      const response = await bookingRequest(cookie);
      assert.equal(response.status, 409);
    });
  });

  it("rejects a slot blocked by an existing appointment", async () => {
    await withBookingStubs({
      existingAppointments: [{ scheduledAt: new Date(scheduledAt), durationMinutes: 30 }],
    }, async () => {
      const response = await bookingRequest(`${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`);
      assert.equal(response.status, 409);
    });
  });

  it("releases partially held locks after a slot conflict", async () => {
    await withBookingStubs({
      insertLocks: async (documents, heldSlots) => {
        heldSlots.set(documents[0].slotStart.toISOString(), {
          reservationKey: documents[0].reservationKey.toString(),
          expiresAt: documents[0].expiresAt,
        });
        const error = new Error("duplicate slot");
        error.code = 11000;
        throw error;
      },
    }, async ({ heldSlots }) => {
      const response = await bookingRequest(`${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`);
      assert.equal(response.status, 409);
      assert.equal(heldSlots.size, 0);
    });
  });

  it("allows only one of two concurrent requests for the same slot", async () => {
    await withBookingStubs({}, async ({ getCreatedCount }) => {
      const cookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;
      const responses = await Promise.all([bookingRequest(cookie), bookingRequest(cookie)]);
      assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409]);
      assert.equal(getCreatedCount(), 1);
    });
  });

  it("keeps a successful booking successful if saving its notification fails", async () => {
    await withBookingStubs({ failNotification: true }, async () => {
      const response = await bookingRequest(`${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`);
      assert.equal(response.status, 201);
    });
  });
});
