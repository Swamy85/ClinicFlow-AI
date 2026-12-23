import { describe, it } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import mongoose from "mongoose";

import app from "../src/app.js";
import Notification from "../src/models/Notification.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import StaffTask from "../src/models/StaffTask.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../src/constants/roles.js";
import {
  STAFF_PERMISSIONS,
} from "../src/constants/permissions.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_STATUS,
} from "../src/constants/staff.js";
import {
  staffActivityQuerySchema,
  staffDashboardQuerySchema,
  staffProfileUpdateSchema,
  staffScheduleQuerySchema,
  staffTaskListQuerySchema,
  staffTaskStatusSchema,
} from "../src/validators/staff.validators.js";
import {
  getStaffDashboard,
  getStaffSchedule,
  listStaffTasks,
  updateStaffTaskStatus,
} from "../src/services/staff.service.js";
import {
  receptionistPatientRegistrationSchema,
  receptionistPatientSearchQuerySchema,
} from "../src/validators/receptionist.validators.js";
import {
  serializeAdministrativePatient,
} from "../src/services/receptionistPatient.service.js";

const STAFF_ID = "64b000000000000000000101";
const OTHER_STAFF_ID = "64b000000000000000000102";
const TASK_ID = "64b000000000000000000201";

const cookie = `${AUTH_CONFIG.cookie.name}=${"5".repeat(64)}`;

const buildUser = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(STAFF_ID),
  fullName: "Sam Staff",
  email: "sam.staff@example.test",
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
      _id: "staff-session",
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
  sort() {
    return this;
  },
  limit() {
    return this;
  },
  lean: async () => value,
});

const buildTask = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId(TASK_ID),
  title: "Prepare consultation room",
  description: "Stock supplies and check equipment.",
  priority: "high",
  status: STAFF_TASK_STATUS.PENDING,
  dueAt: new Date("2026-12-04T09:00:00.000Z"),
  completedAt: null,
  createdAt: new Date("2026-12-01T09:00:00.000Z"),
  updatedAt: new Date("2026-12-01T09:00:00.000Z"),
  ...overrides,
});

const buildActivity = (overrides = {}) => ({
  _id: new mongoose.Types.ObjectId("64b000000000000000000301"),
  category: STAFF_ACTIVITY_CATEGORY.TASK,
  action: "task_status_updated",
  description: "Updated task status from pending to completed.",
  referenceType: "task",
  referenceId: new mongoose.Types.ObjectId(TASK_ID),
  createdAt: new Date("2026-12-04T10:00:00.000Z"),
  ...overrides,
});

