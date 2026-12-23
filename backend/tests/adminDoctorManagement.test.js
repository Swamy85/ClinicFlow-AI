import { describe, it } from "node:test";
import assert from "node:assert/strict";

import request from "supertest";
import mongoose from "mongoose";

import app from "../src/app.js";
import DoctorAvailability from "../src/models/DoctorAvailability.js";
import EmailVerification from "../src/models/EmailVerification.js";
import Invoice from "../src/models/Invoice.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  ADMIN_ACCOUNT_ACTIONS,
  ADMIN_DEMO_PERMISSIONS,
  ADMIN_PERMISSIONS,
} from "../src/constants/admin.js";
import {
  DOCTOR_DEPARTMENTS,
  DOCTOR_SPECIALTIES,
} from "../src/constants/doctorProfile.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../src/constants/roles.js";
import { STAFF_ACTIVITY_CATEGORY } from "../src/constants/staff.js";
import {
  adminCreateDoctorSchema,
  adminDoctorDirectoryQuerySchema,
  adminDoctorFeesSchema,
  adminUpdateDoctorSchema,
} from "../src/validators/adminDoctor.validators.js";

const ADMIN_ID = "64f000000000000000002001";
const DOCTOR_ID = "64f000000000000000002002";
const OTHER_DOCTOR_ID = "64f000000000000000002003";
const NOW = new Date("2026-12-09T09:00:00.000Z");
const cookie = `${AUTH_CONFIG.cookie.name}=${"b".repeat(64)}`;

const oid = (value) => new mongoose.Types.ObjectId(value);

const adminUser = (overrides = {}) => ({
  _id: oid(ADMIN_ID),
  fullName: "Ava Administrator",
  email: "ava.admin@example.test",
  role: USER_ROLES.ADMIN,
  designation: null,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  adminPermissions: [ADMIN_PERMISSIONS.DOCTORS_VIEW],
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
  adminPermissions: ["admin:users:view"],
  doctorProfile: {
    designation: "Consultant",
    department: "Cardiology",
    biography: "Heart specialist.",
    specialties: {
      primary: "Cardiology",
      additional: ["General Medicine"],
    },
    qualifications: [
      {
        degree: "MBBS",
        institution: "Medical College",
        year: 2010,
      },
    ],
    experience: [
      {
        institution: "Clinic",
        position: "Consultant",
        startYear: 2015,
        endYear: null,
        isCurrent: true,
      },
    ],
    consultationFees: [{ type: "in_person", amount: 1_000, currency: "INR" }],
  },
  ...overrides,
});

const makeQuery = (value, capture = {}) => {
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
    lean: async () => value,
  };

  return query;
};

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

