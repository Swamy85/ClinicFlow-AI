import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";

import request from "supertest";
import mongoose from "mongoose";

import app from "../src/app.js";
import Notification from "../src/models/Notification.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import StaffTask from "../src/models/StaffTask.js";
import User from "../src/models/User.js";
import {
  STAFF_DEVELOPMENT_ACCOUNTS,
  seedDevelopmentStaff,
} from "../src/scripts/seedDevelopmentStaff.js";

const PASSWORD_ENV_KEYS = [
  "DEV_STAFF_PASSWORD",
  ...STAFF_DEVELOPMENT_ACCOUNTS.map((account) => account.passwordEnv),
];

const snapshotEnvironment = (keys) => {
  const snapshot = new Map(keys.map((key) => [key, process.env[key]]));

  return () => {
    for (const [key, value] of snapshot) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  };
};

const setDevelopmentSeedEnvironment = (password) => {
  process.env.NODE_ENV = "development";
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/clinicflow-staff-seed-test";
  process.env.DEV_STAFF_PASSWORD = password;

  for (const account of STAFF_DEVELOPMENT_ACCOUNTS) {
    delete process.env[account.passwordEnv];
  }
};

const silenceSeedOutput = () => {
  const originalLog = console.log;
  console.log = () => {};

  return () => {
    console.log = originalLog;
  };
};

const sameId = (left, right) => {
  if (left === right) return true;
  if (left === null || left === undefined || right === null || right === undefined) {
    return false;
  }

  return String(left) === String(right);
};

const matches = (record, filter) => {
  return Object.entries(filter).every(([key, expected]) => {
    const actual = record[key];

    if (expected instanceof RegExp) {
      return expected.test(String(actual));
    }

    if (
      expected &&
      typeof expected === "object" &&
      Array.isArray(expected.$in)
    ) {
      return expected.$in.some((candidate) => sameId(actual, candidate));
    }

    return sameId(actual, expected);
  });
};

const makeQuery = (value) => {
  const query = {
    select() {
      return query;
    },
    lean() {
      return Promise.resolve(value);
    },
    then(resolve, reject) {
      return Promise.resolve(value).then(resolve, reject);
    },
    catch(reject) {
      return Promise.resolve(value).catch(reject);
    },
    finally(callback) {
      return Promise.resolve(value).finally(callback);
    },
  };

  return query;
};

const createStore = () => {
  const records = [];

  return {
    records,
    findOne(filter) {
      return records.find((record) => matches(record, filter)) || null;
    },
    find(filter) {
      return records.filter((record) => matches(record, filter));
    },
    async create(document) {
      const record = {
        _id: new mongoose.Types.ObjectId(),
        createdAt: new Date(),
        updatedAt: new Date(),
        ...document,
      };
      records.push(record);
      return record;
    },
    async countDocuments(filter) {
      return records.filter((record) => matches(record, filter)).length;
    },
    async deleteMany(filter) {
      const before = records.length;

      for (let index = records.length - 1; index >= 0; index -= 1) {
        if (matches(records[index], filter)) {
          records.splice(index, 1);
        }
      }

      return { deletedCount: before - records.length };
    },
  };
};

