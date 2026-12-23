import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import app from "../src/app.js";
import Session from "../src/models/Session.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import ClinicalNote from "../src/models/ClinicalNote.js";
import { getPatientVisibleClinicalNotes } from "../src/services/clinicalNotes.service.js";

const patientId = new mongoose.Types.ObjectId().toString();
const cookie = `${AUTH_CONFIG.cookie.name}=${"a".repeat(64)}`;

const withSession = async (role, callback) => {
  const original = Session.findOne;
  Session.findOne = () => ({ populate: async () => ({
    _id: "session", expiresAt: new Date(Date.now() + 60_000),
    userId: { _id: patientId, role, status: "active", isEmailVerified: true },
  }) });
  try { await callback(); }
  finally { Session.findOne = original; }
};

const notesQueryStub = (result, capture = {}) => {
  const chain = {
    select(fields) { capture.fields = fields; return chain; },
    populate() { return chain; },
    sort() { return chain; },
    skip() { return chain; },
    limit() { return chain; },
    lean: async () => result,
  };
  return chain;
};

const clinicalNotesRequest = (query = "") => request(app)
  .get(`/api/v1/patients/me/clinical-notes${query}`)
  .set("Cookie", cookie);

describe("patient clinical notes", () => {
  it("requires authentication and patient role", async () => {
    assert.equal((await request(app).get("/api/v1/patients/me/clinical-notes")).status, 401);
    await withSession(USER_ROLES.DOCTOR, async () => {
      assert.equal((await clinicalNotesRequest()).status, 403);
    });
  });

  it("returns only the empty patient-visible result with default pagination", async () => {
    const originalFind = ClinicalNote.find;
    const originalCount = ClinicalNote.countDocuments;
    const captured = {};
    ClinicalNote.find = (filter) => { captured.filter = filter; return notesQueryStub([], captured); };
    ClinicalNote.countDocuments = async (filter) => { captured.countFilter = filter; return 0; };
    try {
      await withSession(USER_ROLES.PATIENT, async () => {
        const response = await clinicalNotesRequest();
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.data, {
          notes: [],
          pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
        });
        assert.deepEqual(captured.filter, {
          patientId,
          status: "final",
          releasedAt: { $ne: null },
        });
      });
    } finally {
      ClinicalNote.find = originalFind;
      ClinicalNote.countDocuments = originalCount;
    }
  });

  it("validates pagination and rejects patient or visibility overrides", async () => {
    const originalFind = ClinicalNote.find;
    const originalCount = ClinicalNote.countDocuments;
    ClinicalNote.find = () => notesQueryStub([]);
    ClinicalNote.countDocuments = async () => 0;
    try {
      await withSession(USER_ROLES.PATIENT, async () => {
        for (const query of [
          "?page=0", "?page=1.5", "?limit=0", "?limit=51",
          `?patientId=${new mongoose.Types.ObjectId()}`,
          "?visibility=internal", "?includeDrafts=true",
        ]) {
          assert.equal((await clinicalNotesRequest(query)).status, 400, query);
        }
      });
    } finally {
      ClinicalNote.find = originalFind;
      ClinicalNote.countDocuments = originalCount;
    }
  });

  it("returns released finalized notes only for the authenticated patient", async () => {
    const originalFind = ClinicalNote.find;
    const originalCount = ClinicalNote.countDocuments;
    const captured = {};
    const releasedNote = {
      _id: new mongoose.Types.ObjectId(),
      content: "Patient was informed about the treatment plan.",
      status: "final",
      appointmentId: new mongoose.Types.ObjectId(),
      doctorId: { _id: new mongoose.Types.ObjectId(), fullName: "Dr. Example", designation: "Physician", role: "doctor" },
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
      updatedAt: new Date("2026-01-02T00:00:00.000Z"),
      releasedAt: new Date("2026-01-02T09:00:00.000Z"),
    };
    ClinicalNote.find = (filter) => { captured.filter = filter; return notesQueryStub([releasedNote], captured); };
    ClinicalNote.countDocuments = async (filter) => { captured.countFilter = filter; return 1; };
    try {
      const result = await getPatientVisibleClinicalNotes({ patientId, page: 1, limit: 10 });
      assert.equal(result.notes.length, 1);
      assert.equal(result.notes[0].content, releasedNote.content);
      assert.equal(result.notes[0].status, "final");
      assert.equal(result.notes[0].author?.name, "Dr. Example");
      assert.deepEqual(result.pagination, { page: 1, limit: 10, total: 1, totalPages: 1 });
      assert.deepEqual(captured.filter, {
        patientId,
        status: "final",
        releasedAt: { $ne: null },
      });
    } finally {
      ClinicalNote.find = originalFind;
      ClinicalNote.countDocuments = originalCount;
    }
  });

  it("returns a valid empty requested page and validates the authenticated identity", async () => {
    const originalFind = ClinicalNote.find;
    const originalCount = ClinicalNote.countDocuments;
    ClinicalNote.find = () => notesQueryStub([]);
    ClinicalNote.countDocuments = async () => 0;
    try {
      const result = await getPatientVisibleClinicalNotes({ patientId, page: 3, limit: 5 });
      assert.deepEqual(result, { notes: [], pagination: { page: 3, limit: 5, total: 0, totalPages: 0 } });
      await assert.rejects(
        getPatientVisibleClinicalNotes({ patientId: "invalid", page: 1, limit: 10 }),
        { statusCode: 401 }
      );
    } finally {
      ClinicalNote.find = originalFind;
      ClinicalNote.countDocuments = originalCount;
    }
  });
});
