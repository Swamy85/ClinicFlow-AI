import express from "express";

import {
  getStaffActivityController,
  getStaffContextController,
  getStaffDashboardController,
  getStaffNotificationsController,
  getStaffProfileController,
  getStaffScheduleController,
  getStaffTasksController,
  markAllStaffNotificationsAsReadController,
  markStaffNotificationAsReadController,
  updateStaffProfileController,
  updateStaffTaskStatusController,
} from "../../controllers/staff.controller.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";
import { authorizeStaff } from "../../middleware/authorizeStaff.middleware.js";
import validate from "../../middleware/validate.middleware.js";
import { USER_ROLES } from "../../constants/roles.js";
import { STAFF_PERMISSIONS } from "../../constants/permissions.js";
import {
  staffProfileUpdateSchema,
  staffTaskStatusSchema,
} from "../../validators/staff.validators.js";

const router = express.Router();

// Every staff route requires an authenticated staff account. Designation
// permissions are enforced separately for designation-specific operations.
router.use(authenticate, authorizeRoles(USER_ROLES.STAFF));

router.get("/context", getStaffContextController);

router.get("/profile", getStaffProfileController);
router.patch(
  "/profile",
  validate(staffProfileUpdateSchema),
  updateStaffProfileController
);

router.get("/dashboard", getStaffDashboardController);

router.get("/tasks", getStaffTasksController);
router.patch(
  "/tasks/:taskId/status",
  validate(staffTaskStatusSchema),
  updateStaffTaskStatusController
);

router.get("/notifications", getStaffNotificationsController);
router.patch(
  "/notifications/read-all",
  markAllStaffNotificationsAsReadController
);
router.patch(
  "/notifications/:notificationId/read",
  markStaffNotificationAsReadController
);

router.get("/activity", getStaffActivityController);
router.get("/schedule", getStaffScheduleController);

// Existing designation access checks retained for the later roadmap sections.
router.get(
  "/appointments",
  authorizeStaff(STAFF_PERMISSIONS.APPOINTMENT_VIEW),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Appointment access granted",
      data: {
        designation: req.user.designation,
      },
    });
  }
);

router.get(
  "/nursing",
  authorizeStaff(STAFF_PERMISSIONS.NURSING_VIEW),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Nursing access granted",
      data: {
        designation: req.user.designation,
      },
    });
  }
);

export default router;
