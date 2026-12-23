import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import Allergy from "../src/models/Allergy.js";
import ClinicalNote from "../src/models/ClinicalNote.js";
import Consultation from "../src/models/Consultation.js";
import DoctorAvailability from "../src/models/DoctorAvailability.js";
import MedicalCondition from "../src/models/MedicalCondition.js";
import MedicalHistory from "../src/models/MedicalHistory.js";
import Session from "../src/models/Session.js";
import Vitals from "../src/models/Vitals.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import { consultationInternal } from "../src/services/consultation.service.js";

const doctorId = new mongoose.Types.ObjectId().toString();
const otherDoctorId = new mongoose.Types.ObjectId().toString();
const patientId = new mongoose.Types.ObjectId().toString();
const appointmentId = new mongoose.Types.ObjectId().toString();
const consultationId = new mongoose.Types.ObjectId().toString();
const noteId = new mongoose.Types.ObjectId().toString();
const secondAppointmentId = new mongoose.Types.ObjectId().toString();
const secondConsultationId = new mongoose.Types.ObjectId().toString();

const doctorCookie = `${AUTH_CONFIG.cookie.name}=${"b".repeat(64)}`;
const patientCookie = `${AUTH_CONFIG.cookie.name}=${"c".repeat(64)}`;

const HOUR = 60 * 60 * 1000;
const startedDate = new Date(Date.now() - 30 * 60 * 1000);
const futureDate = new Date(Date.now() + 24 * HOUR);

const idOf = (value) => {
  if (!value) return null;
  return String(value._id || value);
};

const makeAppointment = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(appointmentId),
  patientId: {
    _id: new mongoose.Types.ObjectId(patientId),
    fullName: "Jordan Patient",
    dateOfBirth: new Date("1990-05-10T00:00:00.000Z"),
    bloodGroup: "O+",
    role: "patient",
    email: "private.patient@example.test",
    phone: "+1 555 0100",
  },
  doctorId: new mongoose.Types.ObjectId(doctorId),
  scheduledAt: startedDate,
  durationMinutes: 30,
  type: "in_person",
  reason: "Persistent headaches",
  status: "confirmed",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  confirmedAt: new Date("2026-01-02T00:00:00.000Z"),
  completedAt: null,
  noShowAt: null,
  ...overrides,
});

const makeSection = (overrides = {}) => ({
  status: "draft",
  recordedBy: null,
  recordedAt: null,
  updatedAt: null,
  ...overrides,
});

const makeConsultation = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(consultationId),
  appointmentId: new mongoose.Types.ObjectId(appointmentId),
  patientId: new mongoose.Types.ObjectId(patientId),
  doctorId: new mongoose.Types.ObjectId(doctorId),
  symptoms: makeSection({
    chiefComplaint: "",
    description: "",
    duration: "",
    onset: "",
    details: "",
  }),
  diagnosis: makeSection({
    primaryDiagnosis: "",
    secondaryDiagnosis: "",
    description: "",
  }),
  treatmentPlan: makeSection({ instructions: "", notes: "" }),
  followUp: {
    date: null,
    note: "",
    timezone: null,
    recordedBy: null,
    recordedAt: null,
    updatedAt: null,
  },
  createdAt: new Date("2026-02-01T00:00:00.000Z"),
  updatedAt: new Date("2026-02-01T00:00:00.000Z"),
  ...overrides,
});

const makeVitals = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(),
  consultationId: new mongoose.Types.ObjectId(consultationId),
  appointmentId: new mongoose.Types.ObjectId(appointmentId),
  patientId: new mongoose.Types.ObjectId(patientId),
  doctorId: new mongoose.Types.ObjectId(doctorId),
  measuredAt: new Date("2026-01-05T10:00:00.000Z"),
  systolicPressure: 120,
  diastolicPressure: 80,
  heartRate: 72,
  respiratoryRate: 16,
  temperatureCelsius: 36.8,
  oxygenSaturation: 98,
  heightCm: 170,
  weightKg: 70,
  bmi: 24.2,
  notes: "",
  createdAt: new Date("2026-01-05T10:00:00.000Z"),
  updatedAt: new Date("2026-01-05T10:00:00.000Z"),
  ...overrides,
});

const makeNote = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(noteId),
  consultationId: new mongoose.Types.ObjectId(consultationId),
  appointmentId: new mongoose.Types.ObjectId(appointmentId),
  patientId: new mongoose.Types.ObjectId(patientId),
  doctorId: new mongoose.Types.ObjectId(doctorId),
  content: "Existing clinical note.",
  status: "draft",
  createdAt: new Date("2026-02-02T00:00:00.000Z"),
  updatedAt: new Date("2026-02-02T00:00:00.000Z"),
  ...overrides,
});

const matchesAppointment = (appointment, filter = {}) => {
  if (filter._id !== undefined) {
    if (filter._id?.$ne !== undefined) {
      if (idOf(appointment._id) === String(filter._id.$ne)) return false;
    } else if (idOf(appointment._id) !== String(filter._id)) {
      return false;
    }
  }
  if (filter.doctorId !== undefined && idOf(appointment.doctorId) !== String(filter.doctorId)) {
    return false;
  }
  if (filter.patientId !== undefined && idOf(appointment.patientId) !== String(filter.patientId)) {
    return false;
  }
  if (filter.status !== undefined && appointment.status !== filter.status) {
    return false;
  }
  if (filter.scheduledAt?.$lte !== undefined) {
    if (!(new Date(appointment.scheduledAt).getTime() <= new Date(filter.scheduledAt.$lte).getTime())) {
      return false;
    }
  }
  return true;
};

const matchesConsultation = (consultation, filter = {}) => {
  if (filter._id !== undefined && idOf(consultation._id) !== String(filter._id)) return false;
  if (filter.appointmentId !== undefined && idOf(consultation.appointmentId) !== String(filter.appointmentId)) return false;
  if (filter.patientId !== undefined && idOf(consultation.patientId) !== String(filter.patientId)) return false;
  if (filter.doctorId !== undefined && idOf(consultation.doctorId) !== String(filter.doctorId)) return false;
  return true;
};