const installFakeDatabase = () => {
  const users = createStore();
  const tasks = createStore();
  const notifications = createStore();
  const activities = createStore();
  const sessions = new Map();

  const originals = {
    connect: mongoose.connect,
    disconnect: mongoose.disconnect,
    userFindOne: User.findOne,
    userCreate: User.create,
    userUpdateOne: User.updateOne,
    sessionFindOne: Session.findOne,
    sessionCreate: Session.create,
    taskFindOne: StaffTask.findOne,
    taskCreate: StaffTask.create,
    taskDeleteMany: StaffTask.deleteMany,
    notificationFindOne: Notification.findOne,
    notificationCreate: Notification.create,
    notificationCountDocuments: Notification.countDocuments,
    notificationDeleteMany: Notification.deleteMany,
    activityFindOne: StaffActivity.findOne,
    activityCreate: StaffActivity.create,
    activityDeleteMany: StaffActivity.deleteMany,
  };

  mongoose.connect = async () => mongoose;
  mongoose.disconnect = async () => {};

  User.findOne = (filter) => makeQuery(users.findOne(filter));
  User.create = (document) => users.create(document);
  User.updateOne = async () => ({ acknowledged: true, matchedCount: 1 });

  Session.create = async ({ userId, tokenHash, expiresAt }) => {
    sessions.set(tokenHash, { userId, expiresAt });
    return { userId, tokenHash, expiresAt };
  };

  Session.findOne = (filter) => ({
    populate: async () => {
      const session = sessions.get(filter.tokenHash);
      if (!session) return null;

      const user =
        users.records.find((record) => sameId(record._id, session.userId)) ||
        null;

      return {
        _id: "fake-session",
        expiresAt: session.expiresAt,
        userId: user,
      };
    },
  });

  StaffTask.findOne = (filter) => makeQuery(tasks.findOne(filter));
  StaffTask.create = (document) => tasks.create(document);
  StaffTask.deleteMany = (filter) => tasks.deleteMany(filter);

  Notification.findOne = (filter) => makeQuery(notifications.findOne(filter));
  Notification.create = (document) => notifications.create(document);
  Notification.countDocuments = (filter) => notifications.countDocuments(filter);
  Notification.deleteMany = (filter) => notifications.deleteMany(filter);

  StaffActivity.findOne = (filter) => makeQuery(activities.findOne(filter));
  StaffActivity.create = (document) => activities.create(document);
  StaffActivity.deleteMany = (filter) => activities.deleteMany(filter);

  return {
    users,
    tasks,
    notifications,
    activities,
    sessions,
    restore() {
      mongoose.connect = originals.connect;
      mongoose.disconnect = originals.disconnect;
      User.findOne = originals.userFindOne;
      User.create = originals.userCreate;
      User.updateOne = originals.userUpdateOne;
      Session.findOne = originals.sessionFindOne;
      Session.create = originals.sessionCreate;
      StaffTask.findOne = originals.taskFindOne;
      StaffTask.create = originals.taskCreate;
      StaffTask.deleteMany = originals.taskDeleteMany;
      Notification.findOne = originals.notificationFindOne;
      Notification.create = originals.notificationCreate;
      Notification.countDocuments = originals.notificationCountDocuments;
      Notification.deleteMany = originals.notificationDeleteMany;
      StaffActivity.findOne = originals.activityFindOne;
      StaffActivity.create = originals.activityCreate;
      StaffActivity.deleteMany = originals.activityDeleteMany;
    },
  };
};

const login = async (email, password) => {
  return request(app)
    .post("/api/v1/auth/login")
    .send({ email, password });
};

const hashedToken = (token) =>
  createHash("sha256").update(token).digest("hex");

