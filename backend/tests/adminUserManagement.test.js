import { describe, it } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";

import app from "../src/app.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  ADMIN_ACCOUNT_ACTIONS,
  ADMIN_DEFAULT_PERMISSIONS,
  ADMIN_DEMO_PERMISSIONS,
  ADMIN_FULL_PERMISSIONS,
  ADMIN_PERMISSIONS,
} from "../src/constants/admin.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../src/constants/roles.js";
import { COORDINATOR_DEPARTMENTS } from "../src/constants/coordinator.js";
import { STAFF_ACTIVITY_CATEGORY } from "../src/constants/staff.js";
import { hashPassword } from "../src/services/password.service.js";
import {
  adminCreateUserSchema,
  adminUserDirectoryQuerySchema,
  adminUserParamsSchema,
} from "../src/validators/admin.validators.js";

const ADMIN_ID = "64f000000000000000001001";
const OTHER_ADMIN_ID = "64f000000000000000001002";
const PATIENT_ID = "64f000000000000000001003";
const DOCTOR_ID = "64f000000000000000001004";
const STAFF_ID = "64f000000000000000001005";
const ACTIVITY_ID = "64f000000000000000001006";
const NOW = new Date("2026-12-08T09:00:00.000Z");
const cookie = `${AUTH_CONFIG.cookie.name}=${"a".repeat(64)}`;

const oid = (value) => new mongoose.Types.ObjectId(value);

const adminUser = (overrides = {}) => ({
  _id: oid(ADMIN_ID),
  fullName: "Ava Administrator",
  email: "ava.admin@example.test",
  role: USER_ROLES.ADMIN,
  designation: null,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  adminPermissions: ADMIN_FULL_PERMISSIONS,
  ...overrides,
});

const patientUser = (overrides = {}) => ({
  _id: oid(PATIENT_ID),
  fullName: "Pat Patient",
  email: "pat.patient@example.test",
  role: USER_ROLES.PATIENT,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  emailVerifiedAt: NOW,
  createdAt: NOW,
  updatedAt: NOW,
  phone: "+919876543210",
  dateOfBirth: new Date("1990-02-28T00:00:00.000Z"),
  bloodGroup: "O+",
  password: "hashed-secret",
  emergencyContact: { name: "Private Person", phone: "+919111111111" },
  ...overrides,
});

const doctorUser = (overrides = {}) => ({
  _id: oid(DOCTOR_ID),
  fullName: "Dana Doctor",
  email: "dana.doctor@example.test",
  role: USER_ROLES.DOCTOR,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  emailVerifiedAt: NOW,
  createdAt: NOW,
  updatedAt: NOW,
  phone: "+919876543211",
  password: "hashed-secret",
  doctorProfile: {
    designation: "Consultant",
    department: "Cardiology",
    biography: "Heart specialist.",
    specialties: {
      primary: "Cardiology",
      additional: ["General Medicine"],
    },
    qualifications: [{ degree: "MBBS" }],
    experience: [{ institution: "Clinic", position: "Consultant" }],
    consultationFees: [{ type: "in_person", amount: 1_000 }],
  },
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
  createdAt: NOW,
  updatedAt: NOW,
  phone: "+919876543212",
  password: "hashed-secret",
  ...overrides,
});

