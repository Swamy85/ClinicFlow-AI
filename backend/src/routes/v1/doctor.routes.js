
import express from "express";

import {
  getDoctorDailyAppointmentsController,
  getDoctorUpcomingAppointmentsController,
  getDoctorPatientStatisticsController,
  getDoctorRecentActivityController,
  getDoctorAppointmentsController,
  getDoctorAppointmentByIdController,
  confirmDoctorAppointmentController,
  cancelDoctorAppointmentController,
  completeDoctorAppointmentController,
  markDoctorAppointmentNoShowController,
} from "../../controllers/appointment.controller.js";

import {
  cancelMyLeave,
  createMyLeave,
  getMyAvailability,
  updateMyAvailability,
  updateMyAvailabilityStatus,
  updateMyLeave,
} from "../../controllers/doctorAvailability.controller.js";

import {
  getMyDoctorProfile,
  updateMyDoctorProfile,
} from "../../controllers/doctorProfile.controller.js";

import {
  createClinicalNoteController,
  getConsultationVitalsController,
  getConsultationWorkspaceController,
  recordVitalsController,
  releaseClinicalNoteController,
  releaseConsultationController,
  saveDiagnosisController,
  saveFollowUpController,
  saveSymptomsController,
  saveTreatmentPlanController,
  updateClinicalNoteController,
} from "../../controllers/consultation.controller.js";

import {
  amendPrescriptionController,
  createPrescriptionController,
  finalizePrescriptionController,
  getDoctorPrescriptionByIdController,
  getDoctorPrescriptionDetailsController,
  getDoctorPrescriptionDocumentByIdController,
  getDoctorPrescriptionDocumentController,
  getDoctorPrescriptionHistoryController,
  getDoctorPrescriptionWorkspaceController,
  regeneratePrescriptionDocumentController,
  releasePrescriptionByIdController,
  releasePrescriptionController,
  updatePrescriptionController,
} from "../../controllers/doctorPrescription.controller.js";
import { getMyDoctorPrescriptionDocumentContent } from "../../controllers/documentContent.controller.js";
import {
  createDoctorLabOrderController,
  listDoctorLabOrdersController,
  releaseLabOrderController,
} from "../../controllers/lab.controller.js";

import {
  getDoctorPatientDetailsController,
  getDoctorPatientsController,
} from "../../controllers/doctorPatient.controller.js";

import {
  authenticate,
} from "../../middleware/auth.middleware.js";

import {
  authorizeRoles,
} from "../../middleware/authorize.middleware.js";

import validate from "../../middleware/validate.middleware.js";

import {
  USER_ROLES,
} from "../../constants/roles.js";

import {
  createDoctorLeaveSchema,
  updateDoctorAvailabilitySchema,
  updateDoctorAvailabilityStatusSchema,
  updateDoctorLeaveSchema,
} from "../../validators/doctorAvailability.validators.js";

import {
  updateDoctorProfileSchema,
} from "../../validators/doctorProfile.validators.js";

import {
  appointmentTransitionBodySchema,
  cancelAppointmentSchema,
} from "../../validators/appointment.validators.js";
import {
  createClinicalNoteSchema,
  diagnosisSchema,
  followUpSchema,
  symptomsSchema,
  treatmentPlanSchema,
  updateClinicalNoteSchema,
  vitalsSchema,
} from "../../validators/consultation.validators.js";
import {
  amendPrescriptionSchema,
  createPrescriptionSchema,
  finalizePrescriptionSchema,
  updatePrescriptionSchema,
} from "../../validators/prescription.validators.js";
import { doctorLabOrderCreateSchema } from "../../validators/lab.validators.js";

const router = express.Router();

// Every route requires an authenticated doctor.
router.use(authenticate);
router.use(authorizeRoles(USER_ROLES.DOCTOR));

// Appointments are always scoped to the authenticated doctor.
router.get("/appointments", getDoctorAppointmentsController);
router.get("/appointments/today", getDoctorDailyAppointmentsController);
router.get("/appointments/upcoming", getDoctorUpcomingAppointmentsController);
router.get("/appointments/:appointmentId", getDoctorAppointmentByIdController);

// Each lifecycle action has its own validated, doctor-scoped transition.
router.patch(
  "/appointments/:appointmentId/confirm",
  validate(appointmentTransitionBodySchema),
  confirmDoctorAppointmentController
);
router.patch(
  "/appointments/:appointmentId/cancel",
  validate(cancelAppointmentSchema),
  cancelDoctorAppointmentController
);
router.patch(
  "/appointments/:appointmentId/complete",
  validate(appointmentTransitionBodySchema),
  completeDoctorAppointmentController
);
router.patch(
  "/appointments/:appointmentId/no-show",
  validate(appointmentTransitionBodySchema),
  markDoctorAppointmentNoShowController
);