describe("development staff seed", () => {
  it("refuses to run outside the development environment", async () => {
    const restoreEnvironment = snapshotEnvironment([
      "NODE_ENV",
      "MONGODB_URI",
      ...PASSWORD_ENV_KEYS,
    ]);

    try {
      process.env.NODE_ENV = "production";
      process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/never-used";
      process.env.DEV_STAFF_PASSWORD = "not-used-outside-development";

      await assert.rejects(
        () => seedDevelopmentStaff(),
        /Refusing to seed staff unless NODE_ENV=development/
      );
    } finally {
      restoreEnvironment();
    }
  });

  it("refuses to run without a configured password", async () => {
    const restoreEnvironment = snapshotEnvironment([
      "NODE_ENV",
      "MONGODB_URI",
      ...PASSWORD_ENV_KEYS,
    ]);

    try {
      process.env.NODE_ENV = "development";
      process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/never-used";

      for (const key of PASSWORD_ENV_KEYS) {
        delete process.env[key];
      }

      await assert.rejects(
        () => seedDevelopmentStaff(),
        /DEV_STAFF_PASSWORD/
      );
    } finally {
      restoreEnvironment();
    }
  });

  it("seeds one account per designation, supports login, and reseeds idempotently", async () => {
    const password = `DevSeed-${randomBytes(16).toString("hex")}`;
    const restoreEnvironment = snapshotEnvironment([
      "NODE_ENV",
      "MONGODB_URI",
      ...PASSWORD_ENV_KEYS,
    ]);
    const restoreOutput = silenceSeedOutput();
    const database = installFakeDatabase();

    try {
      setDevelopmentSeedEnvironment(password);

      const firstRun = await seedDevelopmentStaff();

      assert.equal(firstRun.createdAccounts, 6);
      assert.equal(firstRun.reusedAccounts, 0);
      assert.equal(firstRun.tasksCreated, 18);
      assert.equal(firstRun.notificationsCreated, 12);
      assert.equal(firstRun.activitiesCreated, 12);
      assert.equal(database.users.records.length, 6);
      assert.equal(database.tasks.records.length, 18);
      assert.equal(database.notifications.records.length, 12);
      assert.equal(database.activities.records.length, 12);

      for (const account of firstRun.accounts) {
        assert.ok(
          STAFF_DEVELOPMENT_ACCOUNTS.some(
            (definition) =>
              definition.email === account.email &&
              definition.designation === account.designation
          )
        );
      }

      const secondRun = await seedDevelopmentStaff();

      assert.equal(secondRun.createdAccounts, 0);
      assert.equal(secondRun.reusedAccounts, 6);
      assert.equal(secondRun.tasksCreated, 0);
      assert.equal(secondRun.notificationsCreated, 0);
      assert.equal(secondRun.activitiesCreated, 0);
      assert.equal(database.users.records.length, 6);
      assert.equal(database.tasks.records.length, 18);
      assert.equal(database.notifications.records.length, 12);
      assert.equal(database.activities.records.length, 12);

      for (const account of secondRun.accounts) {
        assert.ok(
          STAFF_DEVELOPMENT_ACCOUNTS.some(
            (definition) =>
              definition.email === account.email &&
              definition.designation === account.designation
          )
        );
      }

      const tokensByDesignation = new Map();

      for (const definition of STAFF_DEVELOPMENT_ACCOUNTS) {
        const storedUser = database.users.findOne({
          email: definition.email,
        });

        assert.equal(storedUser.role, "staff");
        assert.equal(storedUser.designation, definition.designation);
        assert.equal(storedUser.status, "active");
        assert.equal(storedUser.isEmailVerified, true);
        assert.notEqual(storedUser.password, password);

        const response = await login(definition.email, password);

        assert.equal(response.status, 200, definition.email);
        assert.equal(response.body.data.user.role, "staff");
        assert.equal(
          response.body.data.user.designation,
          definition.designation
        );

        const token = response.body.data.token;
        assert.equal(typeof token, "string");
        assert.equal(database.sessions.has(hashedToken(token)), true);
        tokensByDesignation.set(definition.designation, token);

        const me = await request(app)
          .get("/api/v1/auth/me")
          .set("Authorization", `Bearer ${token}`);

        assert.equal(me.status, 200);
        assert.equal(me.body.data.user.role, "staff");
        assert.equal(
          me.body.data.user.designation,
          definition.designation
        );

        const context = await request(app)
          .get("/api/v1/staff/context")
          .set("Authorization", `Bearer ${token}`);

        assert.equal(context.status, 200);
        assert.equal(
          context.body.data.profile.designation,
          definition.designation
        );
      }

      const receptionistToken = tokensByDesignation.get("receptionist");
      const nurseToken = tokensByDesignation.get("nurse");

      const receptionistAppointments = await request(app)
        .get("/api/v1/staff/appointments")
        .set("Authorization", `Bearer ${receptionistToken}`);
      assert.equal(receptionistAppointments.status, 200);

      const nurseAppointments = await request(app)
        .get("/api/v1/staff/appointments")
        .set("Authorization", `Bearer ${nurseToken}`);
      assert.equal(nurseAppointments.status, 403);

      const nurseNursing = await request(app)
        .get("/api/v1/staff/nursing")
        .set("Authorization", `Bearer ${nurseToken}`);
      assert.equal(nurseNursing.status, 200);

      const receptionistNursing = await request(app)
        .get("/api/v1/staff/nursing")
        .set("Authorization", `Bearer ${receptionistToken}`);
      assert.equal(receptionistNursing.status, 403);

      const patientPortal = await request(app)
        .get("/api/v1/patients/me/allergies")
        .set("Authorization", `Bearer ${nurseToken}`);
      assert.equal(patientPortal.status, 403);

      const doctorPortal = await request(app)
        .get("/api/v1/doctor/profile")
        .set("Authorization", `Bearer ${nurseToken}`);
      assert.equal(doctorPortal.status, 403);
    } finally {
      database.restore();
      restoreOutput();
      restoreEnvironment();
    }
  });

  it("reset removes only the records created by this seed", async () => {
    const password = `DevSeed-${randomBytes(16).toString("hex")}`;
    const restoreEnvironment = snapshotEnvironment([
      "NODE_ENV",
      "MONGODB_URI",
      ...PASSWORD_ENV_KEYS,
    ]);
    const restoreOutput = silenceSeedOutput();
    const database = installFakeDatabase();

    try {
      setDevelopmentSeedEnvironment(password);
      await seedDevelopmentStaff();

      const seededAccount = database.users.findOne({
        email: STAFF_DEVELOPMENT_ACCOUNTS[0].email,
      });
      const unrelatedUserId = new mongoose.Types.ObjectId();

      await database.users.create({
        _id: unrelatedUserId,
        fullName: "Unrelated Staff",
        email: "unrelated.staff@example.test",
        role: "staff",
        designation: "nurse",
        status: "active",
        isEmailVerified: true,
      });

      await database.tasks.create({
        assigneeId: seededAccount._id,
        title: "Manual task kept across reset",
        status: "pending",
        priority: "normal",
        dueAt: null,
      });
      await database.tasks.create({
        assigneeId: unrelatedUserId,
        title: "[DEV] Unrelated task",
        status: "pending",
        priority: "normal",
        dueAt: null,
      });

      await database.notifications.create({
        recipientId: seededAccount._id,
        dedupeKey: "manual:keep",
        type: "appointment_confirmed",
        title: "Manual notification",
        message: "Manual notification",
      });
      await database.notifications.create({
        recipientId: unrelatedUserId,
        dedupeKey: "dev-staff:nurse:keep",
        type: "appointment_confirmed",
        title: "Unrelated notification",
        message: "Unrelated notification",
      });

      await database.activities.create({
        actorId: seededAccount._id,
        category: "profile",
        action: "manual_action",
        description: "Manual activity",
      });
      await database.activities.create({
        actorId: unrelatedUserId,
        category: "profile",
        action: "development_seed",
        description: "Unrelated activity",
      });

      const result = await seedDevelopmentStaff({ reset: true });

      assert.equal(result.createdAccounts, 0);
      assert.equal(result.reusedAccounts, 6);
      assert.deepEqual(result.reset, {
        tasks: 18,
        notifications: 12,
        activities: 12,
      });

      assert.equal(database.users.records.length, 7);
      assert.ok(
        database.users.records.some((record) =>
          sameId(record._id, unrelatedUserId)
        )
      );

      assert.equal(database.tasks.records.length, 20);
      assert.ok(
        database.tasks.records.some(
          (record) => record.title === "Manual task kept across reset"
        )
      );
      assert.ok(
        database.tasks.records.some(
          (record) => record.title === "[DEV] Unrelated task"
        )
      );

      assert.equal(database.notifications.records.length, 14);
      assert.ok(
        database.notifications.records.some(
          (record) => record.dedupeKey === "manual:keep"
        )
      );
      assert.ok(
        database.notifications.records.some(
          (record) => record.dedupeKey === "dev-staff:nurse:keep"
        )
      );

      assert.equal(database.activities.records.length, 14);
      assert.ok(
        database.activities.records.some(
          (record) => record.action === "manual_action"
        )
      );
      assert.ok(
        database.activities.records.some(
          (record) =>
            record.action === "development_seed" &&
            sameId(record.actorId, unrelatedUserId)
        )
      );
    } finally {
      database.restore();
      restoreOutput();
      restoreEnvironment();
    }
  });
});
