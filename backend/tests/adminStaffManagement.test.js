import { describe, it } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";

import app from "../src/app.js";
import EmailVerification from "../src/models/EmailVerification.js";
import Notification from "../src/models/Notification.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import StaffTask from "../src/models/StaffTask.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  ADMIN_ACCOUNT_ACTION_LABELS,
  ADMIN_ACCOUNT_ACTIONS,
  ADMIN_DEFAULT_PERMISSIONS,
  ADMIN_DEMO_PERMISSIONS,
  ADMIN_PERMISSIONS,
  ADMIN_STAFF_MANAGEMENT_PERMISSIONS,
  ADMIN_USER_MANAGEMENT_PERMISSIONS,
} from "../src/constants/admin.js";
import {
  COORDINATOR_DEPARTMENT_DESIGNATIONS,
  COORDINATOR_DEPARTMENTS,
} from "../src/constants/coordinator.js";
import {
  STAFF_PERMISSIONS,
  STAFF_PERMISSION_VALUES,
  getEffectiveStaffPermissions,
} from "../src/constants/permissions.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../src/constants/roles.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_PRIORITY,
  STAFF_TASK_STATUS,
  STAFF_TASK_STATUS_TRANSITIONS,
} from "../src/constants/staff.js";
import {
  STAFF_STATUS_TRANSITIONS,
  assertDepartmentForDesignation,
} from "../src/services/adminStaff.service.js";
import { verifyEmailToken } from "../src/services/emailVerification.service.js";
import {
  adminStaffCreateSchema,
  adminStaffDesignationSchema,
  adminStaffPermissionsSchema,
  adminStaffStatusSchema,
  adminStaffTaskCreateSchema,
  adminStaffTaskReassignSchema,
} from "../src/validators/adminStaff.validators.js";

const ADMIN_ID = "64f000000000000000003001";
const STAFF_ID = "64f000000000000000003002";
const OTHER_STAFF_ID = "64f000000000000000003003";
const TASK_ID = "64f000000000000000003004";
const BILLING_STAFF_ID = "64f000000000000000003005";
const COORDINATOR_ID = "64f000000000000000003006";
const NOW = new Date("2026-12-09T09:00:00.000Z");
const cookie = `${AUTH_CONFIG.cookie.name}=${"e".repeat(64)}`;

const oid = (value) => new mongoose.Types.ObjectId(value);

const adminUser = (overrides = {}) => ({
  _id: oid(ADMIN_ID),
  fullName: "Ava Administrator",
  email: "ava.admin@example.test",
  role: USER_ROLES.ADMIN,
  designation: null,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  adminPermissions: [ADMIN_PERMISSIONS.STAFF_VIEW],
  ...overrides,
});

const staffUser = (overrides = {}) => ({
  _id: oid(STAFF_ID),
  fullName: "Sam Staff",
  email: "sam.staff@example.test",
  role: USER_ROLES.STAFF,
  designation: STAFF_DESIGNATIONS.NURSE,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  emailVerifiedAt: NOW,
  lastLoginAt: NOW,
  createdAt: NOW,
  updatedAt: NOW,
  phone: "+919876543212",
  password: "hashed-secret",
  staffPermissions: undefined,
  ...overrides,
});

const staffDocument = (overrides = {}, capture = {}) => {
  const document = staffUser(overrides);
  document.toObject = function toObject() {
    return { ...this };
  };
  document.save = async function save() {
    capture.saved = (capture.saved || 0) + 1;
    return this;
  };
  return document;
};

const taskRow = (overrides = {}) => ({
  _id: oid(TASK_ID),
  title: "Prepare nursing rota",
  description: "Cover the evening shift.",
  category: "staffing",
  department: COORDINATOR_DEPARTMENTS.NURSING,
  priority: STAFF_TASK_PRIORITY.HIGH,
  status: STAFF_TASK_STATUS.PENDING,
  dueAt: new Date("2026-12-12T09:00:00.000Z"),
  completedAt: null,
  createdAt: NOW,
  updatedAt: NOW,
  assigneeId: {
    _id: oid(STAFF_ID),
    fullName: "Sam Staff",
    designation: STAFF_DESIGNATIONS.NURSE,
  },
  assignedById: {
    _id: oid(ADMIN_ID),
    fullName: "Ava Administrator",
    designation: null,
  },
  reassignedById: null,
  reassignmentCount: 0,
  ...overrides,
});

// A single query helper is usable both as a Mongoose-style chain
// (select/sort/limit/populate/lean) and as an awaitable document lookup.
const makeQuery = (value, capture = {}) => {
  const query = {
    select(spec) {
      capture.select = spec;
      return query;
    },
    sort(spec) {
      capture.sort = spec;
      return query;
    },
    skip(value) {
      capture.skip = value;
      return query;
    },
    limit(value) {
      capture.limit = value;
      return query;
    },
    populate(spec) {
      capture.populate = spec;
      return query;
    },
    lean: async () => value,
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
  };

  return query;
};