// Connected consultation workspace. The appointment relationship is the
// authorization boundary; no patient or doctor ID is accepted from the client.
router.get(
  "/appointments/:appointmentId/consultation",
  getConsultationWorkspaceController
);
router.get(
  "/appointments/:appointmentId/consultation/vitals",
  getConsultationVitalsController
);
router.post(
  "/appointments/:appointmentId/consultation/vitals",
  validate(vitalsSchema),
  recordVitalsController
);
router.put(
  "/appointments/:appointmentId/consultation/symptoms",
  validate(symptomsSchema),
  saveSymptomsController
);
router.put(
  "/appointments/:appointmentId/consultation/diagnosis",
  validate(diagnosisSchema),
  saveDiagnosisController
);
router.put(
  "/appointments/:appointmentId/consultation/treatment-plan",
  validate(treatmentPlanSchema),
  saveTreatmentPlanController
);
router.put(
  "/appointments/:appointmentId/consultation/follow-up",
  validate(followUpSchema),
  saveFollowUpController
);
router.post(
  "/appointments/:appointmentId/consultation/notes",
  validate(createClinicalNoteSchema),
  createClinicalNoteController
);
router.patch(
  "/appointments/:appointmentId/consultation/notes/:noteId",
  validate(updateClinicalNoteSchema),
  updateClinicalNoteController
);
router.post(
  "/appointments/:appointmentId/consultation/notes/:noteId/release",
  releaseClinicalNoteController
);
router.post(
  "/appointments/:appointmentId/consultation/release",
  releaseConsultationController
);

// Patient directory. Patients are derived exclusively from the authenticated
// doctor's own appointments; the client never supplies a doctor identifier.
router.get("/patients", getDoctorPatientsController);
router.get("/patients/:patientId", getDoctorPatientDetailsController);

// Prescription workflow. The appointment relationship is the authorization
// boundary; doctor and patient identity are never accepted from the client.
router.get(
  "/prescriptions",
  getDoctorPrescriptionHistoryController
);
router.get(
  "/prescriptions/:prescriptionId/document/content",
  getMyDoctorPrescriptionDocumentContent
);
router.get(
  "/prescriptions/:prescriptionId/document",
  getDoctorPrescriptionDocumentByIdController
);
router.get(
  "/prescriptions/:prescriptionId",
  getDoctorPrescriptionByIdController
);
router.post(
  "/prescriptions/:prescriptionId/release",
  releasePrescriptionByIdController
);
router.get(
  "/appointments/:appointmentId/prescriptions",
  getDoctorPrescriptionWorkspaceController
);
router.post(
  "/appointments/:appointmentId/prescriptions",
  validate(createPrescriptionSchema),
  createPrescriptionController
);
router.get(
  "/appointments/:appointmentId/prescriptions/:prescriptionId",
  getDoctorPrescriptionDetailsController
);
router.put(
  "/appointments/:appointmentId/prescriptions/:prescriptionId",
  validate(updatePrescriptionSchema),
  updatePrescriptionController
);
router.post(
  "/appointments/:appointmentId/prescriptions/:prescriptionId/finalize",
  validate(finalizePrescriptionSchema),
  finalizePrescriptionController
);
router.post(
  "/appointments/:appointmentId/prescriptions/:prescriptionId/release",
  releasePrescriptionController
);
router.post(
  "/appointments/:appointmentId/prescriptions/:prescriptionId/amend",
  validate(amendPrescriptionSchema),
  amendPrescriptionController
);
router.get(
  "/appointments/:appointmentId/prescriptions/:prescriptionId/document",
  getDoctorPrescriptionDocumentController
);
router.post(
  "/appointments/:appointmentId/prescriptions/:prescriptionId/document",
  regeneratePrescriptionDocumentController
);

router.get("/statistics", getDoctorPatientStatisticsController);
router.get("/activity/recent", getDoctorRecentActivityController);

// Laboratory orders. A doctor may only create orders from their own
// appointments and only release verified results for their own orders.
router.get("/lab-orders", listDoctorLabOrdersController);
router.post(
  "/lab-orders",
  validate(doctorLabOrderCreateSchema),
  createDoctorLabOrderController
);
router.post("/lab-orders/:orderId/release", releaseLabOrderController);

// Retrieve the logged-in doctor's professional profile.
router.get("/profile", getMyDoctorProfile);

// Partially update one or more allowed professional profile sections.
router.patch(
  "/profile",
  validate(updateDoctorProfileSchema),
  updateMyDoctorProfile
);

// Retrieve the logged-in doctor's schedule.
router.get(
  "/availability",
  getMyAvailability
);

// Update the appointment acceptance state without touching schedule times.
router.patch(
  "/availability/status",
  validate(updateDoctorAvailabilityStatusSchema),
  updateMyAvailabilityStatus
);

// Create or update the logged-in doctor's schedule. Only supplied settings
// are persisted, so each schedule section can be saved independently.
router.put(
  "/availability",
  validate(updateDoctorAvailabilitySchema),
  updateMyAvailability
);

// Self-managed leave records. Active full-day leave blocks new slots.
router.post(
  "/availability/leaves",
  validate(createDoctorLeaveSchema),
  createMyLeave
);

router.patch(
  "/availability/leaves/:leaveId",
  validate(updateDoctorLeaveSchema),
  updateMyLeave
);

router.patch(
  "/availability/leaves/:leaveId/cancel",
  cancelMyLeave
);

export default router;
