import express from "express";

import {
  bookAppointmentController,
  checkInAppointmentController,
  getAppointmentController,
  getCommunicationHistoryController,
  getCommunicationOptionsController,
  getDoctorAvailabilityController,
  getPatientDetailsController,
  getReceptionistDashboardController,
  listAppointmentsController,
  listDoctorsController,
  listQueueController,
  registerPatientController,
  rescheduleAppointmentController,
  searchPatientsController,
  sendCommunicationController,
  updateQueueStatusController,
} from "../../controllers/receptionist.controller.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";
import { authorizeStaff } from "../../middleware/authorizeStaff.middleware.js";
import {
  receptionistCommunicationLimiter,
  receptionistSearchLimiter,
} from "../../middleware/rateLimit.middleware.js";
import validate from "../../middleware/validate.middleware.js";
import { USER_ROLES } from "../../constants/roles.js";
import { STAFF_PERMISSIONS } from "../../constants/permissions.js";
import {
  receptionistBookingSchema,
  receptionistCommunicationSendSchema,
  receptionistPatientRegistrationSchema,
  receptionistRescheduleSchema,
} from "../../validators/receptionist.validators.js";

const router = express.Router();

router.use(
  authenticate,
  authorizeRoles(USER_ROLES.STAFF),
  authorizeStaff(STAFF_PERMISSIONS.RECEPTION_ACCESS)
);

router.get(
  "/dashboard",
  authorizeStaff(STAFF_PERMISSIONS.APPOINTMENT_VIEW),
  getReceptionistDashboardController
);

router.get(
  "/patients/search",
  receptionistSearchLimiter,
  authorizeStaff(STAFF_PERMISSIONS.PATIENT_BASIC_VIEW),
  searchPatientsController
);
router.get(
  "/patients/:patientId",
  authorizeStaff(STAFF_PERMISSIONS.PATIENT_BASIC_VIEW),
  getPatientDetailsController
);
router.post(
  "/patients",
  validate(receptionistPatientRegistrationSchema),
  authorizeStaff(STAFF_PERMISSIONS.PATIENT_REGISTER),
  registerPatientController
);

router.get(
  "/doctors",
  receptionistSearchLimiter,
  authorizeStaff(STAFF_PERMISSIONS.APPOINTMENT_CREATE),
  listDoctorsController
);
router.get(
  "/doctors/:doctorId/availability",
  authorizeStaff(STAFF_PERMISSIONS.APPOINTMENT_CREATE),
  getDoctorAvailabilityController
);

router.get(
  "/appointments",
  receptionistSearchLimiter,
  authorizeStaff(STAFF_PERMISSIONS.APPOINTMENT_VIEW),
  listAppointmentsController
);
router.get(
  "/appointments/:appointmentId",
  authorizeStaff(STAFF_PERMISSIONS.APPOINTMENT_VIEW),
  getAppointmentController
);
router.post(
  "/appointments",
  validate(receptionistBookingSchema),
  authorizeStaff(STAFF_PERMISSIONS.APPOINTMENT_CREATE),
  bookAppointmentController
);
router.post(
  "/appointments/:appointmentId/check-in",
  authorizeStaff(STAFF_PERMISSIONS.APPOINTMENT_CHECK_IN),
  checkInAppointmentController
);
router.patch(
  "/appointments/:appointmentId/reschedule",
  validate(receptionistRescheduleSchema),
  authorizeStaff(STAFF_PERMISSIONS.APPOINTMENT_UPDATE),
  rescheduleAppointmentController
);

router.get(
  "/queue",
  authorizeStaff(STAFF_PERMISSIONS.QUEUE_VIEW),
  listQueueController
);
router.patch(
  "/queue/:queueEntryId/status",
  authorizeStaff(STAFF_PERMISSIONS.QUEUE_MANAGE),
  updateQueueStatusController
);

router.get(
  "/communication/options",
  authorizeStaff(STAFF_PERMISSIONS.PATIENT_COMMUNICATE),
  getCommunicationOptionsController
);
router.get(
  "/communications",
  receptionistCommunicationLimiter,
  authorizeStaff(STAFF_PERMISSIONS.PATIENT_COMMUNICATE),
  getCommunicationHistoryController
);
router.post(
  "/communications",
  receptionistCommunicationLimiter,
  validate(receptionistCommunicationSendSchema),
  authorizeStaff(STAFF_PERMISSIONS.PATIENT_COMMUNICATE),
  sendCommunicationController
);

export default router;