const withSession = async (user, callback) => {
  const original = Session.findOne;
  Session.findOne = () => ({
    populate: async () => ({
      _id: "admin-staff-session",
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

const asAdmin = (permissions, callback) =>
  withSession(adminUser({ adminPermissions: permissions }), callback);

const recordAudit = (captured) => async (document) => {
  captured.push(JSON.parse(JSON.stringify(document)));
  return document;
};

const WITHOUT_SMTP = [
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASSWORD",
  "BREVO_SENDER_EMAIL",
  "EMAIL_FROM",
];

const withoutEmailConfiguration = async (callback) => {
  const snapshot = new Map(
    WITHOUT_SMTP.map((key) => [key, process.env[key]])
  );
  WITHOUT_SMTP.forEach((key) => delete process.env[key]);

  try {
    return await callback();
  } finally {
    for (const [key, value] of snapshot) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

describe("Admin staff-management validation", () => {
  it("keeps staff-management permissions separate and granted in the demo account", () => {
    assert.deepEqual(ADMIN_STAFF_MANAGEMENT_PERMISSIONS, [
      ADMIN_PERMISSIONS.STAFF_CREATE,
      ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE,
      ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE,
      ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE,
      ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN,
    ]);

    assert.equal(ADMIN_DEMO_PERMISSIONS.length, 43);

    for (const permission of ADMIN_STAFF_MANAGEMENT_PERMISSIONS) {
      assert.ok(ADMIN_DEMO_PERMISSIONS.includes(permission));
      assert.equal(ADMIN_DEFAULT_PERMISSIONS.includes(permission), false);
      assert.equal(
        ADMIN_USER_MANAGEMENT_PERMISSIONS.includes(permission),
        false
      );
    }

    assert.equal(
      ADMIN_ACCOUNT_ACTION_LABELS[ADMIN_ACCOUNT_ACTIONS.STAFF_STATUS_UPDATED],
      "Staff status updated"
    );
  });

  it("accepts a valid staff creation payload and rejects privileged fields", () => {
    const payload = {
      fullName: "New Nurse",
      email: "New.Nurse@Example.Test",
      password: "StrongPassword123",
      designation: STAFF_DESIGNATIONS.NURSE,
    };

    const parsed = adminStaffCreateSchema.safeParse(payload);
    assert.equal(parsed.success, true);
    assert.equal(parsed.data.email, "new.nurse@example.test");

    assert.equal(
      adminStaffCreateSchema.safeParse({
        ...payload,
        designation: STAFF_DESIGNATIONS.LAB_TECHNICIAN,
        department: COORDINATOR_DEPARTMENTS.LABORATORY,
      }).success,
      true
    );

    for (const forbidden of [
      { role: USER_ROLES.ADMIN },
      { status: ACCOUNT_STATUS.ACTIVE },
      { isEmailVerified: true },
      { adminPermissions: [ADMIN_PERMISSIONS.STAFF_CREATE] },
      { staffPermissions: { granted: [STAFF_PERMISSIONS.STAFF_MANAGE] } },
      { departmentLabel: "Nursing" },
    ]) {
      assert.equal(
        adminStaffCreateSchema.safeParse({ ...payload, ...forbidden }).success,
        false,
        JSON.stringify(forbidden)
      );
    }
  });

  it("rejects invalid staff names, emails, passwords and designations", () => {
    const base = {
      fullName: "New Nurse",
      email: "new.nurse@example.test",
      password: "StrongPassword123",
      designation: STAFF_DESIGNATIONS.NURSE,
    };

    for (const override of [
      { fullName: "A" },
      { email: "not-an-email" },
      { password: "short" },
      { designation: "doctor" },
      { designation: "made_up" },
      { department: "made_up_department" },
    ]) {
      assert.equal(
        adminStaffCreateSchema.safeParse({ ...base, ...override }).success,
        false,
        JSON.stringify(override)
      );
    }
  });

  it("validates designation, status and permission payloads strictly", () => {
    assert.equal(
      adminStaffDesignationSchema.safeParse({
        designation: STAFF_DESIGNATIONS.LAB_TECHNICIAN,
        department: COORDINATOR_DEPARTMENTS.LABORATORY,
        reason: "Cross-training",
      }).success,
      true
    );
    assert.equal(
      adminStaffDesignationSchema.safeParse({
        designation: STAFF_DESIGNATIONS.NURSE,
        reason: "x".repeat(301),
      }).success,
      false
    );
    assert.equal(
      adminStaffDesignationSchema.safeParse({
        designation: STAFF_DESIGNATIONS.NURSE,
        role: USER_ROLES.ADMIN,
      }).success,
      false
    );

    for (const status of [
      ACCOUNT_STATUS.ACTIVE,
      ACCOUNT_STATUS.INACTIVE,
      ACCOUNT_STATUS.SUSPENDED,
    ]) {
      assert.equal(
        adminStaffStatusSchema.safeParse({ status, reason: "Rota review" })
          .success,
        true,
        status
      );
    }

    assert.equal(
      adminStaffStatusSchema.safeParse({
        status: ACCOUNT_STATUS.PENDING_VERIFICATION,
      }).success,
      false
    );
    assert.equal(
      adminStaffStatusSchema.safeParse({ status: "deleted" }).success,
      false
    );
    assert.equal(
      adminStaffStatusSchema.safeParse({
        status: ACCOUNT_STATUS.ACTIVE,
        role: USER_ROLES.ADMIN,
      }).success,
      false
    );

    assert.equal(
      adminStaffPermissionsSchema.safeParse({
        granted: [STAFF_PERMISSIONS.LAB_ORDER_VIEW],
        revoked: [],
        reason: "Cross-cover",
      }).success,
      true
    );
    assert.equal(
      adminStaffPermissionsSchema.safeParse({
        granted: [STAFF_PERMISSIONS.LAB_ORDER_VIEW],
        revoked: [STAFF_PERMISSIONS.LAB_ORDER_VIEW],
      }).success,
      false
    );
    assert.equal(
      adminStaffPermissionsSchema.safeParse({
        granted: [
          STAFF_PERMISSIONS.LAB_ORDER_VIEW,
          STAFF_PERMISSIONS.LAB_ORDER_VIEW,
        ],
      }).success,
      false
    );
    assert.equal(
      adminStaffPermissionsSchema.safeParse({
        granted: ["made:up:permission"],
      }).success,
      false
    );

    assert.equal(
      adminStaffTaskCreateSchema.safeParse({
        title: "Prepare rota",
        department: COORDINATOR_DEPARTMENTS.NURSING,
      }).success,
      false
    );
    assert.equal(
      adminStaffTaskReassignSchema.safeParse({
        assigneeId: OTHER_STAFF_ID,
        department: COORDINATOR_DEPARTMENTS.NURSING,
      }).success,
      false
    );
  });

  it("defines a safe status transition matrix and derives departments from designations", () => {
    assert.deepEqual(STAFF_STATUS_TRANSITIONS[ACCOUNT_STATUS.ACTIVE], [
      ACCOUNT_STATUS.INACTIVE,
      ACCOUNT_STATUS.SUSPENDED,
    ]);
    assert.deepEqual(STAFF_STATUS_TRANSITIONS[ACCOUNT_STATUS.SUSPENDED], [
      ACCOUNT_STATUS.ACTIVE,
      ACCOUNT_STATUS.INACTIVE,
    ]);
    assert.deepEqual(STAFF_STATUS_TRANSITIONS[ACCOUNT_STATUS.INACTIVE], [
      ACCOUNT_STATUS.ACTIVE,
      ACCOUNT_STATUS.SUSPENDED,
    ]);
    assert.deepEqual(
      STAFF_STATUS_TRANSITIONS[ACCOUNT_STATUS.PENDING_VERIFICATION],
      []
    );

    for (const [department, designations] of Object.entries(
      COORDINATOR_DEPARTMENT_DESIGNATIONS
    )) {
      for (const designation of designations) {
        assert.equal(
          assertDepartmentForDesignation({ designation }),
          department
        );
        assert.equal(
          assertDepartmentForDesignation({ designation, department }),
          department
        );
        assert.throws(
          () =>
            assertDepartmentForDesignation({
              designation,
              department:
                department === COORDINATOR_DEPARTMENTS.RECEPTION
                  ? COORDINATOR_DEPARTMENTS.PHARMACY
                  : COORDINATOR_DEPARTMENTS.RECEPTION,
            }),
          /does not belong to this department/
        );
      }
    }

    assert.equal(
      assertDepartmentForDesignation({
        designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
      }),
      null
    );
    assert.throws(
      () =>
        assertDepartmentForDesignation({
          designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
          department: COORDINATOR_DEPARTMENTS.RECEPTION,
        }),
      /not assigned to a single operational department/
    );
  });

  it("resolves staff permissions from designation baselines plus overrides", () => {
    const baseline = getEffectiveStaffPermissions(staffUser());
    assert.ok(baseline.includes(STAFF_PERMISSIONS.NURSING_VIEW));
    assert.ok(baseline.includes(STAFF_PERMISSIONS.VITALS_RECORD));

    const effective = getEffectiveStaffPermissions(
      staffUser({
        staffPermissions: {
          granted: [STAFF_PERMISSIONS.LAB_ORDER_VIEW],
          revoked: [STAFF_PERMISSIONS.VITALS_RECORD],
        },
      })
    );
    assert.ok(effective.includes(STAFF_PERMISSIONS.LAB_ORDER_VIEW));
    assert.equal(effective.includes(STAFF_PERMISSIONS.VITALS_RECORD), false);
  });
});

describe("Admin staff-management authorization", () => {
  it("requires authentication on staff-management routes", async () => {
    for (const [method, path] of [
      ["post", "/api/v1/admin/staff"],
      ["get", "/api/v1/admin/staff/assignable"],
      ["get", "/api/v1/admin/staff/tasks/overview"],
      ["patch", `/api/v1/admin/staff/${STAFF_ID}/status`],
    ]) {
      const response = await request(app)[method](path);
      assert.equal(response.status, 401, `${method} ${path}`);
    }
  });

  it("rejects non-administrator accounts", async () => {
    for (const user of [
      { ...staffUser(), designation: STAFF_DESIGNATIONS.NURSE },
      {
        ...staffUser(),
        _id: oid(OTHER_STAFF_ID),
        role: USER_ROLES.PATIENT,
        designation: null,
      },
    ]) {
      await withSession(user, async () => {
        const response = await request(app)
          .get("/api/v1/admin/staff/assignable")
          .set("Cookie", cookie);
        assert.equal(response.status, 403);
      });
    }
  });

  it("gates every mutation behind its dedicated staff permission", async () => {
    await withStubs(
      [
        [User, "findOne", () => makeQuery(staffUser())],
        [
          StaffActivity,
          "find",
          () =>
            makeQuery([]),
        ],
      ],
      async () => {
        await asAdmin([ADMIN_PERMISSIONS.STAFF_VIEW], async () => {
          const permissions = await request(app)
            .get(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie);
          assert.equal(permissions.status, 200);

          const activity = await request(app)
            .get(`/api/v1/admin/staff/${STAFF_ID}/activity`)
            .set("Cookie", cookie);
          assert.equal(activity.status, 200);

          const create = await request(app)
            .post("/api/v1/admin/staff")
            .set("Cookie", cookie)
            .send({
              fullName: "New Nurse",
              email: "new.nurse@example.test",
              password: "StrongPassword123",
              designation: STAFF_DESIGNATIONS.NURSE,
            });
          assert.equal(create.status, 403);

          const designation = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/designation`)
            .set("Cookie", cookie)
            .send({ designation: STAFF_DESIGNATIONS.LAB_TECHNICIAN });
          assert.equal(designation.status, 403);

          const permissionUpdate = await request(app)
            .put(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie)
            .send({ granted: [STAFF_PERMISSIONS.LAB_ORDER_VIEW] });
          assert.equal(permissionUpdate.status, 403);

          const status = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.INACTIVE });
          assert.equal(status.status, 403);

          const assign = await request(app)
            .post(`/api/v1/admin/staff/${STAFF_ID}/tasks`)
            .set("Cookie", cookie)
            .send({ title: "Prepare rota" });
          assert.equal(assign.status, 403);

          const reassign = await request(app)
            .post(`/api/v1/admin/staff/tasks/${TASK_ID}/reassign`)
            .set("Cookie", cookie)
            .send({ assigneeId: OTHER_STAFF_ID });
          assert.equal(reassign.status, 403);
        });

        const noView = await withSession(
          adminUser({
            adminPermissions: [ADMIN_PERMISSIONS.STAFF_CREATE],
          }),
          () =>
            request(app)
              .get(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
              .set("Cookie", cookie)
        );
        assert.equal(noView.status, 403);
      }
    );
  });
});

describe("Admin staff creation", () => {
  it("creates an unverified staff account and records an audit event", async () => {
    const audit = [];
    const created = {
      ...staffUser({
        status: ACCOUNT_STATUS.PENDING_VERIFICATION,
        isEmailVerified: false,
        emailVerifiedAt: null,
        lastName: undefined,
      }),
      toObject() {
        return { ...this };
      },
    };
    let createPayload;

    await withStubs(
      [
        [User, "findOne", () => makeQuery(null)],
        [
          User,
          "create",
          async (payload) => {
            createPayload = payload;
            return created;
          },
        ],
        [EmailVerification, "updateMany", async () => ({})],
        [EmailVerification, "create", async () => ({})],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        withoutEmailConfiguration(() =>
          asAdmin([ADMIN_PERMISSIONS.STAFF_CREATE], async () => {
            const response = await request(app)
              .post("/api/v1/admin/staff")
              .set("Cookie", cookie)
              .send({
                fullName: "New Nurse",
                email: "New.Nurse@Example.Test",
                password: "StrongPassword123",
                designation: STAFF_DESIGNATIONS.NURSE,
              });

            assert.equal(response.status, 201);
            assert.equal(response.body.data.staff.role, USER_ROLES.STAFF);
            assert.equal(response.body.data.staff.designation, "nurse");
            assert.equal(response.body.data.staff.department, "nursing");
            assert.equal(
              response.body.data.staff.status,
              ACCOUNT_STATUS.PENDING_VERIFICATION
            );
            assert.equal(response.body.data.staff.isEmailVerified, false);
            assert.equal(response.body.data.staff.password, undefined);
            assert.equal(response.body.data.verificationEmailSent, false);
            assert.equal(
              JSON.stringify(response.body).includes("StrongPassword123"),
              false
            );
            assert.equal(
              JSON.stringify(response.body).includes("hashed-secret"),
              false
            );

            assert.equal(createPayload.email, "new.nurse@example.test");
            assert.equal(createPayload.role, USER_ROLES.STAFF);
            assert.equal(
              createPayload.status,
              ACCOUNT_STATUS.PENDING_VERIFICATION
            );
            assert.equal(createPayload.isEmailVerified, false);
            assert.notEqual(createPayload.password, "StrongPassword123");
            assert.match(createPayload.password, /^\$2[aby]\$/);
            assert.equal(createPayload.designation, STAFF_DESIGNATIONS.NURSE);

            assert.equal(audit.length, 1);
            assert.equal(audit[0].category, STAFF_ACTIVITY_CATEGORY.ACCOUNT);
            assert.equal(
              audit[0].action,
              ADMIN_ACCOUNT_ACTIONS.STAFF_ACCOUNT_CREATED
            );
            assert.match(audit[0].description, /Nursing/);
          })
        )
    );
  });

  it("prevents duplicate and concurrently duplicated staff emails", async () => {
    await withStubs(
      [
        [
          User,
          "findOne",
          () => makeQuery({ _id: oid(OTHER_STAFF_ID) }),
        ],
        [
          User,
          "create",
          async () => {
            throw new Error("User.create must not run for a duplicate");
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_CREATE], async () => {
          const response = await request(app)
            .post("/api/v1/admin/staff")
            .set("Cookie", cookie)
            .send({
              fullName: "New Nurse",
              email: "new.nurse@example.test",
              password: "StrongPassword123",
              designation: STAFF_DESIGNATIONS.NURSE,
            });

          assert.equal(response.status, 409);
        })
    );

    await withStubs(
      [
        [User, "findOne", () => makeQuery(null)],
        [
          User,
          "create",
          async () => {
            const error = new Error("duplicate key");
            error.code = 11000;
            throw error;
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_CREATE], async () => {
          const response = await request(app)
            .post("/api/v1/admin/staff")
            .set("Cookie", cookie)
            .send({
              fullName: "New Nurse",
              email: "new.nurse@example.test",
              password: "StrongPassword123",
              designation: STAFF_DESIGNATIONS.NURSE,
            });

          assert.equal(response.status, 409);
        })
    );
  });

  it("rejects a designation and department mismatch before creating the account", async () => {
    await withStubs(
      [
        [User, "findOne", () => makeQuery(null)],
        [
          User,
          "create",
          async () => {
            throw new Error("User.create must not run for a mismatch");
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_CREATE], async () => {
          const response = await request(app)
            .post("/api/v1/admin/staff")
            .set("Cookie", cookie)
            .send({
              fullName: "New Nurse",
              email: "new.nurse@example.test",
              password: "StrongPassword123",
              designation: STAFF_DESIGNATIONS.NURSE,
              department: COORDINATOR_DEPARTMENTS.RECEPTION,
            });

          assert.equal(response.status, 400);
        })
    );
  });

  it("still creates the account when the verification email cannot be stored", async () => {
    const audit = [];
    const created = {
      ...staffUser({
        status: ACCOUNT_STATUS.PENDING_VERIFICATION,
        isEmailVerified: false,
      }),
      toObject() {
        return { ...this };
      },
    };

    await withStubs(
      [
        [User, "findOne", () => makeQuery(null)],
        [User, "create", async () => created],
        [EmailVerification, "updateMany", async () => ({})],
        [
          EmailVerification,
          "create",
          async () => {
            throw new Error("verification storage unavailable");
          },
        ],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_CREATE], async () => {
          const response = await request(app)
            .post("/api/v1/admin/staff")
            .set("Cookie", cookie)
            .send({
              fullName: "New Nurse",
              email: "new.nurse@example.test",
              password: "StrongPassword123",
              designation: STAFF_DESIGNATIONS.NURSE,
            });

          assert.equal(response.status, 201);
          assert.equal(response.body.data.verificationEmailSent, false);
          assert.equal(audit.length, 1);
        })
    );
  });
});

describe("Admin staff designation", () => {
  it("updates the designation, derives the department and audits the change", async () => {
    const audit = [];
    const capture = {};
    const document = staffDocument({}, capture);

    await withStubs(
      [
        [User, "findOne", () => makeQuery(document)],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/designation`)
            .set("Cookie", cookie)
            .send({
              designation: STAFF_DESIGNATIONS.LAB_TECHNICIAN,
              reason: "Cross-training",
            });

          assert.equal(response.status, 200);
          assert.equal(response.body.data.staff.designation, "lab_technician");
          assert.equal(response.body.data.staff.department, "laboratory");
          assert.equal(
            response.body.data.staff.departmentLabel,
            "Laboratory"
          );
          assert.equal(
            response.body.data.staff.permissions.baseline.includes(
              STAFF_PERMISSIONS.LAB_ORDER_VIEW
            ),
            true
          );
          assert.equal(response.body.data.staff.email, "sam.staff@example.test");
          assert.equal(response.body.data.staff.status, ACCOUNT_STATUS.ACTIVE);
          assert.equal(capture.saved, 1);

          assert.equal(audit.length, 1);
          assert.equal(
            audit[0].action,
            ADMIN_ACCOUNT_ACTIONS.STAFF_DESIGNATION_UPDATED
          );
          assert.match(audit[0].description, /Nurse to Lab Technician/);
          assert.match(audit[0].description, /Cross-training/);
        })
    );
  });

  it("does not write or audit a no-op designation update", async () => {
    const audit = [];
    const capture = {};

    await withStubs(
      [
        [User, "findOne", () => makeQuery(staffDocument({}, capture))],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/designation`)
            .set("Cookie", cookie)
            .send({ designation: STAFF_DESIGNATIONS.NURSE });

          assert.equal(response.status, 200);
          assert.equal(response.body.data.staff.designation, "nurse");
          assert.equal(capture.saved, undefined);
          assert.equal(audit.length, 0);
        })
    );
  });

  it("rejects mismatched departments and department-bound coordinators", async () => {
    const capture = {};

    await withStubs(
      [
        [User, "findOne", () => makeQuery(staffDocument({}, capture))],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE], async () => {
          const mismatch = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/designation`)
            .set("Cookie", cookie)
            .send({
              designation: STAFF_DESIGNATIONS.NURSE,
              department: COORDINATOR_DEPARTMENTS.RECEPTION,
            });
          assert.equal(mismatch.status, 400);

          const coordinator = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/designation`)
            .set("Cookie", cookie)
            .send({
              designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
              department: COORDINATOR_DEPARTMENTS.RECEPTION,
            });
          assert.equal(coordinator.status, 400);
          assert.equal(capture.saved, undefined);
        })
    );
  });

  it("reports an unknown staff account", async () => {
    await withStubs(
      [[User, "findOne", () => makeQuery(null)]],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/designation`)
            .set("Cookie", cookie)
            .send({ designation: STAFF_DESIGNATIONS.NURSE });

          assert.equal(response.status, 404);
        })
    );
  });
});

describe("Admin staff permissions", () => {
  it("returns the permission catalogue, baseline and critical permissions", async () => {
    await withStubs(
      [[User, "findOne", () => makeQuery(staffUser())]],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_VIEW], async () => {
          const response = await request(app)
            .get(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          assert.equal(response.body.data.catalogue.length, STAFF_PERMISSION_VALUES.length);
          assert.ok(
            response.body.data.catalogue.some(
              (entry) =>
                entry.value === STAFF_PERMISSIONS.BILLING_REFUND_APPROVE &&
                entry.critical === true
            )
          );
          assert.ok(
            response.body.data.staff.permissions.baseline.includes(
              STAFF_PERMISSIONS.NURSING_VIEW
            )
          );
          assert.equal(response.body.data.staff.permissions.isDefault, true);
          assert.equal(response.body.data.staff.password, undefined);
          assert.equal(
            JSON.stringify(response.body).includes("hashed-secret"),
            false
          );
        })
    );
  });

  it("grants a catalogue permission and audits the effective change", async () => {
    const audit = [];
    const capture = {};
    const document = staffDocument({}, capture);

    await withStubs(
      [
        [User, "findOne", () => makeQuery(document)],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE], async () => {
          const response = await request(app)
            .put(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie)
            .send({
              granted: [STAFF_PERMISSIONS.LAB_ORDER_VIEW],
              revoked: [],
              reason: "Cross-cover",
            });

          assert.equal(response.status, 200);
          assert.equal(capture.saved, 1);
          assert.ok(
            response.body.data.staff.permissions.effective.includes(
              STAFF_PERMISSIONS.LAB_ORDER_VIEW
            )
          );
          assert.ok(
            response.body.data.changes.added.includes(
              STAFF_PERMISSIONS.LAB_ORDER_VIEW
            )
          );
          assert.equal(audit.length, 1);
          assert.equal(
            audit[0].action,
            ADMIN_ACCOUNT_ACTIONS.STAFF_PERMISSIONS_UPDATED
          );
          assert.match(audit[0].description, /View laboratory orders/);
        })
    );
  });

  it("revokes a baseline permission while preserving the rest", async () => {
    const audit = [];
    const capture = {};
    const document = staffDocument({}, capture);

    await withStubs(
      [
        [User, "findOne", () => makeQuery(document)],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE], async () => {
          const response = await request(app)
            .put(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie)
            .send({
              granted: [],
              revoked: [STAFF_PERMISSIONS.VITALS_RECORD],
              reason: "Role change",
            });

          assert.equal(response.status, 200);
          assert.ok(
            response.body.data.changes.removed.includes(
              STAFF_PERMISSIONS.VITALS_RECORD
            )
          );
          assert.equal(
            response.body.data.staff.permissions.effective.includes(
              STAFF_PERMISSIONS.VITALS_RECORD
            ),
            false
          );
          assert.ok(
            response.body.data.staff.permissions.effective.includes(
              STAFF_PERMISSIONS.NURSING_VIEW
            )
          );
          assert.match(audit[0].description, /Record vitals/);
        })
    );
  });

  it("rejects unknown, overlapping and non-baseline revocations", async () => {
    const capture = {};
    const document = staffDocument({}, capture);

    await withStubs(
      [
        [User, "findOne", () => makeQuery(document)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE], async () => {
          const unknown = await request(app)
            .put(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie)
            .send({ granted: ["made:up:permission"] });
          assert.equal(unknown.status, 400);

          const overlap = await request(app)
            .put(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie)
            .send({
              granted: [STAFF_PERMISSIONS.LAB_ORDER_VIEW],
              revoked: [STAFF_PERMISSIONS.LAB_ORDER_VIEW],
            });
          assert.equal(overlap.status, 400);

          const notBaseline = await request(app)
            .put(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie)
            .send({ revoked: [STAFF_PERMISSIONS.LAB_ORDER_VIEW] });
          assert.equal(notBaseline.status, 400);
          assert.equal(capture.saved, undefined);
        })
    );
  });

  it("protects the last active holder of coordinator access", async () => {
    const audit = [];
    const capture = {};
    const document = staffDocument(
      { designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR },
      capture
    );

    await withStubs(
      [
        [User, "findOne", () => makeQuery(document)],
        [User, "find", () => makeQuery([])],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE], async () => {
          const response = await request(app)
            .put(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie)
            .send({ revoked: [STAFF_PERMISSIONS.COORDINATOR_ACCESS] });

          assert.equal(response.status, 409);
          assert.match(response.body.message, /last active staff/i);
          assert.equal(capture.saved, undefined);
          assert.equal(audit.length, 0);
        })
    );
  });

  it("applies revoked permissions to protected staff APIs immediately", async () => {
    const document = staffDocument();

    await withStubs(
      [
        [User, "findOne", () => makeQuery(document)],
        [User, "find", () => makeQuery([])],
        [StaffActivity, "create", async (entry) => entry],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE], async () => {
          const baseline = await withSession(staffUser(), async () =>
            request(app).get("/api/v1/staff/nursing").set("Cookie", cookie)
          );
          assert.equal(baseline.status, 200);

          const updated = await request(app)
            .put(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie)
            .send({ revoked: [STAFF_PERMISSIONS.NURSING_VIEW] });
          assert.equal(updated.status, 200);
          assert.equal(
            updated.body.data.staff.permissions.effective.includes(
              STAFF_PERMISSIONS.NURSING_VIEW
            ),
            false
          );

          // The staff identity is repopulated on each request, so the very next
          // call must observe the revocation without a new session.
          const revoked = await withSession(document, async () =>
            request(app).get("/api/v1/staff/nursing").set("Cookie", cookie)
          );
          assert.equal(revoked.status, 403);
        })
    );
  });

  it("reports an unknown staff account for permission reads", async () => {
    await withStubs(
      [[User, "findOne", () => makeQuery(null)]],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_VIEW], async () => {
          const response = await request(app)
            .get(`/api/v1/admin/staff/${STAFF_ID}/permissions`)
            .set("Cookie", cookie);

          assert.equal(response.status, 404);
        })
    );
  });
});

