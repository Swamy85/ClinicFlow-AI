import express from "express";
import { getDoctor, listDoctors } from "../../controllers/doctors.controller.js";
import { getDoctorAvailabilityForDate } from "../../controllers/doctorAvailability.controller.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";
import { USER_ROLES } from "../../constants/roles.js";

const router = express.Router();

// Doctor discovery is public, matching the existing /doctors page policy.
router.get("/", listDoctors);
router.get(
  "/:doctorId/availability",
  authenticate,
  authorizeRoles(USER_ROLES.PATIENT),
  getDoctorAvailabilityForDate
);
router.get("/:doctorId", getDoctor);

export default router;
