
import { USER_ROLES } from "../constants/roles.js";

export const authorizeRoles = (...allowedRoles) => {
  // Validate configured roles when the middleware is created.
  const validRoles = Object.values(USER_ROLES);

  if (
    allowedRoles.length === 0 ||
    allowedRoles.some((role) => !validRoles.includes(role))
  ) {
    throw new Error("Invalid authorization role configuration");
  }

  return (req, res, next) => {
    // Authentication must run before authorization.
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // Check whether the user's role is permitted.
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource",
      });
    }

    next();
  };
};