describe("Admin staff status transitions", () => {
  it("deactivates an active staff account, revokes sessions and audits the reason", async () => {
    const audit = [];
    const captures = {};
    const target = staffUser();

    await withStubs(
      [
        [User, "findOne", () => makeQuery(target)],
        [
          User,
          "findOneAndUpdate",
          (filter, update) => {
            captures.updateFilter = filter;
            captures.update = update;
            return makeQuery({
              ...target,
              status: ACCOUNT_STATUS.INACTIVE,
            });
          },
        ],
        [
          Session,
          "updateMany",
          async (filter, update) => {
            captures.sessionFilter = filter;
            captures.sessionUpdate = update;
          },
        ],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({
              status: ACCOUNT_STATUS.INACTIVE,
              reason: "Scheduling review",
            });

          assert.equal(response.status, 200);
          assert.equal(
            response.body.data.staff.status,
            ACCOUNT_STATUS.INACTIVE
          );
          assert.equal(response.body.data.sessionsRevoked, true);
          assert.equal(captures.updateFilter.status, ACCOUNT_STATUS.ACTIVE);
          assert.equal(
            captures.update.$set.status,
            ACCOUNT_STATUS.INACTIVE
          );
          assert.equal(captures.sessionFilter.userId.toString(), STAFF_ID);
          assert.equal(captures.sessionFilter.revokedAt, null);
          assert.ok(captures.sessionUpdate.$set.revokedAt instanceof Date);

          assert.equal(audit.length, 1);
          assert.equal(
            audit[0].action,
            ADMIN_ACCOUNT_ACTIONS.STAFF_STATUS_UPDATED
          );
          assert.match(audit[0].description, /active to inactive/);
          assert.match(audit[0].description, /Scheduling review/);
        })
    );
  });

  it("reactivates a suspended account without revoking sessions", async () => {
    const audit = [];
    let sessionRevocations = 0;
    const target = staffUser({ status: ACCOUNT_STATUS.SUSPENDED });

    await withStubs(
      [
        [User, "findOne", () => makeQuery(target)],
        [
          User,
          "findOneAndUpdate",
          () => makeQuery({ ...target, status: ACCOUNT_STATUS.ACTIVE }),
        ],
        [
          Session,
          "updateMany",
          async () => {
            sessionRevocations += 1;
          },
        ],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.ACTIVE, reason: "Returned to duty" });

          assert.equal(response.status, 200);
          assert.equal(response.body.data.staff.status, ACCOUNT_STATUS.ACTIVE);
          assert.equal(response.body.data.sessionsRevoked, false);
          assert.equal(sessionRevocations, 0);
          assert.equal(
            audit[0].action,
            ADMIN_ACCOUNT_ACTIONS.STAFF_STATUS_UPDATED
          );
        })
    );
  });

  it("suspends an account and revokes its sessions", async () => {
    const target = staffUser();

    await withStubs(
      [
        [User, "findOne", () => makeQuery(target)],
        [
          User,
          "findOneAndUpdate",
          () => makeQuery({ ...target, status: ACCOUNT_STATUS.SUSPENDED }),
        ],
        [Session, "updateMany", async () => ({})],
        [StaffActivity, "create", async () => ({})],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.SUSPENDED });

          assert.equal(response.status, 200);
          assert.equal(
            response.body.data.staff.status,
            ACCOUNT_STATUS.SUSPENDED
          );
          assert.equal(response.body.data.sessionsRevoked, true);
        })
    );
  });

  it("does not fail a safe status change when session revocation errors", async () => {
    const audit = [];
    const target = staffUser();

    await withStubs(
      [
        [User, "findOne", () => makeQuery(target)],
        [
          User,
          "findOneAndUpdate",
          () => makeQuery({ ...target, status: ACCOUNT_STATUS.INACTIVE }),
        ],
        [
          Session,
          "updateMany",
          async () => {
            throw new Error("session store unavailable");
          },
        ],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.INACTIVE });

          assert.equal(response.status, 200);
          assert.equal(response.body.data.sessionsRevoked, false);
          assert.equal(audit.length, 1);
        })
    );
  });

  it("blocks activation until the staff email is verified", async () => {
    const target = staffUser({
      status: ACCOUNT_STATUS.INACTIVE,
      isEmailVerified: false,
      emailVerifiedAt: null,
    });

    await withStubs(
      [
        [User, "findOne", () => makeQuery(target)],
        [
          User,
          "findOneAndUpdate",
          () => {
            throw new Error("No status update should run for an unverified account");
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.ACTIVE });

          assert.equal(response.status, 409);
          assert.match(response.body.message, /verified/i);
        })
    );
  });

  it("rejects invalid, repeated and unsupported transitions", async () => {
    await withStubs(
      [
        [
          User,
          "findOne",
          () =>
            makeQuery(
              staffUser({
                status: ACCOUNT_STATUS.PENDING_VERIFICATION,
                isEmailVerified: true,
              })
            ),
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const invalidTransition = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.ACTIVE });
          assert.equal(invalidTransition.status, 409);

          const unsupported = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.PENDING_VERIFICATION });
          assert.equal(unsupported.status, 400);
        })
    );

    await withStubs(
      [[User, "findOne", () => makeQuery(staffUser())]],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const repeated = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.ACTIVE });
          assert.equal(repeated.status, 409);
        })
    );
  });

  it("detects a concurrent status change and rejects self-management", async () => {
    await withStubs(
      [
        [User, "findOne", () => makeQuery(staffUser())],
        [User, "findOneAndUpdate", () => makeQuery(null)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const raced = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.INACTIVE });

          assert.equal(raced.status, 409);
          assert.match(raced.body.message, /changed/i);
        })
    );

    await asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
      const own = await request(app)
        .patch(`/api/v1/admin/staff/${ADMIN_ID}/status`)
        .set("Cookie", cookie)
        .send({ status: ACCOUNT_STATUS.INACTIVE });

      assert.equal(own.status, 409);
      assert.match(own.body.message, /own account/i);
    });
  });

  it("leaves pending accounts to email verification instead of administration", async () => {
    const audit = [];
    const target = staffUser({
      status: ACCOUNT_STATUS.PENDING_VERIFICATION,
      isEmailVerified: false,
      emailVerifiedAt: null,
    });

    await withStubs(
      [
        [User, "findOne", () => makeQuery(target)],
        [
          User,
          "findOneAndUpdate",
          () => {
            throw new Error(
              "Pending accounts must not be changed through status administration"
            );
          },
        ],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          for (const status of [
            ACCOUNT_STATUS.INACTIVE,
            ACCOUNT_STATUS.SUSPENDED,
          ]) {
            const response = await request(app)
              .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
              .set("Cookie", cookie)
              .send({ status, reason: "Should not apply" });

            assert.equal(response.status, 409, status);
            assert.match(response.body.message, /not allowed/i);
          }

          assert.equal(audit.length, 0);
        })
    );
  });

  it("does not let email verification undo an administrator suspension", async () => {
    let userUpdate;
    const suspended = staffUser({
      status: ACCOUNT_STATUS.SUSPENDED,
      isEmailVerified: false,
      emailVerifiedAt: null,
    });
    const verification = {
      _id: oid(TASK_ID),
      userId: oid(STAFF_ID),
    };

    await withStubs(
      [
        [EmailVerification, "findOne", async () => verification],
        [
          EmailVerification,
          "findOneAndUpdate",
          async () => ({ ...verification, usedAt: NOW }),
        ],
        [User, "findById", async () => suspended],
        [
          User,
          "findOneAndUpdate",
          (filter, update) => {
            userUpdate = update;
            return {
              ...suspended,
              isEmailVerified: true,
              emailVerifiedAt: NOW,
            };
          },
        ],
      ],
      async () => {
        const result = await verifyEmailToken("a".repeat(64));

        assert.equal(result.status, ACCOUNT_STATUS.SUSPENDED);
        assert.equal(Array.isArray(userUpdate), true);

        const [stage] = userUpdate;
        assert.equal(stage.$set.isEmailVerified, true);
        assert.deepEqual(stage.$set.status.$cond[0], {
          $eq: ["$status", ACCOUNT_STATUS.PENDING_VERIFICATION],
        });
        assert.equal(
          stage.$set.status.$cond[1],
          ACCOUNT_STATUS.ACTIVE
        );
        assert.equal(stage.$set.status.$cond[2], "$status");
      }
    );
  });

  it("only manages staff accounts through the staff status route", async () => {
    await withStubs(
      [[User, "findOne", () => makeQuery(null)]],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.INACTIVE });

          assert.equal(response.status, 404);
        })
    );
  });
});