describe("Admin doctor-management validation", () => {
  it("keeps the doctor-management permissions separate from the baseline", () => {
    for (const permission of [
      ADMIN_PERMISSIONS.DOCTORS_CREATE,
      ADMIN_PERMISSIONS.DOCTORS_UPDATE,
      ADMIN_PERMISSIONS.DOCTOR_FEES_UPDATE,
      ADMIN_PERMISSIONS.DOCTOR_AVAILABILITY_VIEW,
    ]) {
      assert.ok(ADMIN_DEMO_PERMISSIONS.includes(permission));
    }
  });

  it("accepts a minimal doctor creation payload and rejects forbidden fields", () => {
    const payload = {
      fullName: "New Doctor",
      email: "new.doctor@example.test",
      password: "StrongPassword123",
      department: "Cardiology",
      specialties: { primary: "Cardiology", additional: [] },
    };

    assert.equal(adminCreateDoctorSchema.safeParse(payload).success, true);

    for (const forbidden of [
      { role: USER_ROLES.ADMIN },
      { status: ACCOUNT_STATUS.ACTIVE },
      { isEmailVerified: true },
      { adminPermissions: [ADMIN_PERMISSIONS.USERS_VIEW] },
      { doctorProfile: {} },
    ]) {
      assert.equal(
        adminCreateDoctorSchema.safeParse({ ...payload, ...forbidden }).success,
        false,
        JSON.stringify(forbidden)
      );
    }
  });

  it("rejects invalid names, emails, passwords, specialties and departments", () => {
    const base = {
      fullName: "New Doctor",
      email: "new.doctor@example.test",
      password: "StrongPassword123",
      department: "Cardiology",
      specialties: { primary: "Cardiology", additional: [] },
    };

    for (const override of [
      { fullName: "A" },
      { email: "not-an-email" },
      { password: "short" },
      { department: "Nursing" },
      { department: "Reception" },
      { department: "Made Up Department" },
      { specialties: { primary: "Cardiology", additional: ["Cardiology"] } },
      { specialties: { primary: "Cardiology", additional: ["Made Up"] } },
      { specialties: { primary: null, additional: [] } },
    ]) {
      assert.equal(
        adminCreateDoctorSchema.safeParse({ ...base, ...override }).success,
        false,
        JSON.stringify(override)
      );
    }
  });

  it("rejects protected fields on doctor detail updates", () => {
    const valid = {
      fullName: "Dana Updated",
      professional: {
        designation: "Senior Consultant",
        department: "Internal Medicine",
        biography: "Updated biography.",
      },
      specialties: {
        primary: "Internal Medicine",
        additional: ["General Medicine"],
      },
    };

    assert.equal(adminUpdateDoctorSchema.safeParse(valid).success, true);
    assert.equal(adminUpdateDoctorSchema.safeParse({}).success, false);

    for (const forbidden of [
      { password: "NewPassword123" },
      { passwordHash: "abc" },
      { role: USER_ROLES.ADMIN },
      { status: ACCOUNT_STATUS.ACTIVE },
      { adminPermissions: [ADMIN_PERMISSIONS.USERS_VIEW] },
      { consultationFees: [{ type: "in_person", amount: 500 }] },
      { email: "changed@example.test" },
      { doctorProfile: { department: "Cardiology" } },
    ]) {
      assert.equal(
        adminUpdateDoctorSchema.safeParse({ ...valid, ...forbidden }).success,
        false,
        JSON.stringify(forbidden)
      );
    }

    assert.equal(
      adminUpdateDoctorSchema.safeParse({
        professional: { department: "Nursing" },
      }).success,
      false
    );
  });

  it("rejects malformed, negative, excessive or floating-point fees", () => {
    for (const amount of [-1, 1_000_001, 10.999]) {
      assert.equal(
        adminDoctorFeesSchema.safeParse({
          consultationFees: [{ type: "in_person", amount }],
        }).success,
        false,
        String(amount)
      );
    }

    assert.equal(
      adminDoctorFeesSchema.safeParse({
        consultationFees: [{ type: "in_person", amount: "500" }],
      }).success,
      false
    );
    assert.equal(
      adminDoctorFeesSchema.safeParse({
        consultationFees: [{ type: "made_up", amount: 500 }],
      }).success,
      false
    );
    assert.equal(
      adminDoctorFeesSchema.safeParse({
        consultationFees: [{ type: "in_person", amount: 500, currency: "USD" }],
      }).success,
      false
    );
    assert.equal(
      adminDoctorFeesSchema.safeParse({
        consultationFees: [{ type: "in_person", amount: 500 }],
        currency: "INR",
      }).success,
      false
    );
    assert.equal(
      adminDoctorFeesSchema.safeParse({
        consultationFees: [
          { type: "in_person", amount: 500 },
          { type: "in_person", amount: 600 },
        ],
      }).success,
      false
    );
  });

  it("rejects unknown directory filters and invalid specialty or department", () => {
    assert.equal(
      adminDoctorDirectoryQuerySchema.safeParse({ role: "doctor" }).success,
      false
    );
    assert.equal(
      adminDoctorDirectoryQuerySchema.safeParse({ specialty: "Made Up" }).success,
      false
    );
    assert.equal(
      adminDoctorDirectoryQuerySchema.safeParse({ department: "Nursing" }).success,
      false
    );
    assert.equal(
      adminDoctorDirectoryQuerySchema.safeParse({ status: "deleted" }).success,
      false
    );
    assert.equal(
      adminDoctorDirectoryQuerySchema.safeParse({ limit: "200" }).success,
      false
    );
    assert.ok(DOCTOR_SPECIALTIES.includes("Cardiology"));
    assert.ok(DOCTOR_DEPARTMENTS.includes("Internal Medicine"));
  });
});

