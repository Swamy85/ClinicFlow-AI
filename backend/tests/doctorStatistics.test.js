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
const sessionCookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

const withStubs = async ({ role = USER_ROLES.DOCTOR, timezone = "Asia/Kolkata", results = [[], []] } = {}, callback) => {
  const originals = {
    sessionFindOne: Session.findOne,
    availabilityFindOne: DoctorAvailability.findOne,
    aggregate: Appointment.aggregate,
  };
  const pipelines = [];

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
  Appointment.aggregate = (pipeline) => {
    pipelines.push(pipeline);
    return Promise.resolve(results[pipelines.length - 1] || []);
  };

  try {
    await callback(pipelines);
  } finally {
    Session.findOne = originals.sessionFindOne;
    DoctorAvailability.findOne = originals.availabilityFindOne;
    Appointment.aggregate = originals.aggregate;
  }
};

describe("doctor patient statistics", () => {
  it("rejects unauthenticated and non-doctor requests", async () => {
    const unauthenticated = await request(app).get("/api/v1/doctor/statistics");
    assert.equal(unauthenticated.status, 401);

    for (const role of [USER_ROLES.PATIENT, USER_ROLES.ADMIN]) {
      await withStubs({ role }, async () => {
        const response = await request(app)
          .get("/api/v1/doctor/statistics")
          .set("Cookie", sessionCookie);
        assert.equal(response.status, 403);
      });
    }
  });

  it("returns doctor-scoped all-time metrics and next-local-day upcoming count without patient details", async () => {
    await withStubs({ results: [
      [{ totalAppointments: 10, completedAppointments: 3, upcomingAppointments: 2, cancelledAppointments: 1 }],
      [{ totalPatients: 4 }],
    ] }, async (pipelines) => {
      const response = await request(app)
        .get(`/api/v1/doctor/statistics?doctorId=${otherDoctorId}`)
        .set("Cookie", sessionCookie);

      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.statistics, {
        totalPatients: 4,
        totalAppointments: 10,
        completedAppointments: 3,
        upcomingAppointments: 2,
        cancelledAppointments: 1,
      });
      assert.equal(response.body.data.dateRanges.totalAppointments, "all_time_all_statuses");
      assert.equal(response.body.data.dateRanges.upcomingAppointments, "after_today_local_pending_or_confirmed");
      assert.equal("patients" in response.body.data, false);
      assert.equal("patientNames" in response.body.data, false);

      const scopedDoctorId = new mongoose.Types.ObjectId(doctorId);
      assert.equal(pipelines.length, 2);
      assert.equal(pipelines[0][0].$match.doctorId.toString(), scopedDoctorId.toString());
      assert.equal(pipelines[1][0].$match.doctorId.toString(), scopedDoctorId.toString());
      assert.notEqual(pipelines[0][0].$match.doctorId.toString(), otherDoctorId);

      const summaryGroup = pipelines[0][1].$group;
      assert.deepEqual(summaryGroup.totalAppointments, { $sum: 1 });
      assert.deepEqual(summaryGroup.completedAppointments.$sum.$cond[0], { $eq: ["$status", APPOINTMENT_STATUS.COMPLETED] });
      assert.deepEqual(summaryGroup.cancelledAppointments.$sum.$cond[0], { $eq: ["$status", APPOINTMENT_STATUS.CANCELLED] });
      assert.deepEqual(summaryGroup.upcomingAppointments.$sum.$cond[0].$and[0], {
        $in: ["$status", [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED]],
      });
      assert.equal("noShowAppointments" in summaryGroup, false);

      assert.deepEqual(pipelines[1][0].$match.patientId, { $type: "objectId" });
      assert.deepEqual(pipelines[1][1], { $group: { _id: "$patientId" } });
      assert.deepEqual(pipelines[1][2], { $count: "totalPatients" });
      const upcomingInstantFilter = summaryGroup.upcomingAppointments.$sum.$cond[0].$and;
      assert.ok(upcomingInstantFilter.some((condition) => condition.$gt?.[0] === "$scheduledAt"));
      assert.ok(upcomingInstantFilter.some((condition) => condition.$gte?.[0] === "$scheduledAt"));
    });
  });

  it("returns zero for empty and missing aggregate results", async () => {
    await withStubs({ results: [[], []] }, async () => {
      const response = await request(app)
        .get("/api/v1/doctor/statistics")
        .set("Cookie", sessionCookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.statistics, {
        totalPatients: 0,
        totalAppointments: 0,
        completedAppointments: 0,
        upcomingAppointments: 0,
        cancelledAppointments: 0,
      });
    });
  });
});
