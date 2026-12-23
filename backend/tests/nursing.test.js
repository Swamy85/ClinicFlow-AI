import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import ClinicalNote from "../src/models/ClinicalNote.js";
import NursingAssignment from "../src/models/NursingAssignment.js";
import NursingNote from "../src/models/NursingNote.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import Vitals from "../src/models/Vitals.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../src/constants/roles.js";
import {
  NURSING_ASSIGNMENT_STATUS,
  NURSING_CHECK_IN_REQUIRES_RECEPTION_MESSAGE,
} from "../src/constants/nursing.js";
import { STAFF_ACTIVITY_CATEGORY } from "../src/constants/staff.js";
import {
  amendNursingNote,
  checkInForNursing,
  createNursingNote,
  getNurseDashboard,
  recordNursingVitals,
  requireNursingAssignment,
} from "../src/services/nursing.service.js";
import {
  nursingListQuerySchema,
  nursingNoteAmendSchema,
  nursingNoteCreateSchema,
  nursingVitalsSchema,
} from "../src/validators/nursing.validators.js";

const NURSE_ID = "64c000000000000000000101";
const OTHER_NURSE_ID = "64c000000000000000000102";
const PATIENT_ID = "64c000000000000000000201";
const DOCTOR_ID = "64c000000000000000000301";
const APPOINTMENT_ID = "64c000000000000000000401";
const ASSIGNMENT_ID = "64c000000000000000000501";
const NOTE_ID = "64c000000000000000000601";

const cookie = `${AUTH_CONFIG.cookie.name}=${"7".repeat(64)}`;

const buildStaff = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(NURSE_ID),
  fullName: "Nora Nurse",
  email: "nora.nurse@example.test",
  role: USER_ROLES.STAFF,
  designation: STAFF_DESIGNATIONS.NURSE,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  ...overrides,
});

const withSession = async (user, callback) => {
  const original = Session.findOne;
  Session.findOne = () => ({
    populate: async () => ({
      _id: "nursing-session",
      expiresAt: new Date(Date.now() + 60_000),
      userId: user,
    }),
  });

  try {
    await callback();
  } finally {
    Session.findOne = original;
  }
};

const chain = (value) => ({
  select() {
    return this;
  },
  populate() {
    return this;
  },
  sort() {
    return this;
  },
  skip() {
    return this;
  },
  limit() {
    return this;
  },
  lean: async () => value,
});

const todayAppointment = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(APPOINTMENT_ID),
  patientId: new mongoose.Types.ObjectId(PATIENT_ID),
  doctorId: new mongoose.Types.ObjectId(DOCTOR_ID),
  scheduledAt: new Date(),
  durationMinutes: 30,
  type: "in_person",
  status: "confirmed",
  reason: "Fever",
  checkedInAt: new Date(),
  createdAt: new Date(),
  ...overrides,
});

const populatedAssignment = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(ASSIGNMENT_ID),
  appointmentId: {
    _id: new mongoose.Types.ObjectId(APPOINTMENT_ID),
    scheduledAt: new Date(),
    durationMinutes: 30,
    type: "in_person",
    status: "confirmed",
    reason: "Fever",
    checkedInAt: new Date(),
  },
  patientId: {
    _id: new mongoose.Types.ObjectId(PATIENT_ID),
    fullName: "Alex Patient",
    phone: "9876543210",
    dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
    bloodGroup: "O+",
    role: USER_ROLES.PATIENT,
  },
  doctorId: {
    _id: new mongoose.Types.ObjectId(DOCTOR_ID),
    fullName: "Dana Doctor",
    designation: "Physician",
  },
  nurseId: new mongoose.Types.ObjectId(NURSE_ID),
  status: NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
  source: "nurse",
  checkedInAt: new Date(),
  checkedInBy: new mongoose.Types.ObjectId(NURSE_ID),
  completedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

