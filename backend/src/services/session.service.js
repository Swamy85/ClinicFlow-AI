
import { randomBytes, createHash } from "node:crypto";

import Session from "../models/Session.js";
import { AUTH_CONFIG } from "../config/auth.js";

const hashSessionToken = (token) => {
  return createHash("sha256")
    .update(token)
    .digest("hex");
};

export const createSession = async (userId) => {
  // Generate a cryptographically secure 256-bit token.
  const rawToken = randomBytes(32).toString("hex");

  const tokenHash = hashSessionToken(rawToken);

  const expiresAt = new Date(
    Date.now() + AUTH_CONFIG.session.durationMs
  );

  await Session.create({
    userId,
    tokenHash,
    expiresAt,
  });

  // Return the raw token only to the login controller.
  return {
    rawToken,
    expiresAt,
  };
};

export const revokeSession = async (rawToken) => {
  if (
    typeof rawToken !== "string" ||
    !/^[a-f0-9]{64}$/i.test(rawToken)
  ) {
    return;
  }

  const tokenHash = hashSessionToken(rawToken);

  await Session.updateOne(
    {
      tokenHash,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    }
  );
};
