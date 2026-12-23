import express from "express";

import { getPublicClinicProfileController } from "../../controllers/clinic.controller.js";

const router = express.Router();

// Public, deliberately limited clinic information. Internal configuration,
// permissions, audit metadata and integration credentials are never included.
router.get("/profile", getPublicClinicProfileController);

export default router;