describe("Admin doctor-management authorization", () => {
  it("requires authentication", async () => {
    const response = await request(app).get("/api/v1/admin/doctors");
    assert.equal(response.status, 401);
  });

  it("rejects non-administrator accounts", async () => {
    for (const user of [
      { ...doctorUser(), role: USER_ROLES.PATIENT, doctorProfile: undefined },
      doctorUser(),
    ]) {
      await withSession(user, async () => {
        const response = await request(app)
          .get("/api/v1/admin/doctors")
          .set("Cookie", cookie);
        assert.equal(response.status, 403);
      });
    }
  });

  it("enforces a granular permission on every doctor route", async () => {
    const stubs = [
      [User, "find", () => makeQuery([])],
      [User, "countDocuments", async () => 0],
      [User, "findOne", () => makeQuery(doctorUser())],
      [DoctorAvailability, "findOne", () => makeQuery(null)],
    ];

    await withStubs(stubs, async () => {
      const viewOnly = await withSession(
        adminUser({ adminPermissions: [ADMIN_PERMISSIONS.DOCTORS_VIEW] }),
        async () => {
          const list = await request(app)
            .get("/api/v1/admin/doctors")
            .set("Cookie", cookie);
          const detail = await request(app)
            .get(`/api/v1/admin/doctors/${DOCTOR_ID}`)
            .set("Cookie", cookie);
          const options = await request(app)
            .get("/api/v1/admin/doctors/options")
            .set("Cookie", cookie);
          const create = await request(app)
            .post("/api/v1/admin/doctors")
            .set("Cookie", cookie)
            .send({
              fullName: "New Doctor",
              email: "new.doctor@example.test",
              password: "StrongPassword123",
              department: "Cardiology",
              specialties: { primary: "Cardiology", additional: [] },
            });
          const update = await request(app)
            .patch(`/api/v1/admin/doctors/${DOCTOR_ID}`)
            .set("Cookie", cookie)
            .send({ fullName: "Dana Updated" });
          const fees = await request(app)
            .put(`/api/v1/admin/doctors/${DOCTOR_ID}/fees`)
            .set("Cookie", cookie)
            .send({ consultationFees: [{ type: "in_person", amount: 900 }] });
          const availability = await request(app)
            .get(`/api/v1/admin/doctors/${DOCTOR_ID}/availability`)
            .set("Cookie", cookie);

          return { list, detail, options, create, update, fees, availability };
        }
      );

      assert.equal(viewOnly.list.status, 200);
      assert.equal(viewOnly.detail.status, 200);
      assert.equal(viewOnly.options.status, 200);
      assert.equal(viewOnly.create.status, 403);
      assert.equal(viewOnly.update.status, 403);
      assert.equal(viewOnly.fees.status, 403);
      assert.equal(viewOnly.availability.status, 403);

      const noView = await withSession(
        adminUser({ adminPermissions: [ADMIN_PERMISSIONS.DOCTORS_CREATE] }),
        () => request(app).get("/api/v1/admin/doctors").set("Cookie", cookie)
      );
      assert.equal(noView.status, 403);
    });
  });
});

describe("Admin doctor directory", () => {
  it("lists doctors with filters and never returns credentials", async () => {
    const captured = {};

    await withStubs(
      [
        [User, "find", (filter) => {
          captured.filter = filter;
          return makeQuery([doctorUser()], captured);
        }],
        [User, "countDocuments", async () => 1],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTORS_VIEW], async () => {
          const response = await request(app)
            .get(
              `/api/v1/admin/doctors?q=Dana&specialty=Cardiology&department=Cardiology&page=2&limit=5`
            )
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          assert.equal(response.body.success, true);
          assert.equal(response.body.data.items.length, 1);

          const item = response.body.data.items[0];
          assert.equal(item.id, DOCTOR_ID);
          assert.equal(item.department, "Cardiology");
          assert.equal(item.primarySpecialty, "Cardiology");
          assert.equal(item.configuredFeeCount, 1);
          assert.equal(item.password, undefined);
          assert.equal(JSON.stringify(response.body).includes("hashed-secret"), false);
          assert.equal(JSON.stringify(response.body).includes("admin:users:view"), false);

          assert.equal(captured.filter.role, USER_ROLES.DOCTOR);
          assert.equal(captured.filter.$and.length, 3);
          assert.equal(captured.skip, 5);
          assert.equal(captured.limit, 5);
        })
    );
  });

  it("validates malformed identifiers and reports missing doctors", async () => {
    await withStubs(
      [
        [User, "findOne", () => makeQuery(null)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTORS_VIEW], async () => {
          const invalid = await request(app)
            .get("/api/v1/admin/doctors/not-an-id")
            .set("Cookie", cookie);
          assert.equal(invalid.status, 400);

          const missing = await request(app)
            .get(`/api/v1/admin/doctors/${OTHER_DOCTOR_ID}`)
            .set("Cookie", cookie);
          assert.equal(missing.status, 404);
        })
    );
  });
});

