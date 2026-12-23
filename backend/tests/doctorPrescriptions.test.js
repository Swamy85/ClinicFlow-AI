import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import Prescription from "../src/models/Prescription.js";
import Session from "../src/models/Session.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import { USER_ROLES } from "../src/constants/roles.js";
import {
  amendPrescriptionSchema,
  createPrescriptionSchema,
  doctorPrescriptionsQuerySchema,
  finalizePrescriptionSchema,
  updatePrescriptionSchema,
} from "../src/validators/prescription.validators.js";
import {
  buildPrescriptionPdf,
  prescriptionDocumentInternal,
} from "../src/services/prescriptionDocument.service.js";
import {
  amendPrescription,
  createPrescriptionDraft,
  finalizePrescription,
  getDoctorPrescriptionDocument,
  regeneratePrescriptionDocument,
  releasePrescription,
  releasePrescriptionById,
} from "../src/services/doctorPrescription.service.js";

const doctorId = new mongoose.Types.ObjectId().toString();
const otherDoctorId = new mongoose.Types.ObjectId().toString();
const patientId = new mongoose.Types.ObjectId().toString();
const otherPatientId = new mongoose.Types.ObjectId().toString();
const appointmentId = new mongoose.Types.ObjectId().toString();
const futureAppointmentId = new mongoose.Types.ObjectId().toString();
const completedAppointmentId = new mongoose.Types.ObjectId().toString();
const otherDoctorAppointmentId = new mongoose.Types.ObjectId().toString();

const doctorCookie = `${AUTH_CONFIG.cookie.name}=${"d".repeat(64)}`;
const patientCookie = `${AUTH_CONFIG.cookie.name}=${"a".repeat(64)}`;

const HOUR = 60 * 60 * 1000;
const startedAt = new Date(Date.now() - 30 * 60 * 1000);
const futureAt = new Date(Date.now() + 24 * HOUR);

const idOf = (value) => {
  if (value === null || value === undefined) return null;
  return String(value._id || value);
};

const clone = (value) => (value === undefined ? undefined : structuredClone(value));

const makeMedication = (overrides = {}) => ({
  medicationName: "Amoxicillin",
  genericName: "Amoxicillin trihydrate",
  brandName: "ExampleBrand",
  strength: "500 mg",
  dosage: "1 capsule",
  dosageUnit: "capsules",
  route: "Oral",
  frequency: "Three times daily",
  duration: "7 days",
  durationValue: 7,
  durationUnit: "days",
  quantity: "21 capsules",
  instructions: "Take after food with water.",
  refills: 0,
  ...overrides,
});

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
  scheduledAt: startedAt,
  durationMinutes: 30,
  type: "in_person",
  reason: "Persistent cough",
  status: "confirmed",
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  ...overrides,
});

