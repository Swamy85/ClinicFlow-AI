
import express from "express";

import {
  createAppointmentController,
  getPatientRecentActivityController,
  getPatientAppointmentStatisticsController,
  getUpcomingPatientAppointmentsController,
  reschedulePatientAppointmentController,
  cancelPatientAppointmentController,
  getPatientAppointmentHistoryController,
  getPatientAppointmentByIdController,
} from "../../controllers/appointment.controller.js";

import {
  authenticate,
} from "../../middleware/auth.middleware.js";

import {
  authorizeRoles,
} from "../../middleware/authorize.middleware.js";

import {
  USER_ROLES,
} from "../../constants/roles.js";

import validate from "../../middleware/validate.middleware.js";

import {
  createAppointmentSchema,
  rescheduleAppointmentSchema,
  cancelAppointmentSchema,
} from "../../validators/appointment.validators.js";

const router = express.Router();

// Recent activity is derived from the authenticated patient's booking records.
router.get(
  "/recent-activity",
  authenticate,
  authorizeRoles(USER_ROLES.PATIENT),
  getPatientRecentActivityController
);

// Statistics are scoped to the authenticated patient on the server.
router.get(
  "/statistics",
  authenticate,
  authorizeRoles(USER_ROLES.PATIENT),
  getPatientAppointmentStatisticsController
);

// Only authenticated patients can retrieve their upcoming appointments.
router.get(
  "/history",
  authenticate,
  authorizeRoles(USER_ROLES.PATIENT),
  getPatientAppointmentHistoryController
);

router.get(
  "/upcoming",
  authenticate,
  authorizeRoles(USER_ROLES.PATIENT),
  getUpcomingPatientAppointmentsController
);

router.get(
  "/:appointmentId",
  authenticate,
  authorizeRoles(USER_ROLES.PATIENT),
  getPatientAppointmentByIdController
);

// Only authenticated patients can create appointments.
router.post(
  "/",
  authenticate,
  authorizeRoles(USER_ROLES.PATIENT),
  validate(createAppointmentSchema),
  createAppointmentController
);

router.patch(
  "/:appointmentId/reschedule",
  authenticate,
  authorizeRoles(USER_ROLES.PATIENT),
  validate(rescheduleAppointmentSchema),
  reschedulePatientAppointmentController
);

router.patch(
  "/:appointmentId/cancel",
  authenticate,
  authorizeRoles(USER_ROLES.PATIENT),
  validate(cancelAppointmentSchema),
  cancelPatientAppointmentController
);

export default router;
