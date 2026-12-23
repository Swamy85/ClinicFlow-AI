import express from "express";

import {
  amendNursingNoteController,
  createNursingNoteController,
  getNurseDashboardController,
  getNursingWorkspaceController,
  listNurseAssignmentsController,
  listNursingCheckInCandidatesController,
  listNursingNotesController,
  listNursingVitalsController,
  nursingCheckInController,
  recordNursingVitalsController,
} from "../../controllers/nursing.controller.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";
import { authorizeStaff } from "../../middleware/authorizeStaff.middleware.js";
import validate from "../../middleware/validate.middleware.js";
import { USER_ROLES } from "../../constants/roles.js";
import { STAFF_PERMISSIONS } from "../../constants/permissions.js";
import {
  nursingNoteAmendSchema,
  nursingNoteCreateSchema,
  nursingVitalsSchema,
} from "../../validators/nursing.validators.js";

const router = express.Router();

// Only staff with the nursing permission (the nurse designation) may use this
// module. Every patient action is additionally scoped to an assignment owned by
// the authenticated nurse inside the service layer.
router.use(
  authenticate,
  authorizeRoles(USER_ROLES.STAFF),
  authorizeStaff(STAFF_PERMISSIONS.NURSING_VIEW)
);

router.get("/dashboard", getNurseDashboardController);
router.get("/assignments", listNurseAssignmentsController);
router.get(
  "/check-in/candidates",
  listNursingCheckInCandidatesController
);
router.post(
  "/appointments/:appointmentId/check-in",
  nursingCheckInController
);

router.get(
  "/appointments/:appointmentId/workspace",
  getNursingWorkspaceController
);

router.get(
  "/appointments/:appointmentId/vitals",
  listNursingVitalsController
);
router.post(
  "/appointments/:appointmentId/vitals",
  validate(nursingVitalsSchema),
  authorizeStaff(STAFF_PERMISSIONS.VITALS_RECORD),
  recordNursingVitalsController
);

router.get(
  "/appointments/:appointmentId/notes",
  listNursingNotesController
);
router.post(
  "/appointments/:appointmentId/notes",
  validate(nursingNoteCreateSchema),
  authorizeStaff(STAFF_PERMISSIONS.VITALS_RECORD),
  createNursingNoteController
);
router.patch(
  "/appointments/:appointmentId/notes/:noteId",
  validate(nursingNoteAmendSchema),
  authorizeStaff(STAFF_PERMISSIONS.VITALS_RECORD),
  amendNursingNoteController
);

export default router;
