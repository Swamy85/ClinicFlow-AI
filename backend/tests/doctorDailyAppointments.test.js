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

const withStubs = async ({ role = USER_ROLES.DOCTOR, timezone = "Asia/Kolkata", appointments = [] } = {}, callback) => {
  const originals = {
    sessionFindOne: Session.findOne,
    availabilityFindOne: DoctorAvailability.findOne,
    appointmentFind: Appointment.find,
  };
  let capturedFilter;
  let capturedSelection;
  let capturedPopulate;
  let capturedSort;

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
    capturedFilter = filter;
    return {
      select(value) { capturedSelection = value; return this; },
      populate(value) { capturedPopulate = value; return this; },
      sort(value) { capturedSort = value; return this; },
      lean: async () => appointments,
    };
  };

  try {
    await callback({ getQuery: () => ({ filter: capturedFilter, selection: capturedSelection, populate: capturedPopulate, sort: capturedSort }) });
  } finally {
    Session.findOne = originals.sessionFindOne;
    DoctorAvailability.findOne = originals.availabilityFindOne;
    Appointment.find = originals.appointmentFind;
  }
};

describe("doctor daily appointments", () => {
  it("requires authentication and rejects patient and admin roles", async () => {
    const unauthenticated = await request(app).get("/api/v1/doctor/appointments/today");
    assert.equal(unauthenticated.status, 401);

    for (const role of [USER_ROLES.PATIENT, USER_ROLES.ADMIN]) {
      await withStubs({ role }, async () => {
        const response = await request(app)
          .get("/api/v1/doctor/appointments/today")
          .set("Cookie", `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`);
        assert.equal(response.status, 403);
      });
    }
  });

  it("scopes to the session doctor, queries the doctor's local day, sorts, and serializes only allowed fields", async () => {
    const patientId = new mongoose.Types.ObjectId();
    const appointments = [
      {
        _id: new mongoose.Types.ObjectId(),
        patientId: { _id: patientId, fullName: "Patient Example", email: "private@example.test", password: "private" },
        scheduledAt: new Date(Date.now() + 60_000),
        durationMinutes: 30,
        type: "video",
        status: "confirmed",
        reason: "Follow-up",
        internalField: "must not be serialized",
      },
    ];

    await withStubs({ appointments }, async ({ getQuery }) => {
      const response = await request(app)
        .get(`/api/v1/doctor/appointments/today?doctorId=${otherDoctorId}`)
        .set("Cookie", `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`);

      assert.equal(response.status, 200);
      assert.equal(response.body.data.total, 1);
      assert.equal(response.body.data.appointments[0].patientName, "Patient Example");
      assert.equal(response.body.data.appointments[0].reason, "Follow-up");
      assert.equal("email" in response.body.data.appointments[0], false);
      assert.equal("internalField" in response.body.data.appointments[0], false);
      assert.equal("patientId" in response.body.data.appointments[0], false);

      const query = getQuery();
      assert.equal(query.filter.doctorId.toString(), doctorId);
      assert.ok(query.filter.doctorId.toString() !== otherDoctorId);
      assert.ok(query.filter.scheduledAt.$gte < query.filter.scheduledAt.$lt);
      assert.deepEqual(query.filter.status.$in, Object.values(APPOINTMENT_STATUS));
      assert.equal(query.selection, "_id patientId scheduledAt durationMinutes type status reason");
      assert.deepEqual(query.populate, { path: "patientId", select: "fullName" });
      assert.deepEqual(query.sort, { scheduledAt: 1, _id: 1 });

      const timezone = response.body.data.timezone;
      for (const bound of [query.filter.scheduledAt.$gte, query.filter.scheduledAt.$lt]) {
        const parts = new Intl.DateTimeFormat("en-GB", {
          timeZone: timezone,
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        }).format(bound);
        assert.equal(parts, "00:00");
      }
    });
  });

  it("returns a valid empty list without inventing appointments", async () => {
    await withStubs({ appointments: [] }, async () => {
      const response = await request(app)
        .get("/api/v1/doctor/appointments/today")
        .set("Cookie", `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`);
      assert.equal(response.status, 200);
      assert.equal(response.body.data.total, 0);
      assert.deepEqual(response.body.data.appointments, []);
    });
  });
});
