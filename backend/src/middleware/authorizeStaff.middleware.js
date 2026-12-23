
import { USER_ROLES } from "../constants/roles.js";

import {
  STAFF_PERMISSION_VALUES,
  getEffectiveStaffPermissions,
} from "../constants/permissions.js";

export const authorizeStaff = (...requiredPermissions) => {
  if (requiredPermissions.length === 0) {
    throw new Error(
      "At least one staff permission must be specified"
    );
  }

  if (
    requiredPermissions.some(
      (permission) => !STAFF_PERMISSION_VALUES.includes(permission)
    )
  ) {
    throw new Error("Invalid staff permission configuration");
  }

  return (req, res, next) => {
    // The user must already be authenticated.
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Only staff members can use staff-specific permissions.
    if (req.user.role !== USER_ROLES.STAFF) {
      return res.status(403).json({
        success: false,
        message: "Staff access required",
      });
    }

    // The authentication middleware resolves designation permissions plus
    // per-account grants/revocations on every request. Fall back to resolving
    // from the authenticated identity for callers that construct req.user.
    const allowedPermissions = Array.isArray(req.user.staffPermissions)
      ? req.user.staffPermissions
      : getEffectiveStaffPermissions(req.user);

    // Every requested permission must be present.
    const hasPermission = requiredPermissions.every((permission) =>
      allowedPermissions.includes(permission)
    );

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        message: "You do not have the required staff permissions",
      });
    }

    req.staffPermissions = allowedPermissions;

    next();
  };
};