describe("staff validation", () => {
  it("accepts only self-service profile names", () => {
    assert.deepEqual(
      staffProfileUpdateSchema.parse({ fullName: "  Sam   Staff " }),
      { fullName: "Sam Staff" }
    );

    for (const key of ["email", "role", "designation", "status", "staffId"]) {
      assert.equal(
        staffProfileUpdateSchema.safeParse({
          fullName: "Sam Staff",
          [key]: "tampered",
        }).success,
        false
      );
    }

    assert.equal(staffProfileUpdateSchema.safeParse({}).success, false);
    assert.equal(
      staffProfileUpdateSchema.safeParse({ fullName: "x" }).success,
      false
    );
  });

  it("validates task filters, statuses, and client-supplied scope", () => {
    assert.deepEqual(staffTaskListQuerySchema.parse({}), { limit: 20 });
    assert.equal(
      staffTaskListQuerySchema.parse({
        status: STAFF_TASK_STATUS.IN_PROGRESS,
      }).status,
      STAFF_TASK_STATUS.IN_PROGRESS
    );
    assert.equal(
      staffTaskListQuerySchema.safeParse({ status: "unknown" }).success,
      false
    );
    assert.equal(
      staffTaskListQuerySchema.safeParse({ limit: "51" }).success,
      false
    );
    assert.equal(
      staffTaskListQuerySchema.safeParse({ assigneeId: OTHER_STAFF_ID })
        .success,
      false
    );
    assert.equal(
      staffTaskStatusSchema.safeParse({
        status: STAFF_TASK_STATUS.COMPLETED,
      }).success,
      true
    );
    assert.equal(
      staffTaskStatusSchema.safeParse({ status: "archived" }).success,
      false
    );
    assert.equal(
      staffTaskStatusSchema.safeParse({
        status: STAFF_TASK_STATUS.COMPLETED,
        assigneeId: OTHER_STAFF_ID,
      }).success,
      false
    );
  });

  it("validates dashboard, activity, and schedule ranges", () => {
    assert.equal(
      staffDashboardQuerySchema.safeParse({
        from: "2026-12-04T00:00:00.000Z",
        to: "2026-12-05T00:00:00.000Z",
      }).success,
      true
    );
    assert.equal(
      staffDashboardQuerySchema.safeParse({
        from: "2026-12-05T00:00:00.000Z",
        to: "2026-12-04T00:00:00.000Z",
      }).success,
      false
    );
    assert.equal(
      staffDashboardQuerySchema.safeParse({
        from: "2026-12-04T00:00:00.000Z",
      }).success,
      false
    );
    assert.deepEqual(staffActivityQuerySchema.parse({}), { limit: 20 });
    assert.equal(
      staffActivityQuerySchema.safeParse({ limit: "0" }).success,
      false
    );
    assert.equal(
      staffScheduleQuerySchema.safeParse({
        from: "2026-12-01T00:00:00.000Z",
        to: "2026-12-09T00:00:00.000Z",
      }).success,
      true
    );
    assert.equal(
      staffScheduleQuerySchema.safeParse({
        from: "2026-01-01T00:00:00.000Z",
        to: "2026-03-01T00:00:00.000Z",
      }).success,
      false
    );
  });
});

describe("receptionist validation and patient privacy", () => {
  it("rejects privilege fields and invalid receptionist search input", () => {
    const validRegistration = {
      fullName: "Alex Patient",
      email: "alex.patient@example.test",
    };
    assert.equal(receptionistPatientRegistrationSchema.safeParse(validRegistration).success, true);
    assert.equal(
      receptionistPatientRegistrationSchema.safeParse({
        ...validRegistration,
        role: USER_ROLES.STAFF,
      }).success,
      false
    );
    assert.equal(
      receptionistPatientSearchQuerySchema.safeParse({ q: "x" }).success,
      false
    );
    assert.equal(
      receptionistPatientSearchQuerySchema.safeParse({ q: "patient", limit: "101" }).success,
      false
    );
  });

  it("serializes only administrative patient fields", () => {
    const patient = serializeAdministrativePatient({
      _id: new mongoose.Types.ObjectId(STAFF_ID),
      fullName: "Alex Patient",
      email: "alex.patient@example.test",
      phone: "1234567890",
      dateOfBirth: new Date("1990-01-01T00:00:00.000Z"),
      bloodGroup: "O+",
      password: "secret-hash",
      role: USER_ROLES.PATIENT,
      medicalHistory: [{ diagnosis: "restricted" }],
      status: ACCOUNT_STATUS.ACTIVE,
      isEmailVerified: true,
    });

    assert.equal(patient.fullName, "Alex Patient");
    assert.equal("bloodGroup" in patient, false);
    assert.equal("password" in patient, false);
    assert.equal("medicalHistory" in patient, false);
  });
});

