import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import Session from "../src/models/Session.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import User from "../src/models/User.js";
import DoctorAvailability from "../src/models/DoctorAvailability.js";
import Appointment from "../src/models/Appointment.js";
import AppointmentSlotLock from "../src/models/AppointmentSlotLock.js";
import { getDoctorAvailableSlots } from "../src/services/doctorAvailability.service.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../src/constants/roles.js";

const doctorId = "0123456789abcdef01234567";
const testDate = "2099-01-05"; // Monday in the configured Asia/Kolkata timezone.
const schedule = {
  doctorId,
  timezone: "Asia/Kolkata",
  slotDurationMinutes: 30,
  isAcceptingAppointments: true,
  weeklySchedule: [{ dayOfWeek: 1, isAvailable: true, workingHours: [{ startTime: "10:00", endTime: "11:00" }], breaks: [] }],
  dateOverrides: [],
};

const withModelStubs = async ({ account = {}, availability = schedule, appointments = [], locks = [] } = {}, callback) => {
  const originals = {
    findById: User.findById,
    availabilityFindOne: DoctorAvailability.findOne,
    appointmentFind: Appointment.find,
    lockFind: AppointmentSlotLock.find,
  };
  User.findById = () => ({
    select: async () => ({
      _id: doctorId,
      role: USER_ROLES.DOCTOR,
      status: ACCOUNT_STATUS.ACTIVE,
      isEmailVerified: true,
      ...account,
    }),
  });
  DoctorAvailability.findOne = () => ({ lean: async () => availability });
  Appointment.find = () => ({ select() { return this; }, lean: async () => appointments });
  AppointmentSlotLock.find = () => ({ select() { return this; }, lean: async () => locks });
  try {
    await callback();
  } finally {
    User.findById = originals.findById;
    DoctorAvailability.findOne = originals.availabilityFindOne;
    Appointment.find = originals.appointmentFind;
    AppointmentSlotLock.find = originals.lockFind;
  }
};

describe("doctor availability browsing uses the scheduling service", () => {
  it("requires a patient session and validates doctor IDs and date syntax", async () => {
    const unauthenticated = await request(app)
      .get(`/api/v1/doctors/${doctorId}/availability?date=${testDate}`);
    assert.equal(unauthenticated.status, 401);

    const originalFindOne = Session.findOne;
    let sessionRole = USER_ROLES.PATIENT;
    Session.findOne = () => ({
      populate: async () => ({
        _id: "session-id",
        expiresAt: new Date(Date.now() + 60_000),
        userId: {
          _id: new mongoose.Types.ObjectId(),
          fullName: "Patient Example",
          email: "patient@example.test",
          role: sessionRole,
          status: ACCOUNT_STATUS.ACTIVE,
          isEmailVerified: true,
        },
      }),
    });
    try {
      const cookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;
      const invalidId = await request(app)
        .get(`/api/v1/doctors/nope/availability?date=${testDate}`)
        .set("Cookie", cookie);
      const invalidDate = await request(app)
        .get(`/api/v1/doctors/${doctorId}/availability?date=2099-2-3`)
        .set("Cookie", cookie);
      assert.equal(invalidId.status, 400);
      assert.equal(invalidDate.status, 400);
      sessionRole = USER_ROLES.DOCTOR;
      const nonPatient = await request(app)
        .get(`/api/v1/doctors/${doctorId}/availability?date=${testDate}`)
        .set("Cookie", cookie);
      assert.equal(nonPatient.status, 403);
    } finally {
      Session.findOne = originalFindOne;
    }
  });

  it("returns timezone-correct slots and excludes overlapping appointments without exposing patient data", async () => {
    await withModelStubs({
      appointments: [{ scheduledAt: new Date("2099-01-05T04:30:00.000Z"), durationMinutes: 30, patientId: "private" }],
    }, async () => {
      const result = await getDoctorAvailableSlots({ doctorId, date: testDate });
      assert.equal(result.date, testDate);
      assert.equal(result.timezone, "Asia/Kolkata");
      assert.equal(result.durationMinutes, 30);
      assert.deepEqual(result.slots.map((slot) => slot.localStart), ["2099-01-05 10:30"]);
      assert.equal(result.slots[0].start, "2099-01-05T05:00:00.000Z");
      assert.equal(JSON.stringify(result).includes("patientId"), false);
      assert.equal(JSON.stringify(result).includes("private"), false);
    });
  });

  it("does not expose slots blocked by active lock records", async () => {
    await withModelStubs({
      locks: [
        { slotStart: new Date("2099-01-05T04:30:00.000Z") },
        { slotStart: new Date("2099-01-05T04:45:00.000Z") },
        { slotStart: new Date("2099-01-05T05:00:00.000Z") },
        { slotStart: new Date("2099-01-05T05:15:00.000Z") },
      ],
    }, async () => {
      const result = await getDoctorAvailableSlots({ doctorId, date: testDate });
      assert.deepEqual(result.slots, []);
    });
  });

  it("uses a date override instead of weekly hours and returns an empty day when unavailable", async () => {
    const override = { date: testDate, isAvailable: false, workingHours: [], breaks: [] };
    await withModelStubs({ availability: { ...schedule, dateOverrides: [override] } }, async () => {
      const result = await getDoctorAvailableSlots({ doctorId, date: testDate });
      assert.deepEqual(result.slots, []);
      assert.equal(result.durationMinutes, 30);
    });
  });

  it("rejects invalid IDs and calendar dates and excludes inactive doctors", async () => {
    await assert.rejects(() => getDoctorAvailableSlots({ doctorId: "bad-id", date: testDate }), { statusCode: 400 });
    await assert.rejects(() => getDoctorAvailableSlots({ doctorId, date: "2099-02-30" }), { statusCode: 400 });
    await withModelStubs({ account: { status: "inactive" } }, async () => {
      await assert.rejects(() => getDoctorAvailableSlots({ doctorId, date: testDate }), { statusCode: 404 });
    });
    await withModelStubs({ account: { role: USER_ROLES.PATIENT } }, async () => {
      await assert.rejects(() => getDoctorAvailableSlots({ doctorId, date: testDate }), { statusCode: 404 });
    });
  });

  it("returns no slots for dates in the past under the existing future-only rule", async () => {
    await withModelStubs({ availability: { ...schedule, weeklySchedule: [{ ...schedule.weeklySchedule[0], dayOfWeek: 1 }] } }, async () => {
      const result = await getDoctorAvailableSlots({ doctorId, date: "2020-01-06" });
      assert.deepEqual(result.slots, []);
    });
  });
});
