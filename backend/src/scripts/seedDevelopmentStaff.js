import "dotenv/config";

import { pathToFileURL } from "node:url";

import mongoose from "mongoose";

import Notification from "../models/Notification.js";
import StaffActivity from "../models/StaffActivity.js";
import StaffTask from "../models/StaffTask.js";
import User from "../models/User.js";
import {
  ACCOUNT_STATUS,
  STAFF_DESIGNATIONS,
  USER_ROLES,
} from "../constants/roles.js";
import { NOTIFICATION_TYPES } from "../constants/notification.js";
import {
  STAFF_ACTIVITY_CATEGORY,
  STAFF_TASK_PRIORITY,
  STAFF_TASK_REFERENCE_TYPE,
  STAFF_TASK_STATUS,
  getStaffDesignationLabel,
} from "../constants/staff.js";
import { hashPassword } from "../services/password.service.js";

const SHARED_PASSWORD_ENV = "DEV_STAFF_PASSWORD";
const MINIMUM_PASSWORD_LENGTH = 12;
const SEEDED_TASK_TITLE_PREFIX = "[DEV]";
const SEEDED_NOTIFICATION_DEDUPE_PREFIX = "dev-staff:";
const SEEDED_ACTIVITY_ACTION = "development_seed";

export const STAFF_DEVELOPMENT_ACCOUNTS = Object.freeze([
  Object.freeze({
    designation: STAFF_DESIGNATIONS.RECEPTIONIST,
    email: "receptionist.dev@example.test",
    fullName: "Riley Receptionist (Dev)",
    passwordEnv: "DEV_STAFF_RECEPTIONIST_PASSWORD",
  }),
  Object.freeze({
    designation: STAFF_DESIGNATIONS.NURSE,
    email: "nurse.dev@example.test",
    fullName: "Nora Nurse (Dev)",
    passwordEnv: "DEV_STAFF_NURSE_PASSWORD",
  }),
  Object.freeze({
    designation: STAFF_DESIGNATIONS.LAB_TECHNICIAN,
    email: "lab.dev@example.test",
    fullName: "Leo Lab Technician (Dev)",
    passwordEnv: "DEV_STAFF_LAB_TECHNICIAN_PASSWORD",
  }),
  Object.freeze({
    designation: STAFF_DESIGNATIONS.BILLING_EXECUTIVE,
    email: "billing.dev@example.test",
    fullName: "Bailey Billing Executive (Dev)",
    passwordEnv: "DEV_STAFF_BILLING_EXECUTIVE_PASSWORD",
  }),
  Object.freeze({
    designation: STAFF_DESIGNATIONS.PHARMACIST,
    email: "pharmacist.dev@example.test",
    fullName: "Priya Pharmacist (Dev)",
    passwordEnv: "DEV_STAFF_PHARMACIST_PASSWORD",
  }),
  Object.freeze({
    designation: STAFF_DESIGNATIONS.CLINIC_COORDINATOR,
    email: "coordinator.dev@example.test",
    fullName: "Casey Clinic Coordinator (Dev)",
    passwordEnv: "DEV_STAFF_CLINIC_COORDINATOR_PASSWORD",
  }),
]);

const assertDevelopmentEnvironment = () => {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Refusing to seed staff unless NODE_ENV=development.");
  }

  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI must be configured in the local backend environment.");
  }

  for (const account of STAFF_DEVELOPMENT_ACCOUNTS) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.email)) {
      throw new Error(`Invalid development staff email: ${account.email}`);
    }

    resolvePassword(account);
  }
};

const resolvePassword = (account) => {
  const specificPassword = process.env[account.passwordEnv];
  const sharedPassword = process.env[SHARED_PASSWORD_ENV];
  const password =
    typeof specificPassword === "string" && specificPassword.length > 0
      ? specificPassword
      : sharedPassword;

  if (typeof password !== "string" || password.length === 0) {
    throw new Error(
      `Set ${SHARED_PASSWORD_ENV} or ${account.passwordEnv} for ${account.email}.`
    );
  }

  if (
    password.length < MINIMUM_PASSWORD_LENGTH ||
    Buffer.byteLength(password, "utf8") > 72
  ) {
    throw new Error(
      `${account.passwordEnv} / ${SHARED_PASSWORD_ENV} must be at least ${MINIMUM_PASSWORD_LENGTH} characters and at most 72 UTF-8 bytes.`
    );
  }

  return password;
};

