
import express from "express";

import authRoutes from "./auth.routes.js";
import adminRoutes from "./admin.routes.js";
import staffRoutes from "./staff.routes.js";
import receptionistRoutes from "./receptionist.routes.js";
import nursingRoutes from "./nursing.routes.js";
import labRoutes from "./lab.routes.js";
import billingRoutes from "./billing.routes.js";
import pharmacyRoutes from "./pharmacy.routes.js";
import coordinatorRoutes from "./coordinator.routes.js";
import appointmentRoutes from "./appointment.routes.js";
import doctorRoutes from "./doctor.routes.js";
import notificationRoutes from "./notification.routes.js";
import patientRoutes from "./patient.routes.js";
import patientAIRoutes from "../../modules/patientAI/routes/ai.routes.js";
import doctorsRoutes from "./doctors.routes.js";
import clinicRoutes from "./clinic.routes.js";

const router = express.Router();

router.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "ClinicFlow AI API",
    version: "1.0.0",
    apiVersion: "v1",
  });
});

router.use("/auth", authRoutes);
router.use("/admin", adminRoutes);
router.use("/staff/receptionist", receptionistRoutes);
router.use("/staff/nurse", nursingRoutes);
router.use("/staff/lab", labRoutes);
router.use("/staff/billing", billingRoutes);
router.use("/staff/pharmacy", pharmacyRoutes);
router.use("/staff/coordinator", coordinatorRoutes);
router.use("/staff", staffRoutes);
router.use("/appointments", appointmentRoutes);
router.use("/doctor", doctorRoutes);
router.use("/notifications", notificationRoutes);
router.use("/patients", patientRoutes);
router.use("/patient/ai", patientAIRoutes);
router.use("/doctors", doctorsRoutes);
router.use("/clinic", clinicRoutes);

export default router;