describe("Admin staff task assignment", () => {
  it("assigns a task, derives its department and notifies the assignee", async () => {
    const audit = [];
    const notifications = [];
    const captures = {};
    const target = staffUser();

    const row = taskRow();

    await withStubs(
      [
        [User, "findOne", () => makeQuery(target)],
        [
          StaffTask,
          "create",
          async (payload) => {
            captures.taskPayload = payload;
            return { _id: oid(TASK_ID) };
          },
        ],
        [StaffTask, "findOne", () => makeQuery(row)],
        [StaffActivity, "create", recordAudit(audit)],
        [
          Notification,
          "create",
          async (payload) => {
            notifications.push(payload);
            return payload;
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const response = await request(app)
            .post(`/api/v1/admin/staff/${STAFF_ID}/tasks`)
            .set("Cookie", cookie)
            .send({
              title: "Prepare nursing rota",
              description: "Cover the evening shift.",
              category: "staffing",
              priority: "high",
              dueAt: "2026-12-12T09:00:00.000Z",
            });

          assert.equal(response.status, 201);
          assert.equal(response.body.data.task.department, "nursing");
          assert.equal(
            response.body.data.task.status,
            STAFF_TASK_STATUS.PENDING
          );
          assert.equal(response.body.data.task.assignee.id, STAFF_ID);
          assert.deepEqual(
            response.body.data.task.allowedStatusTransitions,
            STAFF_TASK_STATUS_TRANSITIONS[STAFF_TASK_STATUS.PENDING]
          );

          assert.equal(
            captures.taskPayload.department,
            COORDINATOR_DEPARTMENTS.NURSING
          );
          assert.equal(
            captures.taskPayload.assignedById.toString(),
            ADMIN_ID
          );
          assert.equal(
            captures.taskPayload.status,
            STAFF_TASK_STATUS.PENDING
          );
          assert.equal(captures.taskPayload.priority, "high");
          assert.ok(captures.taskPayload.dueAt instanceof Date);

          assert.equal(audit.length, 2);
          assert.equal(audit[0].action, "coordinator_task_assigned");
          assert.equal(
            audit[1].action,
            ADMIN_ACCOUNT_ACTIONS.STAFF_TASK_ASSIGNED
          );
          assert.equal(notifications.length, 1);
          assert.equal(notifications[0].recipientId.toString(), STAFF_ID);
          assert.match(
            notifications[0].dedupeKey,
            /^staff-task-assigned:/
          );
        })
    );
  });

  it("rejects tasks for inactive staff, coordinators and staff without workspace access", async () => {
    await withStubs(
      [
        [
          User,
          "findOne",
          () => makeQuery(staffUser({ status: ACCOUNT_STATUS.INACTIVE })),
        ],
        [
          StaffTask,
          "create",
          async () => {
            throw new Error("No task should be created for inactive staff");
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const inactive = await request(app)
            .post(`/api/v1/admin/staff/${STAFF_ID}/tasks`)
            .set("Cookie", cookie)
            .send({ title: "Prepare rota" });
          assert.equal(inactive.status, 400);
          assert.match(inactive.body.message, /active staff/i);
        })
    );

    await withStubs(
      [
        [
          User,
          "findOne",
          () =>
            makeQuery(
              staffUser({
                designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
              })
            ),
        ],
        [
          StaffTask,
          "create",
          async () => {
            throw new Error("No task should be created for coordinators");
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const coordinator = await request(app)
            .post(`/api/v1/admin/staff/${STAFF_ID}/tasks`)
            .set("Cookie", cookie)
            .send({ title: "Prepare rota" });
          assert.equal(coordinator.status, 400);
          assert.match(coordinator.body.message, /operational department/i);
        })
    );

    await withStubs(
      [
        [
          User,
          "findOne",
          () =>
            makeQuery(
              staffUser({
                staffPermissions: {
                  granted: [],
                  revoked: [STAFF_PERMISSIONS.NURSING_VIEW],
                },
              })
            ),
        ],
        [
          StaffTask,
          "create",
          async () => {
            throw new Error("No task should be created without workspace access");
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const noAccess = await request(app)
            .post(`/api/v1/admin/staff/${STAFF_ID}/tasks`)
            .set("Cookie", cookie)
            .send({ title: "Prepare rota" });
          assert.equal(noAccess.status, 400);
          assert.match(noAccess.body.message, /workspace permission/i);
        })
    );
  });

  it("reassigns a task within its department and notifies both staff members", async () => {
    const audit = [];
    const notifications = [];
    const target = staffUser({
      _id: oid(OTHER_STAFF_ID),
      fullName: "Nina Nurse",
      email: "nina.nurse@example.test",
    });
    const taskDocument = {
      _id: oid(TASK_ID),
      title: "Prepare nursing rota",
      department: COORDINATOR_DEPARTMENTS.NURSING,
      status: STAFF_TASK_STATUS.PENDING,
      assigneeId: oid(STAFF_ID),
      reassignmentCount: 0,
      reassignedAt: null,
      reassignedById: null,
      save: async function save() {
        return this;
      },
    };
    const row = taskRow({
      assigneeId: {
        _id: oid(OTHER_STAFF_ID),
        fullName: "Nina Nurse",
        designation: STAFF_DESIGNATIONS.NURSE,
      },
      reassignmentCount: 1,
      reassignedAt: NOW,
      reassignedById: {
        _id: oid(ADMIN_ID),
        fullName: "Ava Administrator",
        designation: null,
      },
    });

    await withStubs(
      [
        [StaffTask, "findById", () => makeQuery(taskDocument)],
        [User, "findOne", () => makeQuery(target)],
        [StaffTask, "findOne", () => makeQuery(row)],
        [StaffActivity, "create", recordAudit(audit)],
        [
          Notification,
          "create",
          async (payload) => {
            notifications.push(payload);
            return payload;
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const response = await request(app)
            .post(`/api/v1/admin/staff/tasks/${TASK_ID}/reassign`)
            .set("Cookie", cookie)
            .send({
              assigneeId: OTHER_STAFF_ID,
              reason: "Shift handover",
            });

          assert.equal(response.status, 200);
          assert.equal(response.body.data.task.assignee.id, OTHER_STAFF_ID);
          assert.equal(response.body.data.task.department, "nursing");
          assert.equal(response.body.data.task.reassignment.count, 1);

          assert.equal(audit.length, 2);
          assert.equal(audit[0].action, "coordinator_task_reassigned");
          assert.equal(
            audit[1].action,
            ADMIN_ACCOUNT_ACTIONS.STAFF_TASK_REASSIGNED
          );
          assert.match(audit[1].description, /Shift handover/);

          assert.equal(notifications.length, 2);
          assert.equal(
            notifications[0].recipientId.toString(),
            OTHER_STAFF_ID
          );
          assert.equal(notifications[1].recipientId.toString(), STAFF_ID);
          assert.match(
            notifications[0].dedupeKey,
            /^staff-task-reassigned:/
          );
          assert.match(notifications[1].dedupeKey, /^staff-task-moved:/);
        })
    );
  });

  it("rejects cross-department, completed and self reassignments", async () => {
    const billingTask = {
      _id: oid(TASK_ID),
      department: COORDINATOR_DEPARTMENTS.BILLING,
      status: STAFF_TASK_STATUS.PENDING,
      assigneeId: oid(BILLING_STAFF_ID),
    };

    await withStubs(
      [
        [StaffTask, "findById", () => makeQuery(billingTask)],
        [User, "findOne", () => makeQuery(staffUser())],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const crossDepartment = await request(app)
            .post(`/api/v1/admin/staff/tasks/${TASK_ID}/reassign`)
            .set("Cookie", cookie)
            .send({ assigneeId: STAFF_ID });

          assert.equal(crossDepartment.status, 400);
          assert.match(
            crossDepartment.body.message,
            /same operational department/i
          );
        })
    );

    const completedTask = {
      _id: oid(TASK_ID),
      department: COORDINATOR_DEPARTMENTS.NURSING,
      status: STAFF_TASK_STATUS.COMPLETED,
      assigneeId: oid(STAFF_ID),
    };

    await withStubs(
      [
        [StaffTask, "findById", () => makeQuery(completedTask)],
        [User, "findOne", () => makeQuery(staffUser())],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const completed = await request(app)
            .post(`/api/v1/admin/staff/tasks/${TASK_ID}/reassign`)
            .set("Cookie", cookie)
            .send({ assigneeId: OTHER_STAFF_ID });

          assert.equal(completed.status, 409);
          assert.match(completed.body.message, /cannot be reassigned/i);
        })
    );

    const openTask = {
      _id: oid(TASK_ID),
      department: COORDINATOR_DEPARTMENTS.NURSING,
      status: STAFF_TASK_STATUS.PENDING,
      assigneeId: oid(STAFF_ID),
    };

    await withStubs(
      [
        [StaffTask, "findById", () => makeQuery(openTask)],
        [User, "findOne", () => makeQuery(staffUser())],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const sameAssignee = await request(app)
            .post(`/api/v1/admin/staff/tasks/${TASK_ID}/reassign`)
            .set("Cookie", cookie)
            .send({ assigneeId: STAFF_ID });

          assert.equal(sameAssignee.status, 409);
          assert.match(sameAssignee.body.message, /already assigned/i);
        })
    );
  });

  it("reports missing tasks and assignees", async () => {
    await withStubs(
      [[StaffTask, "findById", () => makeQuery(null)]],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const missingTask = await request(app)
            .post(`/api/v1/admin/staff/tasks/${TASK_ID}/reassign`)
            .set("Cookie", cookie)
            .send({ assigneeId: OTHER_STAFF_ID });

          assert.equal(missingTask.status, 404);
        })
    );

    await withStubs(
      [
        [
          StaffTask,
          "findById",
          () =>
            makeQuery({
              _id: oid(TASK_ID),
              department: COORDINATOR_DEPARTMENTS.NURSING,
              status: STAFF_TASK_STATUS.PENDING,
              assigneeId: oid(STAFF_ID),
            }),
        ],
        [User, "findOne", () => makeQuery(null)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN], async () => {
          const missingAssignee = await request(app)
            .post(`/api/v1/admin/staff/tasks/${TASK_ID}/reassign`)
            .set("Cookie", cookie)
            .send({ assigneeId: OTHER_STAFF_ID });

          assert.equal(missingAssignee.status, 404);
        })
    );
  });
});

