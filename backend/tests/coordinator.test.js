import { describe, it } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import Notification from "../src/models/Notification.js";
import QueueEntry from "../src/models/QueueEntry.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import StaffTask from "../src/models/StaffTask.js";
import User from "../src/models/User.js";
import { AUTH_CONFIG } from "../src/config/auth.js";
import {
  COORDINATOR_DEPARTMENTS,
  COORDINATOR_LIMITS,
  COORDINATOR_REPORT_TYPES,
  COORDINATOR_TASK_CATEGORIES,
} from "../src/constants/coordinator.js";
import { NOTIFICATION_TYPES } from "../src/constants/notification.js";
import {
  STAFF_DESIGNATION_PERMISSIONS,
  STAFF_PERMISSIONS,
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
} from "../src/constants/staff.js";
import {
  createCoordinatorTask,
  getCoordinatorAppointmentFlow,
  getCoordinatorDashboard,
  getCoordinatorDepartments,
  getCoordinatorReport,
  getCoordinatorTask,
  listCoordinatorStaff,
  listCoordinatorTasks,
  reassignCoordinatorTask,
  serializeCoordinatorTask,
  updateCoordinatorTaskStatus,
} from "../src/services/coordinator.service.js";
import {
  coordinatorAppointmentFlowQuerySchema,
  coordinatorReportQuerySchema,
  coordinatorStaffDirectoryQuerySchema,
  coordinatorTaskCreateSchema,
  coordinatorTaskListQuerySchema,
} from "../src/validators/coordinator.validators.js";

const COORDINATOR_ID = "64f000000000000000000101";
const NURSE_ID = "64f000000000000000000102";
const RECEPTIONIST_ID = "64f000000000000000000103";
const LAB_ID = "64f000000000000000000104";
const BILLING_ID = "64f000000000000000000105";
const PHARMACIST_ID = "64f000000000000000000106";
const TASK_ID = "64f000000000000000000201";
const APPOINTMENT_ID = "64f000000000000000000301";
const QUEUE_ID = "64f000000000000000000401";

const oid = (value) => new mongoose.Types.ObjectId(value);
const NOW = new Date("2026-12-08T09:00:00.000Z");
const FUTURE = new Date("2026-12-20T10:00:00.000Z");
const cookie = `${AUTH_CONFIG.cookie.name}=${"f".repeat(64)}`;

const staffUser = (overrides = {}) => ({
  _id: oid(COORDINATOR_ID),
  fullName: "Cora Coordinator",
  email: "cora.coordinator@example.test",
  role: USER_ROLES.STAFF,
  designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
  status: ACCOUNT_STATUS.ACTIVE,
  isEmailVerified: true,
  ...overrides,
});

const nurse = {
  _id: oid(NURSE_ID),
  fullName: "Nina Nurse",
  designation: STAFF_DESIGNATIONS.NURSE,
  status: ACCOUNT_STATUS.ACTIVE,
};

const receptionist = {
  _id: oid(RECEPTIONIST_ID),
  fullName: "Ravi Reception",
  designation: STAFF_DESIGNATIONS.RECEPTIONIST,
  status: ACCOUNT_STATUS.ACTIVE,
};

const pharmacist = {
  _id: oid(PHARMACIST_ID),
  fullName: "Priya Pharmacist",
  designation: STAFF_DESIGNATIONS.PHARMACIST,
  status: ACCOUNT_STATUS.ACTIVE,
};

const populatedTask = (overrides = {}) => ({
  _id: oid(TASK_ID),
  title: "Check appointment check-in delays",
  description: "Review the front desk queue and report delays.",
  category: COORDINATOR_TASK_CATEGORIES.APPOINTMENT_FLOW,
  department: COORDINATOR_DEPARTMENTS.NURSING,
  priority: STAFF_TASK_PRIORITY.HIGH,
  status: STAFF_TASK_STATUS.PENDING,
  dueAt: FUTURE,
  completedAt: null,
  assignedById: {
    _id: oid(COORDINATOR_ID),
    fullName: "Cora Coordinator",
    designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
  },
  reassignedAt: null,
  reassignedById: null,
  reassignmentCount: 0,
  assigneeId: { ...nurse },
  createdAt: NOW,
  updatedAt: NOW,
  ...overrides,
});

const rawTask = (overrides = {}) => {
  const task = {
    _id: oid(TASK_ID),
    title: "Check appointment check-in delays",
    description: "Review the front desk queue and report delays.",
    category: COORDINATOR_TASK_CATEGORIES.APPOINTMENT_FLOW,
    department: COORDINATOR_DEPARTMENTS.NURSING,
    priority: STAFF_TASK_PRIORITY.HIGH,
    status: STAFF_TASK_STATUS.PENDING,
    dueAt: FUTURE,
    completedAt: null,
    assigneeId: oid(NURSE_ID),
    assignedById: oid(COORDINATOR_ID),
    reassignedAt: null,
    reassignedById: null,
    reassignmentCount: 0,
    ...overrides,
  };
  task.save = async () => task;
  return task;
};

const appointmentDoc = (overrides = {}) => ({
  _id: oid(APPOINTMENT_ID),
  patientId: { _id: oid("64f000000000000000000501"), fullName: "Alex Patient" },
  doctorId: {
    _id: oid("64f000000000000000000502"),
    fullName: "Dana Doctor",
    designation: "Physician",
  },
  scheduledAt: NOW,
  durationMinutes: 30,
  type: "in_person",
  status: "confirmed",
  checkedInAt: NOW,
  completedAt: null,
  cancelledAt: null,
  noShowAt: null,
  ...overrides,
});