const atLocalTime = (dayOffset, hours, minutes = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hours, minutes, 0, 0);
  return date;
};

const buildTaskSpecs = (account) => {
  const label = getStaffDesignationLabel(account.designation);

  return [
    {
      title: `${SEEDED_TASK_TITLE_PREFIX} ${label}: review today's assigned queue`,
      description:
        "Synthetic development task for the shared staff dashboard. No real patient data.",
      priority: STAFF_TASK_PRIORITY.HIGH,
      status: STAFF_TASK_STATUS.PENDING,
      dueAt: atLocalTime(0, 10),
      completedAt: null,
    },
    {
      title: `${SEEDED_TASK_TITLE_PREFIX} ${label}: update workspace notes`,
      description:
        "Synthetic development task used to exercise the in-progress task state.",
      priority: STAFF_TASK_PRIORITY.NORMAL,
      status: STAFF_TASK_STATUS.IN_PROGRESS,
      dueAt: atLocalTime(1, 11),
      completedAt: null,
    },
    {
      title: `${SEEDED_TASK_TITLE_PREFIX} ${label}: complete handover checklist`,
      description:
        "Synthetic development task used to exercise completed task history.",
      priority: STAFF_TASK_PRIORITY.LOW,
      status: STAFF_TASK_STATUS.COMPLETED,
      dueAt: atLocalTime(0, 9),
      completedAt: new Date(),
    },
  ];
};

const buildNotificationSpecs = (account) => [
  {
    dedupeKey: `${SEEDED_NOTIFICATION_DEDUPE_PREFIX}${account.designation}:welcome`,
    type: NOTIFICATION_TYPES.APPOINTMENT_CONFIRMED,
    title: `${SEEDED_TASK_TITLE_PREFIX} Welcome to the staff portal`,
    message:
      "This synthetic notification confirms your development staff workspace is ready.",
    readAt: null,
  },
  {
    dedupeKey: `${SEEDED_NOTIFICATION_DEDUPE_PREFIX}${account.designation}:schedule`,
    type: NOTIFICATION_TYPES.APPOINTMENT_REMINDER,
    title: `${SEEDED_TASK_TITLE_PREFIX} Sample schedule reminder`,
    message:
      "Synthetic reminder for development schedule data. It does not represent a real appointment.",
    readAt: new Date(),
  },
];

const ensureStaffAccount = async (account, summary) => {
  const existing = await User.findOne({ email: account.email }).select(
    "_id email fullName role designation status isEmailVerified"
  );

  if (existing) {
    if (existing.role !== USER_ROLES.STAFF) {
      throw new Error(
        `${account.email} already belongs to a non-staff account; no changes were made.`
      );
    }

    if (existing.designation !== account.designation) {
      throw new Error(
        `${account.email} already belongs to a different staff designation; no changes were made.`
      );
    }

    if (
      existing.status !== ACCOUNT_STATUS.ACTIVE ||
      !existing.isEmailVerified
    ) {
      throw new Error(
        `${account.email} exists but is not active and email-verified; no changes were made.`
      );
    }

    summary.reusedAccounts += 1;
    return existing;
  }

  const passwordHash = await hashPassword(resolvePassword(account));
  const created = await User.create({
    fullName: account.fullName,
    email: account.email,
    password: passwordHash,
    role: USER_ROLES.STAFF,
    designation: account.designation,
    status: ACCOUNT_STATUS.ACTIVE,
    isEmailVerified: true,
    emailVerifiedAt: new Date(),
  });

  summary.createdAccounts += 1;
  return created;
};

const seedTasks = async (account, summary) => {
  let firstTask = null;

  for (const spec of buildTaskSpecs(account)) {
    let task = await StaffTask.findOne({
      assigneeId: account._id,
      title: spec.title,
    });

    if (!task) {
      task = await StaffTask.create({
        assigneeId: account._id,
        ...spec,
      });
      summary.tasksCreated += 1;
    }

    if (!firstTask) firstTask = task;
  }

  return firstTask;
};

