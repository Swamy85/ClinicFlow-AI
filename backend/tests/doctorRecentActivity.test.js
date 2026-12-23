import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";
import app from "../src/app.js";
import Session from "../src/models/Session.js";
import Appointment from "../src/models/Appointment.js";
import DoctorAvailability from "../src/models/DoctorAvailability.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../src/constants/roles.js";

const doctorId = "0123456789abcdef01234567";
const otherDoctorId = "abcdef0123456789abcdef01";
const sessionCookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

const withStubs = async ({ role = USER_ROLES.DOCTOR, timezone = "America/New_York", records = [] } = {}, callback) => {
  const originals = {
    sessionFindOne: Session.findOne,
    availabilityFindOne: DoctorAvailability.findOne,
    appointmentFind: Appointment.find,
  };
  const query = { filter: null, selected: null, populated: null, sorted: null, limit: null };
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
  DoctorAvailability.findOne = () => ({ lean: async () => ({ timezone }) });
  Appointment.find = (filter) => {
    query.filter = filter;
    return {
      select(value) { query.selected = value; return this; },
      populate(value) { query.populated = value; return this; },
      sort(value) { query.sorted = value; return this; },
      limit(value) { query.limit = value; return this; },
      lean: async () => records,
    };
  };

  try {
    await callback(query);
  } finally {
    Session.findOne = originals.sessionFindOne;
    DoctorAvailability.findOne = originals.availabilityFindOne;
    Appointment.find = originals.appointmentFind;
  }
};

describe("doctor recent activity", () => {
  it("rejects unauthenticated and non-doctor requests", async () => {
    const unauthenticated = await request(app).get("/api/v1/doctor/activity/recent");
    assert.equal(unauthenticated.status, 401);

    for (const role of [USER_ROLES.PATIENT, USER_ROLES.ADMIN]) {
      await withStubs({ role }, async (query) => {
        const response = await request(app)
          .get("/api/v1/doctor/activity/recent")
          .set("Cookie", sessionCookie);
        assert.equal(response.status, 403);
        assert.equal(query.filter, null);
      });
    }
  });

  it("returns only timestamped appointment bookings for the session doctor in newest-first order", async () => {
    const firstId = new mongoose.Types.ObjectId("64b000000000000000000001");
    const secondId = new mongoose.Types.ObjectId("64b000000000000000000002");
    const newest = new Date("2026-12-02T10:00:00.000Z");
    const older = new Date("2026-12-01T10:00:00.000Z");
    const records = [
      { _id: firstId, createdAt: newest, patientId: { fullName: "Patient A", email: "private@example.test" }, status: "cancelled", updatedAt: new Date("2026-12-03T10:00:00.000Z"), reason: "private" },
      { _id: secondId, createdAt: older, patientId: null, status: "completed" },
    ];

    await withStubs({ records }, async (query) => {
      const response = await request(app)
        .get("/api/v1/doctor/activity/recent?limit=2")
        .set("Cookie", sessionCookie);

      assert.equal(response.status, 200);
      assert.equal(response.body.data.timezone, "America/New_York");
      assert.equal(response.body.data.limit, 2);
      assert.deepEqual(query.filter, {
        doctorId: new mongoose.Types.ObjectId(doctorId),
        createdAt: { $exists: true, $ne: null },
      });
      assert.notEqual(query.filter.doctorId.toString(), otherDoctorId);
      assert.equal(query.selected, "_id patientId createdAt");
      assert.deepEqual(query.populated, { path: "patientId", select: "fullName" });
      assert.deepEqual(query.sorted, { createdAt: -1, _id: -1 });
      assert.equal(query.limit, 2);
      assert.deepEqual(response.body.data.activities, [
        {
          id: `appointment-booked-${firstId.toString()}`,
          type: "appointment_booked",
          title: "Appointment booked",
          occurredAt: newest.toISOString(),
          patientName: "Patient A",
          appointment: { id: firstId.toString() },
        },
        {
          id: `appointment-booked-${secondId.toString()}`,
          type: "appointment_booked",
          title: "Appointment booked",
          occurredAt: older.toISOString(),
          patientName: null,
          appointment: { id: secondId.toString() },
        },
      ]);
      const body = JSON.stringify(response.body.data.activities);
      assert.equal(body.includes("private@example.test"), false);
      assert.equal(body.includes("private\""), false);
      assert.equal(body.includes("cancelled"), false);
      assert.equal(body.includes("completed"), false);
    });
  });

  it("returns an empty feed and rejects invalid limits or client doctor IDs", async () => {
    await withStubs({}, async () => {
      const empty = await request(app)
        .get("/api/v1/doctor/activity/recent")
        .set("Cookie", sessionCookie);
      assert.equal(empty.status, 200);
      assert.deepEqual(empty.body.data.activities, []);

      for (const query of ["limit=0", "limit=51", "limit=1.5", `doctorId=${doctorId}`]) {
        const invalid = await request(app)
          .get(`/api/v1/doctor/activity/recent?${query}`)
          .set("Cookie", sessionCookie);
        assert.equal(invalid.status, 400);
      }
    });
  });
});
