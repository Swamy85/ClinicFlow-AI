import "dotenv/config";

import mongoose from "mongoose";
import User from "../models/User.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../constants/roles.js";
import { hashPassword } from "../services/password.service.js";

const fail = (message) => {
  console.error(message);
  process.exitCode = 1;
};

const seedDevelopmentDoctor = async () => {
  if (process.env.NODE_ENV !== "development") {
    fail("Refusing to seed a doctor unless NODE_ENV=development.");
    return;
  }

  const email = process.env.DEV_DOCTOR_EMAIL?.trim().toLowerCase();
  const password = process.env.DEV_DOCTOR_PASSWORD;
  const fullName = process.env.DEV_DOCTOR_NAME?.trim();

  if (!email || !password || !fullName) {
    fail(
      "Set DEV_DOCTOR_EMAIL, DEV_DOCTOR_PASSWORD, and DEV_DOCTOR_NAME in the local backend environment before running this seed."
    );
    return;
  }

  if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
    fail("DEV_DOCTOR_PASSWORD must be at least 12 characters and at most 72 UTF-8 bytes.");
    return;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    fail("DEV_DOCTOR_EMAIL must be a valid email address.");
    return;
  }

  if (fullName.length < 2 || fullName.length > 100) {
    fail("DEV_DOCTOR_NAME must be between 2 and 100 characters.");
    return;
  }

  if (!process.env.MONGODB_URI) {
    fail("MONGODB_URI must be configured in the local backend environment.");
    return;
  }

  await mongoose.connect(process.env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10_000,
  });

  const existing = await User.findOne({ email }).select("role status isEmailVerified");
  if (existing) {
    if (existing.role !== USER_ROLES.DOCTOR) {
      fail("That email already belongs to a non-doctor account; no changes were made.");
      return;
    }

    console.log(
      existing.status === ACCOUNT_STATUS.ACTIVE && existing.isEmailVerified
        ? `Development doctor account already exists and is ready: ${email}`
        : `A doctor account already exists for ${email}, but it is not active and verified. No changes were made.`
    );
    return;
  }

  const passwordHash = await hashPassword(password);
  await User.create({
    fullName,
    email,
    password: passwordHash,
    role: USER_ROLES.DOCTOR,
    status: ACCOUNT_STATUS.ACTIVE,
    isEmailVerified: true,
    emailVerifiedAt: new Date(),
  });

  console.log(`Created development doctor account: ${email}`);
  console.log("The password was read from the environment and was not printed.");
};

try {
  await seedDevelopmentDoctor();
} catch (error) {
  if (error.code === 11000) {
    console.error("An account with that email already exists; no existing account was modified.");
  } else {
    console.error(`Development doctor seed failed: ${error.message}`);
  }
  process.exitCode = 1;
} finally {
  await mongoose.disconnect().catch(() => {});
}
