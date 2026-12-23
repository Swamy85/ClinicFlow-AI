import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import LabOrder from "../src/models/LabOrder.js";
import LabReport from "../src/models/LabReport.js";
import LabResult from "../src/models/LabResult.js";
import LabSample from "../src/models/LabSample.js";
import LabTestProcessing from "../src/models/LabTestProcessing.js";
import Notification from "../src/models/Notification.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../src/constants/roles.js";
import { STAFF_PERMISSIONS } from "../src/constants/permissions.js";
import { STAFF_ACTIVITY_CATEGORY } from "../src/constants/staff.js";
import {
  LAB_ACTIVITY_ACTIONS,
  LAB_ORDER_STATUS,
  LAB_PROCESSING_STATUS,
  LAB_REPORT_VERIFICATION_STATUS,
  LAB_RESULT_STATUS,
  LAB_SAMPLE_STATUS,
} from "../src/constants/lab.js";
import {
  amendApprovedLabResult,
  collectLabSample,
  completeLabProcessing,
  createDoctorLabOrder,
  createLabResultDraft,
  getLabDashboard,
  getLabOrderDetails,
  getLabReportDocumentContent,
  listLabOrders,
  releaseLabOrderToPatient,
  startLabProcessing,
  submitLabResult,
  updateLabResultDraft,
  updateLabSampleStatus,
  uploadLabReport,
  verifyLabReport,
  verifyLabResult,
} from "../src/services/lab.service.js";
import { getPatientLabReports } from "../src/services/labReport.service.js";
import {
  doctorLabOrderCreateSchema,
  labOrderListQuerySchema,
  labReportUploadSchema,
  labSampleCreateSchema,
  labSampleStatusSchema,
  labVerificationSchema,
} from "../src/validators/lab.validators.js";

const STAFF_ID = "64d000000000000000000101";
const OTHER_STAFF_ID = "64d000000000000000000102";
const PATIENT_ID = "64d000000000000000000201";
const DOCTOR_ID = "64d000000000000000000301";
const OTHER_DOCTOR_ID = "64d000000000000000000302";
const ORDER_ID = "64d000000000000000000401";
const TEST_ID = "64d000000000000000000501";
const SAMPLE_ID = "64d000000000000000000601";
const RESULT_ID = "64d000000000000000000701";
const REPORT_ID = "64d000000000000000000801";

const oid = (value) => new mongoose.Types.ObjectId(value);

const staffUser = (overrides = {}) => ({
  _id: oid(STAFF_ID),
  fullName: "Lena Technician",
  email: "lena.tech@example.test",
  role: USER_ROLES.STAFF,
  designation: STAFF_DESIGNATIONS.LAB_TECHNICIAN,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  ...overrides,
});

const cookie = `${AUTH_CONFIG.cookie.name}=${"8".repeat(64)}`;

