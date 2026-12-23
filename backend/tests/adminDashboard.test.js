import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import Invoice from "../src/models/Invoice.js";
import Payment from "../src/models/Payment.js";
import Refund from "../src/models/Refund.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import StaffTask from "../src/models/StaffTask.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  ADMIN_DEFAULT_PERMISSIONS,
  ADMIN_FULL_PERMISSIONS,
  ADMIN_PERMISSIONS,
  ADMIN_TIMEZONE,
} from "../src/constants/admin.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../src/constants/roles.js";
import {
  getAdminActivity,
  getAdminDashboard,
  getAdminRevenueOverview,
  serializeAdminActivity,
} from "../src/services/adminDashboard.service.js";
import {
  adminActivityQuerySchema,
  adminRangeQuerySchema,
} from "../src/validators/admin.validators.js";

const ADMIN_ID = "64f000000000000000000701";
const PATIENT_ID = "64f000000000000000000702";
const DOCTOR_ID = "64f000000000000000000703";
const STAFF_ID = "64f000000000000000000704";
const ACTIVITY_ID = "64f000000000000000000801";
const REFERENCE_ID = "64f000000000000000000802";

const oid = (value) => new mongoose.Types.ObjectId(value);
const NOW = new Date("2026-12-08T09:00:00.000Z");
const cookie = `${AUTH_CONFIG.cookie.name}=${"a".repeat(64)}`;

const adminUser = (overrides = {}) => ({
  _id: oid(ADMIN_ID),
  fullName: "Ava Administrator",
  email: "ava.admin@example.test",
  role: USER_ROLES.ADMIN,
  designation: null,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  ...overrides,
});

const patientUser = {
  _id: oid(PATIENT_ID),
  fullName: "Pat Patient",
  email: "pat.patient@example.test",
  role: USER_ROLES.PATIENT,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
};

const doctorUser = {
  _id: oid(DOCTOR_ID),
  fullName: "Dana Doctor",
  email: "dana.doctor@example.test",
  role: USER_ROLES.DOCTOR,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
};

const staffUser = {
  _id: oid(STAFF_ID),
  fullName: "Sam Staff",
  email: "sam.staff@example.test",
  role: USER_ROLES.STAFF,
  designation: STAFF_DESIGNATIONS.NURSE,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
};

const activityDoc = (overrides = {}) => ({
  _id: oid(ACTIVITY_ID),
  category: "patient",
  action: "patient_registered",
  description: "Registered a new patient account.",
  referenceType: "patient",
  referenceId: oid(REFERENCE_ID),
  createdAt: NOW,
  actorId: {
    _id: oid(STAFF_ID),
    fullName: "Sam Staff",
    role: USER_ROLES.STAFF,
    designation: STAFF_DESIGNATIONS.RECEPTIONIST,
    email: "secret@example.test",
    phone: "+919999999999",
    password: "hashed-secret",
  },
  ...overrides,
});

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

const aggregate = (value) => ({ exec: async () => value });

const withSession = async (user, callback) => {
  const original = Session.findOne;
  Session.findOne = () => ({
    populate: async () => ({
      _id: "admin-session",
      expiresAt: new Date(Date.now() + 60_000),
      userId: user,
    }),
  });

  try {
    return await callback();
  } finally {
    Session.findOne = original;
  }
};

const withStubs = async (stubs, callback) => {
  const originals = stubs.map(([object, key]) => [object, key, object[key]]);
  stubs.forEach(([object, key, implementation]) => {
    object[key] = implementation;
  });

  try {
    return await callback();
  } finally {
    originals.forEach(([object, key, original]) => {
      object[key] = original;
    });
  }
};

const defaultStubs = () => [
  [User, "aggregate", () => aggregate([{}])],
  [StaffTask, "aggregate", () => aggregate([{}])],
  [Appointment, "aggregate", () => aggregate([{}])],
  [Invoice, "aggregate", () => aggregate([{}])],
  [Payment, "aggregate", () => aggregate([{}])],
  [Refund, "aggregate", () => aggregate([{}])],
  [StaffActivity, "find", () => chain([])],
  [StaffActivity, "countDocuments", async () => 0],
];

const patientFacet = {
  byStatus: [
    { _id: "active", count: 8 },
    { _id: "inactive", count: 2 },
    { _id: "pending_verification", count: 1 },
  ],
  newInRange: [{ count: 3 }],
  trend: [
    { _id: "2026-12-08", count: 2 },
    { _id: "2026-12-07", count: 1 },
  ],
};