describe("staff portal authorization", () => {
  it("requires authentication for every staff portal endpoint", async () => {
    const responses = await Promise.all([
      request(app).get("/api/v1/staff/context"),
      request(app).get("/api/v1/staff/receptionist/patients/search?q=patient"),
      request(app).get("/api/v1/staff/profile"),
      request(app).patch("/api/v1/staff/profile").send({ fullName: "Sam Staff" }),
      request(app).get("/api/v1/staff/dashboard"),
      request(app).get("/api/v1/staff/tasks"),
      request(app).patch(`/api/v1/staff/tasks/${TASK_ID}/status`).send({
        status: STAFF_TASK_STATUS.COMPLETED,
      }),
      request(app).get("/api/v1/staff/notifications"),
      request(app).patch(
        "/api/v1/staff/notifications/64b000000000000000000401/read"
      ),
      request(app).patch("/api/v1/staff/notifications/read-all"),
      request(app).get("/api/v1/staff/activity"),
      request(app).get(
        "/api/v1/staff/schedule?from=2026-12-04T00:00:00.000Z&to=2026-12-05T00:00:00.000Z"
      ),
    ]);

    for (const response of responses) {
      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    }
  });

  it("rejects non-staff roles from staff routes and staff from other portals", async () => {
    const patient = buildUser({
      role: USER_ROLES.PATIENT,
      designation: null,
    });

    await withSession(patient, async () => {
      const staffResponse = await request(app)
        .get("/api/v1/staff/context")
        .set("Cookie", cookie);
      assert.equal(staffResponse.status, 403);
      assert.equal(staffResponse.body.message, "You do not have permission to access this resource");
    });

    await withSession(buildUser(), async () => {
      const patientNotifications = await request(app)
        .get("/api/v1/notifications")
        .set("Cookie", cookie);
      assert.equal(patientNotifications.status, 403);

      const doctorProfile = await request(app)
        .get("/api/v1/doctor/profile")
        .set("Cookie", cookie);
      assert.equal(doctorProfile.status, 403);
    });
  });

  it("enforces designation permissions for designation-specific checks", async () => {
    const receptionist = buildUser({
      designation: STAFF_DESIGNATIONS.RECEPTIONIST,
    });

    await withSession(receptionist, async () => {
      const appointments = await request(app)
        .get("/api/v1/staff/appointments")
        .set("Cookie", cookie);
      assert.equal(appointments.status, 200);

      const nursing = await request(app)
        .get("/api/v1/staff/nursing")
        .set("Cookie", cookie);
      assert.equal(nursing.status, 403);
    });

    await withSession(buildUser({ designation: STAFF_DESIGNATIONS.NURSE }), async () => {
      const appointments = await request(app)
        .get("/api/v1/staff/appointments")
        .set("Cookie", cookie);
      assert.equal(appointments.status, 403);

      const nursing = await request(app)
        .get("/api/v1/staff/nursing")
        .set("Cookie", cookie);
      assert.equal(nursing.status, 200);

      const receptionistSearch = await request(app)
        .get("/api/v1/staff/receptionist/patients/search?q=patient")
        .set("Cookie", cookie);
      assert.equal(receptionistSearch.status, 403);
    });

    await withSession(receptionist, async () => {
      const invalidSearch = await request(app)
        .get("/api/v1/staff/receptionist/patients/search?q=x")
        .set("Cookie", cookie);
      assert.equal(invalidSearch.status, 400);
      assert.equal(invalidSearch.body.success, false);
    });
  });

  it("returns only the authenticated staff member's designation permissions", async () => {
    const originalUserFindOne = User.findOne;
    const originalCount = Notification.countDocuments;
    User.findOne = () => chain(buildUser());
    Notification.countDocuments = async () => 2;

    try {
      await withSession(buildUser(), async () => {
        const response = await request(app)
          .get("/api/v1/staff/context")
          .set("Cookie", cookie);

        assert.equal(response.status, 200);
        assert.equal(response.body.data.profile.designation, STAFF_DESIGNATIONS.NURSE);
        assert.deepEqual(response.body.data.permissions, [
          STAFF_PERMISSIONS.PATIENT_BASIC_VIEW,
          STAFF_PERMISSIONS.NURSING_VIEW,
          STAFF_PERMISSIONS.VITALS_RECORD,
        ]);
        assert.equal(response.body.data.unreadNotificationCount, 2);
      });
    } finally {
      User.findOne = originalUserFindOne;
      Notification.countDocuments = originalCount;
    }
  });
});

