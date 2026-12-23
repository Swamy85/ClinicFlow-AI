
import User from "../models/User.js";

import {
  USER_ROLES,
  ACCOUNT_STATUS,
} from "../constants/roles.js";

import {
  hashPassword,
  comparePassword,
} from "./password.service.js";

import {
  createEmailVerification,
} from "./emailVerification.service.js";
import logger from "../config/logger.js";

export const registerPatient = async ({
  fullName,
  email,
  password,
  redirect,
}) => {
  const existingUser = await User.findOne({ email });

  if (existingUser) {
    const error = new Error(
      "An account with this email already exists"
    );
    error.statusCode = 409;
    throw error;
  }

  const hashedPassword = await hashPassword(password);

  const user = await User.create({
    fullName,
    email,
    password: hashedPassword,
    role: USER_ROLES.PATIENT,
    status: ACCOUNT_STATUS.PENDING_VERIFICATION,
    isEmailVerified: false,
  });

  // Keep the created account usable if the mail provider is temporarily unavailable.
  let verificationEmailSent = true;
  try {
    await createEmailVerification(user, { redirect });
  } catch (error) {
    verificationEmailSent = false;
    logger.error(
      { errorName: error.name, code: error.code, command: error.command },
      "Patient account created but verification email delivery failed"
    );
  }

  return { user, verificationEmailSent };
};

export const authenticateUser = async ({
  email,
  password,
}) => {
  const user = await User.findOne({ email })
    .select("+password");

  if (!user) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  const isPasswordValid = await comparePassword(
    password,
    user.password
  );

  if (!isPasswordValid) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  if (!user.isEmailVerified) {
    const error = new Error(
      "Please verify your email before logging in"
    );
    error.statusCode = 403;
    throw error;
  }

  if (user.status !== ACCOUNT_STATUS.ACTIVE) {
    const error = new Error(
      "Your account is currently unavailable"
    );
    error.statusCode = 403;
    throw error;
  }

  return user;
};
