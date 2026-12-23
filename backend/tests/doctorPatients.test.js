import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Allergy from "../src/models/Allergy.js";
import Appointment from "../src/models/Appointment.js";
import Consultation from "../src/models/Consultation.js";
import MedicalCondition from "../src/models/MedicalCondition.js";
import MedicalHistory from "../src/models/MedicalHistory.js";
import Prescription from "../src/models/Prescription.js";
import Session from "../src/models/Session.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import {
  getDoctorPatientDetails,
  getDoctorPatients,
} from "../src/services/doctorPatient.service.js";
import {
  doctorPatientParamsSchema,
  doctorPatientsQuerySchema,
} from "../src/validators/doctorPatient.validators.js";

const doctorId = new mongoose.Types.ObjectId().toString();
const otherDoctorId = new mongoose.Types.ObjectId().toString();
const patientOneId = new mongoose.Types.ObjectId().toString();
const patientTwoId = new mongoose.Types.ObjectId().toString();
const unlinkedPatientId = new mongoose.Types.ObjectId().toString();
const missingPatientId = new mongoose.Types.ObjectId().toString();
const foreignPatientId = new mongoose.Types.ObjectId().toString();

const pastAppointmentId = new mongoose.Types.ObjectId().toString();
const upcomingAppointmentId = new mongoose.Types.ObjectId().toString();
const cancelledAppointmentId = new mongoose.Types.ObjectId().toString();
const pendingAppointmentId = new mongoose.Types.ObjectId().toString();
const foreignAppointmentId = new mongoose.Types.ObjectId().toString();
const missingAppointmentId = new mongoose.Types.ObjectId().toString();

const ownConsultationId = new mongoose.Types.ObjectId().toString();
const foreignConsultationId = new mongoose.Types.ObjectId().toString();
const ownPrescriptionId = new mongoose.Types.ObjectId().toString();
const foreignPrescriptionId = new mongoose.Types.ObjectId().toString();
const otherPatientPrescriptionId = new mongoose.Types.ObjectId().toString();

const doctorCookie = `${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`;
const patientCookie = `${AUTH_CONFIG.cookie.name}=${"a".repeat(64)}`;

const fixedNow = new Date("2026-06-01T12:00:00.000Z");
const futureOne = new Date("2026-06-25T09:00:00.000Z");
const futureTwo = new Date("2026-06-20T09:00:00.000Z");
const pastVisit = new Date("2026-05-10T09:00:00.000Z");

const idOf = (value) => {
  if (value === null || value === undefined) return null;
  return String(value._id || value);
};

const makeSessionStub = (userId, role) => () => ({
  populate: async () => ({
    _id: "session-id",
    expiresAt: new Date(Date.now() + 60_000),
    userId: {
      _id: new mongoose.Types.ObjectId(userId),
      fullName: role === USER_ROLES.DOCTOR ? "Dr. Example" : "Patient Example",
      email: "account@example.test",
      role,
      status: "active",
      isEmailVerified: true,
    },
  }),
});

const makePatient = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(patientOneId),
  fullName: "Aisha Khan",
  email: "aisha.khan@example.test",
  dateOfBirth: new Date("1988-04-12T00:00:00.000Z"),
  bloodGroup: "B+",
  status: "active",
  emergencyContact: {
    name: "Imran Khan",
    relationship: "Spouse",
    phone: "+91 90000 00001",
  },
  createdAt: new Date("2025-11-01T00:00:00.000Z"),
  role: USER_ROLES.PATIENT,
  ...overrides,
});

const makeAppointment = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(pastAppointmentId),
  patientId: new mongoose.Types.ObjectId(patientOneId),
  doctorId: new mongoose.Types.ObjectId(doctorId),
  scheduledAt: pastVisit,
  durationMinutes: 30,
  type: "in_person",
  status: "completed",
  reason: "Follow-up consultation",
  createdAt: new Date("2026-05-01T00:00:00.000Z"),
  confirmedAt: new Date("2026-05-02T00:00:00.000Z"),
  completedAt: new Date("2026-05-10T09:30:00.000Z"),
  cancelledAt: null,
  noShowAt: null,
  ...overrides,
});