describe("staff profile", () => {
  it("returns safe self profile fields and never exposes internal secrets", async () => {
    const originalUserFindOne = User.findOne;
    let filter;
    User.findOne = (value) => {
      filter = value;
      return chain({
        ...buildUser(),
        password: "hashed-secret",
        profilePhoto: { secureUrl: "https://example.test/me.jpg" },
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        lastLoginAt: new Date("2026-12-01T08:00:00.000Z"),
      });
    };

    try {
      await withSession(buildUser(), async () => {
        const response = await request(app)
          .get("/api/v1/staff/profile")
          .set("Cookie", cookie);

        assert.equal(response.status, 200);
        assert.deepEqual(filter, {
          _id: STAFF_ID,
          role: USER_ROLES.STAFF,
        });
        assert.equal(response.body.data.profile.fullName, "Sam Staff");
        assert.equal(response.body.data.profile.designationLabel, "Nurse");
        assert.equal(response.body.data.profile.department, null);
        assert.equal(response.body.data.profile.profilePhotoUrl, "https://example.test/me.jpg");
        const serialized = JSON.stringify(response.body);
        assert.equal(serialized.includes("hashed-secret"), false);
        assert.equal(serialized.includes("password"), false);
      });
    } finally {
      User.findOne = originalUserFindOne;
    }
  });

  it("updates only the name and records a read-only self activity", async () => {
    const originalUserFindOneAndUpdate = User.findOneAndUpdate;
    const originalActivityCreate = StaffActivity.create;
    let updateFilter;
    let updateDocument;
    let activity;
    User.findOneAndUpdate = (filter, update) => {
      updateFilter = filter;
      updateDocument = update;
      return chain({
        ...buildUser(),
        fullName: update.$set.fullName,
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
      });
    };
    StaffActivity.create = async (value) => {
      activity = value;
    };

    try {
      await withSession(buildUser(), async () => {
        const response = await request(app)
          .patch("/api/v1/staff/profile")
          .set("Cookie", cookie)
          .send({ fullName: "  Sam   Updated " });

        assert.equal(response.status, 200);
        assert.equal(response.body.data.profile.fullName, "Sam Updated");
        assert.deepEqual(updateFilter, {
          _id: STAFF_ID,
          role: USER_ROLES.STAFF,
        });
        assert.deepEqual(updateDocument, {
          $set: { fullName: "Sam Updated" },
        });
        assert.equal(activity.category, STAFF_ACTIVITY_CATEGORY.PROFILE);
        assert.equal(activity.actorId, STAFF_ID);

        for (const key of ["email", "role", "designation", "status"]) {
          const rejected = await request(app)
            .patch("/api/v1/staff/profile")
            .set("Cookie", cookie)
            .send({ fullName: "Another Name", [key]: "tampered" });
          assert.equal(rejected.status, 400);
        }
      });
    } finally {
      User.findOneAndUpdate = originalUserFindOneAndUpdate;
      StaffActivity.create = originalActivityCreate;
    }
  });
});