const seedNotifications = async (account, summary) => {
  for (const spec of buildNotificationSpecs(account)) {
    const existing = await Notification.findOne({
      recipientId: account._id,
      dedupeKey: spec.dedupeKey,
    });

    if (!existing) {
      await Notification.create({
        recipientId: account._id,
        ...spec,
      });
      summary.notificationsCreated += 1;
    }
  }
};

const seedActivity = async (account, firstTask, summary) => {
  const specs = [
    {
      category: STAFF_ACTIVITY_CATEGORY.PROFILE,
      action: SEEDED_ACTIVITY_ACTION,
      description: "Development staff account prepared for testing.",
      referenceType: null,
      referenceId: null,
    },
    {
      category: STAFF_ACTIVITY_CATEGORY.TASK,
      action: SEEDED_ACTIVITY_ACTION,
      description: "Development task data created for testing.",
      referenceType: STAFF_TASK_REFERENCE_TYPE.TASK,
      referenceId: firstTask?._id || null,
    },
  ];

  for (const spec of specs) {
    const existing = await StaffActivity.findOne({
      actorId: account._id,
      action: spec.action,
      description: spec.description,
    });

    if (!existing) {
      await StaffActivity.create({
        actorId: account._id,
        ...spec,
      });
      summary.activitiesCreated += 1;
    }
  }
};

export const resetDevelopmentStaffData = async (accounts) => {
  const actorIds = accounts.map((account) => account._id);

  const [tasks, notifications, activities] = await Promise.all([
    StaffTask.deleteMany({
      assigneeId: { $in: actorIds },
      title: new RegExp(`^\\${SEEDED_TASK_TITLE_PREFIX}`),
    }),
    Notification.deleteMany({
      recipientId: { $in: actorIds },
      dedupeKey: new RegExp(`^${SEEDED_NOTIFICATION_DEDUPE_PREFIX}`),
    }),
    StaffActivity.deleteMany({
      actorId: { $in: actorIds },
      action: SEEDED_ACTIVITY_ACTION,
    }),
  ]);

  return {
    tasks: tasks.deletedCount,
    notifications: notifications.deletedCount,
    activities: activities.deletedCount,
  };
};

export const seedDevelopmentStaff = async ({ reset = false } = {}) => {
  assertDevelopmentEnvironment();

  const summary = {
    createdAccounts: 0,
    reusedAccounts: 0,
    tasksCreated: 0,
    notificationsCreated: 0,
    activitiesCreated: 0,
  };

  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10_000,
  });

  try {
    const accounts = [];

    for (const definition of STAFF_DEVELOPMENT_ACCOUNTS) {
      const account = await ensureStaffAccount(definition, summary);
      accounts.push(account);
    }

    const resetSummary = reset
      ? await resetDevelopmentStaffData(accounts)
      : null;

    for (const account of accounts) {
      const firstTask = await seedTasks(account, summary);
      await seedNotifications(account, summary);
      await seedActivity(account, firstTask, summary);
    }

    console.log(
      `Development staff seed complete: ${summary.createdAccounts} account(s) created, ${summary.reusedAccounts} reused.`
    );
    console.log(
      `Synthetic records: ${summary.tasksCreated} task(s), ${summary.notificationsCreated} notification(s), ${summary.activitiesCreated} activity record(s) created.`
    );

    if (resetSummary) {
      console.log(
        `Reset removed ${resetSummary.tasks} task(s), ${resetSummary.notifications} notification(s), and ${resetSummary.activities} activity record(s).`
      );
    }

    console.log("Development staff accounts:");
    for (const account of accounts) {
      console.log(
        `- ${account.email} (${getStaffDesignationLabel(account.designation)})`
      );
    }
    console.log(
      "Passwords were read from the environment and were not printed."
    );

    return {
      accounts: accounts.map((account) => ({
        email: account.email,
        designation: account.designation,
      })),
      ...summary,
      reset: resetSummary,
    };
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
};

const isDirectRun =
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  try {
    await seedDevelopmentStaff({
      reset: process.argv.includes("--reset"),
    });
  } catch (error) {
    console.error(`Development staff seed failed: ${error.message}`);
    process.exitCode = 1;
  }
}
