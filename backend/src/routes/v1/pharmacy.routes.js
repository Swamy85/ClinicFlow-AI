import express from "express";

import {
  adjustMedicineStockController,
  createMedicineController,
  dispensePrescriptionController,
  getDispensingRecordController,
  getMedicineBatchController,
  getMedicineController,
  getPharmacyDashboardController,
  getPharmacyPrescriptionController,
  listDispensingRecordsController,
  listInventoryAlertsController,
  listMedicineBatchesController,
  listMedicinesController,
  listPharmacyPrescriptionsController,
  listStockTransactionsController,
  receiveMedicineStockController,
  updateMedicineController,
} from "../../controllers/pharmacy.controller.js";
import { STAFF_PERMISSIONS } from "../../constants/permissions.js";
import { USER_ROLES } from "../../constants/roles.js";
import { authenticate } from "../../middleware/auth.middleware.js";
import { authorizeRoles } from "../../middleware/authorize.middleware.js";
import { authorizeStaff } from "../../middleware/authorizeStaff.middleware.js";

const router = express.Router();

// All pharmacy routes require an authenticated staff account with pharmacy
// view access. Mutating routes add their own explicit inventory permission.
router.use(
  authenticate,
  authorizeRoles(USER_ROLES.STAFF),
  authorizeStaff(STAFF_PERMISSIONS.PHARMACY_VIEW),
);

router.get("/dashboard", getPharmacyDashboardController);

router.get("/prescriptions", listPharmacyPrescriptionsController);
router.get("/prescriptions/:prescriptionId", getPharmacyPrescriptionController);
router.post(
  "/prescriptions/:prescriptionId/dispense",
  authorizeStaff(STAFF_PERMISSIONS.MEDICATION_DISPENSE),
  dispensePrescriptionController,
);

router.get("/medicines", listMedicinesController);
router.post(
  "/medicines",
  authorizeStaff(
    STAFF_PERMISSIONS.PHARMACY_BATCH_MANAGE,
    STAFF_PERMISSIONS.PHARMACY_THRESHOLD_MANAGE,
  ),
  createMedicineController,
);
router.get("/medicines/:medicineId", getMedicineController);
router.patch(
  "/medicines/:medicineId",
  authorizeStaff(
    STAFF_PERMISSIONS.PHARMACY_BATCH_MANAGE,
    STAFF_PERMISSIONS.PHARMACY_THRESHOLD_MANAGE,
  ),
  updateMedicineController,
);
router.post(
  "/medicines/:medicineId/stock",
  authorizeStaff(STAFF_PERMISSIONS.PHARMACY_STOCK_RECEIVE),
  receiveMedicineStockController,
);

router.post(
  "/stock/adjustments",
  authorizeStaff(STAFF_PERMISSIONS.PHARMACY_STOCK_ADJUST),
  adjustMedicineStockController,
);
router.get("/stock/transactions", listStockTransactionsController);

router.get("/batches", listMedicineBatchesController);
router.get("/batches/:batchId", getMedicineBatchController);

router.get("/dispensings", listDispensingRecordsController);
router.get("/dispensings/:dispensingId", getDispensingRecordController);

router.get("/alerts", listInventoryAlertsController);

export default router;