const buildData = () => ({
  patients: [
    makePatient(),
    makePatient({
      _id: new mongoose.Types.ObjectId(patientTwoId),
      fullName: "Ben Ortiz",
      email: "ben.ortiz@example.test",
      dateOfBirth: new Date("1979-09-30T00:00:00.000Z"),
      bloodGroup: "A-",
    }),
    makePatient({
      _id: new mongoose.Types.ObjectId(unlinkedPatientId),
      fullName: "Unlinked Person",
      email: "unlinked@example.test",
    }),
  ],
  appointments: [
    makeAppointment(),
    makeAppointment({
      _id: new mongoose.Types.ObjectId(upcomingAppointmentId),
      status: "confirmed",
      scheduledAt: futureOne,
      completedAt: null,
      reason: "Medication review",
    }),
    makeAppointment({
      _id: new mongoose.Types.ObjectId(cancelledAppointmentId),
      patientId: new mongoose.Types.ObjectId(patientTwoId),
      status: "cancelled",
      scheduledAt: new Date("2026-05-15T09:00:00.000Z"),
      completedAt: null,
      cancelledAt: new Date("2026-05-14T09:00:00.000Z"),
      reason: "Cancelled visit",
    }),
    makeAppointment({
      _id: new mongoose.Types.ObjectId(pendingAppointmentId),
      patientId: new mongoose.Types.ObjectId(patientTwoId),
      status: "pending",
      scheduledAt: futureTwo,
      completedAt: null,
      reason: "New patient visit",
    }),
    makeAppointment({
      _id: new mongoose.Types.ObjectId(foreignAppointmentId),
      doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      reason: "Other doctor visit",
    }),
    makeAppointment({
      _id: new mongoose.Types.ObjectId(missingAppointmentId),
      patientId: new mongoose.Types.ObjectId(missingPatientId),
      status: "confirmed",
      scheduledAt: futureTwo,
      completedAt: null,
    }),
  ],
  consultations: [
    {
      _id: new mongoose.Types.ObjectId(ownConsultationId),
      appointmentId: new mongoose.Types.ObjectId(pastAppointmentId),
      doctorId: new mongoose.Types.ObjectId(doctorId),
      patientId: new mongoose.Types.ObjectId(patientOneId),
      symptoms: {
        chiefComplaint: "Persistent cough",
        description: "Dry cough for ten days",
        status: "finalized",
      },
      diagnosis: {
        primaryDiagnosis: "Upper respiratory tract infection",
        secondaryDiagnosis: "",
        status: "finalized",
      },
      treatmentPlan: {
        instructions: "Rest and hydration",
        status: "finalized",
      },
      followUp: { date: new Date("2026-06-10T00:00:00.000Z"), note: "If symptoms persist" },
      createdAt: new Date("2026-05-10T09:20:00.000Z"),
      updatedAt: new Date("2026-05-10T09:25:00.000Z"),
    },
    {
      _id: new mongoose.Types.ObjectId(foreignConsultationId),
      appointmentId: new mongoose.Types.ObjectId(foreignAppointmentId),
      doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      patientId: new mongoose.Types.ObjectId(patientOneId),
      symptoms: { chiefComplaint: "Other doctor private complaint" },
      diagnosis: { primaryDiagnosis: "Other doctor private diagnosis" },
      treatmentPlan: { instructions: "Other doctor private plan" },
      createdAt: new Date("2026-05-01T00:00:00.000Z"),
    },
  ],
  prescriptions: [
    {
      _id: new mongoose.Types.ObjectId(ownPrescriptionId),
      prescriptionNumber: "RX-OWN-0001",
      patientId: new mongoose.Types.ObjectId(patientOneId),
      doctorId: new mongoose.Types.ObjectId(doctorId),
      appointmentId: new mongoose.Types.ObjectId(pastAppointmentId),
      issueDate: new Date("2026-05-10T09:30:00.000Z"),
      validUntil: new Date("2026-06-10T00:00:00.000Z"),
      status: "active",
      medications: [{ medicationName: "Amoxicillin", strength: "500 mg" }],
      instructions: "Complete the course",
      notes: "",
      document: {},
      documentStatus: "none",
      finalizedAt: new Date("2026-05-10T09:31:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
      amendedAt: null,
      amendedBy: null,
      amendsPrescriptionId: null,
      amendmentNumber: 0,
      amendmentReason: "",
      supersededBy: null,
      supersededAt: null,
      releasedAt: null,
      createdAt: new Date("2026-05-10T09:30:00.000Z"),
      updatedAt: new Date("2026-05-10T09:30:00.000Z"),
    },
    {
      _id: new mongoose.Types.ObjectId(foreignPrescriptionId),
      prescriptionNumber: "RX-FOREIGN-0001",
      patientId: new mongoose.Types.ObjectId(patientOneId),
      doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      appointmentId: new mongoose.Types.ObjectId(foreignAppointmentId),
      issueDate: new Date("2026-05-01T00:00:00.000Z"),
      status: "active",
      medications: [{ medicationName: "Foreign-only medication" }],
      document: {},
      documentStatus: "none",
      finalizedAt: new Date("2026-05-01T00:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(otherDoctorId),
      amendsPrescriptionId: null,
      amendmentNumber: 0,
      releasedAt: null,
      createdAt: new Date("2026-05-01T00:00:00.000Z"),
      updatedAt: new Date("2026-05-01T00:00:00.000Z"),
    },
    {
      _id: new mongoose.Types.ObjectId(otherPatientPrescriptionId),
      prescriptionNumber: "RX-OTHER-PATIENT-0001",
      patientId: new mongoose.Types.ObjectId(patientTwoId),
      doctorId: new mongoose.Types.ObjectId(doctorId),
      appointmentId: new mongoose.Types.ObjectId(cancelledAppointmentId),
      issueDate: new Date("2026-05-15T00:00:00.000Z"),
      status: "draft",
      medications: [{ medicationName: "Other patient medication" }],
      document: {},
      documentStatus: "none",
      finalizedAt: null,
      finalizedBy: null,
      amendsPrescriptionId: null,
      amendmentNumber: 0,
      releasedAt: null,
      createdAt: new Date("2026-05-15T00:00:00.000Z"),
      updatedAt: new Date("2026-05-15T00:00:00.000Z"),
    },
  ],
  medicalHistory: [
    {
      _id: new mongoose.Types.ObjectId(),
      patientId: new mongoose.Types.ObjectId(patientOneId),
      category: "surgery",
      title: "Appendectomy",
      description: "Uncomplicated laparoscopic appendectomy",
      occurredAt: new Date("2015-08-01T00:00:00.000Z"),
      createdAt: new Date("2025-11-02T00:00:00.000Z"),
    },
  ],
  conditions: [
    {
      _id: new mongoose.Types.ObjectId(),
      patientId: new mongoose.Types.ObjectId(patientOneId),
      name: "Hypertension",
      category: "chronic",
      description: "Controlled with medication",
      diagnosedAt: new Date("2020-01-15T00:00:00.000Z"),
      status: "active",
      severity: "moderate",
      notes: "",
      createdAt: new Date("2025-11-02T00:00:00.000Z"),
    },
  ],
  allergies: [
    {
      _id: new mongoose.Types.ObjectId(),
      patientId: new mongoose.Types.ObjectId(patientOneId),
      name: "Penicillin",
      category: "medication",
      reaction: "Rash",
      severity: "moderate",
      identifiedAt: new Date("2018-03-01T00:00:00.000Z"),
      notes: "",
      status: "active",
      createdAt: new Date("2025-11-02T00:00:00.000Z"),
    },
  ],
});

const matchesValue = (actual, expected) => {
  if (expected === null) return actual === null || actual === undefined;
  if (expected instanceof RegExp) return expected.test(String(actual ?? ""));
  if (expected instanceof Date) {
    return new Date(actual).getTime() === expected.getTime();
  }
  if (expected && typeof expected === "object" && !(expected instanceof mongoose.Types.ObjectId)) {
    if ("$in" in expected) return expected.$in.map(String).includes(String(actual));
    if ("$ne" in expected) return idOf(actual) !== idOf(expected.$ne);
  }
  if (actual instanceof Date || expected instanceof Date) {
    return new Date(actual).getTime() === new Date(expected).getTime();
  }
  return String(actual ?? "") === String(expected ?? "");
};

const matchesFilter = (document, filter = {}) =>
  Object.entries(filter).every(([key, expected]) => {
    if (key === "$or") {
      return (
        Array.isArray(expected) &&
        expected.some((clause) => matchesFilter(document, clause))
      );
    }
    return matchesValue(document[key], expected);
  });

const compareValues = (left, right) => {
  const leftValue = left instanceof Date ? left.getTime() : String(left ?? "");
  const rightValue = right instanceof Date ? right.getTime() : String(right ?? "");
  if (leftValue < rightValue) return -1;
  if (leftValue > rightValue) return 1;
  return 0;
};

const makeQuery = (value, { resolvePopulate } = {}) => {
  let current = value;
  const query = {
    select() {
      return query;
    },
    populate(options) {
      if (resolvePopulate && current) {
        const apply = (document) => resolvePopulate(document, options?.path);
        current = Array.isArray(current) ? current.map(apply) : apply(current);
      }
      return query;
    },
    sort(spec) {
      if (Array.isArray(current)) {
        const entries = Object.entries(spec || {});
        current = [...current].sort((left, right) => {
          for (const [key, direction] of entries) {
            const comparison = compareValues(left[key], right[key]);
            if (comparison !== 0) return direction < 0 ? -comparison : comparison;
          }
          return 0;
        });
      }
      return query;
    },
    skip(count) {
      if (Array.isArray(current)) current = current.slice(Number(count) || 0);
      return query;
    },
    limit(count) {
      if (Array.isArray(current)) current = current.slice(0, Number(count) || 0);
      return query;
    },
    lean: async () => current,
    then(resolve, reject) {
      return Promise.resolve(current).then(resolve, reject);
    },
    catch(reject) {
      return Promise.resolve(current).catch(reject);
    },
  };
  return query;
};

const withStubs = async (data, callback) => {
  const originals = {
    sessionFindOne: Session.findOne,
    appointmentFind: Appointment.find,
    appointmentFindOne: Appointment.findOne,
    userFind: User.find,
    userFindOne: User.findOne,
    consultationFind: Consultation.find,
    prescriptionFind: Prescription.find,
    medicalHistoryFind: MedicalHistory.find,
    medicalConditionFind: MedicalCondition.find,
    allergyFind: Allergy.find,
  };

  Session.findOne = makeSessionStub(doctorId, USER_ROLES.DOCTOR);

  Appointment.find = (filter) =>
    makeQuery(data.appointments.filter((item) => matchesFilter(item, filter)));
  Appointment.findOne = (filter) =>
    makeQuery(data.appointments.find((item) => matchesFilter(item, filter)) || null);

  User.find = (filter) =>
    makeQuery(data.patients.filter((item) => matchesFilter(item, filter)));
  User.findOne = (filter) =>
    makeQuery(data.patients.find((item) => matchesFilter(item, filter)) || null);

  Consultation.find = (filter) =>
    makeQuery(data.consultations.filter((item) => matchesFilter(item, filter)));

  const resolvePrescriptionPopulate = (document, path) => {
    if (!document) return document;
    if (path === "appointmentId") {
      const appointment = data.appointments.find(
        (item) => idOf(item._id) === idOf(document.appointmentId)
      );
      return appointment ? { ...document, appointmentId: appointment } : document;
    }
    if (path === "amendsPrescriptionId") {
      const source = data.prescriptions.find(
        (item) => idOf(item._id) === idOf(document.amendsPrescriptionId)
      );
      return source ? { ...document, amendsPrescriptionId: source } : document;
    }
    return document;
  };

  Prescription.find = (filter) =>
    makeQuery(
      data.prescriptions.filter((item) => matchesFilter(item, filter)),
      { resolvePopulate: resolvePrescriptionPopulate }
    );

  MedicalHistory.find = (filter) =>
    makeQuery(data.medicalHistory.filter((item) => matchesFilter(item, filter)));
  MedicalCondition.find = (filter) =>
    makeQuery(data.conditions.filter((item) => matchesFilter(item, filter)));
  Allergy.find = (filter) =>
    makeQuery(data.allergies.filter((item) => matchesFilter(item, filter)));

  try {
    return await callback(data);
  } finally {
    Session.findOne = originals.sessionFindOne;
    Appointment.find = originals.appointmentFind;
    Appointment.findOne = originals.appointmentFindOne;
    User.find = originals.userFind;
    User.findOne = originals.userFindOne;
    Consultation.find = originals.consultationFind;
    Prescription.find = originals.prescriptionFind;
    MedicalHistory.find = originals.medicalHistoryFind;
    MedicalCondition.find = originals.medicalConditionFind;
    Allergy.find = originals.allergyFind;
  }
};

describe("Doctor patient directory", () => {
  it("derives patients only from the authenticated doctor's appointments", async () => {
    await withStubs(buildData(), async () => {
      const result = await getDoctorPatients({ doctorId, now: fixedNow });

      assert.deepEqual(
        result.patients.map((patient) => patient.name),
        ["Aisha Khan", "Ben Ortiz"]
      );
      assert.equal(result.pagination.total, 2);
      assert.deepEqual(result.filters, { search: "", relationship: "all" });

      const aisha = result.patients.find((patient) => patient.id === patientOneId);
      assert.equal(aisha.identifier, patientOneId);
      assert.equal(aisha.age, 38);
      assert.equal(aisha.dateOfBirth, "1988-04-12");
      assert.equal(aisha.bloodGroup, "B+");
      assert.equal(aisha.email, "aisha.khan@example.test");
      assert.equal(aisha.emergencyContact.name, "Imran Khan");
      assert.equal(aisha.emergencyContact.relationship, "Spouse");
      assert.equal(aisha.emergencyContact.phone, "+91 90000 00001");
      assert.equal(aisha.accountStatus, "active");
      assert.equal(aisha.totalAppointments, 2);
      assert.equal(aisha.lastAppointmentAt, pastVisit.toISOString());
      assert.equal(aisha.nextAppointmentAt, futureOne.toISOString());
      assert.equal(aisha.relationship, "upcoming");

      const ben = result.patients.find((patient) => patient.id === patientTwoId);
      assert.equal(ben.totalAppointments, 2);
      assert.equal(ben.lastAppointmentAt, null);
      assert.equal(ben.nextAppointmentAt, futureTwo.toISOString());

      assert.equal(
        result.patients.some((patient) => patient.id === unlinkedPatientId),
        false
      );
      assert.equal(
        result.patients.some((patient) => patient.id === missingPatientId),
        false
      );
      assert.equal(
        result.patients.some((patient) => patient.id === foreignPatientId),
        false
      );
    });
  });

  it("filters by relationship and searches name, email, or patient reference", async () => {
    await withStubs(buildData(), async () => {
      const past = await getDoctorPatients({
        doctorId,
        relationship: "past",
        now: fixedNow,
      });
      assert.deepEqual(
        past.patients.map((patient) => patient.id),
        [patientOneId]
      );

      const upcoming = await getDoctorPatients({
        doctorId,
        relationship: "upcoming",
        now: fixedNow,
      });
      assert.deepEqual(
        upcoming.patients.map((patient) => patient.id),
        [patientOneId, patientTwoId]
      );

      const byName = await getDoctorPatients({
        doctorId,
        search: "ben",
        now: fixedNow,
      });
      assert.deepEqual(
        byName.patients.map((patient) => patient.id),
        [patientTwoId]
      );

      const byEmail = await getDoctorPatients({
        doctorId,
        search: "aisha.khan@example",
        now: fixedNow,
      });
      assert.deepEqual(
        byEmail.patients.map((patient) => patient.id),
        [patientOneId]
      );

      const byReference = await getDoctorPatients({
        doctorId,
        search: patientTwoId.slice(-8),
        now: fixedNow,
      });
      assert.deepEqual(
        byReference.patients.map((patient) => patient.id),
        [patientTwoId]
      );

      const noMatch = await getDoctorPatients({
        doctorId,
        search: "does-not-exist",
        now: fixedNow,
      });
      assert.deepEqual(noMatch.patients, []);
      assert.equal(noMatch.pagination.total, 0);
    });
  });

  it("paginates the sorted directory without leaking totals across pages", async () => {
    const data = buildData();
    data.patients.push(
      makePatient({
        _id: new mongoose.Types.ObjectId(foreignPatientId),
        fullName: "Cara Linked",
        email: "cara@example.test",
      })
    );
    data.appointments.push(
      makeAppointment({
        _id: new mongoose.Types.ObjectId(),
        patientId: new mongoose.Types.ObjectId(foreignPatientId),
        status: "completed",
        scheduledAt: new Date("2026-05-20T09:00:00.000Z"),
        completedAt: new Date("2026-05-20T09:30:00.000Z"),
      })
    );

    await withStubs(data, async () => {
      const first = await getDoctorPatients({
        doctorId,
        page: 1,
        limit: 2,
        now: fixedNow,
      });
      assert.equal(first.patients.length, 2);
      assert.deepEqual(first.pagination, { page: 1, limit: 2, total: 3, totalPages: 2 });
      assert.deepEqual(
        first.patients.map((patient) => patient.id),
        [patientOneId, patientTwoId]
      );

      const second = await getDoctorPatients({
        doctorId,
        page: 2,
        limit: 2,
        now: fixedNow,
      });
      assert.deepEqual(second.patients.map((patient) => patient.id), [foreignPatientId]);
      assert.deepEqual(second.pagination, { page: 2, limit: 2, total: 3, totalPages: 2 });

      const beyond = await getDoctorPatients({
        doctorId,
        page: 3,
        limit: 2,
        now: fixedNow,
      });
      assert.deepEqual(beyond.patients, []);
      assert.equal(beyond.pagination.total, 3);
    });
  });

  it("validates directory query and patient identifier shapes strictly", () => {
    assert.equal(doctorPatientsQuerySchema.safeParse({}).success, true);
    assert.equal(
      doctorPatientsQuerySchema.safeParse({ relationship: "unknown" }).success,
      false
    );
    assert.equal(doctorPatientsQuerySchema.safeParse({ limit: 51 }).success, false);
    assert.equal(doctorPatientsQuerySchema.safeParse({ page: 0 }).success, false);
    assert.equal(
      doctorPatientsQuerySchema.safeParse({ search: "a".repeat(121) }).success,
      false
    );
    assert.equal(
      doctorPatientsQuerySchema.safeParse({ doctorId }).success,
      false
    );
    assert.equal(doctorPatientParamsSchema.safeParse({ patientId: "bad" }).success, false);
    assert.equal(
      doctorPatientParamsSchema.safeParse({ patientId: patientOneId }).success,
      true
    );
  });
});

describe("Doctor patient details", () => {
  it("returns doctor-scoped appointment, consultation, and prescription history plus patient-wide medical context", async () => {
    await withStubs(buildData(), async () => {
      const result = await getDoctorPatientDetails({
        doctorId,
        patientId: patientOneId,
        now: fixedNow,
      });

      assert.equal(result.patient.id, patientOneId);
      assert.equal(result.patient.name, "Aisha Khan");
      assert.equal(result.patient.age, 38);
      assert.equal(result.patient.emergencyContact.name, "Imran Khan");
      assert.equal(result.patient.emergencyContact.relationship, "Spouse");

      assert.deepEqual(result.summary, {
        totalAppointments: 2,
        completedAppointments: 1,
        upcomingAppointments: 1,
        totalConsultations: 1,
        totalPrescriptions: 1,
        lastAppointmentAt: pastVisit.toISOString(),
        nextAppointmentAt: futureOne.toISOString(),
      });

      assert.deepEqual(
        result.upcomingAppointments.map((appointment) => appointment.id),
        [upcomingAppointmentId]
      );
      assert.deepEqual(
        result.appointmentHistory.map((appointment) => appointment.id),
        [upcomingAppointmentId, pastAppointmentId]
      );
      assert.deepEqual(
        result.visitHistory.map((appointment) => appointment.id),
        [pastAppointmentId]
      );
      assert.equal(result.appointmentHistory[1].hasConsultation, true);
      assert.equal(result.appointmentHistory[0].hasConsultation, false);

      assert.deepEqual(
        result.consultations.map((consultation) => consultation.id),
        [ownConsultationId]
      );
      assert.equal(
        result.consultations[0].primaryDiagnosis,
        "Upper respiratory tract infection"
      );

      assert.deepEqual(
        result.prescriptions.map((prescription) => prescription.id),
        [ownPrescriptionId]
      );
      assert.equal(result.prescriptions[0].prescriptionNumber, "RX-OWN-0001");
      assert.equal(result.prescriptions[0].appointment.id, pastAppointmentId);

      assert.deepEqual(
        result.medicalHistory.map((record) => record.title),
        ["Appendectomy"]
      );
      assert.deepEqual(
        result.conditions.map((condition) => condition.name),
        ["Hypertension"]
      );
      assert.deepEqual(
        result.allergies.map((allergy) => allergy.name),
        ["Penicillin"]
      );

      const body = JSON.stringify(result);
      assert.equal(body.includes(String(foreignAppointmentId)), false);
      assert.equal(body.includes(String(foreignConsultationId)), false);
      assert.equal(body.includes(String(foreignPrescriptionId)), false);
      assert.equal(body.includes("Foreign-only medication"), false);
      assert.equal(body.includes("Other doctor private"), false);
      assert.equal(body.includes(String(otherPatientPrescriptionId)), false);
      assert.equal(body.includes("Other patient medication"), false);
    });
  });

  it("returns empty doctor-scoped collections for a connected patient without clinical records", async () => {
    await withStubs(buildData(), async () => {
      const result = await getDoctorPatientDetails({
        doctorId,
        patientId: patientTwoId,
        now: fixedNow,
      });

      assert.equal(result.patient.name, "Ben Ortiz");
      assert.equal(result.summary.totalAppointments, 2);
      assert.equal(result.summary.completedAppointments, 0);
      assert.equal(result.summary.upcomingAppointments, 1);
      assert.equal(result.summary.totalConsultations, 0);
      assert.equal(
        result.summary.totalPrescriptions,
        1,
        "a doctor-owned prescription on the cancelled visit still belongs to this doctor"
      );
      assert.deepEqual(result.appointmentHistory.length, 2);
      assert.deepEqual(result.upcomingAppointments.length, 1);
      assert.deepEqual(result.consultations, []);
      assert.deepEqual(result.medicalHistory, []);
      assert.deepEqual(result.conditions, []);
      assert.deepEqual(result.allergies, []);
    });
  });

  it("denies unlinked patients, missing patient accounts, other doctors' patients, and invalid identifiers", async () => {
    await withStubs(buildData(), async () => {
      await assert.rejects(
        () => getDoctorPatientDetails({ doctorId, patientId: unlinkedPatientId, now: fixedNow }),
        (error) => error.statusCode === 404
      );

      await assert.rejects(
        () => getDoctorPatientDetails({ doctorId, patientId: missingPatientId, now: fixedNow }),
        (error) => error.statusCode === 404
      );

      await assert.rejects(
        () => getDoctorPatientDetails({ doctorId, patientId: foreignPatientId, now: fixedNow }),
        (error) => error.statusCode === 404
      );

      await assert.rejects(
        () => getDoctorPatientDetails({ doctorId, patientId: "not-an-id", now: fixedNow }),
        (error) => error.statusCode === 400
      );
    });
  });

  it("rejects an invalid doctor identity and hides another doctor's patient relationship", async () => {
    await withStubs(buildData(), async () => {
      await assert.rejects(
        () =>
          getDoctorPatientDetails({
            doctorId: "not-an-id",
            patientId: patientOneId,
            now: fixedNow,
          }),
        (error) => error.statusCode === 401
      );

      await assert.rejects(
        () =>
          getDoctorPatientDetails({
            doctorId: otherDoctorId,
            patientId: patientTwoId,
            now: fixedNow,
          }),
        (error) => error.statusCode === 404
      );
    });
  });
});

describe("Doctor patient routes", () => {
  it("requires an authenticated doctor", async () => {
    assert.equal((await request(app).get("/api/v1/doctor/patients")).status, 401);

    const patientSession = makeSessionStub(patientOneId, USER_ROLES.PATIENT);
    const original = Session.findOne;
    Session.findOne = patientSession;
    try {
      assert.equal(
        (await request(app)
          .get("/api/v1/doctor/patients")
          .set("Cookie", patientCookie)).status,
        403
      );
    } finally {
      Session.findOne = original;
    }
  });

  it("serves the directory and details with server-side validation", async () => {
    await withStubs(buildData(), async () => {
      const directory = await request(app)
        .get("/api/v1/doctor/patients?page=1&limit=10")
        .set("Cookie", doctorCookie);
      assert.equal(directory.status, 200);
      assert.equal(directory.body.data.pagination.total, 2);

      const invalidFilter = await request(app)
        .get("/api/v1/doctor/patients?relationship=unknown")
        .set("Cookie", doctorCookie);
      assert.equal(invalidFilter.status, 400);

      const invalidLimit = await request(app)
        .get("/api/v1/doctor/patients?limit=51")
        .set("Cookie", doctorCookie);
      assert.equal(invalidLimit.status, 400);

      const injectedScope = await request(app)
        .get(`/api/v1/doctor/patients?doctorId=${otherDoctorId}`)
        .set("Cookie", doctorCookie);
      assert.equal(injectedScope.status, 400);

      const details = await request(app)
        .get(`/api/v1/doctor/patients/${patientOneId}`)
        .set("Cookie", doctorCookie);
      assert.equal(details.status, 200);
      assert.equal(details.body.data.patient.id, patientOneId);

      const invalidId = await request(app)
        .get("/api/v1/doctor/patients/not-an-id")
        .set("Cookie", doctorCookie);
      assert.equal(invalidId.status, 400);

      const unlinked = await request(app)
        .get(`/api/v1/doctor/patients/${unlinkedPatientId}`)
        .set("Cookie", doctorCookie);
      assert.equal(unlinked.status, 404);
    });
  });
});