describe("Admin doctor creation", () => {
  it("creates an unverified doctor account and records an audit event", async () => {
    const audit = [];
    const created = {
      ...doctorUser({
        status: ACCOUNT_STATUS.PENDING_VERIFICATION,
        isEmailVerified: false,
        emailVerifiedAt: null,
      }),
      toObject() {
        return { ...this };
      },
    };
    let createPayload;

    await withStubs(
      [
        [User, "findOne", () => makeQuery(null)],
        [User, "create", async (payload) => {
          createPayload = payload;
          return created;
        }],
        [EmailVerification, "updateMany", async () => ({})],
        [EmailVerification, "create", async () => ({})],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        withoutEmailConfiguration(() =>
          asAdmin([ADMIN_PERMISSIONS.DOCTORS_CREATE], async () => {
            const response = await request(app)
              .post("/api/v1/admin/doctors")
              .set("Cookie", cookie)
              .send({
                fullName: "Dana Doctor",
                email: "Dana.Doctor@Example.Test",
                password: "StrongPassword123",
                designation: "Consultant",
                department: "Cardiology",
                specialties: {
                  primary: "Cardiology",
                  additional: ["General Medicine"],
                },
              });

            assert.equal(response.status, 201);
            assert.equal(response.body.data.doctor.status, "pending_verification");
            assert.equal(response.body.data.doctor.isEmailVerified, false);
            assert.equal(response.body.data.doctor.password, undefined);
            assert.equal(response.body.data.verificationEmailSent, false);
            assert.equal(JSON.stringify(response.body).includes("StrongPassword123"), false);

            assert.equal(createPayload.role, USER_ROLES.DOCTOR);
            assert.equal(createPayload.status, ACCOUNT_STATUS.PENDING_VERIFICATION);
            assert.equal(createPayload.isEmailVerified, false);
            assert.notEqual(createPayload.password, "StrongPassword123");
            assert.match(createPayload.password, /^\$2[aby]\$/);
            assert.equal(createPayload.doctorProfile.department, "Cardiology");

            assert.equal(audit.length, 1);
            assert.equal(audit[0].category, STAFF_ACTIVITY_CATEGORY.ACCOUNT);
            assert.equal(
              audit[0].action,
              ADMIN_ACCOUNT_ACTIONS.DOCTOR_ACCOUNT_CREATED
            );
          })
        )
    );
  });

  it("prevents duplicate doctor accounts", async () => {
    await withStubs(
      [
        [User, "findOne", () => makeQuery({ _id: oid(OTHER_DOCTOR_ID) })],
        [User, "create", async () => {
          throw new Error("User.create must not run for a duplicate");
        }],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTORS_CREATE], async () => {
          const response = await request(app)
            .post("/api/v1/admin/doctors")
            .set("Cookie", cookie)
            .send({
              fullName: "Dana Doctor",
              email: "dana.doctor@example.test",
              password: "StrongPassword123",
              department: "Cardiology",
              specialties: { primary: "Cardiology", additional: [] },
            });

          assert.equal(response.status, 409);
        })
    );
  });

  it("maps a concurrent duplicate key error to a conflict", async () => {
    await withStubs(
      [
        [User, "findOne", () => makeQuery(null)],
        [User, "create", async () => {
          const error = new Error("duplicate key");
          error.code = 11000;
          throw error;
        }],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTORS_CREATE], async () => {
          const response = await request(app)
            .post("/api/v1/admin/doctors")
            .set("Cookie", cookie)
            .send({
              fullName: "Dana Doctor",
              email: "dana.doctor@example.test",
              password: "StrongPassword123",
              department: "Cardiology",
              specialties: { primary: "Cardiology", additional: [] },
            });

          assert.equal(response.status, 409);
        })
    );
  });

  it("rejects privilege escalation fields before the service runs", async () => {
    await withStubs(
      [
        [User, "create", async () => {
          throw new Error("User.create must not run for an invalid payload");
        }],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTORS_CREATE], async () => {
          const response = await request(app)
            .post("/api/v1/admin/doctors")
            .set("Cookie", cookie)
            .send({
              fullName: "Dana Doctor",
              email: "dana.doctor@example.test",
              password: "StrongPassword123",
              department: "Cardiology",
              specialties: { primary: "Cardiology", additional: [] },
              role: USER_ROLES.ADMIN,
              adminPermissions: [ADMIN_PERMISSIONS.USERS_VIEW],
            });

          assert.equal(response.status, 400);
        })
    );
  });
});