const doctorFacet = {
  byStatus: [
    { _id: "active", count: 4 },
    { _id: "inactive", count: 1 },
  ],
  newInRange: [{ count: 1 }],
  bySpecialty: [{ _id: "Cardiology", count: 3 }],
  trend: [{ _id: "2026-12-08", count: 1 }],
};

const staffFacet = {
  byStatus: [
    { _id: "active", count: 5 },
    { _id: "inactive", count: 1 },
  ],
  byDesignation: [
    { _id: STAFF_DESIGNATIONS.NURSE, count: 2 },
    { _id: STAFF_DESIGNATIONS.RECEPTIONIST, count: 2 },
    { _id: STAFF_DESIGNATIONS.CLINIC_COORDINATOR, count: 1 },
    { _id: STAFF_DESIGNATIONS.PHARMACIST, count: 1 },
  ],
};

const taskFacet = {
  byStatus: [
    { _id: "pending", count: 3 },
    { _id: "in_progress", count: 2 },
    { _id: "completed", count: 4 },
    { _id: "cancelled", count: 1 },
  ],
  byDepartment: [
    { _id: "nursing", open: 3, overdue: 1 },
    { _id: "reception", open: 2, overdue: 0 },
  ],
  overdue: [{ count: 1 }],
  completedInRange: [{ count: 4 }],
};

const appointmentFacet = {
  total: [{ count: 40 }],
  byStatus: [
    { _id: "pending", count: 5 },
    { _id: "confirmed", count: 4 },
    { _id: "completed", count: 8 },
    { _id: "cancelled", count: 2 },
    { _id: "no_show", count: 1 },
  ],
  today: [{ count: 3 }],
  upcoming: [{ count: 6 }],
  trend: [{ _id: "2026-12-08", count: 3 }],
};

const invoiceFacet = {
  invoiced: [{ amount: 1000, count: 4 }],
  outstanding: [{ amount: 400, count: 2 }],
};

const paymentFacet = {
  collected: [{ amount: 600, count: 3 }],
  byStatus: [
    { _id: "successful", count: 2 },
    { _id: "failed", count: 2 },
    { _id: "pending", count: 1 },
  ],
  trend: [{ _id: "2026-12-08", amount: 600 }],
};

const refundFacet = {
  completed: [{ amount: 100, count: 1 }],
  completedTrend: [{ _id: "2026-12-08", amount: 100 }],
  pending: [{ amount: 250, count: 1 }],
};

const populatedStubs = (overrides = {}) => [
  [
    User,
    "aggregate",
    (pipeline) => {
      const role = pipeline?.[0]?.$match?.role;
      if (role === USER_ROLES.PATIENT) {
        return aggregate([overrides.patient || patientFacet]);
      }
      if (role === USER_ROLES.DOCTOR) {
        return aggregate([overrides.doctor || doctorFacet]);
      }
      if (role === USER_ROLES.STAFF) {
        return aggregate([overrides.staff || staffFacet]);
      }
      return aggregate([{}]);
    },
  ],
  [StaffTask, "aggregate", () => aggregate([taskFacet])],
  [Appointment, "aggregate", () => aggregate([appointmentFacet])],
  [Invoice, "aggregate", () => aggregate([invoiceFacet])],
  [Payment, "aggregate", () => aggregate([paymentFacet])],
  [Refund, "aggregate", () => aggregate([refundFacet])],
  [
    StaffActivity,
    "find",
    () => chain(overrides.activity ?? [activityDoc()]),
  ],
  [StaffActivity, "countDocuments", async () => overrides.activityTotal ?? 1],
];