const userQuery = (value, capture = {}) => {
  const query = {
    select() {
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
    lean() {
      return Promise.resolve(value);
    },
  };

  return query;
};

const activityQuery = (value) => ({
  sort() {
    return this;
  },
  limit() {
    return this;
  },
  populate() {
    return this;
  },
  lean: async () => value,
});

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

const asAdmin = (permissions, callback) =>
  withSession(adminUser({ adminPermissions: permissions }), callback);

describe("Admin user-management validation", () => {
  it("keeps the default administrator baseline and demo permissions separate", () => {
    assert.deepEqual(ADMIN_DEFAULT_PERMISSIONS, [
      ADMIN_PERMISSIONS.DASHBOARD_VIEW,
    ]);
    assert.equal(ADMIN_DEMO_PERMISSIONS.length, 43);

    for (const permission of ADMIN_FULL_PERMISSIONS) {
      assert.ok(ADMIN_DEMO_PERMISSIONS.includes(permission));
    }

    for (const permission of [
      ADMIN_PERMISSIONS.USERS_VIEW,
      ADMIN_PERMISSIONS.PATIENTS_VIEW,
      ADMIN_PERMISSIONS.DOCTORS_VIEW,
      ADMIN_PERMISSIONS.STAFF_VIEW,
      ADMIN_PERMISSIONS.ADMINS_VIEW,
      ADMIN_PERMISSIONS.ACCOUNTS_ACTIVATE,
      ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE,
      ADMIN_PERMISSIONS.ADMINS_CREATE,
      ADMIN_PERMISSIONS.DOCTORS_CREATE,
      ADMIN_PERMISSIONS.DOCTORS_UPDATE,
      ADMIN_PERMISSIONS.DOCTOR_FEES_UPDATE,
      ADMIN_PERMISSIONS.DOCTOR_AVAILABILITY_VIEW,
      ADMIN_PERMISSIONS.STAFF_CREATE,
      ADMIN_PERMISSIONS.STAFF_PROFILE_UPDATE,
      ADMIN_PERMISSIONS.STAFF_PERMISSIONS_MANAGE,
      ADMIN_PERMISSIONS.STAFF_STATUS_MANAGE,
      ADMIN_PERMISSIONS.STAFF_TASKS_ASSIGN,
    ]) {
      assert.ok(ADMIN_DEMO_PERMISSIONS.includes(permission));
      assert.equal(ADMIN_DEFAULT_PERMISSIONS.includes(permission), false);
    }
  });

  it("rejects unknown query keys, statuses, limits and account identifiers", () => {
    assert.equal(
      adminUserDirectoryQuerySchema.safeParse({ role: "admin" }).success,
      false
    );
    assert.equal(
      adminUserDirectoryQuerySchema.safeParse({ status: "deleted" }).success,
      false
    );
    assert.equal(
      adminUserDirectoryQuerySchema.safeParse({ limit: "200" }).success,
      false
    );
    assert.equal(
      adminUserDirectoryQuerySchema.safeParse({
        from: "2026-12-08",
        to: "2026-12-01",
      }).success,
      false
    );
    assert.equal(
      adminUserParamsSchema.safeParse({
        accountType: "patients",
        userId: "not-an-id",
      }).success,
      false
    );
    assert.equal(
      adminCreateUserSchema.safeParse({
        fullName: "New Admin",
        email: "new.admin@example.test",
        password: "StrongPassword123",
        role: USER_ROLES.ADMIN,
      }).success,
      false
    );
  });
});

describe("Admin user-management authorization", () => {
  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/admin/users/summary");
    assert.equal(response.status, 401);
  });

  it("rejects non-administrator accounts", async () => {
    for (const user of [patientUser(), doctorUser(), staffUser()]) {
      await withSession(user, async () => {
        const response = await request(app)
          .get("/api/v1/admin/users/summary")
          .set("Cookie", cookie);
        assert.equal(response.status, 403);
      });
    }
  });

  it("enforces granular user-management permissions", async () => {
    await withStubs(
      [
        [User, "aggregate", () => ({ exec: async () => [] })],
        [User, "find", () => userQuery([])],
        [User, "countDocuments", async () => 0],
      ],
      async () => {
        await asAdmin([ADMIN_PERMISSIONS.DASHBOARD_VIEW], async () => {
          const summary = await request(app)
            .get("/api/v1/admin/users/summary")
            .set("Cookie", cookie);
          assert.equal(summary.status, 403);

          const patients = await request(app)
            .get("/api/v1/admin/users/patients")
            .set("Cookie", cookie);
          assert.equal(patients.status, 403);
        });

        await asAdmin([ADMIN_PERMISSIONS.USERS_VIEW], async () => {
          const summary = await request(app)
            .get("/api/v1/admin/users/summary")
            .set("Cookie", cookie);
          assert.equal(summary.status, 200);

          const patients = await request(app)
            .get("/api/v1/admin/users/patients")
            .set("Cookie", cookie);
          assert.equal(patients.status, 403);
        });

        await asAdmin([ADMIN_PERMISSIONS.PATIENTS_VIEW], async () => {
          const patients = await request(app)
            .get("/api/v1/admin/users/patients")
            .set("Cookie", cookie);
          assert.equal(patients.status, 200);

          const doctors = await request(app)
            .get("/api/v1/admin/users/doctors")
            .set("Cookie", cookie);
          assert.equal(doctors.status, 403);
        });
      }
    );
  });

  it("rejects deactivated accounts at authentication middleware", async () => {
    await withSession(
      patientUser({ status: ACCOUNT_STATUS.INACTIVE }),
      async () => {
        const response = await request(app)
          .get("/api/v1/admin/users/summary")
          .set("Cookie", cookie);
        assert.equal(response.status, 403);
      }
    );
  });
});