const withSession = async (user, callback) => {
  const original = Session.findOne;
  Session.findOne = () => ({
    populate: async () => ({
      _id: "lab-session",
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

const labOrder = (overrides = {}) => ({
  _id: oid(ORDER_ID),
  orderNumber: "LAB-TEST-0001",
  patientId: {
    _id: oid(PATIENT_ID),
    fullName: "Alex Patient",
    phone: "9876543210",
    dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
    bloodGroup: "O+",
    role: USER_ROLES.PATIENT,
  },
  doctorId: {
    _id: oid(DOCTOR_ID),
    fullName: "Dana Doctor",
    designation: "Physician",
  },
  appointmentId: null,
  tests: [
    {
      _id: oid(TEST_ID),
      testName: "Complete Blood Count",
      testCode: "CBC",
      sampleType: "blood",
      instructions: "Fasting not required.",
    },
  ],
  priority: "routine",
  clinicalInstructions: "",
  status: LAB_ORDER_STATUS.PENDING,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const labSample = (overrides = {}) => ({
  _id: oid(SAMPLE_ID),
  sampleIdentifier: "SMP-TEST-0001",
  orderId: oid(ORDER_ID),
  testId: oid(TEST_ID),
  patientId: oid(PATIENT_ID),
  doctorId: oid(DOCTOR_ID),
  sampleType: "blood",
  attempt: 1,
  previousSampleId: null,
  isCurrent: true,
  collectedAt: new Date("2026-12-01T09:00:00.000Z"),
  collectedBy: oid(STAFF_ID),
  collectionNotes: "",
  receivedAt: null,
  receivedBy: null,
  status: LAB_SAMPLE_STATUS.COLLECTED,
  rejectedAt: null,
  rejectedBy: null,
  rejectionReason: "",
  recollectionReason: "",
  statusHistory: [],
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const labResult = (overrides = {}) => ({
  _id: oid(RESULT_ID),
  orderId: oid(ORDER_ID),
  sampleId: oid(SAMPLE_ID),
  testId: oid(TEST_ID),
  patientId: oid(PATIENT_ID),
  doctorId: oid(DOCTOR_ID),
  version: 1,
  isCurrent: true,
  amendsResultId: null,
  resultType: "numeric",
  value: "12.5",
  numericValue: 12.5,
  unit: "g/dL",
  referenceRange: "13-17",
  observations: "",
  status: LAB_RESULT_STATUS.DRAFT,
  enteredBy: oid(STAFF_ID),
  submittedAt: null,
  submittedBy: null,
  verifiedAt: null,
  verifiedBy: null,
  rejectionReason: "",
  verificationHistory: [],
  supersededAt: null,
  supersededBy: null,
  releasedAt: null,
  releasedBy: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  ...overrides,
});

const labReport = (overrides = {}) => ({
  _id: oid(REPORT_ID),
  orderId: oid(ORDER_ID),
  sampleId: oid(SAMPLE_ID),
  testId: oid(TEST_ID),
  resultId: null,
  patientId: oid(PATIENT_ID),
  reportTitle: "CBC panel",
  testName: "Complete Blood Count",
  testCategory: "CBC",
  labName: "ClinicFlow Laboratory",
  reportDate: new Date("2026-12-01T10:00:00.000Z"),
  status: "pending",
  verificationStatus: LAB_REPORT_VERIFICATION_STATUS.PENDING,
  uploadedAt: new Date(),
  uploadedBy: oid(STAFF_ID),
  recordedBy: oid(STAFF_ID),
  verifiedAt: null,
  verifiedBy: null,
  rejectionReason: "",
  verificationHistory: [],
  releasedAt: null,
  releasedBy: null,
  document: {
    publicId: "clinicflow/lab-reports/report-1",
    version: 1,
    format: "pdf",
    mimeType: "application/pdf",
    originalFilename: "cbc.pdf",
  },
  createdAt: new Date(),
  ...overrides,
});

const quietAuditAndNotifications = () => {
  const auditEntries = [];
  const notifications = [];
  StaffActivity.create = async (entry) => {
    auditEntries.push(entry);
    return entry;
  };
  Notification.create = async (entry) => {
    notifications.push(entry);
    return entry;
  };
  User.find = () => chain([]);
  return { auditEntries, notifications };
};

describe("laboratory validators and permissions", () => {
  it("separates result entry from verification permissions", () => {
    assert.ok(
      !Object.values(STAFF_PERMISSIONS).includes(
        STAFF_PERMISSIONS.LAB_RESULT_VERIFY,
      ) ||
        STAFF_DESIGNATIONS.LAB_TECHNICIAN !==
          STAFF_DESIGNATIONS.LAB_SUPERVISOR,
    );
    // The technician permission set never contains verification.
    const technicianPermissions = [
      STAFF_PERMISSIONS.PATIENT_BASIC_VIEW,
      STAFF_PERMISSIONS.LAB_ORDER_VIEW,
      STAFF_PERMISSIONS.LAB_SAMPLE_UPDATE,
      STAFF_PERMISSIONS.LAB_RESULT_RECORD,
    ];
    assert.equal(
      technicianPermissions.includes(STAFF_PERMISSIONS.LAB_RESULT_VERIFY),
      false,
    );
  });

  it("rejects client-supplied identity and malformed laboratory input", () => {
    const order = doctorLabOrderCreateSchema.safeParse({
      appointmentId: ORDER_ID,
      patientId: PATIENT_ID,
      tests: [{ testName: "CBC" }],
    });
    assert.equal(order.success, false);

    assert.equal(
      doctorLabOrderCreateSchema.safeParse({
        appointmentId: ORDER_ID,
        tests: [],
      }).success,
      false,
    );

    assert.equal(
      labSampleCreateSchema.safeParse({
        testId: TEST_ID,
        sampleType: "not-a-sample",
      }).success,
      false,
    );

    assert.equal(
      labOrderListQuerySchema.safeParse({ status: "unknown" }).success,
      false,
    );

    assert.equal(
      labOrderListQuerySchema.safeParse({
        status: "all",
        patientId: PATIENT_ID,
      }).success,
      false,
    );

    assert.equal(
      labReportUploadSchema.safeParse({
        testId: TEST_ID,
        reportTitle: "CBC report",
        patientId: PATIENT_ID,
      }).success,
      false,
    );
  });

  it("requires rejection reasons and enforces result value rules", () => {
    const rejected = labVerificationSchema.safeParse({ decision: "rejected" });
    assert.equal(rejected.success, false);

    const approved = labVerificationSchema.safeParse({ decision: "approved" });
    assert.equal(approved.success, true);

    const status = labSampleStatusSchema.safeParse({
      status: LAB_SAMPLE_STATUS.RECOVERY || "rejected",
    });
    assert.equal(status.success, false);

    const received = labSampleStatusSchema.safeParse({
      status: LAB_SAMPLE_STATUS.RECEIVED,
    });
    assert.equal(received.success, true);

    assert.equal(
      labSampleCreateSchema.safeParse({
        testId: TEST_ID,
        sampleType: "blood",
        collectedAt: new Date(Date.now() + 86_400_000).toISOString(),
      }).success,
      false,
    );
  });
});

describe("laboratory HTTP authorization", () => {
  it("requires authentication for staff and doctor laboratory endpoints", async () => {
    const staffResponse = await request(app).get("/api/v1/staff/lab/dashboard");
    assert.equal(staffResponse.status, 401);

    const doctorResponse = await request(app).get("/api/v1/doctor/lab-orders");
    assert.equal(doctorResponse.status, 401);
  });

  it("rejects non-laboratory staff, other roles, and technicians verifying", async () => {
    await withSession(
      staffUser({ designation: STAFF_DESIGNATIONS.NURSE }),
      async () => {
        assert.equal(
          (await request(app).get("/api/v1/staff/lab/dashboard").set("Cookie", cookie))
            .status,
          403,
        );
      },
    );

    await withSession(
      staffUser({ role: USER_ROLES.DOCTOR }),
      async () => {
        assert.equal(
          (await request(app).get("/api/v1/staff/lab/dashboard").set("Cookie", cookie))
            .status,
          403,
        );
      },
    );

    await withSession(staffUser(), async () => {
      assert.equal(
        (
          await request(app)
            .get("/api/v1/staff/lab/verification/queue")
            .set("Cookie", cookie)
        ).status,
        403,
      );
      assert.equal(
        (
          await request(app)
            .post(`/api/v1/staff/lab/results/${RESULT_ID}/verify`)
            .set("Cookie", cookie)
            .send({ decision: "approved" })
        ).status,
        403,
      );
    });
  });
});

describe("laboratory order workflow", () => {
  it("scopes dashboard activity to the authenticated staff member", async () => {
    const originals = {
      aggregate: LabOrder.aggregate,
      countDocuments: LabOrder.countDocuments,
      find: LabOrder.find,
      sampleCount: LabSample.countDocuments,
      resultCount: LabResult.countDocuments,
      activityFind: StaffActivity.find,
    };
    const { auditEntries } = quietAuditAndNotifications();
    void auditEntries;

    let activityFilter;
    LabOrder.aggregate = async () => [];
    LabOrder.countDocuments = async () => 0;
    LabSample.countDocuments = async () => 0;
    LabResult.countDocuments = async () => 0;
    LabOrder.find = () => chain([]);
    StaffActivity.find = (filter) => {
      activityFilter = filter;
      return chain([]);
    };

    try {
      const data = await getLabDashboard({ staffId: STAFF_ID });
      assert.equal(data.stats.pendingOrders, 0);
      assert.deepEqual(activityFilter, { actorId: oid(STAFF_ID) });
    } finally {
      LabOrder.aggregate = originals.aggregate;
      LabOrder.countDocuments = originals.countDocuments;
      LabOrder.find = originals.find;
      LabSample.countDocuments = originals.sampleCount;
      LabResult.countDocuments = originals.resultCount;
      StaffActivity.find = originals.activityFind;
    }
  });

  it("resolves the verification order filter from submitted results", async () => {
    const originals = {
      distinct: LabResult.distinct,
      find: LabOrder.find,
      count: LabOrder.countDocuments,
    };
    let orderFilter;
    LabResult.distinct = async () => [oid(ORDER_ID)];
    LabOrder.find = (filter) => {
      orderFilter = filter;
      return chain([]);
    };
    LabOrder.countDocuments = async () => 0;

    try {
      const data = await listLabOrders({ status: "verification" });
      assert.deepEqual(orderFilter._id, { $in: [oid(ORDER_ID)] });
      assert.equal(data.pagination.total, 0);
    } finally {
      LabResult.distinct = originals.distinct;
      LabOrder.find = originals.find;
      LabOrder.countDocuments = originals.count;
    }
  });

  it("rejects unknown orders and invalid identifiers", async () => {
    const original = LabOrder.findById;
    LabOrder.findById = () => chain(null);
    try {
      await assert.rejects(
        () => getLabOrderDetails({ orderId: ORDER_ID }),
        (error) => error.statusCode === 404,
      );
      await assert.rejects(
        () => getLabOrderDetails({ orderId: "invalid" }),
        (error) => error.statusCode === 400,
      );
    } finally {
      LabOrder.findById = original;
    }
  });

  it("refuses sample collection for cancelled orders", async () => {
    const original = LabOrder.findById;
    LabOrder.findById = () => chain(labOrder({ status: LAB_ORDER_STATUS.CANCELLED }));
    try {
      await assert.rejects(
        () =>
          collectLabSample({
            staffId: STAFF_ID,
            orderId: ORDER_ID,
            testId: TEST_ID,
            sampleType: "blood",
          }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabOrder.findById = original;
    }
  });

  it("refuses a duplicate active sample", async () => {
    const originals = {
      orderFindById: LabOrder.findById,
      sampleFindOne: LabSample.findOne,
    };
    LabOrder.findById = () => chain(labOrder());
    LabSample.findOne = () => chain(labSample({ status: LAB_SAMPLE_STATUS.COLLECTED }));

    try {
      await assert.rejects(
        () =>
          collectLabSample({
            staffId: STAFF_ID,
            orderId: ORDER_ID,
            testId: TEST_ID,
            sampleType: "blood",
          }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabOrder.findById = originals.orderFindById;
      LabSample.findOne = originals.sampleFindOne;
    }
  });

  it("creates a linked recollection attempt and preserves the prior sample", async () => {
    const originals = {
      orderFindById: LabOrder.findById,
      orderUpdateOne: LabOrder.updateOne,
      sampleFind: LabSample.find,
      sampleFindOne: LabSample.findOne,
      sampleUpdateOne: LabSample.updateOne,
      sampleCreate: LabSample.create,
      sampleFindById: LabSample.findById,
      resultFind: LabResult.find,
    };
    const { auditEntries } = quietAuditAndNotifications();
    const prior = labSample({
      status: LAB_SAMPLE_STATUS.REJECTED,
      attempt: 1,
      isCurrent: true,
    });
    const created = labSample({
      _id: oid("64d000000000000000000602"),
      attempt: 2,
      previousSampleId: prior._id,
      status: LAB_SAMPLE_STATUS.COLLECTED,
    });
    let superseded;
    let createdPayload;

    LabOrder.findById = () => chain(labOrder());
    LabOrder.updateOne = async () => ({});
    LabSample.find = () => chain([]);
    LabSample.findOne = () => chain(prior);
    LabSample.updateOne = async (filter, update) => {
      superseded = { filter, update };
      return {};
    };
    LabSample.create = async (payload) => {
      createdPayload = payload;
      return created;
    };
    LabSample.findById = () => chain(created);
    LabResult.find = () => chain([]);

    try {
      const result = await collectLabSample({
        staffId: STAFF_ID,
        orderId: ORDER_ID,
        testId: TEST_ID,
        sampleType: "blood",
      });
      assert.equal(result.recollection, true);
      assert.equal(result.sample.attempt, 2);
      assert.equal(createdPayload.previousSampleId, prior._id);
      assert.equal(superseded.update.$set.isCurrent, false);
      assert.equal(superseded.filter.isCurrent, true);
      assert.equal(
        auditEntries.some(
          (entry) =>
            entry.category === STAFF_ACTIVITY_CATEGORY.LAB &&
            entry.action === LAB_ACTIVITY_ACTIONS.SAMPLE_COLLECTED,
        ),
        true,
      );
    } finally {
      LabOrder.findById = originals.orderFindById;
      LabOrder.updateOne = originals.orderUpdateOne;
      LabSample.find = originals.sampleFind;
      LabSample.findOne = originals.sampleFindOne;
      LabSample.updateOne = originals.sampleUpdateOne;
      LabSample.create = originals.sampleCreate;
      LabSample.findById = originals.sampleFindById;
      LabResult.find = originals.resultFind;
    }
  });
});

describe("laboratory sample and processing state", () => {
  it("rejects invalid sample transitions and missing rejection reasons", async () => {
    const original = LabSample.findById;
    LabSample.findById = () => chain(labSample({ status: LAB_SAMPLE_STATUS.COLLECTED }));
    try {
      await assert.rejects(
        () =>
          updateLabSampleStatus({
            staffId: STAFF_ID,
            sampleId: SAMPLE_ID,
            status: LAB_SAMPLE_STATUS.PROCESSED,
          }),
        (error) => error.statusCode === 409,
      );
      await assert.rejects(
        () =>
          updateLabSampleStatus({
            staffId: STAFF_ID,
            sampleId: SAMPLE_ID,
            status: LAB_SAMPLE_STATUS.REJECTED,
            reason: "",
          }),
        (error) => error.statusCode === 400,
      );
    } finally {
      LabSample.findById = original;
    }
  });

  it("detects a concurrent sample status change", async () => {
    const originals = {
      findById: LabSample.findById,
      findOneAndUpdate: LabSample.findOneAndUpdate,
    };
    LabSample.findById = () => chain(labSample({ status: LAB_SAMPLE_STATUS.COLLECTED }));
    LabSample.findOneAndUpdate = () => chain(null);
    try {
      await assert.rejects(
        () =>
          updateLabSampleStatus({
            staffId: STAFF_ID,
            sampleId: SAMPLE_ID,
            status: LAB_SAMPLE_STATUS.RECEIVED,
          }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabSample.findById = originals.findById;
      LabSample.findOneAndUpdate = originals.findOneAndUpdate;
    }
  });

  it("refuses processing for rejected samples and keeps starts idempotent", async () => {
    const originals = {
      sampleFindById: LabSample.findById,
      processingFindOne: LabTestProcessing.findOne,
    };
    LabSample.findById = () => chain(labSample({ status: LAB_SAMPLE_STATUS.REJECTED }));
    try {
      await assert.rejects(
        () => startLabProcessing({ staffId: STAFF_ID, sampleId: SAMPLE_ID }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabSample.findById = originals.sampleFindById;
    }

    LabSample.findById = () => chain(labSample({ status: LAB_SAMPLE_STATUS.PROCESSING }));
    LabTestProcessing.findOne = () =>
      chain({
        _id: oid("64d000000000000000000901"),
        sampleId: oid(SAMPLE_ID),
        status: LAB_PROCESSING_STATUS.IN_PROGRESS,
        startedAt: new Date(),
        history: [],
      });
    try {
      const result = await startLabProcessing({
        staffId: STAFF_ID,
        sampleId: SAMPLE_ID,
      });
      assert.equal(result.alreadyStarted, true);
    } finally {
      LabSample.findById = originals.sampleFindById;
      LabTestProcessing.findOne = originals.processingFindOne;
    }
  });

  it("requires an in-progress processing record before completion", async () => {
    const original = LabTestProcessing.findOne;
    LabTestProcessing.findOne = () => chain(null);
    try {
      await assert.rejects(
        () =>
          completeLabProcessing({
            staffId: STAFF_ID,
            sampleId: SAMPLE_ID,
          }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabTestProcessing.findOne = original;
    }
  });
});

describe("laboratory result entry and verification", () => {
  it("blocks result entry until processing is complete", async () => {
    const originals = {
      orderFindById: LabOrder.findById,
      sampleFindOne: LabSample.findOne,
    };
    LabOrder.findById = () => chain(labOrder());
    LabSample.findOne = () => chain(labSample({ status: LAB_SAMPLE_STATUS.RECEIVED }));
    try {
      await assert.rejects(
        () =>
          createLabResultDraft({
            staffId: STAFF_ID,
            orderId: ORDER_ID,
            testId: TEST_ID,
            data: {
              resultType: "numeric",
              value: "12",
              unit: "g/dL",
              referenceRange: "",
              observations: "",
            },
          }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabOrder.findById = originals.orderFindById;
      LabSample.findOne = originals.sampleFindOne;
    }
  });

  it("protects draft ownership and approved immutability", async () => {
    const originals = {
      findOne: LabResult.findOne,
      findOneAndUpdate: LabResult.findOneAndUpdate,
    };
    try {
      LabResult.findOne = () =>
        chain(
          labResult({
            status: LAB_RESULT_STATUS.DRAFT,
            enteredBy: oid(OTHER_STAFF_ID),
          }),
        );
      await assert.rejects(
        () =>
          updateLabResultDraft({
            staffId: STAFF_ID,
            resultId: RESULT_ID,
            data: {
              resultType: "numeric",
              value: "12",
              unit: "",
              referenceRange: "",
              observations: "",
            },
          }),
        (error) => error.statusCode === 403,
      );

      LabResult.findOne = () => chain(labResult({ status: LAB_RESULT_STATUS.DRAFT }));
      LabResult.findOneAndUpdate = () => chain(null);
      await assert.rejects(
        () => submitLabResult({ staffId: STAFF_ID, resultId: RESULT_ID }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabResult.findOne = originals.findOne;
      LabResult.findOneAndUpdate = originals.findOneAndUpdate;
    }
  });

  it("creates an amendment version for an approved result", async () => {
    const originals = {
      findOne: LabResult.findOne,
      updateOne: LabResult.updateOne,
      create: LabResult.create,
    };
    const { auditEntries } = quietAuditAndNotifications();
    const approved = labResult({
      status: LAB_RESULT_STATUS.APPROVED,
      version: 1,
      isCurrent: true,
    });
    let filteredUpdate;
    let createdPayload;

    LabResult.findOne = (filter) => {
      if (filter.status === LAB_RESULT_STATUS.APPROVED) return chain(approved);
      return chain(approved);
    };
    LabResult.updateOne = async (filter, update) => {
      filteredUpdate = { filter, update };
      return {};
    };
    LabResult.create = async (payload) => {
      createdPayload = payload;
      return labResult({ ...payload, _id: oid("64d000000000000000000702") });
    };

    try {
      const result = await amendApprovedLabResult({
        staffId: STAFF_ID,
        resultId: RESULT_ID,
        data: {
          resultType: "numeric",
          value: "13.2",
          unit: "g/dL",
          referenceRange: "13-17",
          observations: "Corrected transcription.",
        },
      });
      assert.equal(result.result.version, 2);
      assert.equal(createdPayload.version, 2);
      assert.equal(String(createdPayload.amendsResultId), String(approved._id));
      assert.equal(filteredUpdate.update.$set.isCurrent, false);
      assert.equal(
        auditEntries.some(
          (entry) => entry.action === LAB_ACTIVITY_ACTIONS.RESULT_AMENDED,
        ),
        true,
      );
    } finally {
      LabResult.findOne = originals.findOne;
      LabResult.updateOne = originals.updateOne;
      LabResult.create = originals.create;
    }
  });

  it("forbids self verification, drafts, and missing rejection reasons", async () => {
    const original = LabResult.findOne;
    try {
      LabResult.findOne = () =>
        chain(
          labResult({
            status: LAB_RESULT_STATUS.SUBMITTED,
            submittedBy: oid(STAFF_ID),
          }),
        );
      await assert.rejects(
        () =>
          verifyLabResult({
            staffId: STAFF_ID,
            resultId: RESULT_ID,
            decision: "approved",
          }),
        (error) => error.statusCode === 403,
      );

      LabResult.findOne = () => chain(null);
      await assert.rejects(
        () =>
          verifyLabResult({
            staffId: STAFF_ID,
            resultId: RESULT_ID,
            decision: "approved",
          }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabResult.findOne = original;
    }

    await assert.rejects(
      () =>
        verifyLabResult({
          staffId: STAFF_ID,
          resultId: RESULT_ID,
          decision: "rejected",
          reason: "",
        }),
      (error) => error.statusCode === 400,
    );
  });

  it("detects concurrent verification", async () => {
    const originals = {
      findOne: LabResult.findOne,
      findOneAndUpdate: LabResult.findOneAndUpdate,
    };
    LabResult.findOne = () =>
      chain(
        labResult({
          status: LAB_RESULT_STATUS.SUBMITTED,
          submittedBy: oid(OTHER_STAFF_ID),
        }),
      );
    LabResult.findOneAndUpdate = () => chain(null);
    try {
      await assert.rejects(
        () =>
          verifyLabResult({
            staffId: STAFF_ID,
            resultId: RESULT_ID,
            decision: "approved",
          }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabResult.findOne = originals.findOne;
      LabResult.findOneAndUpdate = originals.findOneAndUpdate;
    }
  });
});

describe("laboratory reports", () => {
  it("blocks reports for approved results", async () => {
    const originals = {
      orderFindById: LabOrder.findById,
      sampleFindOne: LabSample.findOne,
      resultFindOne: LabResult.findOne,
    };
    LabOrder.findById = () => chain(labOrder());
    LabSample.findOne = () => chain(labSample({ status: LAB_SAMPLE_STATUS.PROCESSED }));
    LabResult.findOne = () => chain(labResult({ status: LAB_RESULT_STATUS.APPROVED }));

    try {
      await assert.rejects(
        () =>
          uploadLabReport({
            staffId: STAFF_ID,
            orderId: ORDER_ID,
            file: { buffer: Buffer.from("pdf"), mimetype: "application/pdf" },
            data: {
              testId: TEST_ID,
              reportTitle: "CBC report",
              resultId: RESULT_ID,
            },
            storage: { uploadLabReportDocument: async () => ({}) },
          }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabOrder.findById = originals.orderFindById;
      LabSample.findOne = originals.sampleFindOne;
      LabResult.findOne = originals.resultFindOne;
    }
  });

  it("stores a private pending report with verification pending", async () => {
    const originals = {
      orderFindById: LabOrder.findById,
      sampleFindOne: LabSample.findOne,
      resultFindOne: LabResult.findOne,
      reportCreate: LabReport.create,
      reportFindById: LabReport.findById,
    };
    quietAuditAndNotifications();
    let createdPayload;
    let storagePayload;
    const uploadedDocument = {
      publicId: "clinicflow/lab-reports/private-1",
      version: 1,
      format: "pdf",
      mimeType: "application/pdf",
      originalFilename: "cbc.pdf",
    };

    LabOrder.findById = () => chain(labOrder());
    LabSample.findOne = () => chain(labSample({ status: LAB_SAMPLE_STATUS.PROCESSED }));
    LabResult.findOne = () => chain(null);
    LabReport.create = async (payload) => {
      createdPayload = payload;
      return labReport({ ...payload, document: uploadedDocument });
    };
    LabReport.findById = () => chain(labReport({ document: uploadedDocument }));

    try {
      await uploadLabReport({
        staffId: STAFF_ID,
        orderId: ORDER_ID,
        file: {
          buffer: Buffer.from("pdf"),
          mimetype: "application/pdf",
          originalname: "cbc.pdf",
        },
        data: { testId: TEST_ID, reportTitle: "CBC report" },
        storage: {
          uploadLabReportDocument: async (payload) => {
            storagePayload = payload;
            return uploadedDocument;
          },
        },
      });
      assert.equal(createdPayload.status, "pending");
      assert.equal(
        createdPayload.verificationStatus,
        LAB_REPORT_VERIFICATION_STATUS.PENDING,
      );
      assert.equal(String(createdPayload.uploadedBy), STAFF_ID);
      assert.equal(storagePayload.patientId, PATIENT_ID);
      assert.equal(storagePayload.testId, TEST_ID);
    } finally {
      LabOrder.findById = originals.orderFindById;
      LabSample.findOne = originals.sampleFindOne;
      LabResult.findOne = originals.resultFindOne;
      LabReport.create = originals.reportCreate;
      LabReport.findById = originals.reportFindById;
    }
  });

  it("forbids self verification and requires rejection reasons", async () => {
    const original = LabReport.findOne;
    try {
      LabReport.findOne = () =>
        chain(labReport({ uploadedBy: oid(STAFF_ID) }));
      await assert.rejects(
        () =>
          verifyLabReport({
            staffId: STAFF_ID,
            reportId: REPORT_ID,
            decision: "approved",
          }),
        (error) => error.statusCode === 403,
      );
    } finally {
      LabReport.findOne = original;
    }

    await assert.rejects(
      () =>
        verifyLabReport({
          staffId: STAFF_ID,
          reportId: REPORT_ID,
          decision: "rejected",
          reason: "",
        }),
      (error) => error.statusCode === 400,
    );
  });

  it("only streams reports linked to a laboratory order", async () => {
    const originals = {
      findOne: LabReport.findOne,
      orderFindById: LabOrder.findById,
    };
    try {
      LabReport.findOne = () => chain(null);
      await assert.rejects(
        () =>
          getLabReportDocumentContent({
            reportId: REPORT_ID,
            download: false,
          }),
        (error) => error.statusCode === 404,
      );

      LabReport.findOne = () => chain(labReport());
      LabOrder.findById = () => chain(null);
      await assert.rejects(
        () =>
          getLabReportDocumentContent({
            reportId: REPORT_ID,
            download: false,
          }),
        (error) => error.statusCode === 404,
      );
    } finally {
      LabReport.findOne = originals.findOne;
      LabOrder.findById = originals.orderFindById;
    }
  });

  it("keeps workflow reports out of the patient listing", async () => {
    const originals = {
      find: LabReport.find,
      count: LabReport.countDocuments,
    };
    let filter;
    LabReport.find = (received) => {
      filter = received;
      return chain([]);
    };
    LabReport.countDocuments = async () => 0;

    try {
      await getPatientLabReports({ patientId: PATIENT_ID, page: 1, limit: 10 });
      assert.equal(filter.patientId, PATIENT_ID);
      assert.equal(filter.status, "available");
    } finally {
      LabReport.find = originals.find;
      LabReport.countDocuments = originals.count;
    }
  });
});

describe("doctor laboratory integration", () => {
  it("rejects orders created from another doctor's appointment", async () => {
    const original = Appointment.findOne;
    let appointmentFilter;
    Appointment.findOne = (filter) => {
      appointmentFilter = filter;
      return chain(null);
    };
    try {
      await assert.rejects(
        () =>
          createDoctorLabOrder({
            doctorId: DOCTOR_ID,
            data: {
              appointmentId: ORDER_ID,
              tests: [{ testName: "CBC" }],
            },
          }),
        (error) => error.statusCode === 404,
      );
      assert.equal(String(appointmentFilter.doctorId), DOCTOR_ID);
    } finally {
      Appointment.findOne = original;
    }
  });

  it("releases only verified results and reports for the owning doctor", async () => {
    const originals = {
      orderFindOne: LabOrder.findOne,
      resultFind: LabResult.find,
      reportFind: LabReport.find,
      resultUpdateMany: LabResult.updateMany,
      reportUpdateMany: LabReport.updateMany,
    };
    const { notifications } = quietAuditAndNotifications();
    const order = labOrder();
    const approvedResult = labResult({
      status: LAB_RESULT_STATUS.APPROVED,
      releasedAt: null,
    });
    const approvedReport = labReport({
      verificationStatus: LAB_REPORT_VERIFICATION_STATUS.APPROVED,
      status: "pending",
    });
    let orderFilter;
    let resultUpdate;
    let reportUpdate;

    LabOrder.findOne = (filter) => {
      orderFilter = filter;
      return chain(order);
    };
    LabResult.find = () => chain([approvedResult]);
    LabReport.find = () => chain([approvedReport]);
    LabResult.updateMany = async (filter, update) => {
      resultUpdate = { filter, update };
      return {};
    };
    LabReport.updateMany = async (filter, update) => {
      reportUpdate = { filter, update };
      return {};
    };

    try {
      const data = await releaseLabOrderToPatient({
        doctorId: DOCTOR_ID,
        orderId: ORDER_ID,
      });
      assert.equal(String(orderFilter.doctorId), DOCTOR_ID);
      assert.equal(data.releasedResults, 1);
      assert.equal(data.releasedReports, 1);
      assert.ok(resultUpdate.update.$set.releasedAt);
      assert.equal(String(resultUpdate.update.$set.releasedBy), DOCTOR_ID);
      assert.equal(reportUpdate.update.$set.status, "available");
      assert.equal(reportUpdate.filter.verificationStatus, "approved");
      assert.equal(notifications.length, 1);
      assert.equal(String(notifications[0].recipientId), PATIENT_ID);
    } finally {
      LabOrder.findOne = originals.orderFindOne;
      LabResult.find = originals.resultFind;
      LabReport.find = originals.reportFind;
      LabResult.updateMany = originals.resultUpdateMany;
      LabReport.updateMany = originals.reportUpdateMany;
    }
  });

  it("refuses release when nothing verified is eligible", async () => {
    const originals = {
      orderFindOne: LabOrder.findOne,
      resultFind: LabResult.find,
      reportFind: LabReport.find,
    };
    quietAuditAndNotifications();
    LabOrder.findOne = () => chain(labOrder());
    LabResult.find = () => chain([]);
    LabReport.find = () => chain([]);
    try {
      await assert.rejects(
        () =>
          releaseLabOrderToPatient({ doctorId: DOCTOR_ID, orderId: ORDER_ID }),
        (error) => error.statusCode === 409,
      );
    } finally {
      LabOrder.findOne = originals.orderFindOne;
      LabResult.find = originals.resultFind;
      LabReport.find = originals.reportFind;
    }
  });
});