describe("nursing validators", () => {
  it("accepts each required clinical measurement and rejects unsafe input", () => {
    const parsed = nursingVitalsSchema.parse({
      systolicPressure: 120,
      diastolicPressure: 80,
      temperatureCelsius: 36.8,
      heartRate: 72,
      oxygenSaturation: 98,
      heightCm: 170,
      weightKg: 70,
    });
    assert.equal(parsed.systolicPressure, 120);
    assert.equal(parsed.oxygenSaturation, 98);

    for (const invalid of [
      {},
      { systolicPressure: 120 },
      { systolicPressure: 80, diastolicPressure: 90 },
      { temperatureCelsius: 50 },
      { heartRate: 500 },
      { oxygenSaturation: 10 },
      { heightCm: 10 },
      { weightKg: 0 },
    ]) {
      assert.equal(
        nursingVitalsSchema.safeParse(invalid).success,
        false,
        JSON.stringify(invalid)
      );
    }

    assert.equal(
      nursingVitalsSchema.safeParse({
        heartRate: 72,
        recordedBy: OTHER_NURSE_ID,
      }).success,
      false
    );
    assert.equal(
      nursingVitalsSchema.safeParse({
        heartRate: 72,
        patientId: PATIENT_ID,
      }).success,
      false
    );
  });

  it("validates nursing notes, amendments, and list queries", () => {
    assert.equal(
      nursingNoteCreateSchema.safeParse({ content: "  Stable after rest. " })
        .success,
      true
    );
    assert.equal(
      nursingNoteCreateSchema.parse({ content: "  Stable after rest. " })
        .content,
      "Stable after rest."
    );
    assert.equal(
      nursingNoteCreateSchema.safeParse({ content: "" }).success,
      false
    );
    assert.equal(
      nursingNoteCreateSchema.safeParse({
        content: "Valid",
        nurseId: OTHER_NURSE_ID,
      }).success,
      false
    );
    assert.equal(
      nursingNoteAmendSchema.safeParse({
        content: "Corrected observation.",
        reason: "Clarification",
      }).success,
      true
    );
    assert.equal(
      nursingNoteAmendSchema.safeParse({ content: "   " }).success,
      false
    );

    assert.deepEqual(nursingListQuerySchema.parse({}), {
      status: "active",
      q: "",
      page: 1,
      limit: 20,
    });
    assert.equal(
      nursingListQuerySchema.safeParse({ status: "unknown" }).success,
      false
    );
    assert.equal(
      nursingListQuerySchema.safeParse({ limit: "51" }).success,
      false
    );
    assert.equal(
      nursingListQuerySchema.safeParse({ nurseId: OTHER_NURSE_ID }).success,
      false
    );
  });

  it("supports nurse vitals without a doctor consultation and keeps notes separate", async () => {
    const reading = new Vitals({
      appointmentId: new mongoose.Types.ObjectId(APPOINTMENT_ID),
      patientId: new mongoose.Types.ObjectId(PATIENT_ID),
      doctorId: new mongoose.Types.ObjectId(DOCTOR_ID),
      recordedBy: new mongoose.Types.ObjectId(NURSE_ID),
      recordedByRole: "nurse",
      source: "nursing",
      heartRate: 72,
    });
    await reading.validate();
    assert.equal(reading.consultationId, null);
    assert.equal(reading.units.oxygenSaturation, "%");

    const note = new NursingNote({
      nursingAssignmentId: new mongoose.Types.ObjectId(ASSIGNMENT_ID),
      appointmentId: new mongoose.Types.ObjectId(APPOINTMENT_ID),
      patientId: new mongoose.Types.ObjectId(PATIENT_ID),
      nurseId: new mongoose.Types.ObjectId(NURSE_ID),
      content: "Observed mild dizziness on standing.",
      amendments: [
        {
          content: "Dizziness resolved after five minutes of rest.",
          reason: "Follow-up observation",
          amendedBy: new mongoose.Types.ObjectId(NURSE_ID),
          amendedAt: new Date(),
        },
      ],
    });
    await note.validate();
    assert.equal(note.content, "Observed mild dizziness on standing.");
    assert.equal(note.amendments.length, 1);
    assert.notEqual(NursingNote.modelName, ClinicalNote.modelName);

    await assert.rejects(
      new NursingNote({
        nursingAssignmentId: new mongoose.Types.ObjectId(ASSIGNMENT_ID),
        appointmentId: new mongoose.Types.ObjectId(APPOINTMENT_ID),
        patientId: new mongoose.Types.ObjectId(PATIENT_ID),
        nurseId: new mongoose.Types.ObjectId(NURSE_ID),
        content: "",
      }).validate(),
      mongoose.Error.ValidationError
    );
  });
});