describe("staff tasks and ownership", () => {
  it("scopes task lists to the authenticated assignee", async () => {
    const originalFind = StaffTask.find;
    const originalCount = StaffTask.countDocuments;
    let filter;
    let countFilter;
    StaffTask.find = (value) => {
      filter = value;
      return chain([buildTask()]);
    };
    StaffTask.countDocuments = async (value) => {
      countFilter = value;
      return 1;
    };

    try {
      const result = await listStaffTasks({
        staffId: STAFF_ID,
        status: STAFF_TASK_STATUS.PENDING,
        limit: 20,
      });

      assert.equal(filter.assigneeId.toString(), STAFF_ID);
      assert.equal(filter.status, STAFF_TASK_STATUS.PENDING);
      assert.equal(countFilter.assigneeId.toString(), STAFF_ID);
      assert.equal(result.total, 1);
      assert.deepEqual(result.tasks[0].allowedStatusTransitions, [
        STAFF_TASK_STATUS.IN_PROGRESS,
        STAFF_TASK_STATUS.COMPLETED,
        STAFF_TASK_STATUS.CANCELLED,
      ]);
    } finally {
      StaffTask.find = originalFind;
      StaffTask.countDocuments = originalCount;
    }
  });

  it("updates an owned task only through permitted transitions", async () => {
    const originalFindOne = StaffTask.findOne;
    const originalActivityCreate = StaffActivity.create;
    let filter;
    let savedStatus;
    let activity;
    const task = {
      ...buildTask(),
      save: async function save() {
        savedStatus = this.status;
      },
    };
    StaffTask.findOne = async (value) => {
      filter = value;
      return task;
    };
    StaffActivity.create = async (value) => {
      activity = value;
    };

    try {
      const result = await updateStaffTaskStatus({
        staffId: STAFF_ID,
        taskId: TASK_ID,
        status: STAFF_TASK_STATUS.COMPLETED,
      });

      assert.equal(filter.assigneeId.toString(), STAFF_ID);
      assert.equal(filter._id.toString(), TASK_ID);
      assert.equal(savedStatus, STAFF_TASK_STATUS.COMPLETED);
      assert.equal(result.status, STAFF_TASK_STATUS.COMPLETED);
      assert.ok(result.completedAt instanceof Date);
      assert.equal(activity.category, STAFF_ACTIVITY_CATEGORY.TASK);
      assert.equal(activity.referenceType, "task");
      assert.equal(activity.referenceId.toString(), TASK_ID);
    } finally {
      StaffTask.findOne = originalFindOne;
      StaffActivity.create = originalActivityCreate;
    }
  });

  it("rejects invalid transitions and tasks owned by another staff member", async () => {
    const originalFindOne = StaffTask.findOne;
    let lookedUpFilter;
    StaffTask.findOne = async (value) => {
      lookedUpFilter = value;
      return {
        ...buildTask({ status: STAFF_TASK_STATUS.COMPLETED }),
        save: async () => {},
      };
    };

    try {
      await assert.rejects(
        updateStaffTaskStatus({
          staffId: STAFF_ID,
          taskId: TASK_ID,
          status: STAFF_TASK_STATUS.IN_PROGRESS,
        }),
        (error) => error.statusCode === 409
      );
      assert.equal(lookedUpFilter.assigneeId.toString(), STAFF_ID);

      StaffTask.findOne = async (value) => {
        lookedUpFilter = value;
        return null;
      };
      await assert.rejects(
        updateStaffTaskStatus({
          staffId: STAFF_ID,
          taskId: TASK_ID,
          status: STAFF_TASK_STATUS.COMPLETED,
        }),
        (error) => error.statusCode === 404
      );
      assert.equal(lookedUpFilter.assigneeId.toString(), STAFF_ID);
    } finally {
      StaffTask.findOne = originalFindOne;
    }
  });

  it("rejects client-supplied task ownership on HTTP updates", async () => {
    await withSession(buildUser(), async () => {
      const response = await request(app)
        .patch(`/api/v1/staff/tasks/${TASK_ID}/status`)
        .set("Cookie", cookie)
        .send({
          status: STAFF_TASK_STATUS.COMPLETED,
          assigneeId: OTHER_STAFF_ID,
        });
      assert.equal(response.status, 400);
    });
  });
});

