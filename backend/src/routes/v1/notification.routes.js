import express from "express";

import {
  getPatientNotificationsController,
  markAllPatientNotificationsAsReadController,
  markPatientNotificationAsReadController,
} from "../../controllers/notification.controller.js";
import { USER_ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";

const router = express.Router();

router.use(authenticate, authorizeRoles(USER_ROLES.PATIENT));

router.get("/", getPatientNotificationsController);
router.patch("/read-all", markAllPatientNotificationsAsReadController);
router.patch(
  "/:notificationId/read",
  markPatientNotificationAsReadController
);

export default router;
