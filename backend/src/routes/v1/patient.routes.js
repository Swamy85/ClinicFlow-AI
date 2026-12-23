import express from "express";

import {
  getMyMedicalHistory,
  getMyAllergies,
  getMyConditions,
  getMyVisitHistory,
  getMyClinicalNotes,
  deleteMyProfilePhoto,
  deleteMyEmergencyContact,
  getMyProfilePhoto,
  getMyEmergencyContact,
  uploadMyProfilePhoto,
  updateMyEmergencyContact,
  updateMyProfile,
} from "../../controllers/patient.controller.js";
import {
  getMyLabReports,
} from "../../controllers/labReport.controller.js";
import {
  getMyDiagnosticReports,
} from "../../controllers/diagnosticReport.controller.js";
import {
  getMyPrescriptions,
  getMyPrescriptionDetails,
} from "../../controllers/prescription.controller.js";
import {
  getMyDocuments,
  getMyDocumentDownload,
} from "../../controllers/patientDocument.controller.js";
import {
  getMyDiagnosticReportDocumentContent,
  getMyDocumentContent,
  getMyLabReportDocumentContent,
  getMyPrescriptionDocumentContent,
} from "../../controllers/documentContent.controller.js";
import {
  getMyInvoiceDetails,
  getMyInvoiceDocument,
  getMyInvoices,
} from "../../controllers/invoice.controller.js";
import { getMyPaymentDetails, getMyPayments, getMyPaymentStatusSummary } from "../../controllers/payment.controller.js";
import { USER_ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";
import validate from "../../middleware/validate.middleware.js";
import { emergencyContactSchema, patientProfileSchema } from "../../validators/patient.validators.js";
import { uploadProfilePhotoFile } from "../../middleware/profilePhotoUpload.middleware.js";

const router = express.Router();

router.use(authenticate, authorizeRoles(USER_ROLES.PATIENT));

router.get("/me/medical-history", getMyMedicalHistory);
router.get("/me/allergies", getMyAllergies);
router.get("/me/conditions", getMyConditions);
router.get("/me/visit-history", getMyVisitHistory);
router.get("/me/clinical-notes", getMyClinicalNotes);

router.get("/me/lab-reports", getMyLabReports);
router.get(
  "/me/lab-reports/:reportId/document/content",
  getMyLabReportDocumentContent
);
router.get(
  "/me/lab-reports/:reportId/document",
  getMyLabReportDocumentContent
);
router.get("/me/diagnostic-reports", getMyDiagnosticReports);
router.get(
  "/me/diagnostic-reports/:reportId/document/content",
  getMyDiagnosticReportDocumentContent
);
router.get("/me/diagnostic-reports/:reportId/document", getMyDiagnosticReportDocumentContent);
router.get("/me/prescriptions", getMyPrescriptions);
router.get(
  "/me/prescriptions/:prescriptionId/document/content",
  getMyPrescriptionDocumentContent
);
router.get("/me/prescriptions/:prescriptionId/document", getMyPrescriptionDocumentContent);
router.get("/me/prescriptions/:prescriptionId", getMyPrescriptionDetails);
router.get("/me/documents", getMyDocuments);
router.get("/me/documents/:sourceType/:sourceRecordId/content", getMyDocumentContent);
router.get("/me/documents/:sourceType/:sourceRecordId/download", getMyDocumentDownload);
router.get("/me/invoices", getMyInvoices);
router.get("/me/invoices/:invoiceId/document", getMyInvoiceDocument);
router.get("/me/invoices/:invoiceId", getMyInvoiceDetails);
router.get("/me/payments", getMyPayments);
router.get("/me/payments/status-summary", getMyPaymentStatusSummary);
router.get("/me/payments/:paymentId", getMyPaymentDetails);

router.patch("/me/profile", validate(patientProfileSchema), updateMyProfile);

router.get("/me/profile-photo", getMyProfilePhoto);
router.post("/me/profile-photo", uploadProfilePhotoFile, uploadMyProfilePhoto);
router.delete("/me/profile-photo", deleteMyProfilePhoto);

router.get("/me/emergency-contact", getMyEmergencyContact);
router.put(
  "/me/emergency-contact",
  validate(emergencyContactSchema),
  updateMyEmergencyContact
);
router.delete("/me/emergency-contact", deleteMyEmergencyContact);

export default router;
