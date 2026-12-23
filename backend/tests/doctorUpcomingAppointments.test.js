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
import { APPOINTMENT_STATUS } from "../src/constants/appointment.js";

const doctorId = "0123456789abcdef01234567";
const otherDoctorId = "abcdef0123456789abcdef01";

const withStubs = async ({ role = USER_ROLES.DOCTOR, timezone = "Asia/Kolkata", appointments = [], total = appointments.length } = {}, callback) => {
  const originals = {
    sessionFindOne: Session.findOne,
    availabilityFindOne: DoctorAvailability.findOne,
    appointmentFind: Appointment.find,
    countDocuments: Appointment.countDocuments,
  };
  const queryInfo = {};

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
    queryInfo.filter = filter;
    return {
      select(value) { queryInfo.selection = value; return this; },
      populate(value) { queryInfo.populate = value; return this; },
      sort(value) { queryInfo.sort = value; return this; },
      skip(value) { queryInfo.skip = value; return this; },
      limit(value) { queryInfo.limit = value; return this; },
      lean: async () => appointments,
    };
  };
  Appointment.countDocuments = async (filter) => {
    queryInfo.countFilter = filter;
    return total;
  };

  try {
    await callback(queryInfo);
  } finally {
    Session.findOne = originals.sessionFindOne;
    DoctorAvailability.findOne = originals.availabilityFindOne;
    Appointment.find = originals.appointmentFind;
    Appointment.countDocuments = originals.countDocuments;
  }
};

const sessionCookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

describe("doctor upcoming consultations", () => {
  it("requires authentication and rejects patient and admin roles", async () => {
    const unauthenticated = await request(app).get("/api/v1/doctor/appointments/upcoming");
    assert.equal(unauthenticated.status, 401);

    for (const role of [USER_ROLES.PATIENT, USER_ROLES.ADMIN]) {
      await withStubs({ role }, async () => {
        const response = await request(app)
          .get("/api/v1/doctor/appointments/upcoming")
          .set("Cookie", sessionCookie);
        assert.equal(response.status, 403);
      });
    }
  });

  it("scopes by session doctor, excludes today/past and ineligible statuses, paginates, and preserves pending status", async () => {
    const appointment = {
      _id: new mongoose.Types.ObjectId(),
      patientId: { fullName: "Patient Example", email: "private@example.test", password: "private" },
      scheduledAt: new Date(Date.now() + 86_400_000),
      durationMinutes: 45,
      type: "video",
      status: APPOINTMENT_STATUS.PENDING,
      reason: "Not selected for the upcoming consultation DTO",
    };

    await withStubs({ appointments: [appointment], total: 2 }, async (query) => {
      const response = await request(app)
        .get("/api/v1/doctor/appointments/upcoming?page=2&limit=1")
        .set("Cookie", sessionCookie);

      assert.equal(response.status, 200);
      assert.equal(response.body.data.appointments.length, 1);
      assert.equal(response.body.data.appointments[0].status, "pending");
      assert.equal(response.body.data.appointments[0].patientName, "Patient Example");
      assert.equal("email" in response.body.data.appointments[0], false);
      assert.equal("reason" in response.body.data.appointments[0], false);
      assert.deepEqual(response.body.data.pagination, { page: 2, limit: 1, total: 2, totalPages: 2 });

      assert.equal(query.filter.doctorId.toString(), doctorId);
      assert.ok(query.filter.scheduledAt.$gt instanceof Date);
      assert.ok(query.filter.scheduledAt.$gte instanceof Date);
      assert.deepEqual(query.filter.status.$in, [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED]);
      assert.deepEqual(query.countFilter, query.filter);
      assert.equal(query.selection, "_id patientId scheduledAt durationMinutes type status");
      assert.deepEqual(query.populate, { path: "patientId", select: "fullName" });
      assert.deepEqual(query.sort, { scheduledAt: 1, _id: 1 });
      assert.equal(query.skip, 1);
      assert.equal(query.limit, 1);

      const localMidnight = new Intl.DateTimeFormat("en-GB", {
        timeZone: response.body.data.timezone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(query.filter.scheduledAt.$gte);
      assert.equal(localMidnight, "00:00");
      const localDateParts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
        timeZone: response.body.data.timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
      const expectedFromDate = new Date(`${localDateParts.year}-${localDateParts.month}-${localDateParts.day}T00:00:00.000Z`);
      expectedFromDate.setUTCDate(expectedFromDate.getUTCDate() + 1);
      assert.equal(response.body.data.fromDate, expectedFromDate.toISOString().slice(0, 10));

      const forgedDoctor = await request(app)
        .get(`/api/v1/doctor/appointments/upcoming?doctorId=${otherDoctorId}`)
        .set("Cookie", sessionCookie);
      assert.equal(forgedDoctor.status, 400);
    });
  });

  it("returns an empty result and rejects invalid pagination", async () => {
    await withStubs({ appointments: [], total: 0 }, async () => {
      const response = await request(app)
        .get("/api/v1/doctor/appointments/upcoming")
        .set("Cookie", sessionCookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.appointments, []);
      assert.deepEqual(response.body.data.pagination, { page: 1, limit: 10, total: 0, totalPages: 0 });

      const invalid = await request(app)
        .get("/api/v1/doctor/appointments/upcoming?limit=51")
        .set("Cookie", sessionCookie);
      assert.equal(invalid.status, 400);
    });
  });
});