describe("Admin dashboard permissions and validation", () => {
  it("gives administrators a non-financial baseline by default", () => {
    assert.deepEqual(ADMIN_DEFAULT_PERMISSIONS, [
      ADMIN_PERMISSIONS.DASHBOARD_VIEW,
    ]);
    assert.equal(
      ADMIN_DEFAULT_PERMISSIONS.includes(ADMIN_PERMISSIONS.FINANCE_VIEW),
      false
    );
    assert.equal(
      ADMIN_DEFAULT_PERMISSIONS.includes(ADMIN_PERMISSIONS.ACTIVITY_VIEW),
      false
    );
    assert.equal(ADMIN_FULL_PERMISSIONS.includes(ADMIN_PERMISSIONS.FINANCE_VIEW), true);
  });

  it("validates bounded date ranges and day windows", () => {
    const validWindow = adminRangeQuerySchema.safeParse({ days: "30" });
    assert.equal(validWindow.success, true);
    assert.equal(validWindow.data.days, 30);

    const validRange = adminRangeQuerySchema.safeParse({
      from: "2026-12-01",
      to: "2026-12-08",
    });
    assert.equal(validRange.success, true);

    assert.equal(
      adminRangeQuerySchema.safeParse({ from: "2026-12-08" }).success,
      false
    );
    assert.equal(
      adminRangeQuerySchema.safeParse({
        from: "2026-12-08",
        to: "2026-12-01",
      }).success,
      false
    );
    assert.equal(
      adminRangeQuerySchema.safeParse({ days: "200" }).success,
      false
    );
    assert.equal(
      adminRangeQuerySchema.safeParse({
        from: "2026-01-01",
        to: "2026-06-01",
      }).success,
      false
    );
    assert.equal(
      adminRangeQuerySchema.safeParse({
        from: "2026-12-01",
        to: "2026-12-08",
        days: "30",
      }).success,
      false
    );
    assert.equal(
      adminRangeQuerySchema.safeParse({ unknown: "value" }).success,
      false
    );
  });

  it("validates activity pagination, category and range input", () => {
    const valid = adminActivityQuerySchema.safeParse({
      page: "2",
      limit: "10",
      category: "patient",
    });
    assert.equal(valid.success, true);
    assert.equal(valid.data.page, 2);
    assert.equal(valid.data.limit, 10);

    assert.equal(
      adminActivityQuerySchema.safeParse({ limit: "51" }).success,
      false
    );
    assert.equal(
      adminActivityQuerySchema.safeParse({ page: "0" }).success,
      false
    );
    assert.equal(
      adminActivityQuerySchema.safeParse({ category: "clinical_notes" })
        .success,
      false
    );
  });
});