const matchesNote = (note, filter = {}) => {
  if (filter._id !== undefined && idOf(note._id) !== String(filter._id)) return false;
  if (filter.consultationId !== undefined && idOf(note.consultationId) !== String(filter.consultationId)) return false;
  if (filter.appointmentId !== undefined && idOf(note.appointmentId) !== String(filter.appointmentId)) return false;
  if (filter.patientId !== undefined && idOf(note.patientId) !== String(filter.patientId)) return false;
  if (filter.doctorId !== undefined && idOf(note.doctorId) !== String(filter.doctorId)) return false;
  return true;
};

const makeQuery = (value) => {
  const query = {
    select() {
      return query;
    },
    populate() {
      return query;
    },
    sort() {
      return query;
    },
    skip() {
      return query;
    },
    limit() {
      return query;
    },
    lean: async () => value,
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
    catch(reject) {
      return Promise.resolve(value).catch(reject);
    },
  };
  return query;
};

const applyUpdate = (document, update) => {
  for (const [path, value] of Object.entries(update.$set || {})) {
    const parts = path.split(".");
    let target = document;
    for (let index = 0; index < parts.length - 1; index += 1) {
      if (!target[parts[index]] || typeof target[parts[index]] !== "object") {
        target[parts[index]] = {};
      }
      target = target[parts[index]];
    }
    target[parts[parts.length - 1]] = value;
  }
  document.updatedAt = new Date();
  return document;
};

const makeSessionStub = (userId, role) => () => ({
  populate: async () => ({
    _id: "session-id",
    expiresAt: new Date(Date.now() + 60_000),
    userId: {
      _id: new mongoose.Types.ObjectId(userId),
      fullName: role === USER_ROLES.DOCTOR ? "Doctor Example" : "Patient Example",
      email: "account@example.test",
      role,
      status: "active",
      isEmailVerified: true,
    },
  }),
});

