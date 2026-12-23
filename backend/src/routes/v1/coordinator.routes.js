import express from "express";

import {
  createCoordinatorTaskController,
  getCoordinatorAppointmentFlowController,
  getCoordinatorDashboardController,
  getCoordinatorDepartmentsController,
  getCoordinatorReportController,
  getCoordinatorTaskController,
  listCoordinatorStaffController,
  listCoordinatorTasksController,
  reassignCoordinatorTaskController,
  updateCoordinatorTaskStatusController,
} from "../../controllers/coordinator.controller.js";
import { STAFF_PERMISSIONS } from "../../constants/permissions.js";
import { USER_ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";
import { authorizeStaff } from "../../middleware/authorizeStaff.middleware.js";

const router = express.Router();

// Coordination is a staff-only workspace. Every route additionally requires
// the specific coordinator permission for its operation.
router.use(
  authenticate,
  authorizeRoles(USER_ROLES.STAFF),
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_ACCESS)
);

router.get(
  "/dashboard",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_DASHBOARD_VIEW),
  getCoordinatorDashboardController
);

router.get(
  "/staff",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_STAFF_VIEW),
  listCoordinatorStaffController
);

router.get(
  "/tasks",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_TASK_VIEW),
  listCoordinatorTasksController
);
router.post(
  "/tasks",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_TASK_ASSIGN),
  createCoordinatorTaskController
);
router.get(
  "/tasks/:taskId",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_TASK_VIEW),
  getCoordinatorTaskController
);
router.patch(
  "/tasks/:taskId/reassign",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_TASK_REASSIGN),
  reassignCoordinatorTaskController
);
router.patch(
  "/tasks/:taskId/status",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_TASK_STATUS_UPDATE),
  updateCoordinatorTaskStatusController
);

router.get(
  "/departments",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_DEPARTMENT_VIEW),
  getCoordinatorDepartmentsController
);

router.get(
  "/appointment-flow",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_APPOINTMENT_FLOW_VIEW),
  getCoordinatorAppointmentFlowController
);

router.get(
  "/reports",
  authorizeStaff(STAFF_PERMISSIONS.COORDINATOR_REPORT_VIEW),
  getCoordinatorReportController
);

export default router;
