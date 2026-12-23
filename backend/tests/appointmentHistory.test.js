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
const doctorId = new mongoose.Types.ObjectId().toString();
const patientCookie = `${AUTH_CONFIG.cookie.name}=${"e".repeat(64)}`;

const withHistoryStubs = async ({ total = 23, statuses = ["completed", "cancelled", "no_show", "confirmed", "pending"] } = {}, callback) => {
  const originals = {
    sessionFindOne: Session.findOne,
    appointmentFind: Appointment.find,
    appointmentCountDocuments: Appointment.countDocuments,
  };
  const query = { filter: null, projection: null, sort: null, skip: null, limit: null };
  const appointments = statuses.map((status, index) => ({
    _id: new mongoose.Types.ObjectId(),
    doctorId: { _id: new mongoose.Types.ObjectId(doctorId), fullName: `Doctor ${index}`, designation: "Consultant" },
    scheduledAt: new Date(Date.UTC(2099, 0, 5 - index, 4, 30)),
    durationMinutes: 30,
    type: index % 2 ? "video" : "in_person",
    status,
    cancellationReason: status === "cancelled" ? "Schedule changed" : "",
    cancelledAt: status === "cancelled" ? new Date("2098-12-01T00:00:00Z") : null,
    patientId: new mongoose.Types.ObjectId(patientId),
    reason: "private appointment reason",
    slotReservationKey: new mongoose.Types.ObjectId(),
  }));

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
  Appointment.find = (filter) => {
    query.filter = filter;
    const chain = {
      select(value) { query.projection = value; return this; },
      populate() { return this; },
      sort(value) { query.sort = value; return this; },
      skip(value) { query.skip = value; return this; },
      limit(value) { query.limit = value; return this; },
      lean: async () => appointments.filter((appointment) => !filter.status || appointment.status === filter.status).slice(query.skip, query.skip + query.limit),
    };
    return chain;
  };
  Appointment.countDocuments = async (filter) => filter.status
    ? statuses.filter((status) => status === filter.status).length
    : total;

  try { await callback({ query, appointments }); }
  finally {
    Session.findOne = originals.sessionFindOne;
    Appointment.find = originals.appointmentFind;
    Appointment.countDocuments = originals.appointmentCountDocuments;
  }
};

const historyRequest = (cookie, query = "") => request(app)
  .get(`/api/v1/appointments/history${query}`)
  .set("Cookie", cookie);

describe("patient appointment history", () => {
  it("requires authentication and patient role", async () => {
    assert.equal((await request(app).get("/api/v1/appointments/history")).status, 401);
    await withHistoryStubs({}, async () => {
      const original = Session.findOne;
      Session.findOne = () => ({ populate: async () => ({
        _id: "session",
        expiresAt: new Date(Date.now() + 60_000),
        userId: { _id: patientId, fullName: "Doctor", email: "doctor@example.test", dateOfBirth: null, role: USER_ROLES.DOCTOR, status: "active", isEmailVerified: true },
      }) });
      try { assert.equal((await historyRequest(patientCookie)).status, 403); }
      finally { Session.findOne = original; }
    });
  });

  it("uses page 1 and limit 10 by default, scopes to the authenticated patient, and serializes approved fields", async () => {
    await withHistoryStubs({}, async ({ query }) => {
      const response = await historyRequest(patientCookie);
      assert.equal(response.status, 200);
      assert.equal(query.filter.patientId.toString(), patientId);
      assert.equal(query.skip, 0);
      assert.equal(query.limit, 10);
      assert.deepEqual(query.sort, { scheduledAt: -1, _id: -1 });
      assert.equal(response.body.data.pagination.page, 1);
      assert.equal(response.body.data.pagination.limit, 10);
      assert.equal(response.body.data.pagination.total, 23);
      assert.equal(response.body.data.pagination.totalPages, 3);
      assert.deepEqual(response.body.data.appointments.map(({ status }) => status), ["completed", "cancelled", "no_show", "confirmed", "pending"]);
      const cancelled = response.body.data.appointments.find(({ status }) => status === "cancelled");
      assert.equal(cancelled.cancellationReason, "Schedule changed");
      assert.equal("patientId" in cancelled, false);
      assert.equal("reason" in cancelled, false);
      assert.equal("slotReservationKey" in cancelled, false);
      assert.equal("designation" in cancelled.doctor, true);
    });
  });

  it("applies custom pagination and backend status filtering", async () => {
    await withHistoryStubs({}, async ({ query }) => {
      const response = await historyRequest(patientCookie, "?page=2&limit=5&status=cancelled");
      assert.equal(response.status, 200);
      assert.equal(query.skip, 5);
      assert.equal(query.limit, 5);
      assert.equal(query.filter.status, "cancelled");
      assert.equal(response.body.data.pagination.page, 2);
      assert.ok(response.body.data.appointments.every(({ status }) => status === "cancelled"));
    });
  });

  it("rejects invalid pagination, excessive limits, invalid statuses, and patient scope overrides", async () => {
    await withHistoryStubs({}, async () => {
      for (const query of ["?page=0", "?page=-1", "?page=1.5", "?limit=0", "?limit=51", "?status=archived", `?patientId=${patientId}`]) {
        assert.equal((await historyRequest(patientCookie, query)).status, 400, query);
      }
    });
  });

  it("returns a valid empty page and zero page count", async () => {
    await withHistoryStubs({ total: 0, statuses: [] }, async () => {
      const response = await historyRequest(patientCookie);
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.appointments, []);
      assert.deepEqual(response.body.data.pagination, { page: 1, limit: 10, total: 0, totalPages: 0 });
    });
  });
});