describe("Admin user-management directories", () => {
  it("lists patients with search, status and pagination metadata", async () => {
    const capture = {};

    await withStubs(
      [
        [
          User,
          "find",
          (filter) => {
            capture.filter = filter;
            return userQuery([patientUser()], capture);
          },
        ],
        [
          User,
          "countDocuments",
          async (filter) => {
            capture.countFilter = filter;
            return 12;
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.PATIENTS_VIEW], async () => {
          const response = await request(app)
            .get(
              "/api/v1/admin/users/patients?q=pat&status=active&page=2&limit=5"
            )
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          assert.equal(response.body.data.items.length, 1);
          assert.equal(response.body.data.items[0].fullName, "Pat Patient");
          assert.equal(response.body.data.items[0].phone, "+919876543210");
          assert.deepEqual(response.body.data.pagination, {
            page: 2,
            limit: 5,
            total: 12,
            totalPages: 3,
            hasPreviousPage: true,
            hasNextPage: true,
          });
          assert.equal(capture.skip, 5);
          assert.equal(capture.limit, 5);
          assert.equal(capture.filter.role, USER_ROLES.PATIENT);
          assert.equal(capture.filter.status, ACCOUNT_STATUS.ACTIVE);
          assert.equal(capture.filter.$or[0].fullName.test("Pat Patient"), true);

          const serialized = JSON.stringify(response.body.data);
          assert.equal(serialized.includes("hashed-secret"), false);
          assert.equal(serialized.includes("Private Person"), false);
          assert.equal(serialized.includes("O+"), false);
        })
    );
  });

  it("lists doctors with specialties and profile completion", async () => {
    await withStubs(
      [
        [User, "find", () => userQuery([doctorUser()])],
        [User, "countDocuments", async () => 1],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTORS_VIEW], async () => {
          const response = await request(app)
            .get("/api/v1/admin/users/doctors")
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          const doctor = response.body.data.items[0];
          assert.equal(doctor.professionalTitle, "Consultant");
          assert.deepEqual(doctor.specialties, [
            "Cardiology",
            "General Medicine",
          ]);
          assert.equal(doctor.profileCompletion.isComplete, true);

          const serialized = JSON.stringify(response.body.data);
          assert.equal(serialized.includes("consultationFees"), false);
          assert.equal(serialized.includes("hashed-secret"), false);
        })
    );
  });

  it("lists staff with designation, department and department filters", async () => {
    const capture = {};

    await withStubs(
      [
        [
          User,
          "find",
          (filter) => {
            capture.filter = filter;
            return userQuery([staffUser()]);
          },
        ],
        [User, "countDocuments", async () => 1],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.STAFF_VIEW], async () => {
          const response = await request(app)
            .get(
              `/api/v1/admin/users/staff?department=${COORDINATOR_DEPARTMENTS.NURSING}`
            )
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          const staff = response.body.data.items[0];
          assert.equal(staff.designationLabel, "Nurse");
          assert.equal(staff.department, COORDINATOR_DEPARTMENTS.NURSING);
          assert.equal(staff.departmentLabel, "Nursing");
          assert.deepEqual(capture.filter.designation, {
            $in: [STAFF_DESIGNATIONS.NURSE],
          });

          const serialized = JSON.stringify(response.body.data);
          assert.equal(serialized.includes("hashed-secret"), false);
        })
    );
  });

  it("lists administrators with safe permission summaries", async () => {
    await withStubs(
      [
        [
          User,
          "find",
          () => userQuery([adminUser({ adminPermissions: ADMIN_FULL_PERMISSIONS })]),
        ],
        [User, "countDocuments", async () => 1],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.ADMINS_VIEW], async () => {
          const response = await request(app)
            .get("/api/v1/admin/users/admins")
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          const admin = response.body.data.items[0];
          assert.deepEqual(admin.adminPermissions, ADMIN_FULL_PERMISSIONS);
          assert.deepEqual(admin.adminPermissionLabels, [
            "Dashboard overview",
            "Revenue overview",
            "Operational activity",
          ]);

          const serialized = JSON.stringify(response.body.data);
          assert.equal(serialized.includes("hashed-secret"), false);
        })
    );
  });

  it("rejects a designation that does not belong to the selected department", async () => {
    await asAdmin([ADMIN_PERMISSIONS.STAFF_VIEW], async () => {
      const response = await request(app)
        .get(
          `/api/v1/admin/users/staff?department=${COORDINATOR_DEPARTMENTS.NURSING}&designation=${STAFF_DESIGNATIONS.RECEPTIONIST}`
        )
        .set("Cookie", cookie);

      assert.equal(response.status, 400);
    });
  });

  it("returns a consolidated overview of account counts", async () => {
    await withStubs(
      [
        [
          User,
          "aggregate",
          () => ({
            exec: async () => [
              { _id: { role: USER_ROLES.PATIENT, status: "active" }, count: 5 },
              { _id: { role: USER_ROLES.PATIENT, status: "inactive" }, count: 2 },
              { _id: { role: USER_ROLES.ADMIN, status: "active" }, count: 1 },
            ],
          }),
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.USERS_VIEW], async () => {
          const response = await request(app)
            .get("/api/v1/admin/users/summary")
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          assert.equal(response.body.data.totalAccounts, 8);

          const patients = response.body.data.accounts.find(
            (account) => account.accountType === "patients"
          );
          assert.equal(patients.total, 7);
          assert.equal(patients.active, 5);
          assert.equal(patients.inactive, 2);
        })
    );
  });
});

