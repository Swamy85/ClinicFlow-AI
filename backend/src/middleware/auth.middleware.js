
import { createHash } from "node:crypto";

import Session from "../models/Session.js";
import { AUTH_CONFIG } from "../config/auth.js";
import { ACCOUNT_STATUS, USER_ROLES } from "../constants/roles.js";
import { getEffectiveAdminPermissions } from "../constants/admin.js";
import { getEffectiveStaffPermissions } from "../constants/permissions.js";
import { attachClinicalAccessAudit } from "../services/clinicalAccessAudit.service.js";

const hashSessionToken = (token) => {
  return createHash("sha256")
    .update(token)
    .digest("hex");
};

export const authenticate = async (req, res, next) => {
  try {
    // Prefer the tab-scoped bearer token. Cookie fallback keeps existing
    // integrations working during migration; browser tabs send an empty
    // bearer header when they have no session, which blocks shared cookies.
    const authorization = req.get("authorization");
    const hasBearerHeader = typeof authorization === "string" && /^Bearer(?:\s|$)/i.test(authorization);
    const token = hasBearerHeader
      ? authorization.replace(/^Bearer\s*/i, "")
      : req.cookies?.[AUTH_CONFIG.cookie.name];

    if (!token || typeof token !== "string") {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // 2. Validate the token format
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired session",
      });
    }

    // 3. Hash the token before database lookup
    const tokenHash = hashSessionToken(token);

    // 4. Find a valid, non-revoked session
    const session = await Session.findOne({
      tokenHash,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).populate("userId");

    if (!session || !session.userId) {
      return res.status(401).json({
        success: false,
        message: "Invalid or expired session",
      });
    }

    const user = session.userId;

    // 5. Verify the account is usable
    if (
      !user.isEmailVerified ||
      user.status !== ACCOUNT_STATUS.ACTIVE
    ) {
      return res.status(403).json({
        success: false,
        message: "Your account is currently unavailable",
      });
    }

    // 6. Attach authenticated identity to the request
    req.user = {
      id: user._id.toString(),
      fullName: user.fullName,
      email: user.email,
      dateOfBirth: user.dateOfBirth?.toISOString().slice(0, 10) || null,
      bloodGroup: user.bloodGroup || null,
      role: user.role,
      designation: user.designation,
      status: user.status,
      profilePhotoUrl: user.role === USER_ROLES.PATIENT ? user.profilePhoto?.secureUrl || null : null,
      // Only administrators receive granular administration permissions.
      adminPermissions:
        user.role === USER_ROLES.ADMIN
          ? getEffectiveAdminPermissions(user.adminPermissions)
          : undefined,
      // Staff authorization is resolved fresh on every request so permission
      // changes and revocations cannot remain effective through stale sessions.
      staffPermissions:
        user.role === USER_ROLES.STAFF
          ? getEffectiveStaffPermissions(user)
          : undefined,
    };

    req.session = {
      id: session._id.toString(),
      expiresAt: session.expiresAt,
    };

    attachClinicalAccessAudit(req, res);

    next();
  } catch (error) {
    next(error);
  }
};