const queueDoc = (overrides = {}) => ({
  _id: oid(QUEUE_ID),
  appointmentId: oid(APPOINTMENT_ID),
  status: "waiting",
  checkedInAt: NOW,
  calledAt: null,
  startedAt: null,
  completedAt: null,
  removedAt: null,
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
      _id: "coordinator-session",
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
  [User, "findOne", () => chain({ ...nurse })],
  [User, "find", () => chain([])],
  [User, "countDocuments", async () => 0],
  [User, "aggregate", () => aggregate([])],
  [StaffTask, "find", () => chain([])],
  [StaffTask, "findOne", () => chain(populatedTask())],
  [StaffTask, "findById", async () => rawTask()],
  [StaffTask, "create", async (doc) => ({ _id: oid(TASK_ID), ...doc })],
  [StaffTask, "countDocuments", async () => 0],
  [StaffTask, "aggregate", () => aggregate([])],
  [StaffActivity, "find", () => chain([])],
  [StaffActivity, "create", async (doc) => ({ _id: oid("64f000000000000000000601"), ...doc })],
  [Appointment, "find", () => chain([])],
  [Appointment, "countDocuments", async () => 0],
  [Appointment, "aggregate", () => aggregate([])],
  [QueueEntry, "find", () => chain([])],
  [QueueEntry, "countDocuments", async () => 0],
  [Notification, "create", async (doc) => doc],
];

const stubs = (...overrides) => [...defaultStubs(), ...overrides];

const assertRejectsWithStatus = async (promise, statusCode, message) => {
  await assert.rejects(promise, (error) => {
    assert.equal(error.statusCode, statusCode, error.message);
    if (message) assert.match(error.message, message);
    return true;
  });
};

describe("Coordinator validation and permissions", () => {
  it("grants coordinators granular coordination permissions only", () => {
    const granted =
      STAFF_DESIGNATION_PERMISSIONS[STAFF_DESIGNATIONS.CLINIC_COORDINATOR];
    for (const key of [
      "COORDINATOR_ACCESS",
      "COORDINATOR_DASHBOARD_VIEW",
      "COORDINATOR_STAFF_VIEW",
      "COORDINATOR_TASK_VIEW",
      "COORDINATOR_TASK_ASSIGN",
      "COORDINATOR_TASK_REASSIGN",
      "COORDINATOR_TASK_STATUS_UPDATE",
      "COORDINATOR_DEPARTMENT_VIEW",
      "COORDINATOR_APPOINTMENT_FLOW_VIEW",
      "COORDINATOR_REPORT_VIEW",
    ]) {
      assert.ok(granted.includes(STAFF_PERMISSIONS[key]), `missing ${key}`);
    }

    for (const designation of [
      STAFF_DESIGNATIONS.NURSE,
      STAFF_DESIGNATIONS.RECEPTIONIST,
      STAFF_DESIGNATIONS.PHARMACIST,
    ]) {
      assert.equal(
        STAFF_DESIGNATION_PERMISSIONS[designation].some((permission) =>
          permission.startsWith("coordinator:")
        ),
        false,
        `${designation} must not receive coordinator permissions`
      );
    }
  });

  it("validates task creation without accepting client-controlled identity", () => {
    const valid = {
      assigneeId: NURSE_ID,
      title: "  Prepare afternoon huddle ",
      description: "Review queue delays.",
      category: COORDINATOR_TASK_CATEGORIES.APPOINTMENT_FLOW,
      department: COORDINATOR_DEPARTMENTS.NURSING,
      priority: STAFF_TASK_PRIORITY.HIGH,
      dueAt: FUTURE.toISOString(),
    };

    const parsed = coordinatorTaskCreateSchema.parse(valid);
    assert.equal(parsed.title, "Prepare afternoon huddle");
    assert.equal(parsed.category, COORDINATOR_TASK_CATEGORIES.APPOINTMENT_FLOW);
    assert.equal(parsed.department, COORDINATOR_DEPARTMENTS.NURSING);

    for (const key of ["coordinatorId", "status", "assignee", "role"]) {
      assert.equal(
        coordinatorTaskCreateSchema.safeParse({
          ...valid,
          [key]: "tampered",
        }).success,
        false
      );
    }

    assert.equal(
      coordinatorTaskCreateSchema.safeParse({
        ...valid,
        assigneeId: "not-an-id",
      }).success,
      false
    );
    assert.equal(
      coordinatorTaskCreateSchema.safeParse({ ...valid, title: "x" }).success,
      false
    );
    assert.equal(
      coordinatorTaskCreateSchema.safeParse({
        ...valid,
        dueAt: "2020-01-01T00:00:00.000Z",
      }).success,
      false
    );
  });

  it("validates task, directory, appointment and report filters", () => {
    assert.equal(coordinatorTaskListQuerySchema.parse({}).limit, 20);
    assert.equal(
      coordinatorTaskListQuerySchema.parse({ overdue: "true" }).overdue,
      true
    );
    assert.equal(
      coordinatorTaskListQuerySchema.safeParse({
        overdue: "true",
        status: STAFF_TASK_STATUS.COMPLETED,
      }).success,
      false
    );
    assert.equal(
      coordinatorTaskListQuerySchema.safeParse({ limit: "51" }).success,
      false
    );
    assert.equal(
      coordinatorTaskListQuerySchema.safeParse({
        department: "emergency",
      }).success,
      false
    );

    assert.equal(
      coordinatorStaffDirectoryQuerySchema.parse({}).status,
      ACCOUNT_STATUS.ACTIVE
    );
    assert.equal(
      coordinatorStaffDirectoryQuerySchema.safeParse({
        designation: STAFF_DESIGNATIONS.NURSE,
        email: "nurse@example.test",
      }).success,
      false
    );

    assert.equal(
      coordinatorAppointmentFlowQuerySchema.safeParse({
        date: "2026-02-31",
      }).success,
      false
    );
    assert.equal(
      coordinatorAppointmentFlowQuerySchema.safeParse({
        date: "2026-02-28",
      }).success,
      true
    );
    assert.equal(
      coordinatorAppointmentFlowQuerySchema.safeParse({
        status: "invented_status",
      }).success,
      false
    );

    assert.equal(
      coordinatorReportQuerySchema.safeParse({
        type: COORDINATOR_REPORT_TYPES.APPOINTMENT_FLOW,
        department: COORDINATOR_DEPARTMENTS.NURSING,
      }).success,
      false
    );
    assert.equal(
      coordinatorReportQuerySchema.safeParse({
        type: COORDINATOR_REPORT_TYPES.TASK_COMPLETION,
        from: "2026-01-01",
        to: "2026-03-01",
      }).success,
      false
    );
    assert.equal(
      coordinatorReportQuerySchema.safeParse({
        type: COORDINATOR_REPORT_TYPES.TASK_COMPLETION,
        from: "2026-01-01",
      }).success,
      false
    );
  });

  it("serializes authoritative task fields and allowed transitions", () => {
    const serialized = serializeCoordinatorTask(populatedTask());
    assert.equal(serialized.department, COORDINATOR_DEPARTMENTS.NURSING);
    assert.equal(serialized.departmentLabel, "Nursing");
    assert.equal(serialized.assignee.fullName, "Nina Nurse");
    assert.equal(serialized.assignee.department, COORDINATOR_DEPARTMENTS.NURSING);
    assert.deepEqual(serialized.allowedStatusTransitions, [
      STAFF_TASK_STATUS.IN_PROGRESS,
      STAFF_TASK_STATUS.COMPLETED,
      STAFF_TASK_STATUS.CANCELLED,
    ]);
  });
});

describe("Coordinator route authorization", () => {
  it("rejects unauthenticated and non-coordinator staff", async () => {
    const unauthenticated = await request(app).get(
      "/api/v1/staff/coordinator/dashboard"
    );
    assert.equal(unauthenticated.status, 401);

    await withSession(
      staffUser({ designation: STAFF_DESIGNATIONS.NURSE }),
      async () => {
        const response = await request(app)
          .get("/api/v1/staff/coordinator/dashboard")
          .set("Cookie", cookie);
        assert.equal(response.status, 403);
      }
    );

    await withSession(
      staffUser({ role: USER_ROLES.DOCTOR, designation: null }),
      async () => {
        const response = await request(app)
          .get("/api/v1/staff/coordinator/dashboard")
          .set("Cookie", cookie);
        assert.equal(response.status, 403);
      }
    );
  });

  it("does not let coordinators bypass module-specific authorization", async () => {
    await withSession(staffUser(), async () => {
      const nursing = await request(app)
        .get("/api/v1/staff/nurse")
        .set("Cookie", cookie);
      assert.equal(nursing.status, 403);

      const pharmacy = await request(app)
        .get("/api/v1/staff/pharmacy/dashboard")
        .set("Cookie", cookie);
      assert.equal(pharmacy.status, 403);
    });
  });

  it("serves the dashboard to coordinators", async () => {
    const stubsToUse = stubs(
      [Appointment, "countDocuments", async () => 2],
      [QueueEntry, "countDocuments", async () => 1],
      [StaffTask, "countDocuments", async () => 2],
      [
        StaffTask,
        "aggregate",
        () =>
          aggregate([
            {
              _id: COORDINATOR_DEPARTMENTS.NURSING,
              total: 4,
              open: 2,
              overdue: 1,
              completedInRange: 1,
            },
          ]),
      ],
      [
        User,
        "aggregate",
        () => aggregate([{ _id: STAFF_DESIGNATIONS.NURSE, count: 3 }]),
      ],
      [Appointment, "find", () => chain([appointmentDoc()])],
      [StaffActivity, "find", () => chain([])]
    );

    await withStubs(stubsToUse, () =>
      withSession(staffUser(), async () => {
        const response = await request(app)
          .get("/api/v1/staff/coordinator/dashboard")
          .set("Cookie", cookie);
        assert.equal(response.status, 200);
        assert.equal(response.body.data.stats.departments, 5);
        assert.equal(response.body.data.stats.activeStaff, 3);
        assert.equal(response.body.data.todayAppointments.length, 1);
      })
    );
  });
});

describe("Coordinator dashboard and departments", () => {
  it("builds dashboard metrics from real operational collections", async () => {
    let activityCreateCalls = 0;

    await withStubs(
      stubs(
        [
          Appointment,
          "countDocuments",
          async (filter) => (filter.checkedInAt ? 3 : 4),
        ],
        [QueueEntry, "countDocuments", async () => 2],
        [StaffTask, "countDocuments", async () => 5],
        [
          StaffTask,
          "aggregate",
          () =>
            aggregate([
              {
                _id: COORDINATOR_DEPARTMENTS.RECEPTION,
                total: 6,
                open: 4,
                overdue: 2,
                completedInRange: 1,
              },
              {
                _id: COORDINATOR_DEPARTMENTS.NURSING,
                total: 3,
                open: 1,
                overdue: 0,
                completedInRange: 2,
              },
            ]),
        ],
        [
          User,
          "aggregate",
          () =>
            aggregate([
              { _id: STAFF_DESIGNATIONS.RECEPTIONIST, count: 2 },
              { _id: STAFF_DESIGNATIONS.NURSE, count: 3 },
              { _id: STAFF_DESIGNATIONS.PHARMACIST, count: 1 },
            ]),
        ],
        [Appointment, "find", () => chain([appointmentDoc()])],
        [
          StaffActivity,
          "find",
          () =>
            chain([
              {
                _id: oid("64f000000000000000000701"),
                action: "coordinator_task_assigned",
                description: "Assigned a task.",
                createdAt: NOW,
                actorId: {
                  _id: oid(COORDINATOR_ID),
                  fullName: "Cora Coordinator",
                  designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
                },
              },
            ]),
        ],
        [
          StaffActivity,
          "create",
          async (doc) => {
            activityCreateCalls += 1;
            return doc;
          },
        ]
      ),
      async () => {
        const data = await getCoordinatorDashboard({ staffId: COORDINATOR_ID });
        assert.equal(data.stats.todayAppointments, 4);
        assert.equal(data.stats.checkedInToday, 3);
        assert.equal(data.stats.activeQueue, 2);
        assert.equal(data.stats.openTasks, 10);
        assert.equal(data.stats.overdueTasks, 5);
        assert.equal(data.stats.activeStaff, 6);
        assert.equal(data.departments.length, 5);

        const reception = data.departments.find(
          (department) =>
            department.key === COORDINATOR_DEPARTMENTS.RECEPTION
        );
        const nursing = data.departments.find(
          (department) => department.key === COORDINATOR_DEPARTMENTS.NURSING
        );
        assert.equal(reception.staffCount, 2);
        assert.equal(reception.openTasks, 4);
        assert.equal(nursing.staffCount, 3);
        assert.equal(nursing.completedInRange, 2);
        assert.equal(data.todayAppointments[0].queue, null);
        assert.equal(data.recentTaskActivity.length, 1);
        assert.equal(activityCreateCalls, 0);
      }
    );
  });

  it("returns only the five real departments with workload counts", async () => {
    await withStubs(
      stubs(
        [
          User,
          "aggregate",
          () =>
            aggregate([
              { _id: STAFF_DESIGNATIONS.LAB_TECHNICIAN, count: 2 },
              { _id: STAFF_DESIGNATIONS.LAB_SUPERVISOR, count: 1 },
              { _id: STAFF_DESIGNATIONS.CLINIC_COORDINATOR, count: 1 },
            ]),
        ],
        [
          StaffTask,
          "aggregate",
          () =>
            aggregate([
              {
                _id: COORDINATOR_DEPARTMENTS.LABORATORY,
                total: 5,
                open: 2,
                overdue: 1,
                completedInRange: 2,
              },
            ]),
        ]
      ),
      async () => {
        const data = await getCoordinatorDepartments({
          from: "2026-12-01",
          to: "2026-12-08",
        });
        assert.equal(data.departments.length, 5);
        assert.deepEqual(
          data.departments.map((department) => department.key),
          Object.values(COORDINATOR_DEPARTMENTS)
        );
        const lab = data.departments.find(
          (department) => department.key === COORDINATOR_DEPARTMENTS.LABORATORY
        );
        assert.equal(lab.staffCount, 3);
        assert.equal(lab.openTasks, 2);
        assert.equal(lab.overdueTasks, 1);
      }
    );
  });
});

describe("Coordinator staff directory restrictions", () => {
  it("returns operational staff without private contact or credential fields", async () => {
    let capturedFilter = null;
    const directory = [
      {
        _id: oid(NURSE_ID),
        fullName: "Nina Nurse",
        designation: STAFF_DESIGNATIONS.NURSE,
        status: ACCOUNT_STATUS.ACTIVE,
        createdAt: NOW,
      },
      {
        _id: oid(COORDINATOR_ID),
        fullName: "Cora Coordinator",
        designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
        status: ACCOUNT_STATUS.ACTIVE,
        createdAt: NOW,
      },
    ];

    await withStubs(
      stubs(
        [
          User,
          "find",
          (filter) => {
            capturedFilter = filter;
            return chain(directory);
          },
        ],
        [User, "countDocuments", async () => 2],
        [
          StaffTask,
          "aggregate",
          () =>
            aggregate([
              {
                _id: oid(NURSE_ID),
                openTasks: 3,
                overdueTasks: 1,
              },
            ]),
        ]
      ),
      async () => {
        const data = await listCoordinatorStaff({
          q: "",
          status: ACCOUNT_STATUS.ACTIVE,
          page: 1,
          limit: 20,
        });

        assert.equal(capturedFilter.role, USER_ROLES.STAFF);
        assert.equal(capturedFilter.status, ACCOUNT_STATUS.ACTIVE);
        assert.equal(data.staff.length, 2);
        assert.equal(data.staff[0].department, COORDINATOR_DEPARTMENTS.NURSING);
        assert.equal(data.staff[0].openTasks, 3);
        assert.equal(data.staff[0].overdueTasks, 1);
        assert.equal(data.staff[0].assignable, true);
        assert.equal(data.staff[1].department, null);
        assert.equal(data.staff[1].assignable, false);

        for (const key of ["email", "phone", "password", "phoneNormalized"]) {
          assert.equal(key in data.staff[0], false);
        }
      }
    );
  });

  it("rejects a designation that does not belong to the department", async () => {
    await withStubs(stubs(), async () => {
      await assertRejectsWithStatus(
        listCoordinatorStaff({
          department: COORDINATOR_DEPARTMENTS.PHARMACY,
          designation: STAFF_DESIGNATIONS.NURSE,
          status: ACCOUNT_STATUS.ACTIVE,
          page: 1,
          limit: 20,
        }),
        400,
        /different department|does not belong/i
      );
    });
  });

  it("filters the directory by department designations", async () => {
    let capturedFilter = null;

    await withStubs(
      stubs(
        [
          User,
          "find",
          (filter) => {
            capturedFilter = filter;
            return chain([]);
          },
        ],
        [User, "countDocuments", async () => 0]
      ),
      async () => {
        await listCoordinatorStaff({
          department: COORDINATOR_DEPARTMENTS.LABORATORY,
          status: ACCOUNT_STATUS.ACTIVE,
          page: 1,
          limit: 20,
        });
        assert.deepEqual(capturedFilter.designation.$in, [
          STAFF_DESIGNATIONS.LAB_TECHNICIAN,
          STAFF_DESIGNATIONS.LAB_SUPERVISOR,
        ]);
      }
    );
  });
});

describe("Coordinator task assignment and reassignment", () => {
  it("assigns a task only to active operational staff and notifies them", async () => {
    const activities = [];
    const notifications = [];

    await withStubs(
      stubs(
        [
          StaffTask,
          "create",
          async (doc) => ({ _id: oid(TASK_ID), ...doc }),
        ],
        [
          StaffTask,
          "findOne",
          () =>
            chain(
              populatedTask({
                title: "Review queue delays",
                description: "Check the waiting room.",
              })
            ),
        ],
        [
          StaffActivity,
          "create",
          async (doc) => {
            activities.push(doc);
            return doc;
          },
        ],
        [
          Notification,
          "create",
          async (doc) => {
            notifications.push(doc);
            return doc;
          },
        ]
      ),
      async () => {
        const data = await createCoordinatorTask({
          coordinatorId: COORDINATOR_ID,
          assigneeId: NURSE_ID,
          title: "Review queue delays",
          description: "Check the waiting room.",
          category: COORDINATOR_TASK_CATEGORIES.APPOINTMENT_FLOW,
          department: COORDINATOR_DEPARTMENTS.NURSING,
          priority: STAFF_TASK_PRIORITY.HIGH,
          dueAt: FUTURE,
        });

        assert.equal(data.task.assignee.id, NURSE_ID);
        assert.equal(data.task.department, COORDINATOR_DEPARTMENTS.NURSING);
        assert.equal(activities.length, 1);
        assert.equal(activities[0].action, "coordinator_task_assigned");
        assert.equal(
          activities[0].referenceType,
          "task"
        );
        assert.equal(notifications.length, 1);
        assert.equal(
          notifications[0].type,
          NOTIFICATION_TYPES.STAFF_TASK_ASSIGNED
        );
        assert.equal(notifications[0].recipientId.toString(), NURSE_ID);
      }
    );
  });

  it("rejects inactive, non-operational or wrong-department assignees", async () => {
    await withStubs(
      stubs([
        User,
        "findOne",
        () => chain({ ...nurse, status: ACCOUNT_STATUS.INACTIVE }),
      ]),
      async () => {
        await assertRejectsWithStatus(
          createCoordinatorTask({
            coordinatorId: COORDINATOR_ID,
            assigneeId: NURSE_ID,
            title: "Review queue delays",
            description: "",
            category: COORDINATOR_TASK_CATEGORIES.OTHER,
            priority: STAFF_TASK_PRIORITY.NORMAL,
          }),
          400,
          /active staff/i
        );
      }
    );

    await withStubs(
      stubs([
        User,
        "findOne",
        () =>
          chain({
            ...nurse,
            designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
          }),
      ]),
      async () => {
        await assertRejectsWithStatus(
          createCoordinatorTask({
            coordinatorId: COORDINATOR_ID,
            assigneeId: NURSE_ID,
            title: "Review queue delays",
            description: "",
            category: COORDINATOR_TASK_CATEGORIES.OTHER,
            priority: STAFF_TASK_PRIORITY.NORMAL,
          }),
          400,
          /operational department/i
        );
      }
    );

    await withStubs(stubs(), async () => {
      await assertRejectsWithStatus(
        createCoordinatorTask({
          coordinatorId: COORDINATOR_ID,
          assigneeId: NURSE_ID,
          title: "Review queue delays",
          description: "",
          category: COORDINATOR_TASK_CATEGORIES.OTHER,
          department: COORDINATOR_DEPARTMENTS.PHARMACY,
          priority: STAFF_TASK_PRIORITY.NORMAL,
        }),
        400,
        /different department/i
      );
    });

    await withStubs(
      stubs([User, "findOne", () => chain(null)]),
      async () => {
        await assertRejectsWithStatus(
          createCoordinatorTask({
            coordinatorId: COORDINATOR_ID,
            assigneeId: NURSE_ID,
            title: "Review queue delays",
            description: "",
            category: COORDINATOR_TASK_CATEGORIES.OTHER,
            priority: STAFF_TASK_PRIORITY.NORMAL,
          }),
          404,
          /not found/i
        );
      }
    );
  });

  it("reassigns only open tasks and records reassignment metadata", async () => {
    const task = rawTask();
    const activities = [];
    const notifications = [];

    await withStubs(
      stubs(
        [StaffTask, "findById", async () => task],
        [
          User,
          "findOne",
          () => chain({ ...pharmacist }),
        ],
        [
          StaffTask,
          "findOne",
          () =>
            chain(
              populatedTask({
                assigneeId: { ...pharmacist },
                department: COORDINATOR_DEPARTMENTS.PHARMACY,
                reassignmentCount: 1,
                reassignedAt: NOW,
                reassignedById: {
                  _id: oid(COORDINATOR_ID),
                  fullName: "Cora Coordinator",
                  designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
                },
              })
            ),
        ],
        [
          StaffActivity,
          "create",
          async (doc) => {
            activities.push(doc);
            return doc;
          },
        ],
        [
          Notification,
          "create",
          async (doc) => {
            notifications.push(doc);
            return doc;
          },
        ]
      ),
      async () => {
        const data = await reassignCoordinatorTask({
          coordinatorId: COORDINATOR_ID,
          taskId: TASK_ID,
          assigneeId: PHARMACIST_ID,
          department: COORDINATOR_DEPARTMENTS.PHARMACY,
          reason: "Shift handover",
        });

        assert.equal(task.assigneeId.toString(), PHARMACIST_ID);
        assert.equal(task.department, COORDINATOR_DEPARTMENTS.PHARMACY);
        assert.equal(task.reassignmentCount, 1);
        assert.equal(task.reassignedById.toString(), COORDINATOR_ID);
        assert.equal(data.task.reassignment.count, 1);
        assert.equal(activities.length, 1);
        assert.equal(activities[0].action, "coordinator_task_reassigned");
        assert.equal(notifications.length, 2);
        assert.ok(
          notifications.every(
            (notification) =>
              notification.type === NOTIFICATION_TYPES.STAFF_TASK_REASSIGNED
          )
        );
      }
    );
  });

  it("rejects reassignment of closed tasks and same-assignee reassignment", async () => {
    await withStubs(
      stubs([
        StaffTask,
        "findById",
        async () => rawTask({ status: STAFF_TASK_STATUS.COMPLETED }),
      ]),
      async () => {
        await assertRejectsWithStatus(
          reassignCoordinatorTask({
            coordinatorId: COORDINATOR_ID,
            taskId: TASK_ID,
            assigneeId: PHARMACIST_ID,
            department: COORDINATOR_DEPARTMENTS.PHARMACY,
            reason: "",
          }),
          409,
          /cannot be reassigned/i
        );
      }
    );

    await withStubs(
      stubs([StaffTask, "findById", async () => rawTask()]),
      async () => {
        await assertRejectsWithStatus(
          reassignCoordinatorTask({
            coordinatorId: COORDINATOR_ID,
            taskId: TASK_ID,
            assigneeId: NURSE_ID,
            department: COORDINATOR_DEPARTMENTS.NURSING,
            reason: "",
          }),
          409,
          /already assigned/i
        );
      }
    );
  });
});

describe("Coordinator task status and history", () => {
  it("applies only the shared status transition matrix", async () => {
    const task = rawTask();
    const activities = [];

    await withStubs(
      stubs(
        [StaffTask, "findById", async () => task],
        [
          StaffTask,
          "findOne",
          () =>
            chain(
              populatedTask({
                status: STAFF_TASK_STATUS.COMPLETED,
                completedAt: NOW,
              })
            ),
        ],
        [
          StaffActivity,
          "create",
          async (doc) => {
            activities.push(doc);
            return doc;
          },
        ]
      ),
      async () => {
        const data = await updateCoordinatorTaskStatus({
          coordinatorId: COORDINATOR_ID,
          taskId: TASK_ID,
          status: STAFF_TASK_STATUS.COMPLETED,
        });
        assert.equal(task.status, STAFF_TASK_STATUS.COMPLETED);
        assert.ok(task.completedAt);
        assert.equal(data.task.status, STAFF_TASK_STATUS.COMPLETED);
        assert.equal(activities.length, 1);
        assert.equal(
          activities[0].action,
          "coordinator_task_status_updated"
        );
      }
    );

    await withStubs(
      stubs([
        StaffTask,
        "findById",
        async () => rawTask({ status: STAFF_TASK_STATUS.CANCELLED }),
      ]),
      async () => {
        await assertRejectsWithStatus(
          updateCoordinatorTaskStatus({
            coordinatorId: COORDINATOR_ID,
            taskId: TASK_ID,
            status: STAFF_TASK_STATUS.PENDING,
          }),
          409,
          /not allowed/i
        );
      }
    );
  });

  it("returns task detail with an append-only activity history", async () => {
    await withStubs(
      stubs(
        [StaffTask, "findOne", () => chain(populatedTask())],
        [
          StaffActivity,
          "find",
          () =>
            chain([
              {
                _id: oid("64f000000000000000000801"),
                action: "coordinator_task_assigned",
                description: "Assigned task to Nina Nurse.",
                createdAt: NOW,
                actorId: {
                  _id: oid(COORDINATOR_ID),
                  fullName: "Cora Coordinator",
                  designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
                },
              },
            ]),
        ]
      ),
      async () => {
        const data = await getCoordinatorTask({ taskId: TASK_ID });
        assert.equal(data.task.id, TASK_ID);
        assert.equal(data.history.length, 1);
        assert.equal(data.history[0].actor.fullName, "Cora Coordinator");
        assert.equal(data.history[0].action, "coordinator_task_assigned");
      }
    );
  });

  it("lists tasks without accepting an invalid client scope", async () => {
    let capturedFilter = null;

    await withStubs(
      stubs(
        [
          StaffTask,
          "find",
          (filter) => {
            capturedFilter = filter;
            return chain([populatedTask()]);
          },
        ],
        [StaffTask, "countDocuments", async () => 1]
      ),
      async () => {
        const data = await listCoordinatorTasks({
          status: STAFF_TASK_STATUS.PENDING,
          department: COORDINATOR_DEPARTMENTS.NURSING,
          assigneeId: NURSE_ID,
          q: "queue",
          overdue: false,
          page: 1,
          limit: 20,
        });

        assert.equal(capturedFilter.status, STAFF_TASK_STATUS.PENDING);
        assert.equal(capturedFilter.department, COORDINATOR_DEPARTMENTS.NURSING);
        assert.equal(capturedFilter.assigneeId.toString(), NURSE_ID);
        assert.equal(data.tasks.length, 1);
        assert.equal(data.pagination.total, 1);
      }
    );
  });
});

describe("Coordinator appointment flow monitoring", () => {
  it("uses authoritative appointment and queue states without mutation", async () => {
    const statusCounts = {
      pending: 1,
      confirmed: 2,
      cancelled: 1,
      completed: 3,
      no_show: 1,
    };

    let queueMutationCalls = 0;

    await withStubs(
      stubs(
        [
          Appointment,
          "countDocuments",
          async (filter) => {
            if (filter.checkedInAt) return 4;
            if (filter.status) return statusCounts[filter.status] || 0;
            return 7;
          },
        ],
        [QueueEntry, "countDocuments", async () => 2],
        [Appointment, "find", () => chain([appointmentDoc()])],
        [QueueEntry, "find", () => chain([queueDoc()])],
        [
          QueueEntry,
          "updateOne",
          async () => {
            queueMutationCalls += 1;
            return {};
          },
        ],
        [
          QueueEntry,
          "findOneAndUpdate",
          async () => {
            queueMutationCalls += 1;
            return {};
          },
        ]
      ),
      async () => {
        const data = await getCoordinatorAppointmentFlow({
          date: "2026-12-08",
          status: undefined,
          page: 1,
          limit: 20,
        });

        assert.equal(data.stats.scheduled, 8);
        assert.equal(data.stats.pending, 1);
        assert.equal(data.stats.confirmed, 2);
        assert.equal(data.stats.checkedIn, 4);
        assert.equal(data.stats.completed, 3);
        assert.equal(data.stats.cancelled, 1);
        assert.equal(data.stats.noShow, 1);
        assert.equal(data.stats.activeQueue, 2);
        assert.equal(data.appointments[0].queue.status, "waiting");
        assert.equal(data.appointments[0].patient.name, "Alex Patient");
        assert.equal(queueMutationCalls, 0);
      }
    );
  });

  it("exposes appointment flow as a read-only route", async () => {
    const stubsToUse = stubs(
      [Appointment, "countDocuments", async () => 0],
      [QueueEntry, "countDocuments", async () => 0],
      [Appointment, "find", () => chain([])],
      [QueueEntry, "find", () => chain([])]
    );

    await withStubs(stubsToUse, () =>
      withSession(staffUser(), async () => {
        const read = await request(app)
          .get("/api/v1/staff/coordinator/appointment-flow")
          .set("Authorization", `Bearer ${"f".repeat(64)}`);
        assert.equal(read.status, 200);

        const write = await request(app)
          .post("/api/v1/staff/coordinator/appointment-flow")
          .set("Cookie", cookie)
          .send({ status: "waiting" });
        assert.equal(write.status, 404);
      })
    );
  });
});

describe("Coordinator operational reports", () => {
  it("reports appointment flow as aggregates without patient identifiers", async () => {
    let checkedInCalls = 0;

    await withStubs(
      stubs(
        [
          Appointment,
          "aggregate",
          (pipeline) => {
            const groupedBy = pipeline[1]?.$group?._id;
            if (groupedBy === "$status") {
              return aggregate([
                { _id: "confirmed", count: 3 },
                { _id: "completed", count: 2 },
              ]);
            }
            if (groupedBy === "$type") {
              return aggregate([{ _id: "in_person", count: 5 }]);
            }
            return aggregate([]);
          },
        ],
        [
          Appointment,
          "countDocuments",
          async (filter) => {
            if (filter.checkedInAt) {
              checkedInCalls += 1;
              return 2;
            }
            return 0;
          },
        ]
      ),
      async () => {
        const data = await getCoordinatorReport({
          type: COORDINATOR_REPORT_TYPES.APPOINTMENT_FLOW,
        });

        assert.equal(data.type, COORDINATOR_REPORT_TYPES.APPOINTMENT_FLOW);
        assert.equal(data.summary.total, 5);
        assert.equal(data.summary.confirmed, 3);
        assert.equal(data.summary.completed, 2);
        assert.equal(data.summary.checkedIn, 2);
        assert.equal(checkedInCalls, 1);
        assert.equal(
          data.breakdown.byType[0].type,
          "in_person"
        );

        const serialized = JSON.stringify(data);
        assert.equal(serialized.includes("Alex Patient"), false);
        assert.equal(serialized.includes("patientId"), false);
        assert.equal(serialized.includes("amount"), false);
      }
    );
  });

  it("reports task completion with department filters and bounded ranges", async () => {
    let statusAggregateCalls = 0;
    let departmentAggregateCalls = 0;

    await withStubs(
      stubs(
        [
          StaffTask,
          "aggregate",
          (pipeline) => {
            const groupedBy = pipeline[1]?.$group?._id;
            if (groupedBy === "$status") {
              statusAggregateCalls += 1;
              return aggregate([
                { _id: "pending", count: 2 },
                { _id: "completed", count: 3 },
              ]);
            }
            if (groupedBy === "$department") {
              departmentAggregateCalls += 1;
              return aggregate([{ _id: COORDINATOR_DEPARTMENTS.NURSING, count: 5 }]);
            }
            return aggregate([]);
          },
        ],
        [
          StaffTask,
          "countDocuments",
          async (filter) => {
            if (filter.completedAt) return 4;
            if (filter.dueAt) return 1;
            return 0;
          },
        ]
      ),
      async () => {
        const data = await getCoordinatorReport({
          type: COORDINATOR_REPORT_TYPES.TASK_COMPLETION,
          from: "2026-12-01",
          to: "2026-12-08",
          department: COORDINATOR_DEPARTMENTS.NURSING,
        });

        assert.equal(data.summary.tasksCreated, 5);
        assert.equal(data.summary.completedInRange, 4);
        assert.equal(data.summary.overdueNow, 1);
        assert.equal(data.summary.openCreatedTasks, 2);
        assert.equal(statusAggregateCalls, 1);
        assert.equal(departmentAggregateCalls, 1);
        assert.equal(data.breakdown.byDepartment.length, 1);
        assert.equal(
          data.breakdown.byDepartment[0].department,
          COORDINATOR_DEPARTMENTS.NURSING
        );
        assert.equal(data.range.from, "2026-12-01");
        assert.equal(data.range.to, "2026-12-08");
      }
    );
  });

  it("reports department workload from real task aggregates", async () => {
    await withStubs(
      stubs(
        [
          StaffTask,
          "aggregate",
          () =>
            aggregate([
              {
                _id: COORDINATOR_DEPARTMENTS.RECEPTION,
                total: 4,
                open: 2,
                overdue: 1,
                completedInRange: 1,
              },
              {
                _id: COORDINATOR_DEPARTMENTS.PHARMACY,
                total: 2,
                open: 2,
                overdue: 0,
                completedInRange: 0,
              },
            ]),
        ],
        [
          User,
          "aggregate",
          () =>
            aggregate([
              { _id: STAFF_DESIGNATIONS.RECEPTIONIST, count: 2 },
              { _id: STAFF_DESIGNATIONS.PHARMACIST, count: 1 },
            ]),
        ]
      ),
      async () => {
        const data = await getCoordinatorReport({
          type: COORDINATOR_REPORT_TYPES.DEPARTMENT_WORKLOAD,
          from: "2026-12-01",
          to: "2026-12-08",
        });

        assert.equal(data.summary.departments, 5);
        assert.equal(data.summary.activeStaff, 3);
        assert.equal(data.summary.openTasks, 4);
        assert.equal(data.summary.overdueTasks, 1);
        assert.equal(data.breakdown.departments.length, 5);
      }
    );
  });

  it("uses a bounded default seven-day report range", async () => {
    await withStubs(
      stubs(
        [
          StaffTask,
          "aggregate",
          () => aggregate([]),
        ],
        [StaffTask, "countDocuments", async () => 0]
      ),
      async () => {
        const data = await getCoordinatorReport({
          type: COORDINATOR_REPORT_TYPES.TASK_COMPLETION,
        });
        const span =
          (Date.parse(`${data.range.to}T00:00:00.000Z`) -
            Date.parse(`${data.range.from}T00:00:00.000Z`)) /
          (24 * 60 * 60 * 1_000);
        assert.equal(span, COORDINATOR_LIMITS.DEFAULT_REPORT_DAYS - 1);
      }
    );
  });

  it("forbids non-coordinators from reading reports", async () => {
    await withSession(
      staffUser({ designation: STAFF_DESIGNATIONS.BILLING_EXECUTIVE }),
      async () => {
        const response = await request(app)
          .get("/api/v1/staff/coordinator/reports?type=task_completion")
          .set("Cookie", cookie);
        assert.equal(response.status, 403);
      }
    );
  });
});