describe("Admin user-management details", () => {
  const detail = (accountType, user, permission, assertions) =>
    withStubs(
      [
        [User, "findOne", () => userQuery(user)],
        [
          StaffActivity,
          "find",
          () =>
            activityQuery([
              {
                _id: oid(ACTIVITY_ID),
                category: STAFF_ACTIVITY_CATEGORY.ACCOUNT,
                action: ADMIN_ACCOUNT_ACTIONS.ACCOUNT_ACTIVATED,
                description: "Activated account.",
                createdAt: NOW,
                actorId: {
                  _id: oid(ADMIN_ID),
                  fullName: "Ava Administrator",
                  email: "ava.admin@example.test",
                  role: USER_ROLES.ADMIN,
                },
              },
            ]),
        ],
      ],
      () =>
        asAdmin([permission], async () => {
          const response = await request(app)
            .get(`/api/v1/admin/users/${accountType}/${user._id}`)
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          assertions(response.body.data);
        })
    );

  it("returns safe patient account details and status history", async () => {
    await detail(
      "patients",
      patientUser(),
      ADMIN_PERMISSIONS.PATIENTS_VIEW,
      (data) => {
        assert.equal(data.account.dateOfBirth, "1990-02-28T00:00:00.000Z");
        assert.equal(data.statusHistory.length, 1);
        assert.equal(data.statusHistory[0].action, "account_activated");
        assert.equal(
          data.statusHistory[0].performedBy.fullName,
          "Ava Administrator"
        );

        const serialized = JSON.stringify(data);
        assert.equal(serialized.includes("hashed-secret"), false);
        assert.equal(serialized.includes("O+"), false);
        assert.equal(serialized.includes("Private Person"), false);
      }
    );
  });

  it("returns doctor professional details without fees or availability", async () => {
    await detail(
      "doctors",
      doctorUser(),
      ADMIN_PERMISSIONS.DOCTORS_VIEW,
      (data) => {
        assert.equal(data.account.biography, "Heart specialist.");
        assert.deepEqual(data.account.specialties, [
          "Cardiology",
          "General Medicine",
        ]);
        assert.equal(data.account.qualifications.length, 1);
        assert.equal(data.account.profileCompletion.percentage, 100);

        const serialized = JSON.stringify(data);
        assert.equal(serialized.includes("consultationFees"), false);
        assert.equal(serialized.includes("availability"), false);
      }
    );
  });

  it("returns staff operational identity", async () => {
    await detail(
      "staff",
      staffUser(),
      ADMIN_PERMISSIONS.STAFF_VIEW,
      (data) => {
        assert.equal(data.account.designation, STAFF_DESIGNATIONS.NURSE);
        assert.equal(data.account.designationLabel, "Nurse");
        assert.equal(data.account.departmentLabel, "Nursing");
      }
    );
  });

  it("returns administrator permission summaries", async () => {
    await detail(
      "admins",
      adminUser({ adminPermissions: ADMIN_FULL_PERMISSIONS }),
      ADMIN_PERMISSIONS.ADMINS_VIEW,
      (data) => {
        assert.deepEqual(data.account.adminPermissions, ADMIN_FULL_PERMISSIONS);
      }
    );
  });

  it("does not find an account outside the requested directory", async () => {
    await withStubs(
      [
        [
          User,
          "findOne",
          (filter) => {
            assert.equal(filter.role, USER_ROLES.PATIENT);
            return userQuery(null);
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.PATIENTS_VIEW], async () => {
          const response = await request(app)
            .get(`/api/v1/admin/users/patients/${DOCTOR_ID}`)
            .set("Cookie", cookie);

          assert.equal(response.status, 404);
        })
    );
  });
});

describe("Admin account activation and deactivation", () => {
  it("activates an inactive verified account, audits it and leaves history intact", async () => {
    const target = staffUser({ status: ACCOUNT_STATUS.INACTIVE });
    const audit = {};

    await withStubs(
      [
        [User, "findOne", () => userQuery(target)],
        [
          User,
          "findOneAndUpdate",
          () => userQuery({ ...target, status: ACCOUNT_STATUS.ACTIVE }),
        ],
        [
          StaffActivity,
          "create",
          async (record) => {
            audit.record = record;
          },
        ],
        [
          User,
          "deleteMany",
          async () => {
            throw new Error("Accounts must never be cascade-deleted.");
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.ACCOUNTS_ACTIVATE], async () => {
          const response = await request(app)
            .post(`/api/v1/admin/users/staff/${STAFF_ID}/activate`)
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          assert.equal(response.body.data.account.status, ACCOUNT_STATUS.ACTIVE);
          assert.equal(audit.record.category, STAFF_ACTIVITY_CATEGORY.ACCOUNT);
          assert.equal(
            audit.record.action,
            ADMIN_ACCOUNT_ACTIONS.ACCOUNT_ACTIVATED
          );
          assert.equal(audit.record.referenceId.toString(), STAFF_ID);
          assert.equal(audit.record.actorId.toString(), ADMIN_ID);
        })
    );
  });

  it("rejects activation of active, unverified and pending accounts", async () => {
    await asAdmin([ADMIN_PERMISSIONS.ACCOUNTS_ACTIVATE], async () => {
      await withStubs(
        [
          [
            User,
            "findOne",
            () => userQuery(staffUser({ status: ACCOUNT_STATUS.ACTIVE })),
          ],
        ],
        async () => {
          const active = await request(app)
            .post(`/api/v1/admin/users/staff/${STAFF_ID}/activate`)
            .set("Cookie", cookie);
          assert.equal(active.status, 409);
        }
      );

      await withStubs(
        [
          [
            User,
            "findOne",
            () =>
              userQuery(
                staffUser({
                  status: ACCOUNT_STATUS.INACTIVE,
                  isEmailVerified: false,
                })
              ),
          ],
        ],
        async () => {
          const unverified = await request(app)
            .post(`/api/v1/admin/users/staff/${STAFF_ID}/activate`)
            .set("Cookie", cookie);
          assert.equal(unverified.status, 409);
        }
      );

      await withStubs(
        [
          [
            User,
            "findOne",
            () =>
              userQuery(
                staffUser({ status: ACCOUNT_STATUS.PENDING_VERIFICATION })
              ),
          ],
        ],
        async () => {
          const pending = await request(app)
            .post(`/api/v1/admin/users/staff/${STAFF_ID}/activate`)
            .set("Cookie", cookie);
          assert.equal(pending.status, 409);
        }
      );
    });
  });

  it("deactivates an active account, revokes sessions and audits the action", async () => {
    const target = staffUser();
    const captures = {};

    await withStubs(
      [
        [User, "findOne", () => userQuery(target)],
        [
          User,
          "findOneAndUpdate",
          (filter, update) => {
            captures.updateFilter = filter;
            captures.update = update;
            return userQuery({ ...target, status: ACCOUNT_STATUS.INACTIVE });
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
        [
          StaffActivity,
          "create",
          async (record) => {
            captures.audit = record;
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE], async () => {
          const response = await request(app)
            .post(`/api/v1/admin/users/staff/${STAFF_ID}/deactivate`)
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          assert.equal(
            response.body.data.account.status,
            ACCOUNT_STATUS.INACTIVE
          );
          assert.equal(response.body.data.sessionsRevoked, true);
          assert.equal(captures.update.$set.status, ACCOUNT_STATUS.INACTIVE);
          assert.equal(captures.sessionFilter.userId.toString(), STAFF_ID);
          assert.equal(captures.sessionFilter.revokedAt, null);
          assert.ok(captures.sessionUpdate.$set.revokedAt instanceof Date);
          assert.equal(
            captures.audit.action,
            ADMIN_ACCOUNT_ACTIONS.ACCOUNT_DEACTIVATED
          );
        })
    );
  });

  it("rejects deactivation of a non-active account", async () => {
    await withStubs(
      [
        [
          User,
          "findOne",
          () => userQuery(staffUser({ status: ACCOUNT_STATUS.INACTIVE })),
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE], async () => {
          const response = await request(app)
            .post(`/api/v1/admin/users/staff/${STAFF_ID}/deactivate`)
            .set("Cookie", cookie);
          assert.equal(response.status, 409);
        })
    );
  });

  it("prevents an administrator from deactivating their own account", async () => {
    await asAdmin([ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE], async () => {
      const response = await request(app)
        .post(`/api/v1/admin/users/admins/${ADMIN_ID}/deactivate`)
        .set("Cookie", cookie);

      assert.equal(response.status, 409);
      assert.match(response.body.message, /own administrator account/i);
    });
  });

  it("protects the last active administrator", async () => {
    let updateCalled = false;

    await withStubs(
      [
        [
          User,
          "findOne",
          () =>
            userQuery(
              adminUser({
                _id: oid(OTHER_ADMIN_ID),
              })
            ),
        ],
        [User, "exists", async () => null],
        [
          User,
          "findOneAndUpdate",
          () => {
            updateCalled = true;
            return userQuery(null);
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE], async () => {
          const response = await request(app)
            .post(
              `/api/v1/admin/users/admins/${OTHER_ADMIN_ID}/deactivate`
            )
            .set("Cookie", cookie);

          assert.equal(response.status, 409);
          assert.match(response.body.message, /last active administrator/i);
          assert.equal(updateCalled, false);
        })
    );
  });

  it("compensates concurrent deactivations that would leave no active administrator", async () => {
    const target = adminUser({ _id: oid(OTHER_ADMIN_ID) });
    const captures = {};

    await withStubs(
      [
        [User, "findOne", () => userQuery(target)],
        [User, "exists", async () => ({ _id: oid(ADMIN_ID) })],
        [
          User,
          "findOneAndUpdate",
          () => userQuery({ ...target, status: ACCOUNT_STATUS.INACTIVE }),
        ],
        [
          User,
          "countDocuments",
          async () => 0,
        ],
        [
          User,
          "updateOne",
          async (filter, update) => {
            captures.rollbackFilter = filter;
            captures.rollbackUpdate = update;
          },
        ],
        [
          Session,
          "updateMany",
          async () => {
            throw new Error("Sessions must not be revoked after a rollback.");
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE], async () => {
          const response = await request(app)
            .post(
              `/api/v1/admin/users/admins/${OTHER_ADMIN_ID}/deactivate`
            )
            .set("Cookie", cookie);

          assert.equal(response.status, 409);
          assert.equal(captures.rollbackFilter._id.toString(), OTHER_ADMIN_ID);
          assert.equal(
            captures.rollbackUpdate.$set.status,
            ACCOUNT_STATUS.ACTIVE
          );
        })
    );
  });

  it("rejects status changes without the operation permission", async () => {
    await asAdmin([ADMIN_PERMISSIONS.ADMINS_VIEW], async () => {
      const response = await request(app)
        .post(`/api/v1/admin/users/staff/${STAFF_ID}/deactivate`)
        .set("Cookie", cookie);
      assert.equal(response.status, 403);
    });
  });

  it("rejects unknown account directory types on status actions", async () => {
    await asAdmin([ADMIN_PERMISSIONS.ACCOUNTS_DEACTIVATE], async () => {
      const response = await request(app)
        .post(`/api/v1/admin/users/nurses/${STAFF_ID}/deactivate`)
        .set("Cookie", cookie);
      assert.equal(response.status, 400);
    });
  });
});

describe("Administrator account creation", () => {
  it("creates a minimum-privilege administrator without exposing the password", async () => {
    const captures = {};
    const created = {
      _id: oid(OTHER_ADMIN_ID),
      fullName: "New Administrator",
      email: "new.admin@example.test",
      role: USER_ROLES.ADMIN,
      status: ACCOUNT_STATUS.ACTIVE,
      isEmailVerified: true,
      emailVerifiedAt: NOW,
      createdAt: NOW,
      updatedAt: NOW,
      adminPermissions: [...ADMIN_DEFAULT_PERMISSIONS],
      password: "hashed-value",
      toObject() {
        return this;
      },
    };

    await withStubs(
      [
        [User, "findOne", () => userQuery(null)],
        [
          User,
          "create",
          async (payload) => {
            captures.payload = payload;
            return created;
          },
        ],
        [
          StaffActivity,
          "create",
          async (record) => {
            captures.audit = record;
          },
        ],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.ADMINS_CREATE], async () => {
          const response = await request(app)
            .post("/api/v1/admin/users/admins")
            .set("Cookie", cookie)
            .send({
              fullName: "New Administrator",
              email: "New.Admin@Example.Test",
              password: "StrongPassword123",
            });

          assert.equal(response.status, 201);
          assert.equal(response.body.data.account.email, "new.admin@example.test");
          assert.deepEqual(
            response.body.data.account.adminPermissions,
            ADMIN_DEFAULT_PERMISSIONS
          );

          assert.equal(captures.payload.role, USER_ROLES.ADMIN);
          assert.equal(captures.payload.status, ACCOUNT_STATUS.ACTIVE);
          assert.equal(captures.payload.isEmailVerified, true);
          assert.deepEqual(
            captures.payload.adminPermissions,
            ADMIN_DEFAULT_PERMISSIONS
          );
          assert.notEqual(captures.payload.password, "StrongPassword123");
          assert.match(captures.payload.password, /^\$2[aby]\$/);
          assert.equal(
            captures.audit.action,
            ADMIN_ACCOUNT_ACTIONS.ADMIN_ACCOUNT_CREATED
          );

          const serialized = JSON.stringify(response.body.data);
          assert.equal(serialized.includes("StrongPassword123"), false);
          assert.equal(serialized.includes("hashed-value"), false);
          assert.equal(serialized.includes("password"), false);
        })
    );
  });

  it("rejects duplicate administrator emails", async () => {
    await withStubs(
      [[User, "findOne", () => userQuery({ _id: oid(ADMIN_ID) })]],
      () =>
        asAdmin([ADMIN_PERMISSIONS.ADMINS_CREATE], async () => {
          const response = await request(app)
            .post("/api/v1/admin/users/admins")
            .set("Cookie", cookie)
            .send({
              fullName: "Duplicate Admin",
              email: "ava.admin@example.test",
              password: "StrongPassword123",
            });

          assert.equal(response.status, 409);
        })
    );
  });

  it("refuses client-supplied role, status or permissions", async () => {
    await asAdmin([ADMIN_PERMISSIONS.ADMINS_CREATE], async () => {
      const response = await request(app)
        .post("/api/v1/admin/users/admins")
        .set("Cookie", cookie)
        .send({
          fullName: "Escalated Admin",
          email: "escalated.admin@example.test",
          password: "StrongPassword123",
          role: USER_ROLES.ADMIN,
          status: ACCOUNT_STATUS.ACTIVE,
          adminPermissions: [ADMIN_PERMISSIONS.FINANCE_VIEW],
        });

      assert.equal(response.status, 400);
    });
  });
});

describe("Deactivated account authentication", () => {
  it("rejects login for a deactivated account after password verification", async () => {
    const password = "StrongPassword123";
    const passwordHash = await hashPassword(password);
    const inactive = staffUser({
      status: ACCOUNT_STATUS.INACTIVE,
      password: passwordHash,
    });

    await withStubs(
      [
        [
          User,
          "findOne",
          () => ({
            select: async () => inactive,
          }),
        ],
      ],
      async () => {
        const response = await request(app)
          .post("/api/v1/auth/login")
          .send({
            email: inactive.email,
            password,
          });

        assert.equal(response.status, 403);
        assert.match(response.body.message, /currently unavailable/i);
      }
    );
  });
});