describe("nursing authorization", () => {
  it("requires authentication on every nursing endpoint", async () => {
    const responses = await Promise.all([
      request(app).get("/api/v1/staff/nurse/dashboard"),
      request(app).get("/api/v1/staff/nurse/assignments"),
      request(app).get("/api/v1/staff/nurse/check-in/candidates"),
      request(app).post(
        `/api/v1/staff/nurse/appointments/${APPOINTMENT_ID}/check-in`
      ),
      request(app).get(
        `/api/v1/staff/nurse/appointments/${APPOINTMENT_ID}/workspace`
      ),
      request(app).post(
        `/api/v1/staff/nurse/appointments/${APPOINTMENT_ID}/vitals`
      ).send({ heartRate: 72 }),
      request(app).post(
        `/api/v1/staff/nurse/appointments/${APPOINTMENT_ID}/notes`
      ).send({ content: "Note" }),
      request(app).patch(
        `/api/v1/staff/nurse/appointments/${APPOINTMENT_ID}/notes/${NOTE_ID}`
      ).send({ content: "Amendment" }),
    ]);

    for (const response of responses) {
      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    }
  });

  it("blocks receptionists and non-staff roles from nursing routes", async () => {
    const receptionist = buildStaff({
      designation: STAFF_DESIGNATIONS.RECEPTIONIST,
    });

    await withSession(receptionist, async () => {
      const dashboard = await request(app)
        .get("/api/v1/staff/nurse/dashboard")
        .set("Cookie", cookie);
      assert.equal(dashboard.status, 403);
    });

    await withSession(
      buildStaff({ role: USER_ROLES.DOCTOR, designation: null }),
      async () => {
        const dashboard = await request(app)
          .get("/api/v1/staff/nurse/dashboard")
          .set("Cookie", cookie);
        assert.equal(dashboard.status, 403);
      }
    );
  });

  it("lets a nurse reach validation before any patient lookup", async () => {
    await withSession(buildStaff(), async () => {
      const emptyVitals = await request(app)
        .post(`/api/v1/staff/nurse/appointments/${APPOINTMENT_ID}/vitals`)
        .set("Cookie", cookie)
        .send({});
      assert.equal(emptyVitals.status, 400);
      assert.equal(emptyVitals.body.success, false);

      const tamperedVitals = await request(app)
        .post(`/api/v1/staff/nurse/appointments/${APPOINTMENT_ID}/vitals`)
        .set("Cookie", cookie)
        .send({ heartRate: 72, recordedBy: OTHER_NURSE_ID });
      assert.equal(tamperedVitals.status, 400);

      const invalidNote = await request(app)
        .post(`/api/v1/staff/nurse/appointments/${APPOINTMENT_ID}/notes`)
        .set("Cookie", cookie)
        .send({ content: "" });
      assert.equal(invalidNote.status, 400);

      const invalidId = await request(app)
        .get("/api/v1/staff/nurse/appointments/not-an-id/vitals")
        .set("Cookie", cookie);
      assert.equal(invalidId.status, 400);
    });
  });
});