describe("staff notifications", () => {
  it("scopes notification listing and read actions to the authenticated recipient", async () => {
    const originalFind = Notification.find;
    const originalCount = Notification.countDocuments;
    const originalUpdateOne = Notification.updateOne;
    const originalFindOne = Notification.findOne;
    const originalUpdateMany = Notification.updateMany;
    const notificationId = "64b000000000000000000401";
    let listFilter;
    let readFilter;
    let readAllFilter;
    const record = {
      _id: new mongoose.Types.ObjectId(notificationId),
      type: "appointment_booked",
      title: "Update",
      message: "Staff update",
      createdAt: new Date(),
      readAt: null,
    };

    Notification.find = (filter) => {
      listFilter = filter;
      return chain([record]);
    };
    Notification.countDocuments = async () => 1;
    Notification.updateOne = async (filter) => {
      readFilter = filter;
    };
    Notification.findOne = () => chain(record);
    Notification.updateMany = async (filter) => {
      readAllFilter = filter;
      return { modifiedCount: 1 };
    };

    try {
      await withSession(buildUser(), async () => {
        const list = await request(app)
          .get("/api/v1/staff/notifications?limit=20")
          .set("Cookie", cookie)
          .set("Authorization", `Bearer ${"5".repeat(64)}`);

        assert.equal(list.status, 200);
        assert.equal(listFilter.recipientId.toString(), STAFF_ID);
        assert.equal(list.body.data.unreadCount, 1);

        const read = await request(app)
          .patch(`/api/v1/staff/notifications/${notificationId}/read`)
          .set("Cookie", cookie);
        assert.equal(read.status, 200);
        assert.equal(readFilter.recipientId.toString(), STAFF_ID);
        assert.equal(readFilter._id.toString(), notificationId);

        const readAll = await request(app)
          .patch("/api/v1/staff/notifications/read-all")
          .set("Cookie", cookie);
        assert.equal(readAll.status, 200);
        assert.equal(readAllFilter.recipientId.toString(), STAFF_ID);

        const scopedQuery = await request(app)
          .get(`/api/v1/staff/notifications?recipientId=${OTHER_STAFF_ID}`)
          .set("Cookie", cookie);
        assert.equal(scopedQuery.status, 400);
      });
    } finally {
      Notification.find = originalFind;
      Notification.countDocuments = originalCount;
      Notification.updateOne = originalUpdateOne;
      Notification.findOne = originalFindOne;
      Notification.updateMany = originalUpdateMany;
    }
  });

  it("does not allow a staff member to mark another recipient's notification", async () => {
    const originalUpdateOne = Notification.updateOne;
    const originalFindOne = Notification.findOne;
    const originalCount = Notification.countDocuments;
    let readFilter;
    Notification.updateOne = async (filter) => {
      readFilter = filter;
    };
    Notification.findOne = () => chain(null);
    Notification.countDocuments = async () => 0;

    try {
      await withSession(buildUser(), async () => {
        const response = await request(app)
          .patch("/api/v1/staff/notifications/64b000000000000000000402/read")
          .set("Cookie", cookie);

        assert.equal(response.status, 404);
        assert.equal(readFilter.recipientId.toString(), STAFF_ID);
      });
    } finally {
      Notification.updateOne = originalUpdateOne;
      Notification.findOne = originalFindOne;
      Notification.countDocuments = originalCount;
    }
  });
});

