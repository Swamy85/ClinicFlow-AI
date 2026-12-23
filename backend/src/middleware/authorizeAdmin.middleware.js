import { USER_ROLES } from "../constants/roles.js";
import {
  ADMIN_PERMISSION_VALUES,
  getEffectiveAdminPermissions,
} from "../constants/admin.js";

// Role authorization middleware for administrator-only resources. The role
// must already be authenticated; each route additionally names the granular
// permission it requires.
export const authorizeAdmin = (...requiredPermissions) => {
  if (requiredPermissions.length === 0) {
    throw new Error("At least one admin permission must be specified");
  }

  if (
    requiredPermissions.some(
      (permission) => !ADMIN_PERMISSION_VALUES.includes(permission)
    )
  ) {
    throw new Error("Invalid admin permission configuration");
  }

  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    if (req.user.role !== USER_ROLES.ADMIN) {
      return res.status(403).json({
        success: false,
        message: "Administrator access required",
      });
    }

    const granted = getEffectiveAdminPermissions(req.user.adminPermissions);

    if (
      !requiredPermissions.every((permission) =>
        granted.includes(permission)
      )
    ) {
      return res.status(403).json({
        success: false,
        message: "You do not have the required administrator permissions",
      });
    }

    req.adminPermissions = granted;

    next();
  };
};