describe("nursing assignment and check-in", () => {
  it("claims a reception-checked-in appointment without touching reception data", async () => {
    const originals = {
      appointmentFindById: Appointment.findById,
      assignmentFindOne: NursingAssignment.findOne,
      assignmentCreate: NursingAssignment.create,
      assignmentFindById: NursingAssignment.findById,
      activityCreate: StaffActivity.create,
      appointmentUpdateOne: Appointment.updateOne,
      appointmentFindOneAndUpdate: Appointment.findOneAndUpdate,
    };
    let created;
    let activity;
    let appointmentWrites = 0;

    Appointment.findById = () => chain(todayAppointment());
    NursingAssignment.findOne = () => chain(null);
    NursingAssignment.create = async (data) => {
      created = data;
      return { _id: new mongoose.Types.ObjectId(ASSIGNMENT_ID), ...data };
    };
    NursingAssignment.findById = () =>
      chain(
        populatedAssignment({
          nurseId: new mongoose.Types.ObjectId(NURSE_ID),
        })
      );
    StaffActivity.create = async (value) => {
      activity = value;
    };
    Appointment.updateOne = async () => {
      appointmentWrites += 1;
    };
    Appointment.findOneAndUpdate = async () => {
      appointmentWrites += 1;
    };

    try {
      const result = await checkInForNursing({
        nurseId: NURSE_ID,
        appointmentId: APPOINTMENT_ID,
      });

      assert.equal(result.alreadyCheckedIn, false);
      assert.equal(result.assignment.status, NURSING_ASSIGNMENT_STATUS.CHECKED_IN);
      assert.equal(result.assignment.patient.name, "Alex Patient");
      assert.equal(created.patientId.toString(), PATIENT_ID);
      assert.equal(created.doctorId.toString(), DOCTOR_ID);
      assert.equal(created.nurseId, NURSE_ID);
      assert.ok(created.checkedInAt instanceof Date);
      assert.equal(created.statusHistory.length, 1);
      assert.equal(appointmentWrites, 0);
      assert.equal(activity.category, STAFF_ACTIVITY_CATEGORY.NURSING);
      assert.equal(activity.action, "nursing_checked_in");
    } finally {
      Appointment.findById = originals.appointmentFindById;
      NursingAssignment.findOne = originals.assignmentFindOne;
      NursingAssignment.create = originals.assignmentCreate;
      NursingAssignment.findById = originals.assignmentFindById;
      StaffActivity.create = originals.activityCreate;
      Appointment.updateOne = originals.appointmentUpdateOne;
      Appointment.findOneAndUpdate = originals.appointmentFindOneAndUpdate;
    }
  });

  it("requires the reception check-in and rejects ineligible appointments", async () => {
    const originalFindById = Appointment.findById;
    const originalFindOne = NursingAssignment.findOne;

    try {
      for (const [appointment, statusCode, message] of [
        [
          todayAppointment({ checkedInAt: null }),
          409,
          NURSING_CHECK_IN_REQUIRES_RECEPTION_MESSAGE,
        ],
        [todayAppointment({ status: "cancelled" }), 409, /cancelled/i],
        [todayAppointment({ status: "completed" }), 409, /completed/i],
        [todayAppointment({ status: "no_show" }), 409, /no-show/i],
        [
          todayAppointment({
            scheduledAt: new Date(Date.now() - 48 * 60 * 60 * 1_000),
          }),
          409,
          /appointment day/i,
        ],
      ]) {
        Appointment.findById = () => chain(appointment);
        NursingAssignment.findOne = () => chain(null);

        await assert.rejects(
          checkInForNursing({
            nurseId: NURSE_ID,
            appointmentId: APPOINTMENT_ID,
          }),
          (error) =>
            error.statusCode === statusCode &&
            (message instanceof RegExp
              ? message.test(error.message)
              : error.message === message)
        );
      }
    } finally {
      Appointment.findById = originalFindById;
      NursingAssignment.findOne = originalFindOne;
    }
  });

  it("is idempotent for the same nurse and blocks another nurse", async () => {
    const originalFindById = Appointment.findById;
    const originalFindOne = NursingAssignment.findOne;
    const originalCreate = NursingAssignment.create;
    let creates = 0;

    NursingAssignment.create = async () => {
      creates += 1;
      throw new Error("should not create");
    };

    try {
      Appointment.findById = () => chain(todayAppointment());

      NursingAssignment.findOne = () =>
        chain(
          populatedAssignment({
            nurseId: new mongoose.Types.ObjectId(NURSE_ID),
          })
        );
      const idempotent = await checkInForNursing({
        nurseId: NURSE_ID,
        appointmentId: APPOINTMENT_ID,
      });
      assert.equal(idempotent.alreadyCheckedIn, true);
      assert.equal(creates, 0);

      NursingAssignment.findOne = () =>
        chain(
          populatedAssignment({
            nurseId: new mongoose.Types.ObjectId(OTHER_NURSE_ID),
          })
        );
      await assert.rejects(
        checkInForNursing({
          nurseId: NURSE_ID,
          appointmentId: APPOINTMENT_ID,
        }),
        (error) => error.statusCode === 409 && /another nurse/i.test(error.message)
      );
    } finally {
      Appointment.findById = originalFindById;
      NursingAssignment.findOne = originalFindOne;
      NursingAssignment.create = originalCreate;
    }
  });

  it("denies access to an assignment owned by another nurse", async () => {
    const originalFindOne = NursingAssignment.findOne;
    NursingAssignment.findOne = () => chain(null);

    try {
      await assert.rejects(
        requireNursingAssignment({
          nurseId: NURSE_ID,
          appointmentId: APPOINTMENT_ID,
        }),
        (error) => error.statusCode === 404
      );
    } finally {
      NursingAssignment.findOne = originalFindOne;
    }
  });
});

