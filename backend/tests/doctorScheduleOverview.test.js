import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import Session from "../src/models/Session.js";
import DoctorAvailability from "../src/models/DoctorAvailability.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../src/constants/roles.js";

const doctorId = "0123456789abcdef01234567";
const otherDoctorId = "abcdef0123456789abcdef01";
const sessionCookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

const withStubs = async ({ role = USER_ROLES.DOCTOR, availability = null } = {}, callback) => {
  const originalSessionFindOne = Session.findOne;
  const originalAvailabilityFindOne = DoctorAvailability.findOne;
  const availabilityQueries = [];

  Session.findOne = () => ({
    populate: async () => ({
      _id: "test-session",
      expiresAt: new Date(Date.now() + 60_000),
      userId: {
        _id: new mongoose.Types.ObjectId(doctorId),
        fullName: "Dr Example",
        email: "doctor@example.test",
        role,
        status: ACCOUNT_STATUS.ACTIVE,
        isEmailVerified: true,
      },
    }),
  });
  DoctorAvailability.findOne = (query) => {
    availabilityQueries.push(query);
    return { lean: async () => availability };
  };

  try {
    await callback(availabilityQueries);
  } finally {
    Session.findOne = originalSessionFindOne;
    DoctorAvailability.findOne = originalAvailabilityFindOne;
  }
};

describe("doctor schedule overview", () => {
  it("rejects unauthenticated and non-doctor requests", async () => {
    const unauthenticated = await request(app).get("/api/v1/doctor/availability");
    assert.equal(unauthenticated.status, 401);

    for (const role of [USER_ROLES.PATIENT, USER_ROLES.ADMIN]) {
      await withStubs({ role }, async (queries) => {
        const response = await request(app)
          .get("/api/v1/doctor/availability")
          .set("Cookie", sessionCookie);
        assert.equal(response.status, 403);
        assert.equal(queries.length, 0);
      });
    }
  });

  it("returns only the authenticated doctor's timezone, weekly schedule, breaks, and overrides", async () => {
    const fixture = {
      doctorId: new mongoose.Types.ObjectId(doctorId),
      timezone: "America/New_York",
      weeklySchedule: [
        { dayOfWeek: 1, isAvailable: true, workingHours: [{ startTime: "09:00", endTime: "17:00" }], breaks: [{ startTime: "12:00", endTime: "13:00" }] },
        { dayOfWeek: 2, isAvailable: false, workingHours: [], breaks: [] },
      ],
      dateOverrides: [{ date: "2030-12-25", isAvailable: false, workingHours: [], breaks: [], reason: "Holiday" }],
      slotDurationMinutes: 30,
      isAcceptingAppointments: true,
    };

    await withStubs({ availability: fixture }, async (queries) => {
      const response = await request(app)
        .get(`/api/v1/doctor/availability?doctorId=${otherDoctorId}`)
        .set("Cookie", sessionCookie);

      assert.equal(response.status, 200);
      assert.equal(response.body.data.availability.timezone, "America/New_York");
      assert.deepEqual(response.body.data.availability.weeklySchedule, fixture.weeklySchedule);
      assert.deepEqual(response.body.data.availability.dateOverrides, fixture.dateOverrides);
      assert.equal(queries.length, 1);
      assert.deepEqual(queries[0], { doctorId });
      assert.notEqual(queries[0].doctorId, otherDoctorId);
    });
  });

  it("returns a valid empty result when a doctor has no schedule configured", async () => {
    await withStubs({ availability: null }, async (queries) => {
      const response = await request(app)
        .get("/api/v1/doctor/availability")
        .set("Cookie", sessionCookie);
      assert.equal(response.status, 200);
      assert.equal(response.body.data.availability, null);
      assert.equal(queries.length, 1);
    });
  });

  it("does not mutate schedule data through the read-only GET", async () => {
    const originalFindOneAndUpdate = DoctorAvailability.findOneAndUpdate;
    let mutationCalled = false;
    DoctorAvailability.findOneAndUpdate = () => { mutationCalled = true; };
    try {
      await withStubs({ availability: { timezone: "UTC", weeklySchedule: [], dateOverrides: [] } }, async () => {
        const response = await request(app)
          .get("/api/v1/doctor/availability")
          .set("Cookie", sessionCookie);
        assert.equal(response.status, 200);
      });
      assert.equal(mutationCalled, false);
    } finally {
      DoctorAvailability.findOneAndUpdate = originalFindOneAndUpdate;
    }
  });
});
