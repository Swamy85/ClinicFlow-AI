
import bcrypt from "bcrypt";

import { AUTH_CONFIG } from "../config/auth.js";

const validatePasswordLength = (password) => {
  const maximumBytes = AUTH_CONFIG.password.maximumBytes;

  if (
    !Number.isInteger(maximumBytes) ||
    maximumBytes <= 0
  ) {
    throw new Error("Invalid bcrypt password configuration");
  }

  const passwordBytes = Buffer.byteLength(
    password,
    "utf8"
  );

  if (passwordBytes > maximumBytes) {
    throw new Error("Password exceeds bcrypt input limit");
  }
};

export const hashPassword = async (password) => {
  if (typeof password !== "string") {
    throw new TypeError("Password must be a string");
  }

  validatePasswordLength(password);

  return bcrypt.hash(
    password,
    AUTH_CONFIG.password.bcryptRounds
  );
};

export const comparePassword = async (
  enteredPassword,
  storedHash
) => {
  if (
    typeof enteredPassword !== "string" ||
    typeof storedHash !== "string"
  ) {
    return false;
  }

  try {
    validatePasswordLength(enteredPassword);
  } catch {
    return false;
  }

  return bcrypt.compare(enteredPassword, storedHash);
};
