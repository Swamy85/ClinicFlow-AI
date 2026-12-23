import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";

import request from "supertest";
import mongoose from "mongoose";

import app from "../src/app.js";
import Appointment from "../src/models/Appointment.js";
import Invoice from "../src/models/Invoice.js";
import Payment from "../src/models/Payment.js";
import Refund from "../src/models/Refund.js";
import Session from "../src/models/Session.js";
import StaffActivity from "../src/models/StaffActivity.js";
import StaffTask from "../src/models/StaffTask.js";
import User from "../src/models/User.js";
import {
  ADMIN_DEMO_PERMISSIONS,
  ADMIN_PERMISSION_VALUES,
  ADMIN_PERMISSIONS,
} from "../src/constants/admin.js";
import {
  ACCOUNT_STATUS,
  USER_ROLES,
} from "../src/constants/roles.js";
import { hashPassword } from "../src/services/password.service.js";
import {
  ADMIN_DEVELOPMENT_ACCOUNT,
  seedDevelopmentAdmin,
} from "../src/scripts/seedDevelopmentAdmin.js";

const ENVIRONMENT_KEYS = ["NODE_ENV", "MONGODB_URI", "ADMIN_DEV_PASSWORD"];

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

const setDevelopmentSeedEnvironment = (password, environment = "development") => {
  process.env.NODE_ENV = environment;
  process.env.MONGODB_URI =
    "mongodb://127.0.0.1:27017/clinicflow-admin-seed-test";
  process.env.ADMIN_DEV_PASSWORD = password;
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
  if (
    left === null ||
    left === undefined ||
    right === null ||
    right === undefined
  ) {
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

    return sameId(actual, expected);
  });
};