const stubAssignmentQuery = (assignment) => {
  NursingAssignment.findOne = () => chain(assignment);
};

describe("nursing vitals", () => {
  it("appends one reading with nurse attribution, units, and derived BMI", async () => {
    const originals = {
      assignmentFindOne: NursingAssignment.findOne,
      vitalsCreate: Vitals.create,
      activityCreate: StaffActivity.create,
      vitalsUpdateOne: Vitals.updateOne,
      vitalsFindOneAndUpdate: Vitals.findOneAndUpdate,
    };
    let created;
    let activity;
    let writes = 0;

    stubAssignmentQuery(
      populatedAssignment({
        status: NURSING_ASSIGNMENT_STATUS.CHECKED_IN,
      })
    );
    Vitals.create = async (data) => {
      created = data;
      return {
        _id: new mongoose.Types.ObjectId(),
        ...data,
        createdAt: new Date(),
      };
    };
    StaffActivity.create = async (value) => {
      activity = value;
    };
    Vitals.updateOne = async () => {
      writes += 1;
    };
    Vitals.findOneAndUpdate = async () => {
      writes += 1;
    };

    try {
      const result = await recordNursingVitals({
        nurseId: NURSE_ID,
        appointmentId: APPOINTMENT_ID,
        measurement: {
          systolicPressure: 120,
          diastolicPressure: 80,
          temperatureCelsius: 36.8,
          heartRate: 72,
          oxygenSaturation: 98,
          heightCm: 170,
          weightKg: 70,
        },
      });

      assert.equal(created.consultationId, null);
      assert.equal(created.recordedBy.toString(), NURSE_ID);
      assert.equal(created.recordedByRole, "nurse");
      assert.equal(created.source, "nursing");
      assert.equal(created.patientId.toString(), PATIENT_ID);
      assert.equal(created.doctorId.toString(), DOCTOR_ID);
      assert.equal(created.nursingAssignmentId.toString(), ASSIGNMENT_ID);
      assert.equal(created.bmi, 24.2);
      assert.equal(created.units.temperature, "°C");
      assert.equal(result.vitals.systolicPressure, 120);
      assert.equal(result.vitals.recordedByRole, "nurse");
      assert.equal(result.vitals.units.oxygenSaturation, "%");
      assert.equal(writes, 0);
      assert.equal(activity.category, STAFF_ACTIVITY_CATEGORY.NURSING);
      assert.equal(activity.action, "vitals_recorded");
    } finally {
      NursingAssignment.findOne = originals.assignmentFindOne;
      Vitals.create = originals.vitalsCreate;
      StaffActivity.create = originals.activityCreate;
      Vitals.updateOne = originals.vitalsUpdateOne;
      Vitals.findOneAndUpdate = originals.vitalsFindOneAndUpdate;
    }
  });

  it("keeps every reading and never exposes another patient", async () => {
    const originalAssignmentFindOne = NursingAssignment.findOne;
    const originalVitalsCreate = Vitals.create;
    const originalActivityCreate = StaffActivity.create;
    const readings = [];

    try {
      stubAssignmentQuery(populatedAssignment());
      Vitals.create = async (data) => {
        const record = {
          _id: new mongoose.Types.ObjectId(),
          ...data,
          createdAt: new Date(),
        };
        readings.push(record);
        return record;
      };
      StaffActivity.create = async () => {};

      await recordNursingVitals({
        nurseId: NURSE_ID,
        appointmentId: APPOINTMENT_ID,
        measurement: { heartRate: 72 },
      });
      await recordNursingVitals({
        nurseId: NURSE_ID,
        appointmentId: APPOINTMENT_ID,
        measurement: { oxygenSaturation: 97 },
      });
      assert.equal(readings.length, 2);
      assert.equal(readings[0].heartRate, 72);
      assert.equal(readings[1].oxygenSaturation, 97);

      stubAssignmentQuery(null);
      await assert.rejects(
        recordNursingVitals({
          nurseId: NURSE_ID,
          appointmentId: APPOINTMENT_ID,
          measurement: { heartRate: 72 },
        }),
        (error) => error.statusCode === 404
      );
    } finally {
      NursingAssignment.findOne = originalAssignmentFindOne;
      Vitals.create = originalVitalsCreate;
      StaffActivity.create = originalActivityCreate;
    }
  });

  it("rejects vitals for a completed nursing assignment", async () => {
    const originalFindOne = NursingAssignment.findOne;
    stubAssignmentQuery(
      populatedAssignment({ status: NURSING_ASSIGNMENT_STATUS.COMPLETED })
    );

    try {
      await assert.rejects(
        recordNursingVitals({
          nurseId: NURSE_ID,
          appointmentId: APPOINTMENT_ID,
          measurement: { heartRate: 72 },
        }),
        (error) => error.statusCode === 409
      );
    } finally {
      NursingAssignment.findOne = originalFindOne;
    }
  });
});

