import express from "express";

import {
  amendLabResultController,
  collectLabSampleController,
  completeLabProcessingController,
  createLabResultController,
  getLabDashboardController,
  getLabOrderController,
  getLabReportDocumentContentController,
  getVerificationQueueController,
  listLabOrdersController,
  listLabProcessingController,
  listLabReportsController,
  listLabResultsController,
  listLabSamplesController,
  startLabProcessingController,
  submitLabResultController,
  updateLabResultController,
  updateLabSampleStatusController,
  uploadLabReportController,
  verifyLabReportController,
  verifyLabResultController,
} from "../../controllers/lab.controller.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";
import { authorizeStaff } from "../../middleware/authorizeStaff.middleware.js";
import { uploadLabReportFile } from "../../middleware/labReportUpload.middleware.js";
import validate from "../../middleware/validate.middleware.js";
import { USER_ROLES } from "../../constants/roles.js";
import { STAFF_PERMISSIONS } from "../../constants/permissions.js";
import {
  labProcessingCompleteSchema,
  labReportUploadSchema,
  labReportVerificationSchema,
  labResultCreateSchema,
  labResultUpdateSchema,
  labSampleCreateSchema,
  labSampleStatusSchema,
  labVerificationSchema,
} from "../../validators/lab.validators.js";

const router = express.Router();

// The laboratory module is available to lab technicians (data entry) and lab
// supervisors (verification). Verification endpoints require the explicit
// verify permission; every other endpoint requires laboratory order access.
router.use(
  authenticate,
  authorizeRoles(USER_ROLES.STAFF),
  authorizeStaff(STAFF_PERMISSIONS.LAB_ORDER_VIEW),
);

router.get("/dashboard", getLabDashboardController);

router.get("/orders", listLabOrdersController);
router.get("/orders/:orderId", getLabOrderController);
router.post(
  "/orders/:orderId/samples",
  validate(labSampleCreateSchema),
  authorizeStaff(STAFF_PERMISSIONS.LAB_SAMPLE_UPDATE),
  collectLabSampleController,
);
router.post(
  "/orders/:orderId/tests/:testId/results",
  validate(labResultCreateSchema),
  authorizeStaff(STAFF_PERMISSIONS.LAB_RESULT_RECORD),
  createLabResultController,
);
router.get("/orders/:orderId/reports", listLabReportsController);
router.post(
  "/orders/:orderId/reports",
  uploadLabReportFile,
  validate(labReportUploadSchema),
  authorizeStaff(STAFF_PERMISSIONS.LAB_RESULT_RECORD),
  uploadLabReportController,
);

router.get("/samples", listLabSamplesController);
router.patch(
  "/samples/:sampleId/status",
  validate(labSampleStatusSchema),
  authorizeStaff(STAFF_PERMISSIONS.LAB_SAMPLE_UPDATE),
  updateLabSampleStatusController,
);
router.post(
  "/samples/:sampleId/processing/start",
  authorizeStaff(STAFF_PERMISSIONS.LAB_SAMPLE_UPDATE),
  startLabProcessingController,
);
router.post(
  "/samples/:sampleId/processing/complete",
  validate(labProcessingCompleteSchema),
  authorizeStaff(STAFF_PERMISSIONS.LAB_SAMPLE_UPDATE),
  completeLabProcessingController,
);

router.get("/processing", listLabProcessingController);

router.get("/results", listLabResultsController);
router.patch(
  "/results/:resultId",
  validate(labResultUpdateSchema),
  authorizeStaff(STAFF_PERMISSIONS.LAB_RESULT_RECORD),
  updateLabResultController,
);
router.post(
  "/results/:resultId/submit",
  authorizeStaff(STAFF_PERMISSIONS.LAB_RESULT_RECORD),
  submitLabResultController,
);
router.post(
  "/results/:resultId/amend",
  validate(labResultUpdateSchema),
  authorizeStaff(STAFF_PERMISSIONS.LAB_RESULT_RECORD),
  amendLabResultController,
);
router.post(
  "/results/:resultId/verify",
  validate(labVerificationSchema),
  authorizeStaff(STAFF_PERMISSIONS.LAB_RESULT_VERIFY),
  verifyLabResultController,
);

router.get(
  "/verification/queue",
  authorizeStaff(STAFF_PERMISSIONS.LAB_RESULT_VERIFY),
  getVerificationQueueController,
);
router.post(
  "/reports/:reportId/verify",
  validate(labReportVerificationSchema),
  authorizeStaff(STAFF_PERMISSIONS.LAB_RESULT_VERIFY),
  verifyLabReportController,
);
router.get(
  "/reports/:reportId/document/content",
  getLabReportDocumentContentController,
);

export default router;