const makePrescription = (overrides = {}) => {
  const now = new Date("2026-03-01T10:00:00.000Z");
  return {
    _id: new mongoose.Types.ObjectId(),
    patientId: new mongoose.Types.ObjectId(patientId),
    doctorId: new mongoose.Types.ObjectId(doctorId),
    appointmentId: new mongoose.Types.ObjectId(appointmentId),
    prescriptionNumber: `RX-TEST-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
    issueDate: now,
    validUntil: new Date("2026-04-01T00:00:00.000Z"),
    status: "draft",
    medications: [makeMedication()],
    instructions: "Complete the full course.",
    notes: "Private prescription note.",
    documentStatus: "none",
    finalizedAt: null,
    finalizedBy: null,
    amendedAt: null,
    amendedBy: null,
    amendsPrescriptionId: null,
    amendmentNumber: 0,
    amendmentReason: "",
    supersededBy: null,
    supersededAt: null,
    releasedAt: null,
    creationKey: undefined,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
};

const matchesValue = (actual, expected) => {
  if (expected === null) return actual === null || actual === undefined;
  if (expected instanceof RegExp) return expected.test(String(actual ?? ""));
  if (expected instanceof Date) {
    return actual instanceof Date
      ? actual.getTime() === expected.getTime()
      : new Date(actual).getTime() === expected.getTime();
  }
  if (expected && typeof expected === "object" && !(expected instanceof mongoose.Types.ObjectId)) {
    if ("$gte" in expected || "$lte" in expected) {
      const time = new Date(actual).getTime();
      if (Number.isNaN(time)) return false;
      if ("$gte" in expected && time < new Date(expected.$gte).getTime()) return false;
      if ("$lte" in expected && time > new Date(expected.$lte).getTime()) return false;
      return true;
    }
    if ("$ne" in expected) return idOf(actual) !== idOf(expected.$ne);
    if ("$in" in expected) return expected.$in.map(String).includes(String(actual));
    if ("$type" in expected) return typeof actual === "string";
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

const applyUpdate = (document, update) => {
  for (const [path, value] of Object.entries(update.$set || {})) {
    document[path] = value;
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
      fullName: role === USER_ROLES.DOCTOR ? "Dr. Example" : "Patient Example",
      email: "account@example.test",
      dateOfBirth: null,
      bloodGroup: null,
      role,
      designation: role === USER_ROLES.DOCTOR ? "General Physician" : null,
      status: "active",
      isEmailVerified: true,
    },
  }),
});

const doctorRecord = {
  _id: new mongoose.Types.ObjectId(doctorId),
  fullName: "Dr. Example",
  role: USER_ROLES.DOCTOR,
  doctorProfile: {
    designation: "Consultant Physician",
    department: "Internal Medicine",
    specialties: { primary: "Internal Medicine" },
    qualifications: [
      { degree: "MBBS", institution: "Example Medical College", year: 2010 },
      { degree: "MD", institution: "Example University", year: 2014 },
    ],
  },
  email: "private.doctor@example.test",
  password: "private",
};

const withStubs = async (
  {
    appointments = [
      makeAppointment(),
      makeAppointment({
        _id: new mongoose.Types.ObjectId(futureAppointmentId),
        status: "confirmed",
        scheduledAt: futureAt,
      }),
      makeAppointment({
        _id: new mongoose.Types.ObjectId(completedAppointmentId),
        status: "completed",
        scheduledAt: new Date(Date.now() - 5 * HOUR),
      }),
      makeAppointment({
        _id: new mongoose.Types.ObjectId(otherDoctorAppointmentId),
        doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      }),
    ],
    prescriptions = [],
    patients = [],
    role = USER_ROLES.DOCTOR,
  } = {},
  callback
) => {
  const originals = {
    sessionFindOne: Session.findOne,
    appointmentFindOne: Appointment.findOne,
    userFind: User.find,
    userFindOne: User.findOne,
    prescriptionFind: Prescription.find,
    prescriptionFindOne: Prescription.findOne,
    prescriptionCountDocuments: Prescription.countDocuments,
    prescriptionCreate: Prescription.create,
    prescriptionFindOneAndUpdate: Prescription.findOneAndUpdate,
    prescriptionUpdateOne: Prescription.updateOne,
  };
  const env = {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
  };

  delete process.env.CLOUDINARY_CLOUD_NAME;
  delete process.env.CLOUDINARY_API_KEY;
  delete process.env.CLOUDINARY_API_SECRET;

  let appointmentWrites = 0;

  Session.findOne = makeSessionStub(
    role === USER_ROLES.DOCTOR ? doctorId : patientId,
    role
  );

  Appointment.findOne = (filter) => {
    const found = appointments.find((item) => matchesFilter(item, filter)) || null;
    return makeQuery(found);
  };

  User.findOne = (filter) => {
    const isDoctor =
      matchesValue(doctorRecord._id, filter?._id) &&
      (filter?.role === undefined || filter.role === USER_ROLES.DOCTOR);
    return makeQuery(isDoctor ? doctorRecord : null);
  };

  const patientRegistry = new Map();
  const registerPatient = (patient) => {
    if (!patient) return;
    const raw = patient._id || patient;
    const id = idOf(raw);
    if (!id || !patient.fullName) return;
    patientRegistry.set(id, patient);
  };
  patients.forEach(registerPatient);
  appointments.forEach((appointment) => registerPatient(appointment.patientId));
  prescriptions.forEach((prescription) => registerPatient(prescription.patientId));

  User.find = (filter = {}) => {
    const rows = [...patientRegistry.values()].filter((patient) => {
      if (filter.role && patient.role !== filter.role) return false;
      if (filter.fullName instanceof RegExp && !filter.fullName.test(patient.fullName)) {
        return false;
      }
      return true;
    });
    return makeQuery(rows);
  };

  const resolvePopulate = (document, path) => {
    if (!document) return document;
    if (path === "appointmentId") {
      const appointment = appointments.find(
        (item) => idOf(item._id) === idOf(document.appointmentId)
      );
      return appointment ? { ...document, appointmentId: appointment } : document;
    }
    if (path === "patientId") {
      const patient = patientRegistry.get(idOf(document.patientId));
      return patient ? { ...document, patientId: patient } : document;
    }
    if (path === "amendsPrescriptionId") {
      const source = prescriptions.find(
        (item) => idOf(item._id) === idOf(document.amendsPrescriptionId)
      );
      return source ? { ...document, amendsPrescriptionId: source } : document;
    }
    return document;
  };

  const makePrescriptionQuery = (value) => makeQuery(value, { resolvePopulate });

  Prescription.find = (filter) =>
    makePrescriptionQuery(prescriptions.filter((item) => matchesFilter(item, filter)));

  Prescription.findOne = (filter) =>
    makePrescriptionQuery(
      prescriptions.find((item) => matchesFilter(item, filter)) || null
    );

  Prescription.countDocuments = async (filter) =>
    prescriptions.filter((item) => matchesFilter(item, filter)).length;

  Prescription.create = async (data) => {
    const now = new Date();
    const dataCopy = { ...data };
    if (Array.isArray(data.medications)) {
      dataCopy.medications = data.medications.map((medication) => ({ ...medication }));
    }
    const created = {
      _id: new mongoose.Types.ObjectId(),
      status: "draft",
      validUntil: null,
      notes: "",
      instructions: "",
      documentStatus: "none",
      finalizedAt: null,
      finalizedBy: null,
      amendedAt: null,
      amendedBy: null,
      amendsPrescriptionId: null,
      amendmentNumber: 0,
      amendmentReason: "",
      supersededBy: null,
      supersededAt: null,
      releasedAt: null,
      createdAt: now,
      updatedAt: now,
      ...dataCopy,
    };
    if (!created.creationKey) delete created.creationKey;
    prescriptions.push(created);
    return created;
  };

  Prescription.findOneAndUpdate = (filter, update) => {
    const document = prescriptions.find((item) => matchesFilter(item, filter));
    if (!document) return makePrescriptionQuery(null);
    applyUpdate(document, update);
    return makePrescriptionQuery(document);
  };

  Prescription.updateOne = async (filter, update) => {
    const document = prescriptions.find((item) => matchesFilter(item, filter));
    if (!document) return { modifiedCount: 0 };
    applyUpdate(document, update);
    return { modifiedCount: 1 };
  };

  try {
    return await callback({
      appointments,
      prescriptions,
      getAppointmentWrites: () => appointmentWrites,
      failAppointmentWrite: () => {
        appointmentWrites += 1;
        throw new Error("Prescription workflow must not write appointments.");
      },
    });
  } finally {
    Session.findOne = originals.sessionFindOne;
    Appointment.findOne = originals.appointmentFindOne;
    User.find = originals.userFind;
    User.findOne = originals.userFindOne;
    Prescription.find = originals.prescriptionFind;
    Prescription.findOne = originals.prescriptionFindOne;
    Prescription.countDocuments = originals.prescriptionCountDocuments;
    Prescription.create = originals.prescriptionCreate;
    Prescription.findOneAndUpdate = originals.prescriptionFindOneAndUpdate;
    Prescription.updateOne = originals.prescriptionUpdateOne;

    for (const [key, value] of Object.entries({
      CLOUDINARY_CLOUD_NAME: env.cloudName,
      CLOUDINARY_API_KEY: env.apiKey,
      CLOUDINARY_API_SECRET: env.apiSecret,
    })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

const draftPayload = (overrides = {}) => ({
  medications: [makeMedication()],
  instructions: "Complete the full course.",
  notes: "Additional prescription note.",
  validUntil: "2026-12-31",
  ...overrides,
});

const postWorkspace = (body, id = appointmentId) =>
  request(app)
    .post(`/api/v1/doctor/appointments/${id}/prescriptions`)
    .set("Cookie", doctorCookie)
    .send(body);

const getWorkspace = (id = appointmentId) =>
  request(app)
    .get(`/api/v1/doctor/appointments/${id}/prescriptions`)
    .set("Cookie", doctorCookie);

const updatePrescription = (prescriptionId, body, id = appointmentId) =>
  request(app)
    .put(`/api/v1/doctor/appointments/${id}/prescriptions/${prescriptionId}`)
    .set("Cookie", doctorCookie)
    .send(body);

const finalize = (prescriptionId, body = {}, id = appointmentId) =>
  request(app)
    .post(`/api/v1/doctor/appointments/${id}/prescriptions/${prescriptionId}/finalize`)
    .set("Cookie", doctorCookie)
    .send(body);

const amend = (prescriptionId, body = {}, id = appointmentId) =>
  request(app)
    .post(`/api/v1/doctor/appointments/${id}/prescriptions/${prescriptionId}/amend`)
    .set("Cookie", doctorCookie)
    .send(body);

const getDetails = (prescriptionId, id = appointmentId) =>
  request(app)
    .get(`/api/v1/doctor/appointments/${id}/prescriptions/${prescriptionId}`)
    .set("Cookie", doctorCookie);

const getHistory = (query = "") =>
  request(app)
    .get(`/api/v1/doctor/prescriptions${query}`)
    .set("Cookie", doctorCookie);

describe("Prescription model and validators", () => {
  it("defaults prescription lifecycle fields and validates medication and lifecycle values", async () => {
    const draft = new Prescription({
      patientId,
      doctorId,
      prescriptionNumber: "RX-MODEL-1",
      issueDate: new Date(),
      medications: [makeMedication()],
    });

    assert.equal(draft.status, "draft");
    assert.equal(draft.releasedAt, null);
    assert.equal(draft.documentStatus, "none");
    assert.equal(draft.finalizedAt, null);
    assert.equal(draft.amendmentNumber, 0);
    await assert.doesNotReject(draft.validate());

    await assert.rejects(
      new Prescription({
        patientId,
        doctorId,
        prescriptionNumber: "RX-MODEL-2",
        issueDate: new Date(),
        status: "released-by-patient",
        medications: [makeMedication()],
      }).validate(),
      /status/
    );
    await assert.rejects(
      new Prescription({
        patientId,
        doctorId,
        prescriptionNumber: "RX-MODEL-3",
        issueDate: new Date(),
        medications: [{ medicationName: "" }],
      }).validate(),
      /medicationName/
    );
    await assert.rejects(
      new Prescription({
        patientId,
        doctorId,
        prescriptionNumber: "RX-MODEL-4",
        issueDate: new Date(),
        medications: [makeMedication({ refills: -1 })],
      }).validate(),
      /refills/
    );
    await assert.rejects(
      new Prescription({
        patientId,
        doctorId,
        prescriptionNumber: "RX-MODEL-5",
        issueDate: new Date(),
        medications: [makeMedication({ durationValue: 0 })],
      }).validate(),
      /durationValue/
    );
  });

  it("preserves clinician-entered medication identity and instructions exactly", () => {
    const medication = makeMedication({
      medicationName: "  Clinician Wording 600 mg  ",
      dosage: "0.5 tablet",
      frequency: "Every 8 hours as needed",
      duration: "10 days",
      instructions: "Take exactly as written by the clinician.",
      durationValue: 10,
      durationUnit: "days",
    });
    const prescription = new Prescription({
      patientId,
      doctorId,
      prescriptionNumber: "RX-MODEL-6",
      issueDate: new Date(),
      medications: [medication],
      instructions: "Prescription-level wording is preserved.",
    });

    assert.equal(prescription.medications[0].medicationName, "Clinician Wording 600 mg");
    assert.equal(prescription.medications[0].dosage, "0.5 tablet");
    assert.equal(prescription.medications[0].frequency, "Every 8 hours as needed");
    assert.equal(prescription.medications[0].durationValue, 10);
    assert.equal(prescription.medications[0].durationUnit, "days");
    assert.equal(prescription.instructions, "Prescription-level wording is preserved.");
  });

  it("validates create, update, finalize, amend, and history request shapes strictly", () => {
    assert.equal(createPrescriptionSchema.safeParse(draftPayload()).success, true);
    assert.equal(
      createPrescriptionSchema.safeParse(draftPayload({ medications: [] })).success,
      false
    );
    assert.equal(
      createPrescriptionSchema.safeParse({
        ...draftPayload(),
        patientId,
      }).success,
      false
    );
    assert.equal(
      createPrescriptionSchema.safeParse({
        ...draftPayload(),
        medications: [makeMedication({ medicationName: "<script>alert(1)</script>" })],
      }).success,
      false
    );
    assert.equal(
      createPrescriptionSchema.safeParse({
        ...draftPayload(),
        medications: [makeMedication({ dosage: "1 tablet\u0000" })],
      }).success,
      false
    );
    const durationWithoutUnit = makeMedication({ durationValue: 5 });
    delete durationWithoutUnit.durationUnit;
    assert.equal(
      createPrescriptionSchema.safeParse({
        ...draftPayload(),
        medications: [durationWithoutUnit],
      }).success,
      false
    );
    assert.equal(
      createPrescriptionSchema.safeParse({
        ...draftPayload(),
        medications: [makeMedication({ duration: "0 days" })],
      }).success,
      false
    );
    assert.equal(
      createPrescriptionSchema.safeParse({
        ...draftPayload(),
        validUntil: "not-a-date",
      }).success,
      false
    );
    assert.equal(
      createPrescriptionSchema.safeParse({
        ...draftPayload(),
        validUntil: undefined,
      }).success,
      true
    );
    assert.equal(
      createPrescriptionSchema.safeParse({
        ...draftPayload(),
        medications: Array.from({ length: 21 }, (_, index) =>
          makeMedication({ medicationName: `Medication ${index}` })
        ),
      }).success,
      false
    );

    assert.equal(updatePrescriptionSchema.safeParse({}).success, false);
    assert.equal(
      updatePrescriptionSchema.safeParse({ instructions: "Updated" }).success,
      true
    );
    assert.equal(
      updatePrescriptionSchema.safeParse({ status: "active" }).success,
      false
    );
    assert.equal(finalizePrescriptionSchema.safeParse({}).success, true);
    assert.equal(amendPrescriptionSchema.safeParse({ reason: "Dose correction" }).success, true);
    assert.equal(amendPrescriptionSchema.safeParse({ doctorId }).success, false);
    assert.equal(doctorPrescriptionsQuerySchema.safeParse({ page: "2", limit: "25" }).success, true);
    assert.equal(doctorPrescriptionsQuerySchema.safeParse({ status: "draft" }).success, true);
    assert.equal(doctorPrescriptionsQuerySchema.safeParse({ status: "released" }).success, false);
    assert.equal(doctorPrescriptionsQuerySchema.safeParse({ limit: 51 }).success, false);
  });
});

describe("Doctor prescription authentication and ownership", () => {
  it("requires authenticated doctor access", async () => {
    assert.equal(
      (await request(app).get(`/api/v1/doctor/appointments/${appointmentId}/prescriptions`)).status,
      401
    );

    const patientSession = makeSessionStub(patientId, USER_ROLES.PATIENT);
    const original = Session.findOne;
    Session.findOne = patientSession;
    try {
      assert.equal(
        (await request(app)
          .get(`/api/v1/doctor/appointments/${appointmentId}/prescriptions`)
          .set("Cookie", patientCookie)).status,
        403
      );
    } finally {
      Session.findOne = original;
    }
  });

  it("denies other doctors, unknown appointments, cancelled appointments, and future documentation", async () => {
    await withStubs({ appointments: [makeAppointment({ status: "cancelled" })] }, async () => {
      assert.equal((await getWorkspace()).status, 409);
    });

    await withStubs({}, async () => {
      assert.equal((await getWorkspace(new mongoose.Types.ObjectId().toString())).status, 404);
      assert.equal((await getWorkspace(otherDoctorAppointmentId)).status, 404);
    });

    await withStubs({}, async () => {
      const response = await postWorkspace(draftPayload(), futureAppointmentId);
      assert.equal(response.status, 409);
      assert.match(response.body.message, /when the appointment starts/i);
    });
  });

  it("rejects client-supplied ownership fields and invalid identifiers", async () => {
    await withStubs({}, async () => {
      for (const body of [
        { ...draftPayload(), doctorId: otherDoctorId },
        { ...draftPayload(), patientId: otherPatientId },
        { ...draftPayload(), appointmentId: futureAppointmentId },
        { ...draftPayload(), status: "active" },
      ]) {
        const response = await postWorkspace(body);
        assert.equal(response.status, 400);
      }

      assert.equal((await getWorkspace("not-an-id")).status, 400);
    });
  });

  it("keeps details, update, finalize, amend, and document access scoped to the appointment doctor", async () => {
    const foreign = makePrescription({
      doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      status: "active",
      finalizedAt: new Date(),
      finalizedBy: new mongoose.Types.ObjectId(otherDoctorId),
      document: {
        provider: "cloudinary",
        publicId: "clinicflow/prescriptions/foreign",
        version: 1,
        format: "pdf",
        mimeType: "application/pdf",
        size: 1000,
        originalFilename: "foreign.pdf",
      },
      documentStatus: "generated",
    });

    await withStubs({ prescriptions: [foreign] }, async () => {
      const id = String(foreign._id);
      assert.equal((await getDetails(id)).status, 404);
      assert.equal((await updatePrescription(id, { instructions: "Changed" })).status, 404);
      assert.equal((await finalize(id)).status, 404);
      assert.equal((await amend(id)).status, 404);
      assert.equal(
        (await request(app)
          .get(`/api/v1/doctor/appointments/${appointmentId}/prescriptions/${id}/document`)
          .set("Cookie", doctorCookie)).status,
        404
      );
    });
  });
});

describe("Doctor prescription workspace and draft creation", () => {
  it("returns appointment, minimum patient identity, professional details, and doctor-scoped history", async () => {
    const own = makePrescription();
    const otherPatientPrescription = makePrescription({
      patientId: new mongoose.Types.ObjectId(otherPatientId),
    });
    const otherDoctorPrescription = makePrescription({
      doctorId: new mongoose.Types.ObjectId(otherDoctorId),
    });

    await withStubs(
      { prescriptions: [own, otherPatientPrescription, otherDoctorPrescription] },
      async () => {
        const response = await getWorkspace();
        assert.equal(response.status, 200);
        const workspace = response.body.data.workspace;

        assert.equal(workspace.appointment.id, appointmentId);
        assert.equal(workspace.patient.name, "Jordan Patient");
        assert.equal(workspace.patient.dateOfBirth, "1990-05-10");
        assert.equal(workspace.patient.bloodGroup, "O+");
        assert.equal(workspace.doctor.name, "Dr. Example");
        assert.equal(workspace.doctor.designation, "Consultant Physician");
        assert.equal(workspace.doctor.department, "Internal Medicine");
        assert.equal(workspace.doctor.qualifications[0].degree, "MBBS");
        assert.equal(workspace.permissions.canDocument, true);
        assert.equal(workspace.prescriptions.length, 1);
        assert.equal(workspace.prescriptions[0].id, String(own._id));
        assert.equal(workspace.prescriptions[0].lifecycle, "draft");
        assert.equal(workspace.history.length, 1);
        assert.equal(workspace.historyTotal, 1);

        const body = JSON.stringify(response.body);
        assert.equal(body.includes("private.patient@example.test"), false);
        assert.equal(body.includes("+1 555 0100"), false);
        assert.equal(body.includes("private.doctor@example.test"), false);
        assert.equal(body.includes("password"), false);
      }
    );
  });

  it("creates a private draft with clinician-entered content and server-derived identity", async () => {
    await withStubs({}, async ({ prescriptions, getAppointmentWrites }) => {
      const payload = draftPayload({
        medications: [
          makeMedication({
            medicationName: "Lisinopril",
            strength: "10 mg",
            dosage: "1 tablet",
            frequency: "Once daily",
            duration: "30 days",
            instructions: "Take in the morning.",
          }),
          makeMedication({
            medicationName: "Paracetamol",
            strength: "500 mg",
            dosage: "2 tablets",
            frequency: "Every 6 hours as needed",
            duration: "3 days",
            instructions: "Do not exceed the recorded frequency.",
          }),
        ],
        instructions: "Return if symptoms do not improve.",
      });

      const response = await postWorkspace(payload);
      assert.equal(response.status, 201);
      const prescription = response.body.data.prescription;

      assert.equal(prescriptions.length, 1);
      assert.equal(prescription.lifecycle, "draft");
      assert.equal(prescription.status, "draft");
      assert.equal(prescription.finalizedAt, null);
      assert.equal(prescription.releasedAt, null);
      assert.equal(prescription.medications.length, 2);
      assert.equal(prescription.medications[0].medicationName, "Lisinopril");
      assert.equal(prescription.medications[0].dosage, "1 tablet");
      assert.equal(prescription.medications[0].frequency, "Once daily");
      assert.equal(prescription.medications[0].duration, "30 days");
      assert.equal(prescription.medications[1].instructions, "Do not exceed the recorded frequency.");
      assert.equal(prescription.instructions, "Return if symptoms do not improve.");
      assert.match(prescription.prescriptionNumber, /^RX-\d{8}-[A-F0-9]{8}$/);

      const stored = prescriptions[0];
      assert.equal(String(stored.patientId), patientId);
      assert.equal(String(stored.doctorId), doctorId);
      assert.equal(String(stored.appointmentId), appointmentId);
      assert.equal(String(stored.recordedBy), doctorId);
      assert.equal(stored.releasedAt, null);
      assert.equal(getAppointmentWrites(), 0);
    });
  });

  it("rejects duplicate medication entries without silently merging them", async () => {
    await withStubs({}, async ({ prescriptions }) => {
      const response = await postWorkspace(
        draftPayload({
          medications: [
            makeMedication(),
            makeMedication({ instructions: "A different instruction but the same key fields." }),
          ],
        })
      );
      assert.equal(response.status, 400);
      assert.match(response.body.message, /duplicate/i);
      assert.equal(prescriptions.length, 0);
    });
  });

  it("uses the submission id to prevent duplicate drafts on repeated create submissions", async () => {
    await withStubs({}, async ({ prescriptions }) => {
      const payload = draftPayload({ submissionId: "stable-submission-1" });
      const first = await postWorkspace(payload);
      const second = await postWorkspace(payload);

      assert.equal(first.status, 201);
      assert.equal(second.status, 201);
      assert.equal(first.body.data.prescription.id, second.body.data.prescription.id);
      assert.equal(prescriptions.length, 1);
    });
  });

  it("returns prescription details without exposing unrelated stored fields", async () => {
    const record = makePrescription({ internalOnly: "must not leak" });
    await withStubs({ prescriptions: [record] }, async () => {
      const response = await getDetails(String(record._id));
      assert.equal(response.status, 200);
      const prescription = response.body.data.prescription;
      assert.equal(prescription.medications[0].medicationName, "Amoxicillin");
      assert.equal(prescription.instructions, "Complete the full course.");
      assert.equal(JSON.stringify(response.body).includes("must not leak"), false);
      assert.equal("recordedBy" in prescription, false);
    });
  });
});

describe("Prescription draft updates and concurrency", () => {
  it("updates draft content while preserving medications that were not supplied", async () => {
    const record = makePrescription();
    await withStubs({ prescriptions: [record] }, async () => {
      const response = await updatePrescription(String(record._id), {
        instructions: "Only the general instruction changed.",
      });
      assert.equal(response.status, 200);
      const prescription = response.body.data.prescription;
      assert.equal(prescription.instructions, "Only the general instruction changed.");
      assert.equal(prescription.medications.length, 1);
      assert.equal(prescription.medications[0].dosage, "1 capsule");
      assert.equal(prescription.notes, "Private prescription note.");
    });
  });

  it("never silently overwrites a finalized prescription", async () => {
    const record = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
    });
    await withStubs({ prescriptions: [record] }, async () => {
      const response = await updatePrescription(String(record._id), {
        instructions: "Attempted overwrite.",
      });
      assert.equal(response.status, 409);
      assert.match(response.body.message, /amendment/i);
      assert.equal(record.instructions, "Complete the full course.");
    });
  });

  it("rejects stale updates using the expected update timestamp", async () => {
    const record = makePrescription();
    await withStubs({ prescriptions: [record] }, async () => {
      const response = await updatePrescription(String(record._id), {
        instructions: "Stale write.",
        expectedUpdatedAt: "2000-01-01T00:00:00.000Z",
      });
      assert.equal(response.status, 409);
      assert.match(response.body.message, /changed/i);
      assert.equal(record.instructions, "Complete the full course.");
    });
  });

  it("revalidates medication duplication on update", async () => {
    const record = makePrescription();
    await withStubs({ prescriptions: [record] }, async () => {
      const response = await updatePrescription(String(record._id), {
        medications: [makeMedication(), makeMedication()],
      });
      assert.equal(response.status, 400);
      assert.match(response.body.message, /duplicate/i);
    });
  });
});

describe("Prescription finalization and document handling", () => {
  it("requires clinician-entered dosage, frequency, and duration before finalizing", async () => {
    const record = makePrescription({
      medications: [makeMedication({ dosage: "", frequency: "", duration: "" })],
    });
    await withStubs({ prescriptions: [record] }, async () => {
      const response = await finalize(String(record._id));
      assert.equal(response.status, 400);
      assert.match(response.body.message, /dosage/i);
      assert.equal(record.finalizedAt, null);
      assert.equal(record.status, "draft");
    });
  });

  it("finalizes once, records authorship, withholds patient release, and handles document failure safely", async () => {
    const record = makePrescription();
    await withStubs({ prescriptions: [record] }, async ({ getAppointmentWrites }) => {
      const response = await finalize(String(record._id), {
        instructions: "Finalized instruction.",
      });

      assert.equal(response.status, 200);
      const result = response.body.data;
      assert.equal(result.prescription.lifecycle, "finalized");
      assert.equal(result.prescription.status, "active");
      assert.ok(result.prescription.finalizedAt);
      assert.equal(result.prescription.releasedAt, null);
      assert.equal(result.prescription.instructions, "Finalized instruction.");
      assert.equal(result.document.status, "failed");
      assert.match(result.document.message, /could not be generated/i);

      assert.equal(record.status, "active");
      assert.ok(record.finalizedAt);
      assert.equal(String(record.finalizedBy), doctorId);
      assert.equal(record.releasedAt, null);
      assert.equal(record.documentStatus, "failed");
      assert.equal(getAppointmentWrites(), 0);

      const second = await finalize(String(record._id));
      assert.equal(second.status, 409);
      assert.equal(record.instructions, "Finalized instruction.");
    });
  });

  it("stores generated document metadata when generation succeeds and supports regeneration", async () => {
    const record = makePrescription();
    await withStubs({ prescriptions: [record] }, async ({ prescriptions }) => {
      const document = {
        provider: "cloudinary",
        publicId: "clinicflow/prescriptions/patient/prescription/file",
        version: 3,
        format: "pdf",
        mimeType: "application/pdf",
        size: 2048,
        originalFilename: "RX.pdf",
        uploadedAt: new Date(),
      };
      const storage = {
        uploadPrescriptionDocument: async (args) => {
          assert.equal(args.mimeType, "application/pdf");
          assert.ok(Buffer.isBuffer(args.buffer));
          assert.equal(args.doctorId, doctorId);
          assert.equal(args.patientId, patientId);
          return document;
        },
      };

      const result = await finalizePrescription({
        doctorId,
        appointmentId,
        prescriptionId: String(record._id),
        documentBuilder: () => Buffer.from("%PDF-1.4 test prescription"),
        storage,
        doctorFallback: { fullName: "Dr. Example" },
      });

      assert.equal(result.document.status, "generated");
      assert.equal(result.prescription.documentStatus, "generated");
      assert.equal(prescriptions[0].documentStatus, "generated");
      assert.equal(prescriptions[0].document.publicId, document.publicId);

      const regeneratedDocument = { ...document, version: 4 };
      const regenerated = await regeneratePrescriptionDocument({
        doctorId,
        appointmentId,
        prescriptionId: String(record._id),
        documentBuilder: () => Buffer.from("%PDF-1.4 regenerated"),
        storage: { uploadPrescriptionDocument: async () => regeneratedDocument },
        doctorFallback: { fullName: "Dr. Example" },
      });
      assert.equal(regenerated.document.status, "generated");
      assert.equal(regenerated.prescription.documentStatus, "generated");
      assert.equal(prescriptions[0].document.version, 4);
    });
  });

  it("refuses to release a prescription that has not been finalized", async () => {
    const record = makePrescription();
    await withStubs({ prescriptions: [record] }, async () => {
      await assert.rejects(
        releasePrescription({
          doctorId,
          appointmentId,
          prescriptionId: String(record._id),
          documentBuilder: () => Buffer.from("%PDF-1.4 test prescription"),
          storage: { uploadPrescriptionDocument: async () => ({}) },
          doctorFallback: { fullName: "Dr. Example" },
        }),
        { statusCode: 409 }
      );
      assert.equal(record.releasedAt, null);
    });
  });

  it("releases a finalized prescription and generates its document through injected storage", async () => {
    const record = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
    });
    await withStubs({ prescriptions: [record] }, async () => {
      const result = await releasePrescription({
        doctorId,
        appointmentId,
        prescriptionId: String(record._id),
        documentBuilder: () => Buffer.from("%PDF-1.4 test prescription"),
        storage: {
          uploadPrescriptionDocument: async (args) => {
            assert.equal(args.mimeType, "application/pdf");
            assert.ok(Buffer.isBuffer(args.buffer));
            return {
              provider: "cloudinary",
              publicId: "clinicflow/prescriptions/patient/prescription/document",
              version: 7,
              format: "pdf",
              mimeType: "application/pdf",
              size: args.buffer.length,
            };
          },
        },
        doctorFallback: { fullName: "Dr. Example" },
      });

      assert.equal(result.document.status, "generated");
      assert.equal(result.prescription.status, "active");
      assert.ok(result.prescription.finalizedAt);
      assert.ok(result.prescription.releasedAt);
      assert.equal(String(result.prescription.releasedBy), doctorId);
      assert.equal(record.status, "active");
      assert.equal(record.documentStatus, "generated");
    });
  });

  it("rejects a duplicate release of the same finalized prescription", async () => {
    const record = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
    });
    await withStubs({ prescriptions: [record] }, async () => {
      const options = {
        doctorId,
        appointmentId,
        prescriptionId: String(record._id),
        documentBuilder: () => Buffer.from("%PDF-1.4 test prescription"),
        storage: { uploadPrescriptionDocument: async () => ({}) },
        doctorFallback: { fullName: "Dr. Example" },
      };
      const first = await releasePrescription(options);
      assert.equal(first.document.status, "generated");
      await assert.rejects(releasePrescription(options), { statusCode: 409 });
    });
  });

  it("refuses to release a superseded prescription amendment", async () => {
    const record = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
      supersededBy: new mongoose.Types.ObjectId(),
    });
    await withStubs({ prescriptions: [record] }, async () => {
      await assert.rejects(
        releasePrescription({
          doctorId,
          appointmentId,
          prescriptionId: String(record._id),
          documentBuilder: () => Buffer.from("%PDF-1.4 test prescription"),
          storage: { uploadPrescriptionDocument: async () => ({}) },
          doctorFallback: { fullName: "Dr. Example" },
        }),
        { statusCode: 409 }
      );
    });
  });

  it("releases a finalized prescription by prescription id alone", async () => {
    const record = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
    });
    await withStubs({ prescriptions: [record] }, async () => {
      const result = await releasePrescriptionById({
        doctorId,
        prescriptionId: String(record._id),
        documentBuilder: () => Buffer.from("%PDF-1.4 test prescription"),
        storage: { uploadPrescriptionDocument: async () => ({}) },
        doctorFallback: { fullName: "Dr. Example" },
      });
      assert.equal(result.document.status, "generated");
      assert.ok(result.prescription.releasedAt);
    });
  });

  it("does not allow document generation for a draft prescription", async () => {
    const record = makePrescription();
    await withStubs({ prescriptions: [record] }, async () => {
      const response = await request(app)
        .post(`/api/v1/doctor/appointments/${appointmentId}/prescriptions/${record._id}/document`)
        .set("Cookie", doctorCookie);
      assert.equal(response.status, 409);
      assert.match(response.body.message, /finalized/i);
    });
  });

  it("returns a safe error when document storage is unavailable", async () => {
    const record = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
      documentStatus: "failed",
    });
    await withStubs({ prescriptions: [record] }, async () => {
      const response = await request(app)
        .post(`/api/v1/doctor/appointments/${appointmentId}/prescriptions/${record._id}/document`)
        .set("Cookie", doctorCookie);
      assert.equal(response.status, 503);
      assert.equal(JSON.stringify(response.body).includes("api_secret"), false);
      assert.equal(record.documentStatus, "failed");
      assert.equal(record.finalizedAt === null, false);
    });
  });

  it("builds a printable text PDF with escaped clinician content and basic pagination", () => {
    const buffer = buildPrescriptionPdf({
      prescription: {
        ...makePrescription({
          medications: [
            makeMedication({
              medicationName: "Test (Medication) \\ Name",
              instructions: "Take with water & food.",
            }),
          ],
          instructions: "A long prescription instruction. ".repeat(90),
        }),
      },
      doctor: { name: "Dr. Example", designation: "Consultant", qualifications: [{ degree: "MBBS" }] },
      patient: { name: "Jordan Patient", dateOfBirth: new Date("1990-05-10") },
      appointment: { id: appointmentId, scheduledAt: startedAt, type: "in_person" },
    });

    assert.ok(Buffer.isBuffer(buffer));
    const text = buffer.toString("latin1");
    assert.ok(text.startsWith("%PDF-1.4"));
    assert.ok(text.includes("/Type /Catalog"));
    assert.ok(text.includes("Prescription number"));
    assert.ok(text.includes("Amoxicillin"));
    assert.ok(text.includes("Take with water & food."));
    assert.equal(text.includes("Test (Medication) \\ Name"), false);
    assert.ok(text.includes("Test \\(Medication\\) \\\\ Name"));
    assert.ok((text.match(/\/Type \/Page /g) || []).length >= 2);

    const wrapped = prescriptionDocumentInternal.wrap("word ".repeat(80), 30);
    assert.ok(wrapped.length > 1);
    assert.ok(wrapped.every((line) => line.length <= 30));
  });
});

describe("Prescription amendments and history", () => {
  it("creates a linked amendment draft without altering the finalized original", async () => {
    const original = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
      amendmentNumber: 0,
    });
    const originalSnapshot = clone(original.medications);

    await withStubs({ prescriptions: [original] }, async ({ prescriptions }) => {
      const response = await amend(String(original._id), { reason: "Correct the dose wording." });
      assert.equal(response.status, 201);
      const amendment = response.body.data.prescription;

      assert.equal(prescriptions.length, 2);
      assert.equal(amendment.lifecycle, "draft");
      assert.equal(amendment.amendsPrescriptionId, String(original._id));
      assert.equal(amendment.amendmentNumber, 1);
      assert.equal(amendment.amendmentReason, "Correct the dose wording.");
      assert.deepEqual(original.medications, originalSnapshot);
      assert.equal(original.status, "active");
      assert.equal(original.supersededBy, null);
      assert.ok(original.amendedAt);
      assert.equal(String(original.amendedBy), doctorId);

      const repeat = await amend(String(original._id), { reason: "Duplicate click." });
      assert.equal(repeat.status, 201);
      assert.equal(repeat.body.data.prescription.id, amendment.id);
      assert.equal(prescriptions.length, 2);
    });
  });

  it("rejects amendments for drafts and already superseded prescriptions", async () => {
    const draft = makePrescription();
    const superseded = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      supersededBy: new mongoose.Types.ObjectId(),
    });

    await withStubs({ prescriptions: [draft, superseded] }, async () => {
      const draftResponse = await amend(String(draft._id));
      assert.equal(draftResponse.status, 409);
      assert.match(draftResponse.body.message, /finalized/i);

      const supersededResponse = await amend(String(superseded._id));
      assert.equal(supersededResponse.status, 409);
      assert.match(supersededResponse.body.message, /already been amended/i);
    });
  });

  it("marks the original superseded only when the amendment is finalized", async () => {
    const original = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
    });

    await withStubs({ prescriptions: [original] }, async ({ prescriptions }) => {
      const created = await amendPrescription({
        doctorId,
        appointmentId,
        prescriptionId: String(original._id),
        data: { reason: "Dose correction" },
      });
      assert.equal(original.supersededBy, null);

      const amendmentRecord = prescriptions.find((item) => item._id.toString() === created.id);
      amendmentRecord.medications = [makeMedication({ dosage: "2 capsules" })];

      const result = await finalizePrescription({
        doctorId,
        appointmentId,
        prescriptionId: created.id,
        data: {},
        documentBuilder: () => Buffer.from("%PDF-1.4 amendment"),
        storage: {
          uploadPrescriptionDocument: async () => ({
            provider: "cloudinary",
            publicId: "clinicflow/prescriptions/amendment",
            version: 1,
            format: "pdf",
            mimeType: "application/pdf",
            size: 100,
          }),
        },
      });

      assert.equal(result.prescription.status, "active");
      assert.equal(result.prescription.amendsPrescriptionId, String(original._id));
      assert.equal(original.status, "active");
      assert.equal(String(original.supersededBy), created.id);
      assert.ok(original.supersededAt);
      assert.deepEqual(original.medications, [makeMedication()]);
    });
  });

  it("lists doctor-scoped history chronologically with status filters and pagination", async () => {
    const older = makePrescription({
      issueDate: new Date("2026-01-01T00:00:00.000Z"),
      status: "completed",
      finalizedAt: new Date("2026-01-01T01:00:00.000Z"),
    });
    const newer = makePrescription({
      issueDate: new Date("2026-03-01T00:00:00.000Z"),
      status: "active",
      finalizedAt: new Date("2026-03-01T01:00:00.000Z"),
    });
    const foreign = makePrescription({
      doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      issueDate: new Date("2026-04-01T00:00:00.000Z"),
    });
    const otherPatient = makePrescription({
      patientId: new mongoose.Types.ObjectId(otherPatientId),
      issueDate: new Date("2026-05-01T00:00:00.000Z"),
    });

    await withStubs(
      { prescriptions: [older, newer, foreign, otherPatient] },
      async () => {
        const response = await getHistory("?page=1&limit=10");
        assert.equal(response.status, 200);
        const { prescriptions, pagination } = response.body.data;

        assert.deepEqual(
          prescriptions.map((item) => item.id),
          [String(otherPatient._id), String(newer._id), String(older._id)]
        );
        assert.deepEqual(pagination, { page: 1, limit: 10, total: 3, totalPages: 1 });

        const finalizedSummary = prescriptions.find((item) => item.id === String(newer._id));
        assert.equal(finalizedSummary.lifecycle, "finalized");
        assert.equal(finalizedSummary.amendmentNumber, 0);
        assert.equal(finalizedSummary.medicationCount, 1);
        assert.equal("medications" in finalizedSummary, false);
        assert.equal("notes" in finalizedSummary, false);
        assert.equal("instructions" in finalizedSummary, false);

        const filtered = await getHistory("?status=completed");
        assert.equal(filtered.status, 200);
        assert.deepEqual(
          filtered.body.data.prescriptions.map((item) => item.id),
          [String(older._id)]
        );

        assert.equal((await getHistory("?page=0")).status, 400);
        assert.equal((await getHistory("?limit=51")).status, 400);
        assert.equal((await getHistory("?status=unknown")).status, 400);
      }
    );
  });
});

const getGlobalDetails = (prescriptionId) =>
  request(app)
    .get(`/api/v1/doctor/prescriptions/${prescriptionId}`)
    .set("Cookie", doctorCookie);

const getGlobalDocument = (prescriptionId, query = "") =>
  request(app)
    .get(`/api/v1/doctor/prescriptions/${prescriptionId}/document${query}`)
    .set("Cookie", doctorCookie);

describe("Global prescription dashboard and doctor-scoped detail", () => {
  const jordan = {
    _id: new mongoose.Types.ObjectId(patientId),
    fullName: "Jordan Patient",
    dateOfBirth: new Date("1990-05-10T00:00:00.000Z"),
    bloodGroup: "O+",
    role: USER_ROLES.PATIENT,
    email: "private.patient@example.test",
    status: "active",
    createdAt: new Date("2025-12-01T00:00:00.000Z"),
  };
  const taylor = {
    _id: new mongoose.Types.ObjectId(otherPatientId),
    fullName: "Taylor Other",
    dateOfBirth: new Date("1985-02-02T00:00:00.000Z"),
    bloodGroup: "A-",
    role: USER_ROLES.PATIENT,
    email: "taylor@example.test",
    status: "active",
    createdAt: new Date("2025-11-01T00:00:00.000Z"),
  };

  it("lists only doctor-owned prescriptions with lifecycle, status, date, search, sort, and summary filters", async () => {
    const draft = makePrescription({
      issueDate: new Date("2026-02-01T00:00:00.000Z"),
      status: "draft",
    });
    const finalized = makePrescription({
      issueDate: new Date("2026-03-01T00:00:00.000Z"),
      status: "active",
      finalizedAt: new Date("2026-03-01T01:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
    });
    const released = makePrescription({
      issueDate: new Date("2026-01-15T00:00:00.000Z"),
      status: "active",
      finalizedAt: new Date("2026-01-15T01:00:00.000Z"),
      releasedAt: new Date("2026-01-16T01:00:00.000Z"),
    });
    const otherPatientDraft = makePrescription({
      patientId: new mongoose.Types.ObjectId(otherPatientId),
      issueDate: new Date("2026-04-01T00:00:00.000Z"),
      status: "draft",
    });
    const foreign = makePrescription({
      doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      issueDate: new Date("2026-05-01T00:00:00.000Z"),
    });

    await withStubs(
      {
        patients: [jordan, taylor],
        prescriptions: [draft, finalized, released, otherPatientDraft, foreign],
      },
      async () => {
        const response = await getHistory("?page=1&limit=10");
        assert.equal(response.status, 200);

        const { prescriptions, pagination, summary } = response.body.data;
        assert.deepEqual(
          prescriptions.map((item) => item.id),
          [
            String(otherPatientDraft._id),
            String(finalized._id),
            String(draft._id),
            String(released._id),
          ]
        );
        assert.deepEqual(pagination, { page: 1, limit: 10, total: 4, totalPages: 1 });
        assert.equal(summary.total, 4);
        assert.equal(summary.draft, 2);
        assert.equal(summary.finalized, 2);
        assert.equal(summary.released, 1);
        assert.equal(summary.awaitingRelease, 1);
        assert.equal(summary.recent.length, 4);
        assert.equal(summary.recent.some((item) => item.id === String(foreign._id)), false);

        assert.equal("medications" in prescriptions[0], false);
        assert.equal(prescriptions[1].patient.name, "Jordan Patient");
        assert.equal(prescriptions[0].patient.name, "Taylor Other");
        assert.equal(prescriptions[1].appointment.id, appointmentId);

        const drafts = await getHistory("?lifecycle=draft");
        assert.deepEqual(
          drafts.body.data.prescriptions.map((item) => item.id),
          [String(otherPatientDraft._id), String(draft._id)]
        );

        const finalizedOnly = await getHistory("?lifecycle=finalized");
        assert.deepEqual(
          finalizedOnly.body.data.prescriptions.map((item) => item.id),
          [String(finalized._id), String(released._id)]
        );

        const active = await getHistory("?status=active");
        assert.deepEqual(
          active.body.data.prescriptions.map((item) => item.id),
          [String(finalized._id), String(released._id)]
        );

        const dated = await getHistory("?from=2026-03-01&to=2026-03-31");
        assert.deepEqual(
          dated.body.data.prescriptions.map((item) => item.id),
          [String(finalized._id)]
        );

        const oldest = await getHistory("?sort=oldest");
        assert.deepEqual(
          oldest.body.data.prescriptions.map((item) => item.id),
          [
            String(released._id),
            String(draft._id),
            String(finalized._id),
            String(otherPatientDraft._id),
          ]
        );

        const searched = await getHistory("?search=Taylor");
        assert.deepEqual(
          searched.body.data.prescriptions.map((item) => item.id),
          [String(otherPatientDraft._id)]
        );

        for (const query of [
          "?page=0",
          "?limit=51",
          "?status=unknown",
          "?lifecycle=unknown",
          "?sort=random",
          "?from=2026-13-01",
          "?from=2026-05-01&to=2026-04-01",
          `?patientId=${patientId}`,
        ]) {
          assert.equal((await getHistory(query)).status, 400, query);
        }
      }
    );
  });

  it("returns full doctor-owned detail with amendments while denying foreign or invalid records", async () => {
    const original = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      finalizedBy: new mongoose.Types.ObjectId(doctorId),
      document: {
        provider: "cloudinary",
        publicId: "clinicflow/prescriptions/global/document",
        version: 3,
        format: "pdf",
        mimeType: "application/pdf",
        size: 1000,
      },
      documentStatus: "generated",
    });
    const amendment = makePrescription({
      status: "draft",
      issueDate: new Date("2026-03-05T00:00:00.000Z"),
      amendsPrescriptionId: original._id,
      amendmentNumber: 1,
      amendmentReason: "Dose correction",
    });
    const foreign = makePrescription({
      doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      document: {
        provider: "cloudinary",
        publicId: "clinicflow/prescriptions/foreign/document",
        version: 1,
        format: "pdf",
      },
      documentStatus: "generated",
    });

    await withStubs(
      { patients: [jordan, taylor], prescriptions: [original, amendment, foreign] },
      async () => {
        const response = await getGlobalDetails(String(original._id));
        assert.equal(response.status, 200);

        const { prescription } = response.body.data;
        assert.equal(prescription.id, String(original._id));
        assert.equal(prescription.patient.name, "Jordan Patient");
        assert.equal(prescription.doctor.name, "Dr. Example");
        assert.equal(prescription.doctor.designation, "Consultant Physician");
        assert.equal(prescription.appointment.id, appointmentId);
        assert.equal(prescription.medications.length, 1);
        assert.equal(prescription.medications[0].medicationName, "Amoxicillin");
        assert.equal(prescription.instructions, "Complete the full course.");
        assert.equal(prescription.notes, "Private prescription note.");
        assert.equal(prescription.permissions.canEdit, false);
        assert.equal(prescription.permissions.canAmend, true);
        assert.equal(prescription.permissions.canViewDocument, true);
        assert.deepEqual(
          prescription.amendments.map((item) => item.id),
          [String(amendment._id)]
        );
        assert.equal(prescription.amendments[0].amendmentNumber, 1);

        const body = JSON.stringify(response.body);
        assert.equal(body.includes("private.patient@example.test"), false);
        assert.equal(body.includes("+1 555 0100"), false);
        assert.equal(body.includes("private.doctor@example.test"), false);
        assert.equal(body.includes("password"), false);

        assert.equal((await getGlobalDetails(String(foreign._id))).status, 404);

        const draftDetails = await getGlobalDetails(String(amendment._id));
        assert.equal(draftDetails.status, 200);
        assert.equal(draftDetails.body.data.prescription.permissions.canEdit, true);
        assert.equal(draftDetails.body.data.prescription.permissions.canAmend, false);
        assert.deepEqual(draftDetails.body.data.prescription.amendments, []);

        assert.equal((await getGlobalDetails("not-an-id")).status, 400);
        assert.equal(
          (await getGlobalDetails(new mongoose.Types.ObjectId().toString())).status,
          404
        );
      }
    );
  });

  it("serves signed global document access only to the owning doctor", async () => {
    const record = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      document: {
        provider: "cloudinary",
        publicId: "clinicflow/prescriptions/global/document",
        version: 4,
        format: "pdf",
        mimeType: "application/pdf",
        size: 1000,
      },
      documentStatus: "generated",
    });
    const foreign = makePrescription({
      doctorId: new mongoose.Types.ObjectId(otherDoctorId),
      document: {
        provider: "cloudinary",
        publicId: "clinicflow/prescriptions/foreign/document",
        version: 1,
        format: "pdf",
      },
      documentStatus: "generated",
    });
    const withoutDocument = makePrescription({ status: "draft" });

    await withStubs(
      { patients: [jordan], prescriptions: [record, foreign, withoutDocument] },
      async () => {
        process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
        process.env.CLOUDINARY_API_KEY = "test-key";
        process.env.CLOUDINARY_API_SECRET = "test-secret";
        const originalFetch = globalThis.fetch;
        globalThis.fetch = async () => new Response(Buffer.from("%PDF-1.4\ncontent"), { status: 200 });
        try {
          const inline = await getGlobalDocument(String(record._id));
          assert.equal(inline.status, 200);
          assert.equal(inline.headers["content-type"], "application/pdf");
          assert.match(inline.headers["content-disposition"], /^inline;/);
          assert.equal(inline.body.toString(), "%PDF-1.4\ncontent");

          const download = await getGlobalDocument(String(record._id), "?download=true");
          assert.equal(download.status, 200);
          assert.match(download.headers["content-disposition"], /^attachment;/);

          assert.equal((await getGlobalDocument(String(foreign._id))).status, 404);
          assert.equal((await getGlobalDocument(String(withoutDocument._id))).status, 404);
          assert.equal((await getGlobalDocument("not-an-id")).status, 400);
        } finally {
          globalThis.fetch = originalFetch;
        }
      }
    );
  });

  it("requires an authenticated doctor for global prescription access", async () => {
    assert.equal((await request(app).get("/api/v1/doctor/prescriptions")).status, 401);
    assert.equal(
      (await request(app).get(`/api/v1/doctor/prescriptions/${appointmentId}`)).status,
      401
    );

    const patientSession = makeSessionStub(patientId, USER_ROLES.PATIENT);
    const original = Session.findOne;
    Session.findOne = patientSession;
    try {
      assert.equal(
        (await request(app)
          .get("/api/v1/doctor/prescriptions")
          .set("Cookie", patientCookie)).status,
        403
      );
    } finally {
      Session.findOne = original;
    }
  });
});

describe("Prescription document privacy for doctors and patients", () => {
  it("returns a signed document URL only for the owning doctor's appointment", async () => {
    const record = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      document: {
        provider: "cloudinary",
        publicId: "clinicflow/prescriptions/patient/prescription/document",
        version: 2,
        format: "pdf",
        mimeType: "application/pdf",
        size: 1000,
      },
      documentStatus: "generated",
    });

    await withStubs({ prescriptions: [record] }, async () => {
      process.env.CLOUDINARY_CLOUD_NAME = "test-cloud";
      process.env.CLOUDINARY_API_KEY = "test-key";
      process.env.CLOUDINARY_API_SECRET = "test-secret";
      const originalFetch = globalThis.fetch;
      globalThis.fetch = async () => new Response(Buffer.from("%PDF-1.4\ncontent"), { status: 200 });
      try {
        const response = await request(app)
          .get(`/api/v1/doctor/appointments/${appointmentId}/prescriptions/${record._id}/document?download=true`)
          .set("Cookie", doctorCookie);

        assert.equal(response.status, 200);
        assert.equal(response.headers["content-type"], "application/pdf");
        assert.match(response.headers["content-disposition"], /^attachment;/);
        assert.equal(response.body.toString(), "%PDF-1.4\ncontent");

        const inline = await request(app)
          .get(`/api/v1/doctor/appointments/${appointmentId}/prescriptions/${record._id}/document`)
          .set("Cookie", doctorCookie);
        assert.equal(inline.status, 200);
        assert.match(inline.headers["content-disposition"], /^inline;/);

        const foreign = await request(app)
          .get(`/api/v1/doctor/appointments/${otherDoctorAppointmentId}/prescriptions/${record._id}/document`)
          .set("Cookie", doctorCookie);
        assert.equal(foreign.status, 404);
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });

  it("uses the signed document helper for ownership-scoped direct service access", async () => {
    const record = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      document: {
        provider: "cloudinary",
        publicId: "clinicflow/prescriptions/document",
        version: 5,
        format: "pdf",
        mimeType: "application/pdf",
        size: 1000,
      },
      documentStatus: "generated",
    });

    await withStubs({ prescriptions: [record] }, async () => {
      const result = await getDoctorPrescriptionDocument({
        doctorId,
        appointmentId,
        prescriptionId: String(record._id),
        download: true,
        storage: {
          generateDocumentDeliveryUrl: (args) => {
            assert.deepEqual(args, {
              publicId: record.document.publicId,
              version: 5,
              format: "pdf",
              download: true,
            });
            return "https://signed.example/prescription.pdf";
          },
        },
      });
      assert.equal(result.documentUrl, "https://signed.example/prescription.pdf");
    });
  });

  it("keeps finalized, unreleased prescriptions out of the patient portal", async () => {
    const unreleased = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      releasedAt: null,
      instructions: "Private until released.",
    });

    await withStubs(
      { prescriptions: [unreleased], role: USER_ROLES.PATIENT },
      async () => {
        const list = await request(app)
          .get("/api/v1/patients/me/prescriptions")
          .set("Cookie", patientCookie);
        assert.equal(list.status, 200);
        assert.deepEqual(list.body.data.prescriptions, []);

        const details = await request(app)
          .get(`/api/v1/patients/me/prescriptions/${unreleased._id}`)
          .set("Cookie", patientCookie);
        assert.equal(details.status, 404);

        const document = await request(app)
          .get(`/api/v1/patients/me/prescriptions/${unreleased._id}/document`)
          .set("Cookie", patientCookie);
        assert.equal(document.status, 404);
      }
    );
  });

  it("shows released prescription instructions to the owning patient only", async () => {
    const released = makePrescription({
      status: "active",
      finalizedAt: new Date("2026-03-02T10:00:00.000Z"),
      releasedAt: new Date("2026-03-03T10:00:00.000Z"),
      instructions: "Take the medication exactly as prescribed.",
    });

    await withStubs(
      { prescriptions: [released], role: USER_ROLES.PATIENT },
      async () => {
        const list = await request(app)
          .get("/api/v1/patients/me/prescriptions")
          .set("Cookie", patientCookie);
        assert.equal(list.status, 200);
        assert.equal(list.body.data.prescriptions.length, 1);
        assert.deepEqual(Object.keys(list.body.data.prescriptions[0]).sort(), [
          "amendmentNumber",
          "doctor",
          "documentFileType",
          "documentSize",
          "finalizedAt",
          "hasDocument",
          "id",
          "isSuperseded",
          "issueDate",
          "medicationCount",
          "prescriptionNumber",
          "releasedAt",
          "status",
          "supersededBy",
          "validUntil",
        ]);

        const details = await request(app)
          .get(`/api/v1/patients/me/prescriptions/${released._id}`)
          .set("Cookie", patientCookie);
        assert.equal(details.status, 200);
        const prescription = details.body.data.prescription;
        assert.equal(prescription.instructions, "Take the medication exactly as prescribed.");
        assert.equal(prescription.medications[0].medicationName, "Amoxicillin");
        assert.equal(JSON.stringify(details.body).includes("private.patient@example.test"), false);

        const foreign = await request(app)
          .get(`/api/v1/patients/me/prescriptions/${new mongoose.Types.ObjectId().toString()}`)
          .set("Cookie", patientCookie);
        assert.equal(foreign.status, 404);
      }
    );
  });
});

describe("Prescription workflow regressions", () => {
  it("does not change appointment status or create follow-up records", async () => {
    await withStubs({}, async ({ getAppointmentWrites }) => {
      const created = await postWorkspace(draftPayload());
      assert.equal(created.status, 201);

      const finalized = await finalize(created.body.data.prescription.id, {
        instructions: "Final instruction.",
      });
      assert.equal(finalized.status, 200);
      assert.equal(getAppointmentWrites(), 0);
    });
  });
});