describe("nursing notes", () => {
  it("creates a note with the authenticated nurse as author", async () => {
    const originals = {
      assignmentFindOne: NursingAssignment.findOne,
      noteCreate: NursingNote.create,
      activityCreate: StaffActivity.create,
    };
    let created;
    let activity;

    stubAssignmentQuery(populatedAssignment());
    NursingNote.create = async (data) => {
      created = data;
      return { _id: new mongoose.Types.ObjectId(NOTE_ID), ...data };
    };
    StaffActivity.create = async (value) => {
      activity = value;
    };

    try {
      const result = await createNursingNote({
        nurseId: NURSE_ID,
        appointmentId: APPOINTMENT_ID,
        content: "Patient resting; no acute distress.",
      });

      assert.equal(created.nurseId.toString(), NURSE_ID);
      assert.equal(created.patientId.toString(), PATIENT_ID);
      assert.equal(created.nursingAssignmentId.toString(), ASSIGNMENT_ID);
      assert.equal(created.content, "Patient resting; no acute distress.");
      assert.equal(result.note.author.id, NURSE_ID);
      assert.equal(activity.action, "nursing_note_created");
    } finally {
      NursingAssignment.findOne = originals.assignmentFindOne;
      NursingNote.create = originals.noteCreate;
      StaffActivity.create = originals.activityCreate;
    }
  });

  it("appends amendments instead of overwriting the original note", async () => {
    const originals = {
      assignmentFindOne: NursingAssignment.findOne,
      noteFindOneAndUpdate: NursingNote.findOneAndUpdate,
      activityCreate: StaffActivity.create,
    };
    let updateFilter;
    let updateDocument;
    let activity;

    stubAssignmentQuery(populatedAssignment());
    NursingNote.findOneAndUpdate = (filter, update) => {
      updateFilter = filter;
      updateDocument = update;
      return chain({
        _id: new mongoose.Types.ObjectId(NOTE_ID),
        nursingAssignmentId: new mongoose.Types.ObjectId(ASSIGNMENT_ID),
        appointmentId: new mongoose.Types.ObjectId(APPOINTMENT_ID),
        patientId: new mongoose.Types.ObjectId(PATIENT_ID),
        nurseId: { _id: new mongoose.Types.ObjectId(NURSE_ID), fullName: "Nora Nurse" },
        content: "Original observation.",
        amendments: [
          {
            _id: new mongoose.Types.ObjectId(),
            content: update.$push.amendments.content,
            reason: update.$push.amendments.reason,
            amendedBy: update.$push.amendments.amendedBy,
            amendedAt: update.$push.amendments.amendedAt,
          },
        ],
        createdAt: new Date(),
        updatedAt: new Date(),
      });
    };
    StaffActivity.create = async (value) => {
      activity = value;
    };

    try {
      const result = await amendNursingNote({
        nurseId: NURSE_ID,
        appointmentId: APPOINTMENT_ID,
        noteId: NOTE_ID,
        content: "Observation clarified after review.",
        reason: "Typo correction",
      });

      assert.equal(updateFilter.nurseId.toString(), NURSE_ID);
      assert.equal(updateFilter.nursingAssignmentId.toString(), ASSIGNMENT_ID);
      assert.equal(updateDocument.$push.amendments.content, "Observation clarified after review.");
      assert.equal(updateDocument.$push.amendments.reason, "Typo correction");
      assert.equal(updateDocument.$push.amendments.amendedBy.toString(), NURSE_ID);
      assert.equal(result.note.content, "Original observation.");
      assert.equal(result.note.currentContent, "Observation clarified after review.");
      assert.equal(result.note.amendments.length, 1);
      assert.equal(activity.action, "nursing_note_amended");
    } finally {
      NursingAssignment.findOne = originals.assignmentFindOne;
      NursingNote.findOneAndUpdate = originals.noteFindOneAndUpdate;
      StaffActivity.create = originals.activityCreate;
    }
  });

  it("does not expose nursing notes through the Patient Portal", async () => {
    await withSession(
      buildStaff({
        _id: new mongoose.Types.ObjectId(PATIENT_ID),
        role: USER_ROLES.PATIENT,
        designation: null,
      }),
      async () => {
        const response = await request(app)
          .get("/api/v1/patients/me/nursing-notes")
          .set("Cookie", cookie);
        assert.equal(response.status, 404);
      }
    );
  });
});

