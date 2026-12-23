
import { randomBytes, createHash } from "node:crypto";

import EmailVerification from "../models/EmailVerification.js";
import User from "../models/User.js";

import { ACCOUNT_STATUS } from "../constants/roles.js";
import { sendVerificationEmail } from "./email.service.js";

const VERIFICATION_DURATION_MS = 15 * 60 * 1000;

const hashToken = (token) => {
  return createHash("sha256")
    .update(token)
    .digest("hex");
};

export const resendEmailVerification = async (email) => {
  const user = await User.findOne({ email })
    .select("_id fullName email isEmailVerified");

  if (!user || user.isEmailVerified) return;

  await createEmailVerification(user);
};

export const createEmailVerification = async (
  user,
  { redirect } = {}
) => {
  // Invalidate earlier unused verification links.
  await EmailVerification.updateMany(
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
    Date.now() + VERIFICATION_DURATION_MS
  );

  await EmailVerification.create({
    userId: user._id,
    tokenHash,
    expiresAt,
  });

  const frontendUrl = (
    process.env.CLIENT_URL || "http://localhost:5173"
  ).replace(/\/+$/, "");

  const verificationUrl = new URL(
    "/verify-email",
    `${frontendUrl}/`
  );

  verificationUrl.searchParams.set("token", rawToken);

  // Preserve only valid internal appointment booking paths.
  if (
    typeof redirect === "string" &&
    /^\/appointments\/book(?:\?.*)?$/.test(redirect)
  ) {
    verificationUrl.searchParams.set("redirect", redirect);
  }

  await sendVerificationEmail({
    email: user.email,
    fullName: user.fullName,
    verificationUrl: verificationUrl.toString(),
  });

  return { expiresAt };
};

export const verifyEmailToken = async (rawToken) => {
  if (
    typeof rawToken !== "string" ||
    !/^[a-f0-9]{64}$/i.test(rawToken)
  ) {
    const error = new Error(
      "Invalid or expired verification link"
    );
    error.statusCode = 400;
    throw error;
  }

  const tokenHash = hashToken(rawToken);

  const verification = await EmailVerification.findOne({
    tokenHash,
    usedAt: null,
    expiresAt: { $gt: new Date() },
  });

  if (!verification) {
    const error = new Error(
      "Invalid or expired verification link"
    );
    error.statusCode = 400;
    throw error;
  }

  const user = await User.findById(verification.userId);

  if (!user) {
    const error = new Error("Account not found");
    error.statusCode = 404;
    throw error;
  }

  if (user.isEmailVerified) {
    const error = new Error("Email address is already verified");
    error.statusCode = 409;
    throw error;
  }

  const consumedToken = await EmailVerification.findOneAndUpdate(
    {
      _id: verification._id,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: { usedAt: new Date() },
    },
    { new: true }
  );

  if (!consumedToken) {
    const error = new Error(
      "Invalid or expired verification link"
    );
    error.statusCode = 400;
    throw error;
  }

  const updatedUser = await User.findOneAndUpdate(
    {
      _id: user._id,
      isEmailVerified: false,
    },
    [
      {
        $set: {
          isEmailVerified: true,
          emailVerifiedAt: new Date(),
          // Verification activates only an account that is still awaiting
          // verification. Any other account state (for example an account
          // disabled outside this flow) is preserved so a verification link
          // cannot override an administrative or operational restriction.
          status: {
            $cond: [
              { $eq: ["$status", ACCOUNT_STATUS.PENDING_VERIFICATION] },
              ACCOUNT_STATUS.ACTIVE,
              "$status",
            ],
          },
        },
      },
    ],
    { new: true }
  );

  if (!updatedUser) {
    const error = new Error(
      "Unable to complete email verification"
    );
    error.statusCode = 409;
    throw error;
  }

  return updatedUser;
};