describe("Admin dashboard aggregation", () => {
  it("counts patients, doctors, staff and appointments accurately", async () => {
    await withStubs(populatedStubs(), async () => {
      const data = await getAdminDashboard({
        permissions: ADMIN_FULL_PERMISSIONS,
        from: "2026-12-08",
        to: "2026-12-08",
      });

      assert.equal(data.statistics.totalPatients, 11);
      assert.equal(data.patients.active, 8);
      assert.equal(data.patients.inactive, 2);
      assert.equal(data.patients.pendingVerification, 1);
      assert.equal(data.patients.newInRange, 3);

      assert.equal(data.statistics.totalDoctors, 5);
      assert.equal(data.doctors.active, 4);
      assert.equal(data.doctors.bySpecialty[0].specialty, "Cardiology");
      assert.equal(data.doctors.bySpecialty[0].count, 3);

      assert.equal(data.statistics.totalStaff, 6);
      assert.equal(data.staff.active, 5);
      assert.equal(
        data.staff.byDepartment.find((item) => item.department === "nursing")
          .count,
        2
      );
      assert.equal(
        data.staff.byDepartment.find((item) => item.department === "unassigned")
          .count,
        1
      );
      assert.equal(data.staff.workload.openTasks, 5);
      assert.equal(data.staff.workload.overdueTasks, 1);
      assert.equal(data.staff.workload.completedInRange, 4);

      assert.equal(data.statistics.totalAppointments, 40);
      assert.equal(data.appointments.today, 3);
      assert.equal(data.appointments.upcoming, 6);
      assert.equal(data.appointments.rangeTotal, 20);
      assert.equal(data.appointments.byStatus.completed, 8);
      assert.equal(data.appointments.byStatus.noShow, 1);
      assert.equal(data.appointments.trend[0].count, 3);
    });
  });

  it("uses clinic timezone boundaries for appointment date filters", async () => {
    let appointmentPipeline;
    const stubs = [
      ...defaultStubs().filter(([object]) => object !== Appointment),
      [
        Appointment,
        "aggregate",
        (pipeline) => {
          appointmentPipeline = pipeline;
          return aggregate([appointmentFacet]);
        },
      ],
    ];

    await withStubs(stubs, async () => {
      await getAdminDashboard({
        permissions: ADMIN_DEFAULT_PERMISSIONS,
        from: "2026-12-08",
        to: "2026-12-08",
      });
    });

    const facets = appointmentPipeline[0].$facet;
    const range = facets.byStatus[0].$match.scheduledAt;
    assert.equal(range.$gte.toISOString(), "2026-12-07T18:30:00.000Z");
    assert.equal(range.$lt.toISOString(), "2026-12-08T18:30:00.000Z");
    assert.equal(
      facets.trend[1].$group._id.$dateToString.timezone,
      ADMIN_TIMEZONE
    );
  });

  it("calculates invoiced, collected, refunded, net and outstanding revenue", async () => {
    await withStubs(populatedStubs(), async () => {
      const revenue = await getAdminRevenueOverview({
        from: "2026-12-08",
        to: "2026-12-08",
      });

      assert.equal(revenue.currency, "INR");
      assert.equal(revenue.invoiced, 1000);
      assert.equal(revenue.collected, 600);
      assert.equal(revenue.refunded, 100);
      assert.equal(revenue.netCollected, 500);
      assert.equal(revenue.outstanding, 400);
      assert.equal(revenue.paymentsRecorded, 3);
      assert.equal(revenue.refundsCompleted, 1);
      assert.equal(revenue.pendingRefunds.amount, 250);
      assert.equal(revenue.pendingRefunds.count, 1);
      assert.equal(
        revenue.paymentStatusDistribution.find(
          (item) => item.status === "failed"
        ).count,
        2
      );
      assert.equal(revenue.trend[0].collected, 600);
      assert.equal(revenue.trend[0].refunded, 100);
      assert.equal(revenue.trend[0].net, 500);
    });
  });

  it("returns safe zeroed results for empty datasets", async () => {
    await withStubs(defaultStubs(), async () => {
      const data = await getAdminDashboard({
        permissions: ADMIN_FULL_PERMISSIONS,
        from: "2026-12-08",
        to: "2026-12-08",
      });

      assert.equal(data.statistics.totalPatients, 0);
      assert.equal(data.statistics.totalDoctors, 0);
      assert.equal(data.statistics.totalStaff, 0);
      assert.equal(data.statistics.totalAppointments, 0);
      assert.equal(data.appointments.trend.length, 1);
      assert.equal(data.appointments.trend[0].count, 0);
      assert.equal(data.revenue.invoiced, 0);
      assert.equal(data.revenue.netCollected, 0);
      assert.equal(data.revenue.trend.length, 1);
      assert.equal(data.revenue.trend[0].net, 0);
      assert.deepEqual(data.recentActivity, []);
    });
  });

  it("omits financial and audit data when permissions are absent", async () => {
    let revenueQueries = 0;

    await withStubs(
      [
        ...defaultStubs().filter(
          ([object]) => ![Invoice, Payment, Refund].includes(object)
        ),
        [
          Invoice,
          "aggregate",
          () => {
            revenueQueries += 1;
            return aggregate([{}]);
          },
        ],
      ],
      async () => {
        const data = await getAdminDashboard({
          permissions: ADMIN_DEFAULT_PERMISSIONS,
        });

        assert.equal(data.access.finance, false);
        assert.equal(data.access.activity, false);
        assert.equal(data.revenue, null);
        assert.deepEqual(data.recentActivity, []);
        assert.equal(revenueQueries, 0);
      }
    );
  });

  it("serializes operational activity without sensitive actor fields", () => {
    const serialized = serializeAdminActivity(activityDoc());

    assert.equal(serialized.id, ACTIVITY_ID);
    assert.equal(serialized.category, "patient");
    assert.equal(serialized.actor.id, STAFF_ID);
    assert.equal(serialized.actor.fullName, "Sam Staff");
    assert.equal(
      Object.keys(serialized.actor).sort().join(","),
      "designation,fullName,id,role"
    );
    assert.equal("email" in serialized.actor, false);
    assert.equal("phone" in serialized.actor, false);
    assert.equal("password" in serialized.actor, false);
    assert.equal(serialized.reference.type, "patient");
    assert.equal(serialized.reference.id, REFERENCE_ID);
  });

  it("paginates activity with a bounded result limit", async () => {
    await withStubs(
      [
        [StaffActivity, "find", () => chain([activityDoc()])],
        [StaffActivity, "countDocuments", async () => 21],
      ],
      async () => {
        const result = await getAdminActivity({
          page: 2,
          limit: 10,
          category: "patient",
        });

        assert.equal(result.activities.length, 1);
        assert.equal(result.activities[0].actor.fullName, "Sam Staff");
        assert.deepEqual(result.pagination, {
          page: 2,
          limit: 10,
          total: 21,
          pages: 3,
        });
        assert.equal(result.range, null);
      }
    );
  });
});