describe("Admin doctor updates", () => {
  it("updates allowlisted details without touching authentication or clinical data", async () => {
    const audit = [];
    const updated = {
      ...doctorUser(),
      fullName: "Dana Updated",
      doctorProfile: {
        ...doctorUser().doctorProfile,
        designation: "Senior Consultant",
        department: "Internal Medicine",
        specialties: {
          primary: "Internal Medicine",
          additional: ["General Medicine"],
        },
      },
    };

    await withStubs(
      [
        [User, "findOne", () => makeQuery(doctorUser())],
        [User, "findOneAndUpdate", () => makeQuery(updated)],
        [StaffActivity, "create", recordAudit(audit)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTORS_UPDATE], async () => {
          const response = await request(app)
            .patch(`/api/v1/admin/doctors/${DOCTOR_ID}`)
            .set("Cookie", cookie)
            .send({
              fullName: "Dana Updated",
              professional: {
                designation: "Senior Consultant",
                department: "Internal Medicine",
                biography: "Updated biography.",
              },
              specialties: {
                primary: "Internal Medicine",
                additional: ["General Medicine"],
              },
            });

          assert.equal(response.status, 200);
          assert.equal(response.body.data.doctor.fullName, "Dana Updated");
          assert.equal(
            response.body.data.doctor.professional.department,
            "Internal Medicine"
          );
          assert.equal(response.body.data.doctor.password, undefined);
          assert.equal(response.body.data.doctor.status, ACCOUNT_STATUS.ACTIVE);

          assert.equal(audit.length, 1);
          assert.equal(
            audit[0].action,
            ADMIN_ACCOUNT_ACTIONS.DOCTOR_PROFILE_UPDATED
          );
        })
    );
  });

  it("rejects forbidden update fields", async () => {
    await withStubs(
      [
        [User, "findOneAndUpdate", () => {
          throw new Error("No update should run for a forbidden field");
        }],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTORS_UPDATE], async () => {
          for (const forbidden of [
            { role: USER_ROLES.ADMIN },
            { password: "NewPassword123" },
            { adminPermissions: [ADMIN_PERMISSIONS.USERS_VIEW] },
            { status: ACCOUNT_STATUS.ACTIVE },
            { consultationFees: [{ type: "in_person", amount: 1 }] },
          ]) {
            const response = await request(app)
              .patch(`/api/v1/admin/doctors/${DOCTOR_ID}`)
              .set("Cookie", cookie)
              .send({ fullName: "Dana Updated", ...forbidden });

            assert.equal(response.status, 400, JSON.stringify(forbidden));
          }
        })
    );
  });
});

describe("Admin consultation fees", () => {
  it("validates, merges and audits fee changes without touching invoices", async () => {
    const audit = [];
    const invoiceSnapshot = {
      _id: "invoice-1",
      total: 1_000,
      amountPaid: 1_000,
      currency: "INR",
    };
    const updated = {
      ...doctorUser(),
      doctorProfile: {
        ...doctorUser().doctorProfile,
        consultationFees: [
          { type: "in_person", amount: 1_200, currency: "INR" },
          { type: "video", amount: 800, currency: "INR" },
        ],
      },
    };

    await withStubs(
      [
        [User, "findOne", () => makeQuery(doctorUser())],
        [User, "findOneAndUpdate", () => makeQuery(updated)],
        [StaffActivity, "create", recordAudit(audit)],
        [Invoice, "findOneAndUpdate", () => {
          throw new Error("Historical invoices must not be modified");
        }],
        [Invoice, "updateMany", () => {
          throw new Error("Historical invoices must not be modified");
        }],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTOR_FEES_UPDATE], async () => {
          const response = await request(app)
            .put(`/api/v1/admin/doctors/${DOCTOR_ID}/fees`)
            .set("Cookie", cookie)
            .send({
              consultationFees: [
                { type: "in_person", amount: 1_200 },
                { type: "video", amount: 800 },
              ],
            });

          assert.equal(response.status, 200);
          assert.equal(response.body.data.currency, "INR");
          assert.equal(response.body.data.configuredFeeCount, 2);

          const byType = new Map(
            response.body.data.consultationFees.map((fee) => [fee.type, fee])
          );
          assert.equal(byType.get("in_person").amount, 1_200);
          assert.equal(byType.get("video").amount, 800);

          assert.deepEqual(invoiceSnapshot, {
            _id: "invoice-1",
            total: 1_000,
            amountPaid: 1_000,
            currency: "INR",
          });

          assert.equal(audit.length, 1);
          assert.equal(audit[0].action, ADMIN_ACCOUNT_ACTIONS.DOCTOR_FEES_UPDATED);
        })
    );
  });

  it("rejects invalid fee payloads", async () => {
    await withStubs(
      [
        [User, "findOneAndUpdate", () => {
          throw new Error("No fee update should run for invalid input");
        }],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTOR_FEES_UPDATE], async () => {
          for (const amount of [-1, 1_000_001, 10.999]) {
            const response = await request(app)
              .put(`/api/v1/admin/doctors/${DOCTOR_ID}/fees`)
              .set("Cookie", cookie)
              .send({ consultationFees: [{ type: "in_person", amount }] });

            assert.equal(response.status, 400, String(amount));
          }
        })
    );
  });
});