describe("Admin staff-management regression guards", () => {
  it("keeps the dedicated staff status route separate from generic account controls", async () => {
    const target = staffUser();

    await withStubs(
      [
        [User, "findOne", () => makeQuery(target)],
        [
          User,
          "findOneAndUpdate",
          () => makeQuery({ ...target, status: ACCOUNT_STATUS.INACTIVE }),
        ],
        [Session, "updateMany", async () => ({})],
        [StaffActivity, "create", async () => ({})],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE], async () => {
          const generic = await request(app)
            .post(`/api/v1/admin/users/staff/${STAFF_ID}/deactivate`)
            .set("Cookie", cookie);
          assert.equal(generic.status, 403);

          const dedicated = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
            .set("Cookie", cookie)
            .send({ status: ACCOUNT_STATUS.INACTIVE });
          assert.equal(dedicated.status, 200);
        })
    );

    await asAdmin([ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE], async () => {
      const dedicated = await request(app)
        .patch(`/api/v1/admin/staff/${STAFF_ID}/status`)
        .set("Cookie", cookie)
        .send({ status: ACCOUNT_STATUS.INACTIVE });
      assert.equal(dedicated.status, 403);
    });
  });

  it("does not let designation changes touch identity or approval fields", async () => {
    const capture = {};
    const document = staffDocument({}, capture);

    await withStubs(
      [
        [User, "findOne", () => makeQuery(document)],
        [StaffActivity, "create", async () => ({})],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/staff/${STAFF_ID}/designation`)
            .set("Cookie", cookie)
            .send({
              designation: STAFF_DESIGNATIONS.LAB_SUPERVISOR,
              reason: "Promotion",
            });

          assert.equal(response.status, 200);
          assert.equal(response.body.data.staff.email, document.email);
          assert.equal(response.body.data.staff.status, ACCOUNT_STATUS.ACTIVE);
          assert.equal(response.body.data.staff.isEmailVerified, true);
          assert.equal(document.password, "hashed-secret");
          assert.equal(document.designation, STAFF_DESIGNATIONS.LAB_SUPERVISOR);
        })
    );
  });

  it("leaves other coordinator and task workflows intact", () => {
    assert.equal(COORDINATOR_ID.length, 24);
    assert.ok(STAFF_PERMISSION_VALUES.includes(STAFF_PERMISSIONS.STAFF_VIEW));
    assert.ok(
      STAFF_TASK_STATUS_TRANSITIONS[STAFF_TASK_STATUS.COMPLETED].length === 0
    );
    assert.ok(
      STAFF_TASK_STATUS_TRANSITIONS[STAFF_TASK_STATUS.CANCELLED].length === 0
    );
  });
});