describe("Admin route authorization and cross-role access", () => {
  it("rejects unauthenticated requests", async () => {
    const response = await request(app).get("/api/v1/admin/dashboard");
    assert.equal(response.status, 401);
  });

  it("rejects non-admin roles", async () => {
    for (const user of [patientUser, doctorUser, staffUser]) {
      await withSession(user, async () => {
        const response = await request(app)
          .get("/api/v1/admin/dashboard")
          .set("Cookie", cookie);
        assert.equal(response.status, 403);
      });
    }
  });

  it("serves the operational dashboard to a default administrator without financial data", async () => {
    await withStubs(defaultStubs(), () =>
      withSession(adminUser(), async () => {
        const response = await request(app)
          .get("/api/v1/admin/dashboard")
          .set("Cookie", cookie);

        assert.equal(response.status, 200);
        assert.equal(response.body.data.access.dashboard, true);
        assert.equal(response.body.data.access.finance, false);
        assert.equal(response.body.data.access.activity, false);
        assert.equal(response.body.data.revenue, null);
        assert.deepEqual(response.body.data.recentActivity, []);
      })
    );
  });

  it("restricts revenue and activity endpoints without granular permissions", async () => {
    await withSession(adminUser(), async () => {
      const revenue = await request(app)
        .get("/api/v1/admin/dashboard/revenue")
        .set("Cookie", cookie);
      assert.equal(revenue.status, 403);

      const activity = await request(app)
        .get("/api/v1/admin/dashboard/activity")
        .set("Cookie", cookie);
      assert.equal(activity.status, 403);
    });
  });

  it("keeps each Phase 8.7 report behind its dedicated permission", async () => {
    await withSession(adminUser(), async () => {
      for (const path of [
        "/api/v1/admin/audit/activity",
        "/api/v1/admin/audit/clinical",
        "/api/v1/admin/audit/staff",
        "/api/v1/admin/audit/configuration",
        "/api/v1/admin/reports/appointments?from=2026-12-01&to=2026-12-08",
      ]) {
        const response = await request(app).get(path).set("Cookie", cookie);
        assert.equal(response.status, 403, path);
      }
    });
  });

  it("allows financial administrators to read revenue but not audit activity", async () => {
    await withStubs(defaultStubs(), () =>
      withSession(
        adminUser({
          adminPermissions: [
            ADMIN_PERMISSIONS.DASHBOARD_VIEW,
            ADMIN_PERMISSIONS.FINANCE_VIEW,
          ],
        }),
        async () => {
          const revenue = await request(app)
            .get("/api/v1/admin/dashboard/revenue")
            .set("Cookie", cookie);
          assert.equal(revenue.status, 200);
          assert.equal(revenue.body.data.invoiced, 0);

          const activity = await request(app)
            .get("/api/v1/admin/dashboard/activity")
            .set("Cookie", cookie);
          assert.equal(activity.status, 403);
        }
      )
    );
  });

  it("allows full administrators to read revenue and activity", async () => {
    await withStubs(populatedStubs(), () =>
      withSession(
        adminUser({ adminPermissions: ADMIN_FULL_PERMISSIONS }),
        async () => {
          const revenue = await request(app)
            .get("/api/v1/admin/dashboard/revenue")
            .set("Cookie", cookie);
          assert.equal(revenue.status, 200);
          assert.equal(revenue.body.data.netCollected, 500);

          const activity = await request(app)
            .get("/api/v1/admin/dashboard/activity")
            .set("Cookie", cookie);
          assert.equal(activity.status, 200);
          assert.equal(activity.body.data.activities.length, 1);

          const serialized = JSON.stringify(activity.body.data);
          assert.equal(serialized.includes("secret@example.test"), false);
          assert.equal(serialized.includes("+919999999999"), false);
          assert.equal(serialized.includes("hashed-secret"), false);
        }
      )
    );
  });

  it("returns validation errors for invalid range and activity filters", async () => {
    await withStubs(defaultStubs(), () =>
      withSession(
        adminUser({ adminPermissions: ADMIN_FULL_PERMISSIONS }),
        async () => {
          const invalidDays = await request(app)
            .get("/api/v1/admin/dashboard?days=200")
            .set("Cookie", cookie);
          assert.equal(invalidDays.status, 400);

          const incompleteRange = await request(app)
            .get("/api/v1/admin/dashboard?from=2026-12-08")
            .set("Cookie", cookie);
          assert.equal(incompleteRange.status, 400);

          const unknownKey = await request(app)
            .get("/api/v1/admin/dashboard?role=admin")
            .set("Cookie", cookie);
          assert.equal(unknownKey.status, 400);

          const invalidCategory = await request(app)
            .get("/api/v1/admin/dashboard/activity?category=clinical_notes")
            .set("Cookie", cookie);
          assert.equal(invalidCategory.status, 400);
        }
      )
    );
  });
});