describe("Admin availability oversight", () => {
  const availability = {
    _id: oid("64f000000000000000002010"),
    doctorId: oid(DOCTOR_ID),
    timezone: "Asia/Kolkata",
    weeklySchedule: [
      {
        dayOfWeek: 1,
        isAvailable: true,
        workingHours: [{ startTime: "09:00", endTime: "17:00" }],
        breaks: [{ startTime: "13:00", endTime: "14:00" }],
      },
    ],
    dateOverrides: [
      {
        date: "2026-12-20",
        isAvailable: false,
        workingHours: [],
        breaks: [],
        reason: "Clinic holiday",
      },
    ],
    leaves: [
      {
        _id: oid("64f000000000000000002011"),
        startDate: "2026-12-24",
        endDate: "2026-12-26",
        reason: "Annual leave",
        status: "active",
        createdAt: NOW,
        updatedAt: NOW,
      },
    ],
    slotDurationMinutes: 30,
    isAcceptingAppointments: true,
    createdAt: NOW,
    updatedAt: NOW,
  };

  it("returns read-only weekly schedule, overrides, leave and live status", async () => {
    const captured = {};

    await withStubs(
      [
        [User, "findOne", () => makeQuery(doctorUser())],
        [DoctorAvailability, "findOne", (filter) => {
          captured.filter = filter;
          return makeQuery(availability);
        }],
        [DoctorAvailability, "findOneAndUpdate", () => {
          throw new Error("Administrative availability is read-only");
        }],
        [DoctorAvailability, "updateOne", () => {
          throw new Error("Administrative availability is read-only");
        }],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTOR_AVAILABILITY_VIEW], async () => {
          const response = await request(app)
            .get(`/api/v1/admin/doctors/${DOCTOR_ID}/availability`)
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          const data = response.body.data;
          assert.equal(data.doctor.id, DOCTOR_ID);
          assert.equal(data.availability.timezone, "Asia/Kolkata");
          assert.equal(data.availability.weeklySchedule.length, 1);
          assert.equal(data.availability.dateOverrides.length, 1);
          assert.equal(data.availability.leaves.length, 1);
          assert.equal(data.availability.slotDurationMinutes, 30);
          assert.equal(data.availability.isAcceptingAppointments, true);
          assert.equal(data.current.isConfigured, true);
          assert.equal(data.options.leavePolicy, "self_managed");

          assert.equal(String(captured.filter.doctorId), DOCTOR_ID);
        })
    );
  });

  it("reports missing availability without inventing a schedule", async () => {
    await withStubs(
      [
        [User, "findOne", () => makeQuery(doctorUser())],
        [DoctorAvailability, "findOne", () => makeQuery(null)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTOR_AVAILABILITY_VIEW], async () => {
          const response = await request(app)
            .get(`/api/v1/admin/doctors/${DOCTOR_ID}/availability`)
            .set("Cookie", cookie);

          assert.equal(response.status, 200);
          assert.equal(response.body.data.availability, null);
          assert.equal(response.body.data.current.isConfigured, false);
        })
    );
  });

  it("returns 404 when the doctor does not exist and 400 for a malformed id", async () => {
    await withStubs(
      [
        [User, "findOne", () => makeQuery(null)],
      ],
      () =>
        asAdmin([ADMIN_PERMISSIONS.DOCTOR_AVAILABILITY_VIEW], async () => {
          const missing = await request(app)
            .get(`/api/v1/admin/doctors/${OTHER_DOCTOR_ID}/availability`)
            .set("Cookie", cookie);
          assert.equal(missing.status, 404);

          const invalid = await request(app)
            .get("/api/v1/admin/doctors/not-an-id/availability")
            .set("Cookie", cookie);
          assert.equal(invalid.status, 400);
        })
    );
  });
});