const makeQuery = (value) => {
  const query = {
    select() {
      return query;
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
    async updateOne(filter, update) {
      const record = records.find((candidate) => matches(candidate, filter));

      if (!record) {
        return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
      }

      Object.assign(record, update.$set || {});
      record.updatedAt = new Date();

      return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
    },
  };
};

const aggregate = (value) => ({ exec: async () => value });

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

const installFakeDatabase = () => {
  const users = createStore();
  const sessions = new Map();

  const originals = {
    connect: mongoose.connect,
    disconnect: mongoose.disconnect,
    userFindOne: User.findOne,
    userCreate: User.create,
    userUpdateOne: User.updateOne,
    userAggregate: User.aggregate,
    sessionFindOne: Session.findOne,
    sessionCreate: Session.create,
    staffTaskAggregate: StaffTask.aggregate,
    appointmentAggregate: Appointment.aggregate,
    invoiceAggregate: Invoice.aggregate,
    paymentAggregate: Payment.aggregate,
    refundAggregate: Refund.aggregate,
    activityFind: StaffActivity.find,
    activityCountDocuments: StaffActivity.countDocuments,
  };

  mongoose.connect = async () => mongoose;
  mongoose.disconnect = async () => {};

  User.findOne = (filter) => makeQuery(users.findOne(filter));
  User.create = (document) => users.create(document);
  User.updateOne = (filter, update) => users.updateOne(filter, update);
  User.aggregate = () => aggregate([{}]);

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

  StaffTask.aggregate = () => aggregate([{}]);
  Appointment.aggregate = () => aggregate([{}]);
  Invoice.aggregate = () => aggregate([{}]);
  Payment.aggregate = () => aggregate([{}]);
  Refund.aggregate = () => aggregate([{}]);
  StaffActivity.find = () => chain([]);
  StaffActivity.countDocuments = async () => 0;

  return {
    users,
    sessions,
    restore() {
      mongoose.connect = originals.connect;
      mongoose.disconnect = originals.disconnect;
      User.findOne = originals.userFindOne;
      User.create = originals.userCreate;
      User.updateOne = originals.userUpdateOne;
      User.aggregate = originals.userAggregate;
      Session.findOne = originals.sessionFindOne;
      Session.create = originals.sessionCreate;
      StaffTask.aggregate = originals.staffTaskAggregate;
      Appointment.aggregate = originals.appointmentAggregate;
      Invoice.aggregate = originals.invoiceAggregate;
      Payment.aggregate = originals.paymentAggregate;
      Refund.aggregate = originals.refundAggregate;
      StaffActivity.find = originals.activityFind;
      StaffActivity.countDocuments = originals.activityCountDocuments;
    },
  };
};

const login = async (email, password) => {
  return request(app).post("/api/v1/auth/login").send({ email, password });
};

const hashedToken = (token) =>
  createHash("sha256").update(token).digest("hex");

const assertExactAdminPermissions = (permissions) => {
  assert.deepEqual(
    [...permissions].sort(),
    [...ADMIN_DEMO_PERMISSIONS].sort()
  );
  assert.equal(permissions.length, ADMIN_DEMO_PERMISSIONS.length);

  for (const permission of permissions) {
    assert.ok(ADMIN_PERMISSION_VALUES.includes(permission));
  }

  for (const expected of ADMIN_DEMO_PERMISSIONS) {
    assert.ok(permissions.includes(expected));
  }
};

describe("development demo admin seed", () => {
  it("refuses to run outside development or test", async () => {
    const restoreEnvironment = snapshotEnvironment(ENVIRONMENT_KEYS);

    try {
      setDevelopmentSeedEnvironment(
        `DevAdmin-${randomBytes(16).toString("hex")}`,
        "production"
      );

      await assert.rejects(
        () => seedDevelopmentAdmin(),
        /NODE_ENV is development or test/
      );
    } finally {
      restoreEnvironment();
    }
  });

  it("refuses to run without ADMIN_DEV_PASSWORD", async () => {
    const restoreEnvironment = snapshotEnvironment(ENVIRONMENT_KEYS);

    try {
      setDevelopmentSeedEnvironment(
        `DevAdmin-${randomBytes(16).toString("hex")}`
      );
      delete process.env.ADMIN_DEV_PASSWORD;

      await assert.rejects(
        () => seedDevelopmentAdmin(),
        /ADMIN_DEV_PASSWORD/
      );
    } finally {
      restoreEnvironment();
    }
  });

  it("refuses to overwrite a non-admin account at the demo email", async () => {
    const password = `DevAdmin-${randomBytes(16).toString("hex")}`;
    const restoreEnvironment = snapshotEnvironment(ENVIRONMENT_KEYS);
    const restoreOutput = silenceSeedOutput();
    const database = installFakeDatabase();

    try {
      setDevelopmentSeedEnvironment(password);

      const unrelated = await database.users.create({
        fullName: "Unrelated Patient",
        email: ADMIN_DEVELOPMENT_ACCOUNT.email,
        password: await hashPassword(password),
        role: USER_ROLES.PATIENT,
        status: ACCOUNT_STATUS.ACTIVE,
        isEmailVerified: true,
      });

      await assert.rejects(
        () => seedDevelopmentAdmin(),
        /already belongs to a non-admin account/
      );

      const stored = database.users.findOne({
        email: ADMIN_DEVELOPMENT_ACCOUNT.email,
      });

      assert.equal(stored.role, USER_ROLES.PATIENT);
      assert.equal(stored.fullName, "Unrelated Patient");
      assert.equal(stored.adminPermissions, undefined);
      assert.equal(database.users.records.length, 1);
      assert.equal(stored._id, unrelated._id);
    } finally {
      database.restore();
      restoreOutput();
      restoreEnvironment();
    }
  });

  it("creates, reseeds, authenticates and authorizes the demo admin", async () => {
    const password = `DevAdmin-${randomBytes(16).toString("hex")}`;
    const nonAdminPassword = `Patient-${randomBytes(16).toString("hex")}`;
    const restoreEnvironment = snapshotEnvironment(ENVIRONMENT_KEYS);
    const restoreOutput = silenceSeedOutput();
    const database = installFakeDatabase();

    try {
      setDevelopmentSeedEnvironment(password);

      const realAdmin = await database.users.create({
        fullName: "Real Administrator",
        email: "real.admin@example.test",
        password: await hashPassword(password),
        role: USER_ROLES.ADMIN,
        status: ACCOUNT_STATUS.ACTIVE,
        isEmailVerified: true,
        adminPermissions: [ADMIN_PERMISSIONS.DASHBOARD_VIEW],
      });
      const realAdminSnapshot = { ...realAdmin };

      const patient = await database.users.create({
        fullName: "Pat Patient",
        email: "patient.seed-test@example.test",
        password: await hashPassword(nonAdminPassword),
        role: USER_ROLES.PATIENT,
        status: ACCOUNT_STATUS.ACTIVE,
        isEmailVerified: true,
      });

      const firstRun = await seedDevelopmentAdmin();

      assert.equal(firstRun.created, true);
      assert.equal(firstRun.updated, false);
      assert.equal(firstRun.email, "admin.dev@example.test");
      assert.equal(firstRun.role, "admin");
      assert.equal(firstRun.status, "active");
      assertExactAdminPermissions(firstRun.permissions);
      assert.equal(database.users.records.length, 3);

      const stored = database.users.findOne({
        email: ADMIN_DEVELOPMENT_ACCOUNT.email,
      });

      assert.equal(stored.role, USER_ROLES.ADMIN);
      assert.equal(stored.status, ACCOUNT_STATUS.ACTIVE);
      assert.equal(stored.isEmailVerified, true);
      assert.equal(stored.fullName, "Demo Administrator (Dev)");
      assert.notEqual(stored.password, password);
      assert.match(stored.password, /^\$2[aby]\$/);
      assertExactAdminPermissions(stored.adminPermissions);

      // Simulate drift on the demo account only. A reseed must restore the
      // intended demo fields and exact permissions without creating duplicates.
      stored.fullName = "Old Demo Name";
      stored.status = ACCOUNT_STATUS.SUSPENDED;
      stored.isEmailVerified = false;
      stored.adminPermissions = [ADMIN_PERMISSIONS.DASHBOARD_VIEW];

      const secondRun = await seedDevelopmentAdmin();

      assert.equal(secondRun.created, false);
      assert.equal(secondRun.updated, true);
      assert.equal(database.users.records.length, 3);

      const reseeded = database.users.findOne({
        email: ADMIN_DEVELOPMENT_ACCOUNT.email,
      });

      assert.equal(reseeded.fullName, "Demo Administrator (Dev)");
      assert.equal(reseeded.status, ACCOUNT_STATUS.ACTIVE);
      assert.equal(reseeded.isEmailVerified, true);
      assert.notEqual(reseeded.password, password);
      assertExactAdminPermissions(reseeded.adminPermissions);

      // Unrelated accounts, including a real administrator, are never changed.
      assert.deepEqual(realAdminSnapshot, realAdmin);
      assert.equal(patient.role, USER_ROLES.PATIENT);
      assert.equal(patient.status, ACCOUNT_STATUS.ACTIVE);

      const loginResponse = await login(
        ADMIN_DEVELOPMENT_ACCOUNT.email,
        password
      );

      assert.equal(loginResponse.status, 200);
      assert.equal(loginResponse.body.data.user.role, USER_ROLES.ADMIN);
      assert.equal(loginResponse.body.data.user.status, ACCOUNT_STATUS.ACTIVE);
      assert.equal(
        loginResponse.body.data.user.email,
        ADMIN_DEVELOPMENT_ACCOUNT.email
      );

      const token = loginResponse.body.data.token;
      assert.equal(typeof token, "string");
      assert.equal(database.sessions.has(hashedToken(token)), true);

      const accessCheck = await request(app)
        .get("/api/v1/admin/access-check")
        .set("Authorization", `Bearer ${token}`);

      assert.equal(accessCheck.status, 200);
      assert.equal(accessCheck.body.data.user.role, USER_ROLES.ADMIN);
      assertExactAdminPermissions(
        accessCheck.body.data.user.adminPermissions
      );

      const dashboard = await request(app)
        .get("/api/v1/admin/dashboard")
        .set("Authorization", `Bearer ${token}`);

      assert.equal(dashboard.status, 200);
      assert.deepEqual(dashboard.body.data.access, {
        dashboard: true,
        finance: true,
        activity: true,
      });
      assert.notEqual(dashboard.body.data.revenue, null);
      assert.deepEqual(dashboard.body.data.recentActivity, []);

      const revenue = await request(app)
        .get("/api/v1/admin/dashboard/revenue")
        .set("Authorization", `Bearer ${token}`);

      assert.equal(revenue.status, 200);
      assert.equal(revenue.body.data.invoiced, 0);
      assert.equal(revenue.body.data.netCollected, 0);

      const activity = await request(app)
        .get("/api/v1/admin/dashboard/activity")
        .set("Authorization", `Bearer ${token}`);

      assert.equal(activity.status, 200);
      assert.deepEqual(activity.body.data.activities, []);
      assert.equal(activity.body.data.pagination.total, 0);

      const patientLogin = await login(
        "patient.seed-test@example.test",
        nonAdminPassword
      );

      assert.equal(patientLogin.status, 200);
      assert.equal(patientLogin.body.data.user.role, USER_ROLES.PATIENT);

      const nonAdminDashboard = await request(app)
        .get("/api/v1/admin/dashboard")
        .set(
          "Authorization",
          `Bearer ${patientLogin.body.data.token}`
        );

      assert.equal(nonAdminDashboard.status, 403);

      const nonAdminAccessCheck = await request(app)
        .get("/api/v1/admin/access-check")
        .set(
          "Authorization",
          `Bearer ${patientLogin.body.data.token}`
        );

      assert.equal(nonAdminAccessCheck.status, 403);
    } finally {
      database.restore();
      restoreOutput();
      restoreEnvironment();
    }
  });
});
