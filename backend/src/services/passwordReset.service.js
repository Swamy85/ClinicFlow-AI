
import { randomBytes, createHash } from "node:crypto";

import PasswordReset from "../models/PasswordReset.js";
import User from "../models/User.js";
import Session from "../models/Session.js";

import { hashPassword } from "./password.service.js";
import { sendPasswordResetEmail } from "./email.service.js";

const RESET_DURATION_MS = 15 * 60 * 1000;

const hashToken = (token) => {
  return createHash("sha256")
    .update(token)
    .digest("hex");
};

const createResetError = () => {
  const error = new Error(
    "Invalid or expired password reset link"
  );
  error.statusCode = 400;
  return error;
};

export const requestPasswordReset = async (email) => {
  const user = await User.findOne({ email });

  // Do not reveal whether the account exists.
  if (!user || !user.isEmailVerified || user.status !== "active") {
    return;
  }

  // Invalidate earlier unused reset tokens.
  await PasswordReset.updateMany(
    {
      userId: user._id,
      usedAt: null,
    },
    {
      $set: {
        usedAt: new Date(),
      },
    }
  );

  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);

  const expiresAt = new Date(
    Date.now() + RESET_DURATION_MS
  );

  await PasswordReset.create({
    userId: user._id,
    tokenHash,
    expiresAt,
  });

  const frontendUrl = (
    process.env.CLIENT_URL || "http://localhost:5173"
  ).replace(/\/+$/, "");

  const resetUrl = new URL(
    "/reset-password",
    `${frontendUrl}/`
  );

  resetUrl.searchParams.set("token", rawToken);

  await sendPasswordResetEmail({
    email: user.email,
    fullName: user.fullName,
    resetUrl: resetUrl.toString(),
  });
};

export const resetPassword = async ({
  token,
  newPassword,
}) => {
  if (
    typeof token !== "string" ||
    !/^[a-f0-9]{64}$/i.test(token)
  ) {
    throw createResetError();
  }

  const tokenHash = hashToken(token);

  const resetRecord = await PasswordReset.findOne({
    tokenHash,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!resetRecord) {
    throw createResetError();
  }

  const user = await User.findById(resetRecord.userId);

  if (!user || !user.isEmailVerified || user.status !== "active") {
    throw createResetError();
  }

  const hashedPassword = await hashPassword(newPassword);

  // Atomically consume the reset token.
  const consumedRecord = await PasswordReset.findOneAndUpdate(
    {
      _id: resetRecord._id,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: { usedAt: new Date() },
    },
    { new: true }
  );

  if (!consumedRecord) {
    throw createResetError();
  }

  // Update the password.
  user.password = hashedPassword;
  await user.save();

  // Revoke every existing session for this user.
  await Session.updateMany(
    {
      userId: user._id,
      revokedAt: null,
    },
    {
      $set: { revokedAt: new Date() },
    }
  );

  // Invalidate any other unused reset links.
  await PasswordReset.updateMany(
    {
      userId: user._id,
      usedAt: null,
    },
    {
      $set: { usedAt: new Date() },
    }
  );

  return true;
};