const withStubs = async (
  {
    appointments = [makeAppointment()],
    medicalHistory = [],
    conditions = [],
    allergies = [],
    vitals = [],
    consultations = [],
    notes = [],
    timezone = "Asia/Kolkata",
    role = USER_ROLES.DOCTOR,
  } = {},
  callback
) => {
  const originals = {
    sessionFindOne: Session.findOne,
    availabilityFindOne: DoctorAvailability.findOne,
    appointmentFind: Appointment.find,
    appointmentFindOne: Appointment.findOne,
    appointmentUpdateOne: Appointment.updateOne,
    appointmentFindOneAndUpdate: Appointment.findOneAndUpdate,
    appointmentCreate: Appointment.create,
    historyFind: MedicalHistory.find,
    conditionFind: MedicalCondition.find,
    allergyFind: Allergy.find,
    vitalsFind: Vitals.find,
    vitalsCreate: Vitals.create,
    consultationFindOne: Consultation.findOne,
    consultationCreate: Consultation.create,
    consultationFindOneAndUpdate: Consultation.findOneAndUpdate,
    noteFind: ClinicalNote.find,
    noteFindOne: ClinicalNote.findOne,
    noteCountDocuments: ClinicalNote.countDocuments,
    noteCreate: ClinicalNote.create,
    noteFindOneAndUpdate: ClinicalNote.findOneAndUpdate,
  };

  let appointmentWrites = 0;

  Session.findOne = makeSessionStub(
    role === USER_ROLES.DOCTOR ? doctorId : patientId,
    role
  );

  DoctorAvailability.findOne = () => ({
    select() {
      return this;
    },
    lean: async () => ({ doctorId: new mongoose.Types.ObjectId(doctorId), timezone }),
  });

  Appointment.findOne = (filter) =>
    makeQuery(appointments.find((item) => matchesAppointment(item, filter)) || null);
  Appointment.find = (filter) =>
    makeQuery(appointments.filter((item) => matchesAppointment(item, filter)));
  Appointment.updateOne = async () => {
    appointmentWrites += 1;
    return { modifiedCount: 1 };
  };
  Appointment.findOneAndUpdate = async () => {
    appointmentWrites += 1;
    return null;
  };
  Appointment.create = async () => {
    appointmentWrites += 1;
    throw new Error("Consultation must not create appointments.");
  };

  MedicalHistory.find = () =>
    makeQuery(medicalHistory.filter((record) => idOf(record.patientId) === patientId));
  MedicalCondition.find = () =>
    makeQuery(conditions.filter((record) => idOf(record.patientId) === patientId));
  Allergy.find = () =>
    makeQuery(allergies.filter((record) => idOf(record.patientId) === patientId));

  Vitals.find = (filter) =>
    makeQuery(vitals.filter((record) => idOf(record.patientId) === String(filter.patientId)));
  Vitals.create = async (data) => {
    const created = {
      _id: new mongoose.Types.ObjectId(),
      ...data,
      patientId: new mongoose.Types.ObjectId(data.patientId),
      doctorId: new mongoose.Types.ObjectId(data.doctorId),
      consultationId: new mongoose.Types.ObjectId(data.consultationId),
      appointmentId: new mongoose.Types.ObjectId(data.appointmentId),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    vitals.push(created);
    return created;
  };

  Consultation.findOne = (filter) =>
    makeQuery(consultations.find((item) => matchesConsultation(item, filter)) || null);
  Consultation.create = async (data) => {
    const created = makeConsultation({
      ...data,
      _id: new mongoose.Types.ObjectId(),
      appointmentId: new mongoose.Types.ObjectId(data.appointmentId),
      patientId: new mongoose.Types.ObjectId(data.patientId),
      doctorId: new mongoose.Types.ObjectId(data.doctorId),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    consultations.push(created);
    return created;
  };
  Consultation.findOneAndUpdate = (filter, update) => {
    const consultation = consultations.find((item) => matchesConsultation(item, filter));
    if (!consultation) return makeQuery(null);
    return makeQuery(applyUpdate(consultation, update));
  };

  ClinicalNote.find = (filter) =>
    makeQuery(notes.filter((note) => matchesNote(note, filter)));
  ClinicalNote.findOne = (filter) =>
    makeQuery(notes.find((note) => matchesNote(note, filter)) || null);
  ClinicalNote.countDocuments = async (filter) =>
    notes.filter((note) => matchesNote(note, filter)).length;
  ClinicalNote.create = async (data) => {
    const created = {
      _id: new mongoose.Types.ObjectId(),
      ...data,
      patientId: new mongoose.Types.ObjectId(data.patientId),
      doctorId: new mongoose.Types.ObjectId(data.doctorId),
      consultationId: new mongoose.Types.ObjectId(data.consultationId),
      appointmentId: new mongoose.Types.ObjectId(data.appointmentId),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    notes.push(created);
    return created;
  };
  ClinicalNote.findOneAndUpdate = (filter, update) => {
    const note = notes.find((item) => matchesNote(item, filter));
    if (!note) return makeQuery(null);
    return makeQuery(applyUpdate(note, update));
  };

  try {
    return await callback({
      appointments,
      medicalHistory,
      conditions,
      allergies,
      vitals,
      consultations,
      notes,
      getAppointmentWrites: () => appointmentWrites,
    });
  } finally {
    Session.findOne = originals.sessionFindOne;
    DoctorAvailability.findOne = originals.availabilityFindOne;
    Appointment.find = originals.appointmentFind;
    Appointment.findOne = originals.appointmentFindOne;
    Appointment.updateOne = originals.appointmentUpdateOne;
    Appointment.findOneAndUpdate = originals.appointmentFindOneAndUpdate;
    Appointment.create = originals.appointmentCreate;
    MedicalHistory.find = originals.historyFind;
    MedicalCondition.find = originals.conditionFind;
    Allergy.find = originals.allergyFind;
    Vitals.find = originals.vitalsFind;
    Vitals.create = originals.vitalsCreate;
    Consultation.findOne = originals.consultationFindOne;
    Consultation.create = originals.consultationCreate;
    Consultation.findOneAndUpdate = originals.consultationFindOneAndUpdate;
    ClinicalNote.find = originals.noteFind;
    ClinicalNote.findOne = originals.noteFindOne;
    ClinicalNote.countDocuments = originals.noteCountDocuments;
    ClinicalNote.create = originals.noteCreate;
    ClinicalNote.findOneAndUpdate = originals.noteFindOneAndUpdate;
  }
};

const getWorkspace = (id = appointmentId) =>
  request(app)
    .get(`/api/v1/doctor/appointments/${id}/consultation`)
    .set("Cookie", doctorCookie);

const getVitals = (id = appointmentId) =>
  request(app)
    .get(`/api/v1/doctor/appointments/${id}/consultation/vitals`)
    .set("Cookie", doctorCookie);

const saveSymptoms = (body) =>
  request(app)
    .put(`/api/v1/doctor/appointments/${appointmentId}/consultation/symptoms`)
    .set("Cookie", doctorCookie)
    .send(body);

const saveDiagnosis = (body, id = appointmentId) =>
  request(app)
    .put(`/api/v1/doctor/appointments/${id}/consultation/diagnosis`)
    .set("Cookie", doctorCookie)
    .send(body);

const saveTreatment = (body, id = appointmentId) =>
  request(app)
    .put(`/api/v1/doctor/appointments/${id}/consultation/treatment-plan`)
    .set("Cookie", doctorCookie)
    .send(body);

const saveFollowUp = (body) =>
  request(app)
    .put(`/api/v1/doctor/appointments/${appointmentId}/consultation/follow-up`)
    .set("Cookie", doctorCookie)
    .send(body);

const createNote = (body) =>
  request(app)
    .post(`/api/v1/doctor/appointments/${appointmentId}/consultation/notes`)
    .set("Cookie", doctorCookie)
    .send(body);

const updateNote = (id, body) =>
  request(app)
    .patch(
      `/api/v1/doctor/appointments/${appointmentId}/consultation/notes/${id}`
    )
    .set("Cookie", doctorCookie)
    .send(body);

describe("Doctor patient consultation", () => {
  describe("patient overview", () => {
    it("returns an authorized, minimal patient overview for the owned appointment", async () => {
      await withStubs({}, async () => {
        const response = await getWorkspace();
        assert.equal(response.status, 200);
        const data = response.body.data;
        assert.equal(data.patient.id, patientId);
        assert.equal(data.patient.name, "Jordan Patient");
        assert.equal(data.patient.dateOfBirth, "1990-05-10");
        assert.equal(data.patient.age, 36);
        assert.equal(data.patient.bloodGroup, "O+");
        assert.equal(data.appointment.id, appointmentId);
        assert.equal(data.appointment.reason, "Persistent headaches");
        assert.equal(data.appointment.status, "confirmed");
        assert.equal(data.permissions.canDocument, true);
        assert.equal(data.timezone, "Asia/Kolkata");

        const serialized = JSON.stringify(response.body);
        assert.equal(serialized.includes("private.patient@example.test"), false);
        assert.equal(serialized.includes("+1 555 0100"), false);
        assert.equal(serialized.includes("slotReservationKey"), false);
        assert.equal(serialized.includes("password"), false);
      });
    });

    it("rejects unauthenticated, non-doctor, invalid, and unrelated appointment access", async () => {
      const unauthenticated = await request(app).get(
        `/api/v1/doctor/appointments/${appointmentId}/consultation`
      );
      assert.equal(unauthenticated.status, 401);

      await withStubs({ role: USER_ROLES.PATIENT }, async () => {
        assert.equal((await getWorkspace()).status, 403);
      });

      await withStubs({}, async () => {
        assert.equal((await getWorkspace("bad-id")).status, 400);
        assert.equal(
          (await getWorkspace(new mongoose.Types.ObjectId().toString())).status,
          404
        );
      });

      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
        },
        async () => {
          assert.equal((await getWorkspace()).status, 404);
        }
      );
    });

    it("allows review before the visit but blocks documentation until it starts", async () => {
      await withStubs(
        { appointments: [makeAppointment({ scheduledAt: futureDate })] },
        async () => {
          const response = await getWorkspace();
          assert.equal(response.status, 200);
          assert.equal(response.body.data.permissions.canDocument, false);
          assert.equal((await saveSymptoms({ chiefComplaint: "Headache" })).status, 409);
        }
      );
    });

    it("rejects cancelled and no-show appointments", async () => {
      for (const status of ["cancelled", "no_show"]) {
        await withStubs(
          { appointments: [makeAppointment({ status })] },
          async () => {
            assert.equal((await getWorkspace()).status, 409);
          }
        );
      }
    });
  });

  describe("medical history", () => {
    it("reuses existing history, conditions, and completed visit history", async () => {
      const history = [
        {
          _id: new mongoose.Types.ObjectId(),
          patientId: new mongoose.Types.ObjectId(patientId),
          category: "surgery",
          title: "Appendectomy",
          description: "Historical procedure.",
          occurredAt: new Date("2020-03-01T00:00:00.000Z"),
          createdAt: new Date("2020-03-02T00:00:00.000Z"),
        },
      ];
      const conditions = [
        {
          _id: new mongoose.Types.ObjectId(),
          patientId: new mongoose.Types.ObjectId(patientId),
          name: "Hypertension",
          category: "chronic",
          description: "",
          diagnosedAt: new Date("2022-01-01T00:00:00.000Z"),
          status: "active",
          severity: "moderate",
          notes: "",
          createdAt: new Date("2022-01-02T00:00:00.000Z"),
        },
      ];
      const pastVisit = makeAppointment({
        _id: new mongoose.Types.ObjectId(),
        status: "completed",
        scheduledAt: new Date("2025-11-01T09:00:00.000Z"),
        doctorId: {
          _id: new mongoose.Types.ObjectId(otherDoctorId),
          fullName: "Dr Previous",
          designation: "consultant",
        },
      });

      await withStubs(
        { medicalHistory: history, conditions, appointments: [makeAppointment(), pastVisit] },
        async () => {
          const response = await getWorkspace();
          assert.equal(response.status, 200);
          assert.equal(response.body.data.medicalHistory[0].title, "Appendectomy");
          assert.equal(response.body.data.conditions[0].name, "Hypertension");
          assert.equal(response.body.data.visitHistory.length, 1);
          assert.equal(response.body.data.visitHistory[0].doctorName, "Dr Previous");
          assert.equal(history.length, 1);
          assert.equal(conditions.length, 1);
        }
      );
    });

    it("returns an explicit empty collection when no history is recorded", async () => {
      await withStubs({}, async () => {
        const response = await getWorkspace();
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.data.medicalHistory, []);
        assert.deepEqual(response.body.data.conditions, []);
        assert.deepEqual(response.body.data.visitHistory, []);
      });
    });
  });

  describe("allergies", () => {
    const allergy = {
      _id: new mongoose.Types.ObjectId(),
      patientId: new mongoose.Types.ObjectId(patientId),
      name: "Penicillin",
      category: "medication",
      reaction: "Rash",
      severity: "severe",
      identifiedAt: new Date("2019-05-01T00:00:00.000Z"),
      notes: "Avoid all penicillins.",
      status: "active",
      createdAt: new Date("2019-05-02T00:00:00.000Z"),
    };

    it("shows existing allergy name, reaction, severity, and status", async () => {
      await withStubs({ allergies: [allergy] }, async () => {
        const response = await getWorkspace();
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.data.allergies[0], {
          id: String(allergy._id),
          name: "Penicillin",
          category: "medication",
          reaction: "Rash",
          severity: "severe",
          identifiedAt: "2019-05-01T00:00:00.000Z",
          notes: "Avoid all penicillins.",
          status: "active",
          recordedAt: "2019-05-02T00:00:00.000Z",
        });
        assert.equal(allergy.name, "Penicillin");
      });
    });

    it("distinguishes no documented records with an empty array", async () => {
      await withStubs({}, async () => {
        const response = await getWorkspace();
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.data.allergies, []);
      });
    });

    it("rejects another doctor's allergy access", async () => {
      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
          allergies: [allergy],
        },
        async () => {
          assert.equal((await getWorkspace()).status, 404);
        }
      );
    });
  });

  describe("vitals", () => {
    it("accepts valid measurements, derives BMI, and preserves units and timestamp", async () => {
      const measuredAt = new Date(Date.now() - HOUR).toISOString();
      await withStubs({}, async ({ vitals }) => {
        const response = await request(app)
          .post(`/api/v1/doctor/appointments/${appointmentId}/consultation/vitals`)
          .set("Cookie", doctorCookie)
          .send({
            measuredAt,
            systolicPressure: 120,
            diastolicPressure: 80,
            heartRate: 72,
            respiratoryRate: 16,
            temperatureCelsius: 36.8,
            oxygenSaturation: 98,
            heightCm: 170,
            weightKg: 70,
          });

        assert.equal(response.status, 201);
        const reading = response.body.data.vitals;
        assert.equal(reading.measuredAt, measuredAt);
        assert.equal(reading.bmi, 24.2);
        assert.equal(reading.units.bloodPressure, "mmHg");
        assert.equal(reading.units.temperature, "°C");
        assert.equal(reading.heightCm, 170);
        assert.equal(reading.weightKg, 70);
        assert.equal(reading.recordedBy, doctorId);
        assert.equal(vitals.length, 1);
        assert.equal(vitals[0].doctorId.toString(), doctorId);
        assert.equal(vitals[0].patientId.toString(), patientId);
      });
    });

    it("does not derive BMI when height or weight is missing", async () => {
      await withStubs({}, async () => {
        const response = await request(app)
          .post(`/api/v1/doctor/appointments/${appointmentId}/consultation/vitals`)
          .set("Cookie", doctorCookie)
          .send({ heartRate: 72, weightKg: 70 });
        assert.equal(response.status, 201);
        assert.equal(response.body.data.vitals.bmi, null);
      });
    });

    it("rejects invalid ranges, missing measurements, inverted pressure, and client BMI", async () => {
      await withStubs({}, async ({ vitals }) => {
        const endpoint = request(app)
          .post(`/api/v1/doctor/appointments/${appointmentId}/consultation/vitals`)
          .set("Cookie", doctorCookie);

        assert.equal((await endpoint.send({ heartRate: 500 })).status, 400);
        assert.equal((await endpoint.send({})).status, 400);
        assert.equal(
          (await endpoint.send({ systolicPressure: 80, diastolicPressure: 90 })).status,
          400
        );
        assert.equal(
          (await endpoint.send({ heartRate: 72, bmi: 22 })).status,
          400
        );
        assert.equal((await endpoint.send({ heartRate: 20.5 })).status, 400);
        assert.equal(
          (
            await endpoint.send({
              heartRate: 72,
              measuredAt: new Date(Date.now() + HOUR).toISOString(),
            })
          ).status,
          400
        );
        assert.equal(vitals.length, 0);
      });
    });

    it("appends readings and retains earlier chronological history", async () => {
      const previous = makeVitals();
      const currentConsultation = makeConsultation();

      await withStubs(
        { vitals: [previous], consultations: [currentConsultation] },
        async ({ vitals }) => {
          const created = await request(app)
            .post(`/api/v1/doctor/appointments/${appointmentId}/consultation/vitals`)
            .set("Cookie", doctorCookie)
            .send({ heartRate: 80, oxygenSaturation: 97 });
          assert.equal(created.status, 201);

          const history = await getVitals();
          assert.equal(history.status, 200);
          assert.equal(history.body.data.vitals.length, 2);
          assert.equal(vitals.length, 2);
          const current = history.body.data.vitals.find(
            (item) => item.id === created.body.data.vitals.id
          );
          assert.equal(current.isCurrentConsultation, true);
          const earlier = history.body.data.vitals.find((item) => item.id === String(previous._id));
          assert.equal(earlier.heartRate, 72);
          assert.equal(earlier.isCurrentConsultation, true);
        }
      );
    });

    it("rejects another doctor's write", async () => {
      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
        },
        async () => {
          const response = await request(app)
            .post(`/api/v1/doctor/appointments/${appointmentId}/consultation/vitals`)
            .set("Cookie", doctorCookie)
            .send({ heartRate: 72 });
          assert.equal(response.status, 404);
        }
      );
    });
  });

  describe("symptoms", () => {
    it("saves doctor-recorded symptoms while preserving the patient appointment reason", async () => {
      const appointment = makeAppointment();
      await withStubs({ appointments: [appointment] }, async ({ consultations }) => {
        const response = await saveSymptoms({
          chiefComplaint: "Headache",
          description: "Throbbing pain",
          duration: "3 days",
          onset: "Gradual",
          details: "Worse in the evening",
          status: "draft",
        });

        assert.equal(response.status, 200);
        const symptoms = response.body.data.consultation.symptoms;
        assert.equal(symptoms.chiefComplaint, "Headache");
        assert.equal(symptoms.duration, "3 days");
        assert.equal(symptoms.status, "draft");
        assert.equal(symptoms.recordedBy, doctorId);
        assert.ok(symptoms.recordedAt);
        assert.ok(symptoms.updatedAt);
        assert.equal(consultations.length, 1);
        assert.equal(appointment.reason, "Persistent headaches");

        const workspace = await getWorkspace();
        assert.equal(workspace.body.data.appointment.reason, "Persistent headaches");
      });
    });

    it("rejects invalid input, unknown ownership fields, and finalizing without a complaint", async () => {
      await withStubs({}, async ({ consultations }) => {
        assert.equal(
          (await saveSymptoms({ chiefComplaint: "x".repeat(201) })).status,
          400
        );
        assert.equal((await saveSymptoms({})).status, 400);
        assert.equal(
          (await saveSymptoms({ chiefComplaint: "Headache", patientId })).status,
          400
        );
        assert.equal(
          (await saveSymptoms({ chiefComplaint: "", status: "final" })).status,
          400
        );
        assert.equal(consultations.length, 1);
      });
    });

    it("allows finalizing once required content exists", async () => {
      await withStubs({}, async () => {
        const response = await saveSymptoms({
          chiefComplaint: "Headache",
          status: "final",
        });
        assert.equal(response.status, 200);
        assert.equal(response.body.data.consultation.symptoms.status, "final");
      });
    });

    it("prevents clearing a finalized symptom section without a draft downgrade", async () => {
      const finalized = makeConsultation({
        symptoms: makeSection({ chiefComplaint: "Headache", status: "final" }),
      });
      await withStubs({ consultations: [finalized] }, async () => {
        assert.equal((await saveSymptoms({ chiefComplaint: "" })).status, 400);
        assert.equal(finalized.symptoms.chiefComplaint, "Headache");
      });
    });

    it("rejects another doctor's consultation write", async () => {
      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
        },
        async () => {
          assert.equal((await saveSymptoms({ chiefComplaint: "Headache" })).status, 404);
        }
      );
    });
  });

  describe("clinical notes", () => {
    it("creates a draft note with author timestamp and returns it in the workspace", async () => {
      await withStubs({}, async ({ notes }) => {
        const response = await createNote({ content: "Patient reported improvement." });
        assert.equal(response.status, 201);
        const note = response.body.data.note;
        assert.equal(note.content, "Patient reported improvement.");
        assert.equal(note.status, "draft");
        assert.equal(note.authoredBy, doctorId);
        assert.ok(note.createdAt);
        assert.equal(notes.length, 1);
        assert.equal(notes[0].doctorId.toString(), doctorId);
        assert.equal(notes[0].patientId.toString(), patientId);

        const workspace = await getWorkspace();
        assert.equal(workspace.body.data.clinicalNotes.length, 1);
      });
    });

    it("preserves earlier notes when a new consultation note is added", async () => {
      const existing = makeNote();
      await withStubs({ notes: [existing] }, async ({ notes }) => {
        const response = await createNote({ content: "Additional note." });
        assert.equal(response.status, 201);
        assert.equal(notes.length, 2);
        assert.equal(notes.some((note) => note.content === existing.content), true);
      });
    });

    it("updates only the authenticated doctor's own note", async () => {
      const existing = makeNote();
      await withStubs(
        { notes: [existing], consultations: [makeConsultation()] },
        async () => {
          const response = await updateNote(noteId, {
            content: "Updated clinical note.",
            status: "final",
          });
          assert.equal(response.status, 200);
          assert.equal(response.body.data.note.content, "Updated clinical note.");
          assert.equal(response.body.data.note.status, "final");
        }
      );

      await withStubs(
        {
          notes: [
            makeNote({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
          consultations: [makeConsultation()],
        },
        async () => {
          assert.equal((await updateNote(noteId, { content: "Changed" })).status, 404);
        }
      );
    });

    it("rejects invalid note content and mass-assignment fields", async () => {
      await withStubs({}, async ({ notes }) => {
        assert.equal((await createNote({ content: "" })).status, 400);
        assert.equal((await createNote({ content: "x".repeat(5001) })).status, 400);
        assert.equal(
          (await createNote({ content: "Valid", patientId })).status,
          400
        );
        assert.equal((await updateNote(noteId, {})).status, 400);
        assert.equal(notes.length, 0);
      });
    });

    it("keeps doctor notes private from the patient portal until released", async () => {
      await withStubs({ notes: [], role: USER_ROLES.PATIENT }, async () => {
        const response = await request(app)
          .get("/api/v1/patients/me/clinical-notes")
          .set("Cookie", patientCookie);
        assert.equal(response.status, 200);
        assert.deepEqual(response.body.data.notes, []);
      });
    });
  });

  describe("diagnosis", () => {
    it("saves a doctor-authored diagnosis with timestamps and draft state", async () => {
      await withStubs({}, async ({ consultations }) => {
        const response = await saveDiagnosis({
          primaryDiagnosis: "Migraine",
          secondaryDiagnosis: "Tension headache",
          description: "Recurring episodes.",
          status: "draft",
        });
        assert.equal(response.status, 200);
        const diagnosis = response.body.data.consultation.diagnosis;
        assert.equal(diagnosis.primaryDiagnosis, "Migraine");
        assert.equal(diagnosis.secondaryDiagnosis, "Tension headache");
        assert.equal(diagnosis.status, "draft");
        assert.equal(diagnosis.recordedBy, doctorId);
        assert.ok(diagnosis.recordedAt);
        assert.equal(consultations.length, 1);
      });
    });

    it("requires a primary diagnosis for finalization and validates lengths", async () => {
      await withStubs({}, async () => {
        assert.equal(
          (await saveDiagnosis({ primaryDiagnosis: "", status: "final" })).status,
          400
        );
        assert.equal(
          (await saveDiagnosis({ primaryDiagnosis: "x".repeat(301) })).status,
          400
        );
        assert.equal(
          (await saveDiagnosis({ primaryDiagnosis: "Migraine", doctorId })).status,
          400
        );
      });
    });

    it("prevents clearing a finalized diagnosis without a draft downgrade", async () => {
      const finalized = makeConsultation({
        diagnosis: makeSection({
          primaryDiagnosis: "Migraine",
          secondaryDiagnosis: "",
          description: "",
          status: "final",
        }),
      });
      await withStubs({ consultations: [finalized] }, async () => {
        assert.equal(
          (await saveDiagnosis({ primaryDiagnosis: "" })).status,
          400
        );
        assert.equal(finalized.diagnosis.primaryDiagnosis, "Migraine");
      });
    });

    it("preserves diagnoses belonging to earlier consultations", async () => {
      const firstAppointment = makeAppointment();
      const secondAppointment = makeAppointment({
        _id: new mongoose.Types.ObjectId(secondAppointmentId),
      });
      const firstConsultation = makeConsultation();
      const secondConsultation = makeConsultation({
        _id: new mongoose.Types.ObjectId(secondConsultationId),
        appointmentId: new mongoose.Types.ObjectId(secondAppointmentId),
        diagnosis: makeSection({
          primaryDiagnosis: "Historical diagnosis",
          secondaryDiagnosis: "",
          description: "",
        }),
      });

      await withStubs(
        {
          appointments: [firstAppointment, secondAppointment],
          consultations: [firstConsultation, secondConsultation],
        },
        async () => {
          const response = await saveDiagnosis({
            primaryDiagnosis: "New diagnosis",
            status: "final",
          });
          assert.equal(response.status, 200);
          assert.equal(secondConsultation.diagnosis.primaryDiagnosis, "Historical diagnosis");
        }
      );
    });

    it("rejects another doctor's diagnosis write", async () => {
      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
        },
        async () => {
          assert.equal(
            (await saveDiagnosis({ primaryDiagnosis: "Migraine" })).status,
            404
          );
        }
      );
    });
  });

  describe("treatment plan", () => {
    it("saves doctor-authored treatment instructions", async () => {
      await withStubs({}, async ({ consultations }) => {
        const response = await saveTreatment({
          instructions: "Rest, hydration, and review in one week.",
          notes: "No prescriptions generated.",
          status: "draft",
        });
        assert.equal(response.status, 200);
        const plan = response.body.data.consultation.treatmentPlan;
        assert.equal(plan.instructions, "Rest, hydration, and review in one week.");
        assert.equal(plan.notes, "No prescriptions generated.");
        assert.equal(plan.status, "draft");
        assert.equal(plan.recordedBy, doctorId);
        assert.ok(plan.recordedAt);
        assert.equal(consultations.length, 1);
      });
    });

    it("requires instructions for finalization and validates input", async () => {
      await withStubs({}, async () => {
        assert.equal(
          (await saveTreatment({ instructions: "", status: "final" })).status,
          400
        );
        assert.equal(
          (await saveTreatment({ instructions: "x".repeat(5001) })).status,
          400
        );
        assert.equal(
          (await saveTreatment({ instructions: "Rest", patientId })).status,
          400
        );
      });
    });

    it("prevents clearing a finalized treatment plan without a draft downgrade", async () => {
      const finalized = makeConsultation({
        treatmentPlan: makeSection({
          instructions: "Rest and review.",
          notes: "",
          status: "final",
        }),
      });
      await withStubs({ consultations: [finalized] }, async () => {
        assert.equal((await saveTreatment({ instructions: "" })).status, 400);
        assert.equal(finalized.treatmentPlan.instructions, "Rest and review.");
      });
    });

    it("preserves an earlier consultation's treatment plan", async () => {
      const secondAppointment = makeAppointment({
        _id: new mongoose.Types.ObjectId(secondAppointmentId),
      });
      const secondConsultation = makeConsultation({
        _id: new mongoose.Types.ObjectId(secondConsultationId),
        appointmentId: new mongoose.Types.ObjectId(secondAppointmentId),
        treatmentPlan: makeSection({
          instructions: "Historical treatment",
          notes: "",
        }),
      });

      await withStubs(
        {
          appointments: [makeAppointment(), secondAppointment],
          consultations: [makeConsultation(), secondConsultation],
        },
        async () => {
          const response = await saveTreatment({
            instructions: "New treatment",
          });
          assert.equal(response.status, 200);
          assert.equal(secondConsultation.treatmentPlan.instructions, "Historical treatment");
        }
      );
    });

    it("rejects another doctor's treatment write", async () => {
      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
        },
        async () => {
          assert.equal(
            (await saveTreatment({ instructions: "Rest" })).status,
            404
          );
        }
      );
    });
  });

  describe("follow-up date", () => {
    it("records a timezone-aware recommendation without booking an appointment", async () => {
      const appointment = makeAppointment();
      await withStubs({ appointments: [appointment] }, async ({ getAppointmentWrites }) => {
        const response = await saveFollowUp({
          followUpDate: "2099-06-15",
          note: "Review symptoms and test results.",
        });
        assert.equal(response.status, 200);
        const followUp = response.body.data.consultation.followUp;
        assert.equal(followUp.date, "2099-06-15");
        assert.equal(followUp.note, "Review symptoms and test results.");
        assert.equal(followUp.timezone, "Asia/Kolkata");
        assert.equal(followUp.recordedBy, doctorId);
        assert.ok(followUp.recordedAt);
        assert.equal(getAppointmentWrites(), 0);
        assert.equal(appointment.reason, "Persistent headaches");
      });
    });

    it("validates format, real calendar dates, and past dates in the doctor timezone", async () => {
      await withStubs({}, async () => {
        assert.equal((await saveFollowUp({ followUpDate: "06/15/2099" })).status, 400);
        assert.equal((await saveFollowUp({ followUpDate: "2099-02-30" })).status, 400);
        assert.equal((await saveFollowUp({ followUpDate: "2000-01-01" })).status, 400);
        assert.equal((await saveFollowUp({})).status, 400);
        assert.equal(
          (await saveFollowUp({ followUpDate: "2099-06-15", doctorId })).status,
          400
        );
      });
    });

    it("uses the doctor's configured timezone and allows clearing the date", async () => {
      await withStubs({ timezone: "America/New_York" }, async () => {
        const saved = await saveFollowUp({
          followUpDate: "2099-06-15",
          note: "Review.",
        });
        assert.equal(saved.status, 200);
        assert.equal(saved.body.data.consultation.followUp.timezone, "America/New_York");

        const cleared = await saveFollowUp({ followUpDate: null });
        assert.equal(cleared.status, 200);
        assert.equal(cleared.body.data.consultation.followUp.date, null);
      });
    });

    it("rejects another doctor's follow-up write and ineligible appointments", async () => {
      await withStubs(
        {
          appointments: [
            makeAppointment({
              doctorId: new mongoose.Types.ObjectId(otherDoctorId),
            }),
          ],
        },
        async () => {
          assert.equal(
            (await saveFollowUp({ followUpDate: "2099-06-15" })).status,
            404
          );
        }
      );

      await withStubs(
        { appointments: [makeAppointment({ status: "cancelled" })] },
        async () => {
          assert.equal(
            (await saveFollowUp({ followUpDate: "2099-06-15" })).status,
            409
          );
        }
      );
    });
  });

  describe("documentation lifecycle", () => {
    it("allows documentation for a started completed appointment", async () => {
      await withStubs(
        {
          appointments: [
            makeAppointment({
              status: "completed",
              scheduledAt: startedDate,
              completedAt: new Date(),
            }),
          ],
        },
        async () => {
          assert.equal(
            (await saveSymptoms({ chiefComplaint: "Follow-up review" })).status,
            200
          );
        }
      );
    });

    it("does not change appointment status when clinical data is saved", async () => {
      const appointment = makeAppointment({ status: "confirmed" });
      await withStubs({ appointments: [appointment] }, async ({ getAppointmentWrites }) => {
        assert.equal((await saveSymptoms({ chiefComplaint: "Headache" })).status, 200);
        assert.equal((await saveDiagnosis({ primaryDiagnosis: "Migraine" })).status, 200);
        assert.equal(
          (await saveTreatment({ instructions: "Rest" })).status,
          200
        );
        assert.equal(
          (await saveFollowUp({ followUpDate: "2099-06-15" })).status,
          200
        );
        assert.equal(appointment.status, "confirmed");
        assert.equal(getAppointmentWrites(), 0);
      });
    });
  });

  describe("consultation release", () => {
    const releaseConsultationEndpoint = () =>
      request(app)
        .post(`/api/v1/doctor/appointments/${appointmentId}/consultation/release`)
        .set("Cookie", doctorCookie);

    const releaseNoteEndpoint = (id = noteId) =>
      request(app)
        .post(`/api/v1/doctor/appointments/${appointmentId}/consultation/notes/${id}/release`)
        .set("Cookie", doctorCookie);

    it("refuses to release a consultation that has no finalized content", async () => {
      await withStubs({ consultations: [makeConsultation()] }, async () => {
        const response = await releaseConsultationEndpoint();
        assert.equal(response.status, 400);
        assert.match(response.body.message, /finalize at least one/i);
      });
    });

    it("releases a finalized consultation to the patient portal", async () => {
      const finalized = makeConsultation({
        symptoms: makeSection({ chiefComplaint: "Headache", status: "final" }),
      });
      await withStubs({ consultations: [finalized] }, async () => {
        const response = await releaseConsultationEndpoint();
        assert.equal(response.status, 200);
        assert.equal(response.body.data.consultation.isReleased, true);
        assert.ok(response.body.data.consultation.releasedAt);
        assert.equal(finalized.releasedAt instanceof Date, true);
        assert.equal(String(finalized.releasedBy), doctorId);
      });
    });

    it("rejects a second release of the same consultation", async () => {
      await withStubs(
        {
          consultations: [
            makeConsultation({
              symptoms: makeSection({ chiefComplaint: "Headache", status: "final" }),
              releasedAt: new Date("2026-03-02T09:00:00.000Z"),
            }),
          ],
        },
        async () => {
          const response = await releaseConsultationEndpoint();
          assert.equal(response.status, 409);
          assert.match(response.body.message, /already been released/i);
        }
      );
    });

    it("releases an explicitly finalized clinical note to the patient portal", async () => {
      const finalizedNote = makeNote({
        status: "final",
        content: "Patient responded well to treatment.",
      });
      await withStubs({ consultations: [makeConsultation()], notes: [finalizedNote] }, async () => {
        const response = await releaseNoteEndpoint();
        assert.equal(response.status, 200, JSON.stringify(response.body));
        assert.equal(response.body.data.note.status, "final");
        assert.equal(response.body.data.note.isReleased, true);
        assert.ok(finalizedNote.releasedAt);
      });
    });

    it("refuses to release a draft clinical note", async () => {
      await withStubs({ consultations: [makeConsultation()], notes: [makeNote({ status: "draft" })] }, async () => {
        const response = await releaseNoteEndpoint();
        assert.equal(response.status, 400, JSON.stringify(response.body));
        assert.match(response.body.message, /finalize the clinical note/i);
      });
    });

    it("rejects releasing an already released clinical note", async () => {
      await withStubs(
        {
          consultations: [makeConsultation()],
          notes: [
            makeNote({
              status: "final",
              releasedAt: new Date("2026-03-02T09:00:00.000Z"),
            }),
          ],
        },
        async () => {
          const response = await releaseNoteEndpoint();
          assert.equal(response.status, 409, JSON.stringify(response.body));
          assert.match(response.body.message, /already been released/i);
        }
      );
    });
  });

  describe("model and utility validation", () => {
    it("requires valid vitals and enforces measurement ranges", async () => {
      const base = {
        consultationId: new mongoose.Types.ObjectId(),
        appointmentId: new mongoose.Types.ObjectId(),
        patientId: new mongoose.Types.ObjectId(),
        doctorId: new mongoose.Types.ObjectId(),
      };

      const valid = new Vitals({ ...base, heartRate: 72, systolicPressure: 120, diastolicPressure: 80 });
      await valid.validate();

      const noMeasurement = new Vitals(base);
      await assert.rejects(noMeasurement.validate(), mongoose.Error.ValidationError);

      const outOfRange = new Vitals({ ...base, heartRate: 500 });
      await assert.rejects(outOfRange.validate(), mongoose.Error.ValidationError);

      const inverted = new Vitals({
        ...base,
        systolicPressure: 80,
        diastolicPressure: 90,
      });
      await assert.rejects(inverted.validate(), mongoose.Error.ValidationError);
    });

    it("validates consultation and note model constraints", async () => {
      const consultation = new Consultation({
        appointmentId: new mongoose.Types.ObjectId(),
        patientId: new mongoose.Types.ObjectId(),
        doctorId: new mongoose.Types.ObjectId(),
      });
      await consultation.validate();

      const invalidNote = new ClinicalNote({
        consultationId: new mongoose.Types.ObjectId(),
        appointmentId: new mongoose.Types.ObjectId(),
        patientId: new mongoose.Types.ObjectId(),
        doctorId: new mongoose.Types.ObjectId(),
        content: "",
      });
      await assert.rejects(invalidNote.validate(), mongoose.Error.ValidationError);
    });

    it("derives BMI only from positive height and weight", () => {
      assert.equal(consultationInternal.deriveBmi(170, 70), 24.2);
      assert.equal(consultationInternal.deriveBmi(170, null), null);
      assert.equal(consultationInternal.deriveBmi(null, 70), null);
      assert.equal(consultationInternal.deriveBmi(0, 70), null);
    });

    it("derives local calendar dates for timezone-aware follow-up rules", () => {
      const instant = new Date("2026-12-04T02:00:00.000Z");
      assert.equal(consultationInternal.getLocalDate(instant, "Asia/Kolkata"), "2026-12-04");
      assert.equal(
        consultationInternal.getLocalDate(instant, "America/Los_Angeles"),
        "2026-12-03"
      );
    });
  });
});