describe("staff activity and schedule", () => {
  it("returns only the authenticated staff member's activity and exposes no write route", async () => {
    const originalFind = StaffActivity.find;
    let filter;
    StaffActivity.find = (value) => {
      filter = value;
      return chain([buildActivity()]);
    };

    try {
      await withSession(buildUser(), async () => {
        const response = await request(app)
          .get("/api/v1/staff/activity")
          .set("Cookie", cookie);

        assert.equal(response.status, 200);
        assert.equal(filter.actorId.toString(), STAFF_ID);
        assert.equal(response.body.data.activities.length, 1);
        assert.equal(response.body.data.activities[0].actorId, undefined);

        const writeAttempt = await request(app)
          .post("/api/v1/staff/activity")
          .set("Cookie", cookie)
          .send({ description: "tampered" });
        assert.equal(writeAttempt.status, 404);
      });
    } finally {
      StaffActivity.find = originalFind;
    }
  });

  it("scopes schedule tasks to the assignee and validates the range", async () => {
    const originalFind = StaffTask.find;
    let filter;
    StaffTask.find = (value) => {
      filter = value;
      return chain([buildTask()]);
    };

    try {
      const from = new Date("2026-12-01T00:00:00.000Z");
      const to = new Date("2026-12-08T00:00:00.000Z");
      const result = await getStaffSchedule({
        staffId: STAFF_ID,
        from,
        to,
      });

      assert.equal(filter.assigneeId.toString(), STAFF_ID);
      assert.equal(filter.dueAt.$gte, from);
      assert.equal(filter.dueAt.$lt, to);
      assert.equal(result.tasks.length, 1);
      assert.deepEqual(result.capabilities, {
        workingHours: false,
        shifts: false,
        leave: false,
      });

      await withSession(buildUser(), async () => {
        const invalid = await request(app)
          .get("/api/v1/staff/schedule?from=2026-12-04T00:00:00.000Z")
          .set("Cookie", cookie);
        assert.equal(invalid.status, 400);
      });
    } finally {
      StaffTask.find = originalFind;
    }
  });
});

describe("staff dashboard", () => {
  it("derives overview counts from the authenticated staff member's data only", async () => {
    const originalTaskFind = StaffTask.find;
    const originalTaskCount = StaffTask.countDocuments;
    const originalActivityFind = StaffActivity.find;
    const originalNotificationFind = Notification.find;
    const originalNotificationCount = Notification.countDocuments;
    const today = buildTask();
    const upcoming = buildTask({
      _id: new mongoose.Types.ObjectId("64b000000000000000000202"),
      dueAt: new Date("2026-12-10T09:00:00.000Z"),
    });
    const assigneeFilters = [];

    StaffTask.countDocuments = async (filter) => {
      assigneeFilters.push(filter.assigneeId);
      if (filter.completedAt) return 1;
      if (filter.dueAt?.$lt) return 1;
      if (filter.dueAt?.$gte) return 1;
      if (filter.status === STAFF_TASK_STATUS.PENDING) return 3;
      if (filter.status === STAFF_TASK_STATUS.IN_PROGRESS) return 1;
      if (filter.status === STAFF_TASK_STATUS.COMPLETED) return 4;
      if (filter.status === STAFF_TASK_STATUS.CANCELLED) return 0;
      return 0;
    };
    StaffTask.find = (filter) => {
      assigneeFilters.push(filter.assigneeId);
      return chain(filter.dueAt?.$lt ? [today] : [upcoming]);
    };
    StaffActivity.find = () => chain([buildActivity()]);
    Notification.find = () => chain([]);
    Notification.countDocuments = async () => 2;

    try {
      const from = new Date("2026-12-04T00:00:00.000Z");
      const to = new Date("2026-12-05T00:00:00.000Z");
      const result = await getStaffDashboard({
        staffId: STAFF_ID,
        from,
        to,
      });

      assert.ok(assigneeFilters.length >= 8);
      for (const assigneeId of assigneeFilters) {
        assert.equal(assigneeId.toString(), STAFF_ID);
      }
      assert.deepEqual(result.stats, {
        pending: 3,
        inProgress: 1,
        completed: 4,
        completedToday: 1,
        cancelled: 0,
        dueToday: 1,
        upcoming: 1,
      });
      assert.equal(result.todayTasks.length, 1);
      assert.equal(result.upcomingTasks.length, 1);
      assert.equal(result.unreadNotificationCount, 2);
      assert.equal(result.recentActivity.length, 1);
    } finally {
      StaffTask.find = originalTaskFind;
      StaffTask.countDocuments = originalTaskCount;
      StaffActivity.find = originalActivityFind;
      Notification.find = originalNotificationFind;
      Notification.countDocuments = originalNotificationCount;
    }
  });
});
