import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import Consultation from "../src/models/Consultation.js";
import Session from "../src/models/Session.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import { APPOINTMENT_STATUS } from "../src/constants/appointment.js";

const patientId = new mongoose.Types.ObjectId().toString();
const doctorId = new mongoose.Types.ObjectId().toString();
const cookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

const withVisitStubs = async ({ statusRole = USER_ROLES.PATIENT, total = 2, visits = null } = {}, callback) => {
  const originals = { sessionFindOne: Session.findOne, appointmentFind: Appointment.find, appointmentCountDocuments: Appointment.countDocuments, consultationFind: Consultation.find };
  const query = { filter: null, projection: null, sort: null, skip: null, limit: null, consultationFilter: null };
  const records = visits || Array.from({ length: 2 }, (_, index) => ({
    _id: new mongoose.Types.ObjectId(),
    patientId: new mongoose.Types.ObjectId(patientId),
    doctorId: { _id: new mongoose.Types.ObjectId(doctorId), fullName: `Doctor ${index}`, designation: "Consultant", email: "private@example.test" },
    scheduledAt: new Date(Date.now() - (index + 1) * 86_400_000),
    durationMinutes: 30,
    type: index ? "video" : "in_person",
    status: APPOINTMENT_STATUS.COMPLETED,
    reason: "private reason",
    slotReservationKey: new mongoose.Types.ObjectId(),
  }));

  Session.findOne = () => ({ populate: async () => ({
    _id: "session", expiresAt: new Date(Date.now() + 60_000),
    userId: { _id: patientId, role: statusRole, status: "active", isEmailVerified: true },
  }) });
  Appointment.find = (filter) => {
    query.filter = filter;
    const chain = {
      select(value) { query.projection = value; return this; },
      populate(options) { query.populate = options; return this; },
      sort(value) { query.sort = value; return this; },
      skip(value) { query.skip = value; return this; },
      limit(value) { query.limit = value; return this; },
      lean: async () => records.slice(query.skip, query.skip + query.limit),
    };
    return chain;
  };
  Appointment.countDocuments = async () => total;
  Consultation.find = (filter) => {
    query.consultationFilter = filter;
    const chain = {
      select(value) { query.consultationProjection = value; return this; },
      lean: async () => [],
    };
    return chain;
  };
  try { await callback(query); }
  finally {
    Session.findOne = originals.sessionFindOne;
    Appointment.find = originals.appointmentFind;
    Appointment.countDocuments = originals.appointmentCountDocuments;
    Consultation.find = originals.consultationFind;
  }
};

const getVisits = (query = "") => request(app).get(`/api/v1/patients/me/visit-history${query}`).set("Cookie", cookie);

describe("patient visit history", () => {
  it("requires authentication and patient role", async () => {
    assert.equal((await request(app).get("/api/v1/patients/me/visit-history")).status, 401);
    await withVisitStubs({ statusRole: USER_ROLES.DOCTOR }, async () => assert.equal((await getVisits()).status, 403));
  });

  it("returns only past completed appointment visit fields scoped to the session patient", async () => {
    await withVisitStubs({}, async (query) => {
      const response = await getVisits();
      assert.equal(response.status, 200);
      assert.equal(query.filter.patientId.toString(), patientId);
      assert.equal(query.filter.status, APPOINTMENT_STATUS.COMPLETED);
      assert.ok(query.filter.scheduledAt.$lte instanceof Date);
      assert.equal(query.projection.includes("slotReservationKey"), false);
      assert.equal(query.projection.includes("reason"), false);
      assert.deepEqual(query.sort, { scheduledAt: -1, _id: -1 });
      assert.deepEqual(response.body.data.pagination, { page: 1, limit: 10, total: 2, totalPages: 1 });
      const visit = response.body.data.visits[0];
      assert.equal(visit.visitSource, "completed_appointment");
      assert.equal(visit.status, "completed");
      assert.equal(visit.doctor.name, "Doctor 0");
      assert.equal("email" in visit.doctor, false);
      assert.equal("patientId" in visit, false);
      assert.equal("reason" in visit, false);
      assert.equal("slotReservationKey" in visit, false);
    });
  });

  it("paginates with a stable newest-first order and ignores client patient IDs", async () => {
    await withVisitStubs({}, async (query) => {
      const response = await getVisits(`?page=2&limit=1&patientId=${new mongoose.Types.ObjectId()}`);
      assert.equal(response.status, 400);
      assert.equal(query.filter, null);
    });
    await withVisitStubs({}, async (query) => {
      const response = await getVisits("?page=2&limit=1");
      assert.equal(response.status, 200);
      assert.equal(query.skip, 1);
      assert.equal(query.limit, 1);
      assert.deepEqual(response.body.data.pagination, { page: 2, limit: 1, total: 2, totalPages: 2 });
    });
  });

  it("rejects invalid pagination and limits over 50", async () => {
    await withVisitStubs({}, async () => {
      for (const query of ["?page=0", "?page=-1", "?page=1.5", "?limit=0", "?limit=51", "?status=completed"]) {
        assert.equal((await getVisits(query)).status, 400, query);
      }
    });
  });

  it("returns a valid empty result", async () => {
    await withVisitStubs({ total: 0, visits: [] }, async () => {
      const response = await getVisits();
      assert.equal(response.status, 200);
      assert.deepEqual(response.body.data.visits, []);
      assert.deepEqual(response.body.data.pagination, { page: 1, limit: 10, total: 0, totalPages: 0 });
    });
  });
});
