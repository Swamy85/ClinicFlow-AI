import "dotenv/config";

import { pathToFileURL } from "node:url";

import mongoose from "mongoose";

import User from "../models/User.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../constants/roles.js";
import { ADMIN_DEMO_PERMISSIONS } from "../constants/admin.js";
import { hashPassword } from "../services/password.service.js";

const PASSWORD_ENV = "ADMIN_DEV_PASSWORD";
const MINIMUM_PASSWORD_LENGTH = 12;
const MAXIMUM_PASSWORD_BYTES = 72;
const SUPPORTED_ENVIRONMENTS = Object.freeze(["development", "test"]);

// The development demo administrator receives the existing reporting
// permissions plus the user, doctor, staff and clinic-configuration
// permissions required to exercise the admin portal. Clinical, refund and
// system-level integration credentials remain unavailable.
export const ADMIN_DEVELOPMENT_ACCOUNT = Object.freeze({
  email: "admin.dev@example.test",
  fullName: "Demo Administrator (Dev)",
  role: USER_ROLES.ADMIN,
  status: ACCOUNT_STATUS.ACTIVE,
  adminPermissions: ADMIN_DEMO_PERMISSIONS,
});

const assertSupportedEnvironment = () => {
  if (!SUPPORTED_ENVIRONMENTS.includes(process.env.NODE_ENV)) {
    throw new Error(
      "Refusing to seed the demo administrator unless NODE_ENV is development or test."
    );
  }

  if (!process.env.MONGODB_URI) {
    throw new Error(
      "MONGODB_URI must be configured in the local backend environment."
    );
  }
};

const resolvePassword = () => {
  const password = process.env[PASSWORD_ENV];

  if (typeof password !== "string" || password.length === 0) {
    throw new Error(
      `Set ${PASSWORD_ENV} in the local backend environment before running this seed.`
    );
  }

  if (
    password.length < MINIMUM_PASSWORD_LENGTH ||
    Buffer.byteLength(password, "utf8") > MAXIMUM_PASSWORD_BYTES
  ) {
    throw new Error(
      `${PASSWORD_ENV} must be at least ${MINIMUM_PASSWORD_LENGTH} characters and at most ${MAXIMUM_PASSWORD_BYTES} UTF-8 bytes.`
    );
  }

  return password;
};

const assertDemoAccountIdentity = (existing) => {
  if (existing.role !== USER_ROLES.ADMIN) {
    throw new Error(
      `${ADMIN_DEVELOPMENT_ACCOUNT.email} already belongs to a non-admin account; no changes were made.`
    );
  }
};

const updateDemoAccount = async (existing, passwordHash) => {
  const result = await User.updateOne(
    {
      _id: existing._id,
      email: ADMIN_DEVELOPMENT_ACCOUNT.email,
      role: USER_ROLES.ADMIN,
    },
    {
      $set: {
        fullName: ADMIN_DEVELOPMENT_ACCOUNT.fullName,
        password: passwordHash,
        status: ADMIN_DEVELOPMENT_ACCOUNT.status,
        isEmailVerified: true,
        emailVerifiedAt: existing.emailVerifiedAt || new Date(),
        adminPermissions: [...ADMIN_DEVELOPMENT_ACCOUNT.adminPermissions],
      },
    }
  );

  if (result.matchedCount === 0) {
    throw new Error(
      `${ADMIN_DEVELOPMENT_ACCOUNT.email} could not be updated safely; no changes were made.`
    );
  }
};

export const seedDevelopmentAdmin = async () => {
  assertSupportedEnvironment();

  // Hash before connecting so an invalid password never opens a connection.
  const passwordHash = await hashPassword(resolvePassword());

  const summary = {
    created: false,
    updated: false,
  };

  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10_000,
  });

  try {
    const existing = await User.findOne({
      email: ADMIN_DEVELOPMENT_ACCOUNT.email,
    }).select(
      "_id email role status isEmailVerified emailVerifiedAt adminPermissions"
    );

    if (existing) {
      assertDemoAccountIdentity(existing);
      await updateDemoAccount(existing, passwordHash);
      summary.updated = true;
    } else {
      await User.create({
        fullName: ADMIN_DEVELOPMENT_ACCOUNT.fullName,
        email: ADMIN_DEVELOPMENT_ACCOUNT.email,
        password: passwordHash,
        role: ADMIN_DEVELOPMENT_ACCOUNT.role,
        status: ADMIN_DEVELOPMENT_ACCOUNT.status,
        isEmailVerified: true,
        emailVerifiedAt: new Date(),
        adminPermissions: [...ADMIN_DEVELOPMENT_ACCOUNT.adminPermissions],
      });
      summary.created = true;
    }

    console.log(
      `Development demo admin seed complete: ${summary.created ? "account created" : "account updated"}.`
    );
    console.log(
      `- ${ADMIN_DEVELOPMENT_ACCOUNT.email} (${ADMIN_DEVELOPMENT_ACCOUNT.role}, ${ADMIN_DEVELOPMENT_ACCOUNT.status})`
    );
    console.log(
      `Permissions: ${ADMIN_DEVELOPMENT_ACCOUNT.adminPermissions.join(", ")}`
    );
    console.log(
      "The password was read from the environment and was not printed."
    );

    return {
      email: ADMIN_DEVELOPMENT_ACCOUNT.email,
      role: ADMIN_DEVELOPMENT_ACCOUNT.role,
      status: ADMIN_DEVELOPMENT_ACCOUNT.status,
      permissions: [...ADMIN_DEVELOPMENT_ACCOUNT.adminPermissions],
      ...summary,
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
    await seedDevelopmentAdmin();
  } catch (error) {
    console.error(`Development demo admin seed failed: ${error.message}`);
    process.exitCode = 1;
  }
}