describe("nursing dashboard scoping", () => {
  it("counts only the authenticated nurse's nursing work", async () => {
    const originals = {
      assignmentCount: NursingAssignment.countDocuments,
      assignmentFind: NursingAssignment.find,
      vitalsCount: Vitals.countDocuments,
      noteCount: NursingNote.countDocuments,
      activityFind: StaffActivity.find,
    };
    const filters = [];

    NursingAssignment.countDocuments = async (filter) => {
      filters.push(filter);
      return 2;
    };
    NursingAssignment.find = (filter) => {
      filters.push(filter);
      return chain([populatedAssignment()]);
    };
    Vitals.countDocuments = async (filter) => {
      filters.push(filter);
      return 3;
    };
    NursingNote.countDocuments = async (filter) => {
      filters.push(filter);
      return 4;
    };
    StaffActivity.find = () => chain([]);

    try {
      const result = await getNurseDashboard({ nurseId: NURSE_ID });
      assert.deepEqual(result.stats, {
        activeAssignments: 2,
        checkedInToday: 2,
        vitalsToday: 3,
        notesToday: 4,
      });
      for (const filter of filters) {
        if (filter.nurseId) {
          assert.equal(filter.nurseId.toString(), NURSE_ID);
        }
        if (filter.recordedBy) {
          assert.equal(filter.recordedBy.toString(), NURSE_ID);
        }
      }
    } finally {
      NursingAssignment.countDocuments = originals.assignmentCount;
      NursingAssignment.find = originals.assignmentFind;
      Vitals.countDocuments = originals.vitalsCount;
      NursingNote.countDocuments = originals.noteCount;
      StaffActivity.find = originals.activityFind;
    }
  });
});
